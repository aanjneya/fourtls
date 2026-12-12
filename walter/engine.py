"""Reproducible, read-only view over Walter's versioned Acme archive. No API credentials."""
from collections import defaultdict, Counter
from workflow import work
from documents import attach_documents
import math, sqlite3, os, json, statistics, re, io, zipfile, hashlib
from pathlib import Path
from datetime import date
import xml.etree.ElementTree as ET

ROOT=Path(__file__).resolve().parent
ARCHIVE=Path.home()/"CSEEHack/WalterHistory/acme.sqlite3"
DB=Path(os.environ.get('WALTER_HISTORY') or (ARCHIVE if ARCHIVE.exists() else ROOT/'history/acme.sqlite3'))
IMP='CMP-ECP-003'
ID=lambda n: 'SUP-%04d'%n
def delta(a,b):
    return (date.fromisoformat(a)-date.fromisoformat(b)).days
def open_db():
    db=sqlite3.connect(DB.resolve().as_uri()+'?mode=ro', uri=True, timeout=8)
    db.row_factory=sqlite3.Row
    db.execute('pragma query_only=ON')
    db.execute('BEGIN')
    return db

def fedavg(delivered,ids):
    """Single-machine FedAvg experiment. Training records fully settled before validation orders."""
    split='2026-07-01'
    parts=sorted(set(r['material_id'] for r in delivered))
    def features(r):
        m=int(r['order_date'][5:7])*math.pi/6
        return [1., min(1.5,max(0,delta(r['requested_date'],r['order_date']))/80),
        math.log1p(r['quantity'])/12, math.sin(m), math.cos(m)]+[float(r['supplier_id']==i) for i in ids]+[float(r['material_id']==p) for p in parts]
    train=defaultdict(list);test=[]
    for r in delivered:
        x=features(r)
        y=int(r['actual_delivery_date']>r['promised_date'])
        if r['actual_delivery_date']<split and r['order_date']<split:
            train[r['supplier_id']].append((x,y))
        elif r['order_date']>=split:
            test.append((x,y))
    n=sum(map(len,train.values()))
    if n==0 or not test:return None
    d=len(test[0][0])
    rate=sum(y for group in train.values() for _,y in group)/n
    w=[0.]*d
    w[0]=math.log((rate+.001)/(1.001-rate))
    def prob(w,x):
        return 1/(1+math.exp(-sum(a*b for a,b in zip(w,x))))
    def local(batch,w):
        w=w[:]
        for _ in range(2):
            grad=[0.]*d
            for x,y in batch:
                err=prob(w,x)-y
                for j,v in enumerate(x):
                    if v:grad[j]+=v*err
            for j in range(d):w[j]-=.48*(grad[j]/len(batch)+(.003*w[j] if j else 0))
        return len(batch),w
    scores=[]
    for rnd in range(48):
        reports=[local(batch,w) for batch in train.values()]
        w=[sum(num*model[j] for num,model in reports)/n for j in range(d)]
        if (rnd+1)%4==0:scores.append(round(sum((prob(w,x)-y)**2 for x,y in test)/len(test),6))
    return dict(train=n,test=len(test),excluded=len(delivered)-n-len(test),partitions={i:len(v) for i,v in train.items()},brier=scores[-1],
         base=round(sum((rate-y)**2 for _,y in test)/len(test),6),rate=rate,split=split,rounds=48,history=scores)

def row_stats(rows):
    n=len(rows)
    delays=[max(0,delta(r['actual_delivery_date'],r['promised_date'])) for r in rows]
    on=sum(d==0 for d in delays)
    z=1.96
    if not n:return dict(n=0,on=0,rate=None,ci=[0,100],lateDays=0,delay=0)
    p=on/n
    a=(p+z*z/(2*n))/(1+z*z/n)
    b=z*math.sqrt(p*(1-p)/n+z*z/(4*n*n))/(1+z*z/n)
    return dict(n=n,on=on,rate=p,ci=[max(0,(a-b)*100),min(100,(a+b)*100)],lateDays=sum(delays)/max(1,n-on),delay=sum(delays)/n)

def read_xlsx(b):
    def txt(el):return ''.join(t.text or '' for t in el.iter() if t.tag.endswith('}t'))
    sheets=[]
    with zipfile.ZipFile(io.BytesIO(b)) as z:
        strings=[txt(e) for e in ET.fromstring(z.read('xl/sharedStrings.xml'))] if 'xl/sharedStrings.xml' in z.namelist() else []
        for f in sorted(k for k in z.namelist() if re.fullmatch('xl/worksheets/sheet[0-9]+.xml',k)):
            sheet=[]
            for row in ET.fromstring(z.read(f)).findall('.//{*}row'):
                cells=[]
                for cell in row.findall('{*}c'):
                    val=cell.findtext('{*}v') or txt(cell)
                    cells.append(strings[int(val)] if cell.get('t')=='s' else val)
                sheet.append(cells)
            sheets.append(sheet)
    return sheets

def build(db):
    one=lambda q,*args:db.execute(q,args).fetchone()
    sid=one('select max(id) from snapshots')[0]
    def data(pattern):
        return [(r['path'],json.loads(r['data'])) for r in db.execute('select path,data from all_records where snapshot_id=? and path like ? order by path,row_no',(sid,pattern))]
    def raw(pattern):
        r=one('SELECT content FROM files join objects using(sha256) where snapshot_id=? and path like ? order by path desc limit 1',sid,pattern)
        return r[0] if r else None
    index={r['path']:r['sha256'] for r in db.execute('select path,sha256 from files where snapshot_id=? order by path',(sid,))}
    root=hashlib.sha256(json.dumps(index,sort_keys=True,ensure_ascii=False,separators=(',',':')).encode()).hexdigest()
    changes=[dict(r) for r in db.execute('select snapshot_id,path,action,new_sha256,old_sha256 from changes where snapshot_id>1 order by snapshot_id desc,path')]
    pos=[dict(r) for r in db.execute('select * from latest_purchase_orders order by order_date,po_number,po_line')]
    hist=[r for r in pos if r['status']=='delivered' and r['promised_date'] and r['actual_delivery_date']]
    active=[r for r in pos if r['status']=='open']
    # Preserve the earliest promise observed per PO item. Repeated polls never count as new changes.
    first={}
    for r in db.execute('select po_number,po_line,previous_date,promised_date from purchase_order_history order by snapshot_id'):
        first.setdefault((r[0],r[1]),r[2] or r[3])
    for r in pos:
        r['archive_date']=first.get((r['po_number'],r['po_line']),r['promised_date'])
    source={r['supplier_id']:r for _,r in data('suppliers/%/profile.csv')}
    catalog=defaultdict(list)
    for path,r in data('suppliers/%/components.csv'):
        if r.get('component_id','').startswith('CMP-ECP'):
            catalog[path.split('/')[1].split('_')[0]].append(r)
    shipments=[r for _,r in data('%/open_shipments.csv') if r['status']!='delivered']
    products={r['product_id']:int(r['plan_weekly_units'])/5 for _,r in data('acme/master/products.csv')}
    bom=[r for _,r in data('acme/master/bom.csv')]
    demand=Counter()
    for b in bom:demand[b['child_id']]+=products.get(b['parent_id'],0)*float(b['qty_per'])
    stock=Counter()
    for _,r in data('%/stock_snapshot.csv'):stock[r['material_id']]+=int(r['quantity'])
    memo=raw('%memo_2027%.docx')
    yearly={}
    if memo:
        with zipfile.ZipFile(io.BytesIO(memo)) as z:
            words=' '.join(t.text or '' for t in ET.fromstring(z.read('word/document.xml')).iter() if t.tag.endswith('}t'))
        yearly={m:int(q.replace(',','')) for m,q in re.findall(r'(CMP-ECP-\d+)\)\s*:\s*about\s+([\d,]+) pieces',words)}
    receipts=defaultdict(list)
    for _,gr in data('%/goods_receipts.csv'):
        receipts[(gr['supplier_id'],gr['po_number'],gr['po_line'],gr['material_id'])].append(gr)
    supplier=[]
    for k,item in sorted(source.items()):
        group=[r for r in hist if r['supplier_id']==k]
        group.sort(key=lambda r:r['actual_delivery_date'])
        opened=[r for r in active if r['supplier_id']==k]
        waiting=[r for r in pos if r['supplier_id']==k and r['status']=='awaiting_approval']
        revisions=[dict(po=r['po_number'],line=r['po_line'],mid=r['material_id'],requested=r['requested_date'],old=r['archive_date'],new=r['promised_date'],qty=r['quantity'],days=delta(r['promised_date'],r['archive_date']))
          for r in opened if r['archive_date'] and r['promised_date']>r['archive_date']]
        trail=[dict(po=r['po_number'],line=r['po_line'],date=r['actual_delivery_date'],due=r['promised_date'],mid=r['material_id'],qty=r['quantity'],delay=delta(r['actual_delivery_date'],r['promised_date'])) for r in group]
        matches=[(r,receipts[(k,r['po_number'],r['po_line'],r['material_id'])]) for r in group]
        buyer={'matched':sum(bool(rr) for r,rr in matches),'close':sum(bool(rr) and max(g['gr_date'] for g in rr)==r['actual_delivery_date'] for r,rr in matches),
               'partial':sum(len(rr)>1 for r,rr in matches),'diff':sum(bool(rr) and sum(int(g['qty_received']) for g in rr)!=r['quantity'] for r,rr in matches),
               'notice':int(statistics.median(delta(r['requested_date'],r['order_date']) for r in group)) if group else None,
               'same':sum(r['promised_date']==r['requested_date'] for r in group)}
        parts=[]
        for c in catalog[k]:
            mid=c['component_id']
            cut=[r for r in group if r['material_id']==mid]
            quotes=[r for r in opened if r['material_id']==mid] or cut
            last=max(quotes,key=lambda r:r['order_date']) if quotes else {}
            parts.append(dict(mid=mid,name=c['description'].split(' (')[0],rateDays=int(c['lead_time_days']),share=float(c['share']),annual=yearly.get(mid),price=last.get('unit_price'),currency=c['currency'],basis=last.get('incoterm'),po=last.get('po_number'),line=last.get('po_line'),qty=sum(r['quantity'] for r in opened if r['material_id']==mid and r['promised_date'].startswith('2027')),samples=row_stats(cut),daily=int(demand[mid]),stock=stock[mid]))
        ships=[r for r in shipments if r['supplier_id']==k]
        # Match complete posted receipts. A mismatch stays open for human review.
        trial=[]
        for r in pos:
            if r['supplier_id']!=k or r['status'] not in ('open','delivered'):continue
            entries=receipts[(k,r['po_number'],r['po_line'],r['material_id'])]
            received=max((g['gr_date'] for g in entries),default=None)
            complete=bool(received and received==r['actual_delivery_date'] and sum(int(g['qty_received']) for g in entries)==r['quantity'] and r['status']=='delivered')
            trial.append(dict(mid=r['material_id'],po=r['po_number'],line=r['po_line'],ordered=r['order_date'],original=r['archive_date'],received=received,complete=complete))
        supplier.append(dict(id=k,person=item.get('contact_name') or item['name'],language=item.get('preferred_language'),buyer=buyer,trialLines=trial,name=item['name'],city=item['city'],country=item['country'],lat=float(item['lat']),lon=float(item['lon']),category=item['category'],qualification=item['qualification_status'],status=item['status'],since=item['supplier_since'],terms=item['payment_terms'],basis=item['incoterm'],notes=item['notes'],stats=row_stats(group),trail=trail,parts=parts,openCount=len(opened),pending=len(waiting),revisions=revisions,shipments=len(ships),ports=dict(Counter(r['origin'] for r in ships)),open=[dict(price=r['unit_price'],basis=r['incoterm'],ordered=r['order_date'],currency=r['currency'],po=r['po_number'],line=r['po_line'],mid=r['material_id'],requested=r['requested_date'],date=r['promised_date'],qty=r['quantity']) for r in opened]))
    all_sheets=read_xlsx(raw('%capacity_offer_control_boards.xlsx')) if raw('%capacity_offer_control_boards.xlsx') else []
    boise=[dict(month=r[0],gross=int(float(r[1]))*1000,free=int(float(r[3]))*1000) for sheet in all_sheets for r in sheet if len(r)>=4 and r[0].startswith('2027-') and r[1].isdigit()]
    schedules=defaultdict(list)
    for path,r in data('suppliers/%/order_confirmations/revised_schedule%.csv'):
        schedules[path.split('/')[1].split('_')[0]].append(r)
    rules=json.loads((ROOT/'terms.json').read_text())
    cases=work(supplier,pos,receipts,shipments,schedules,index,rules)
    revisions={r['component_id']:r['drawing_rev'] for _,r in data('acme/master/components.csv')}
    observed=one('select observed_at from snapshots where id=?',sid)[0][:10]
    attach_documents(supplier,receipts,index,revisions,observed)
    contacts=[{k:r[k] for k in ('name','role','department')} for _,r in data('acme/context/contacts.csv') if r['name']]
    return dict(id=sid,root=root,index=index,changes=changes,cases=cases,contacts=contacts,archiveConnected=True,
        products=[dict(id=k,weekly=round(v*5),parts=[b['child_id'] for b in bom if b['parent_id']==k]) for k,v in products.items()],history=[dict(r) for r in db.execute('select * from snapshots order by id desc')],check=dict(one('select checked_at,status,source from checks order by id desc limit 1')),
        lastLive=(one("select max(checked_at) from checks where source='portal' and status in ('saved','unchanged')")[0]),boise=boise,
        stats=dict(rows=len(pos),delivered=len(hist),on=row_stats(hist)['on'],open=len(active),pending=sum(r['status']=='awaiting_approval' for r in pos),cancelled=sum(r['status']=='cancelled' for r in pos),shipments=len(shipments),files=len(index),parts=len(set(p['mid'] for s in supplier for p in s['parts'])),countries=len(set(s['country'] for s in supplier)),pumps=int(sum(products.values())),legacy=len(data('acme/erp/%legacy%'))),
        suppliers=supplier,model=fedavg(hist,sorted(source)),news=[r for _,r in data('acme/news/%json')])
if __name__=='__main__':
    db=open_db()
    s=build(db)
    (ROOT/'public/state.json').write_text(json.dumps(s,ensure_ascii=False,separators=(',',':')))
    print(s['stats'],s['model'],s['boise'],[p['annual'] for s1 in s['suppliers'] for p in s1['parts'] if p['annual']])
