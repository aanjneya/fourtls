"""Generate purchase, delivery, receipt and agreement work from one immutable snapshot."""
import hashlib, json, statistics
from collections import defaultdict
from datetime import date
from decimal import Decimal

# Reviewed fields from the cited pilot documents. Changes to a document invalidate the extraction.
def case_key(kind,supplier,lines):
    wire=json.dumps([kind,supplier,lines],sort_keys=True,separators=(',',':'))
    return 'case-'+hashlib.sha256(wire.encode()).hexdigest()[:20]

def match_schedule(rows,schedules):
    for line in rows:
        possible=[s for s in schedules if s.get('customer_po')==line['po'] and s.get('part_no')==line['mid']
             and s.get('confirmed_new')==line['new'] and s.get('qty')==str(line['qty'])]
        line['vendor']=possible[0]['item'] if len(possible)==1 else None
        line['cause']=possible[0]['remark'].split('/')[-1].strip() if len(possible)==1 else None

def work(suppliers,orders,receipts,shipments,schedules,index,rules):
    cases=[]
    def add(kind,s,lines,title,owner,source,message,draft):
        if not lines:return
        cases.append(dict(id=case_key(kind,s['id'],lines),supplier=s['id'],kind=kind,title=title,owner=owner,source=source,
                          lines=lines,message=message,draft=draft))
    for s in suppliers:
        sid=s['id']
        sel=[r for r in orders if r['supplier_id']==sid]
        groups=defaultdict(list)
        match_schedule(s['revisions'],schedules[sid])
        for r in s['revisions']:groups[r['mid']].append(r)
        for mid,lines in groups.items():
            for i in range(0,len(lines),2):
                block=lines[i:i+2]
                refs='\n'.join(f"PO {r['po']} · "+("your item "+r['vendor']+" · " if r['vendor'] else '')+f"Acme line {r['line']} · {r['mid']} · {r['qty']:,} units · revised to {r['new']}" for r in block)
                causes={r['cause'] for r in block if r['cause']}
                note='Supplier reason recorded as '+', '.join(sorted(causes))+'.' if causes else 'No unique written explanation matched.'
                add('schedule',s,block,'Recover delayed supply','Raj Patel','revised_schedule' if causes else 'purchase_orders_2025',
                    f"{sum(x['qty'] for x in block):,} units moved up to {max(x['days'] for x in block)} days. {note} Verify the earliest feasible delivery.",
                    f"Hi {s['person']}, could your planning team check priority for the following?\n{refs}\nPlease confirm quantity, earliest achievable dispatch and arrival, and impact on other orders in writing. If the dates cannot move, let us know. No change is authorized.")
        matched=ontime=0
        lead=[]
        for r in sel:
            line=dict(po=r['po_number'],line=r['po_line'],mid=r['material_id'],qty=r['quantity'])
            ref=f"PO {line['po']} · Acme item {line['line']} · {line['mid']}"
            if r['status']=='awaiting_approval':
                conditional=s['qualification']!='qualified'
                add('approval',s,[line],'Verify quality release' if conditional else 'Confirm order readiness','Clara Weiss' if conditional else 'Dr. Maren Vogt','approval_policy_PP-07',
                    'Awaiting approval. A PPAP submission alone cannot clear release.' if conditional else 'Acme has yet to approve this line. Confirm scope before routing for approval.',
                    f"Hi {s['person']}, please provide the supporting revision, lead time and written capacity for {ref}. This inquiry does not release an order.")
            if r['status']!='delivered':continue
            lead.append((date.fromisoformat(r['actual_delivery_date'])-date.fromisoformat(r['order_date'])).days)
            gr=receipts[(sid,line['po'],line['line'],line['mid'])]
            if not gr:continue
            matched+=1
            q=sum(int(g['qty_received']) for g in gr)
            if q>=line['qty'] and max(g['gr_date'] for g in gr)<=r['archive_date']:ontime+=1
            if q==line['qty']:continue
            line.update(received=q,postings=len(gr),receipt=', '.join(g['gr_number'] for g in gr),date=max(g['gr_date'] for g in gr))
            reasons=sorted({g['remark'] for g in gr if g['remark']})
            why='Receiving recorded '+', '.join(reasons)+'. ' if reasons else ''
            hypothesis='Check the remaining balance and split postings.' if q<line['qty'] else 'Check for an accepted overdelivery or duplicate posting.'
            add('receipt',s,[line],'Reconcile a short receipt' if q<line['qty'] else 'Reconcile excess units','Raj Patel','goods_receipts',
                f"{len(gr)} receipt(s) total {q:,} against {line['qty']:,} ordered. {why}{hypothesis} Responsibility is open.",
                f"Hi {s['person']}, can you reconcile {ref}? We recorded {q:,} of {line['qty']:,} ordered. Please provide dispatched quantities by delivery note and any remaining balance.")
        s['reliability']=dict(n=matched,on=ontime,rate=ontime/matched if matched>=5 else None,cycle=statistics.median(lead) if lead else None)
        s['transit']=[{k:r[k] for k in ('reference','status','po_numbers','material_ids','etd','eta','origin','destination','mode')} for r in shipments if r['supplier_id']==sid]
        bymat={p['mid']:p for p in s['parts']}
        for line in s['open']:
            p=bymat.get(line['mid'])
            if not p:continue
            options=[r for r in rules if r['supplier']==sid and line['mid'] in r['prices'] and r['path'] in index and r['digest']==index[r['path']]]
            for rule in options:
                when=line['date'] if rule['notice'] else line['ordered']
                if not when or not rule['start']<=when<=rule['end']:continue
                comparison=rule['prices'][line['mid']]
                same=rule['currency']==line['currency']
                diff=float(Decimal(str(comparison))-Decimal(str(line['price']))) if same else None
                if diff==0 and rule.get('basis')==line['basis']:continue
                detail={**line,'benchmark':comparison,'referenceCurrency':rule['currency'],'delta':diff,'referenceTerms':rule.get('basis'),'notice':rule['notice'],'document':rule['path'],'effective':rule['start'],'expires':rule['end']}
                reason='No automatic FX conversion. Finance must confirm rate, date and rounding.' if not same else ('The supplier requested a change. Retain the open PO until an applicable amendment or approval is established.' if rule['notice'] else 'Check the applicable amendment and freight terms before relying on the agreement baseline.')
                add('contract',s,[detail],'Check a proposed increase' if rule['notice'] else 'Reconcile price and terms','Felix Brunner',rule['path'],reason,
                    f"Hi {s['person']}, please confirm the governing price, freight basis and applicable effective date for PO {line['po']} (Acme line {line['line']}, {line['mid']}). Could you supply the relevant amendment and cost breakdown? Existing commitments remain unchanged.")
    order={'schedule':0,'contract':1,'approval':2,'receipt':3}
    return sorted(cases,key=lambda c:(order[c['kind']],c['lines'][0]['mid']!='CMP-ECP-003',c['lines'][0]['po']))
