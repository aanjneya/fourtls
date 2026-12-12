"""Walter local application service. Read-only archive and separate writable event journal."""
from pathlib import Path
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
import sqlite3,os,datetime
import json,mimetypes,sys,contextlib,re,threading,hashlib
from urllib.parse import urlsplit, parse_qs
from agents.service import evaluate,encode,economics
from engine import build,open_db,ROOT,DB

cached={}
guard=threading.Lock()
def read_state():
    if not DB.exists() or os.environ.get('MOCK_MODE','').lower()=='true':
        snapshot='src/recording.json' if os.environ.get('MOCK_MODE','').lower()=='true' else 'src/current.json'
        state=json.loads((ROOT/snapshot).read_text())
        state['archiveConnected']=False
        return json.dumps(state,ensure_ascii=False,separators=(',',':')).encode()
    with guard,contextlib.closing(open_db()) as db:
        seq=db.execute('SELECT max(id) FROM checks').fetchone()[0]
        if cached.get('seq')!=seq:
            cached.update(seq=seq,body=json.dumps(build(db),separators=(',',':'),ensure_ascii=False).encode())
        return cached['body']

# Local pilot only. Persist a serialized, verifiable handoff between the two views.
JOURNAL=ROOT/'workspace.sqlite3'
ACTIONS={'request':'Buyer','reply':'Supplier','resolve':'Buyer','reopen':'Buyer'}
TRANSITIONS={None:{'request'},'request':{'reply'},'reply':{'request','resolve'},'resolve':{'reopen'},'reopen':{'request'}}
def check_action(db,p):
    state=json.loads(read_state())
    if p.get('snapshot')!=state['id'] or p.get('manifest')!=state['root']: raise ValueError('Refresh the snapshot')
    if not any(s['id']==p.get('supplier') for s in state['suppliers']): raise ValueError('Unknown partner')
    if not isinstance(p.get('text'),str) or not 1<=len(p['text'].strip())<=3600: raise ValueError('Missing text')
    topic=p.get('topic')
    if not isinstance(topic,str):raise ValueError('Missing topic')
    if 'replyTo' in p:
        if p['actor']!='Supplier' or p['type']!='route' or topic!='route' or not isinstance(p['replyTo'],str):
            raise ValueError('Invalid reply')
        if not db.execute("select 1 from events where json_extract(payload,'$.supplier')=? and json_extract(payload,'$.mid')=? and json_extract(payload,'$.checkRef')=?",(p['supplier'],p.get('mid'),p['replyTo'])).fetchone():
            raise ValueError('Transport request missing')
    if 'checkRef' in p:
        ref=p['checkRef']
        if (p['actor']!='Buyer' or p['type']!='route' or topic!='route' or not isinstance(ref,str)
            or not any('check-'+l['reference']==ref and p.get('mid') in l['material_ids'].split('|')
                       for s in state['suppliers'] if s['id']==p['supplier'] for l in s['transit'])):
            raise ValueError('Invalid transport check')
        if db.execute("select 1 from events where json_extract(payload,'$.supplier')=? and json_extract(payload,'$.checkRef')=?",(p['supplier'],ref)).fetchone():
            raise ValueError('Transport request exists')
    if p['actor']=='Walter' or p['type']=='handoff' or topic.startswith('brief-'):
        # A handoff is an internal review. It can never count as a buyer's request.
        case=next((c for c in state['cases'] if c['id']==p.get('caseId')),None)
        if not case or p['actor']!='Walter' or p['type']!='handoff':
            raise ValueError('A Walter handoff needs a review case')
        mid=case['lines'][0]['mid']
        if case['supplier']!=p['supplier'] or p.get('mid')!=mid or topic!='brief-'+mid:
            raise ValueError('Handoff does not match the case')
        return
    if p['type'] not in ACTIONS and not topic.startswith('case-'):return
    if not any(c['id']==topic and c['supplier']==p['supplier'] for c in state['cases']):raise ValueError('Unknown case')
    previous=db.execute("select json_extract(payload,'$.type') from events where json_extract(payload,'$.topic')=? order by seq desc limit 1",(topic,)).fetchone()
    if ACTIONS.get(p['type'])!=p['actor'] or p['type'] not in TRANSITIONS.get(previous[0] if previous else None,set()):raise ValueError('Invalid transition')
    if p['type']=='resolve' and (not p.get('reference','').strip() or p.get('cause') not in ('Supplier','Buyer','Carrier','Unclear')):raise ValueError('Specify evidence and cause')
def ledger(item=None):
    os.umask(0o077)
    with contextlib.closing(sqlite3.connect(JOURNAL,timeout=4)) as db,db:
        db.execute('CREATE TABLE IF NOT EXISTS events(seq INTEGER PRIMARY KEY, payload TEXT NOT NULL, parent TEXT NOT NULL, hash TEXT NOT NULL UNIQUE)')
        if item is not None:
            db.execute('BEGIN IMMEDIATE')
            prev=db.execute('select hash from events order by seq desc limit 1').fetchone()
            parent=prev[0] if prev else '0'*64
            if (not isinstance(item,dict) or item.get('parent')!=parent or not isinstance(item.get('payload'),dict)):
                raise ValueError('Stale parent')
            payload=item['payload']
            if payload.get('actor') not in ('Buyer','Supplier','Walter') or payload.get('type') not in ('handoff','offer','change','response','dispute','route','trial','request','reply','resolve','reopen','strategy'):
                raise ValueError('Invalid event')
            check_action(db,payload)
            blob=json.dumps({'parent':parent,'payload':payload},ensure_ascii=False,separators=(',',':'),allow_nan=False)
            if hashlib.sha256(blob.encode()).hexdigest()!=item.get('hash'): raise ValueError('Invalid hash')
            db.execute('INSERT INTO events(payload,parent,hash) values(?,?,?)',(json.dumps(payload,separators=(',',':'),ensure_ascii=False),parent,item['hash']))
        return json.dumps([dict(payload=json.loads(b),parent=p,hash=h) for b,p,h in db.execute('SELECT payload,parent,hash FROM events ORDER BY seq')],separators=(',',':'),ensure_ascii=False).encode()

class Handler(BaseHTTPRequestHandler):
    def send(self,b,mime,attachment=None):
        self.send_response(200)
        self.send_header('Content-Type',mime)
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Cache-Control','private, no-store')
        self.send_header('Content-Length',str(len(b)))
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('Cross-Origin-Resource-Policy','same-origin')
        self.send_header('X-Frame-Options','DENY')
        if attachment:self.send_header('Content-Disposition','attachment; filename="'+attachment+'"')
        self.end_headers()
        if self.command!='HEAD':self.wfile.write(b)
    def do_HEAD(self): self.do_GET()
    def do_POST(self):
        if self.path not in ('/api/events','/api/agents','/api/business'):return self.send_error(404)
        if self.headers.get('Host','').split(':')[0] not in ('127.0.0.1','localhost') or self.headers.get('Origin')!='http://'+self.headers['Host']:return self.send_error(403)
        if self.headers.get_content_type()!='application/json':return self.send_error(415)
        try:
            n=int(self.headers.get('Content-Length',0))
            if n>48000 or n<=0:return self.send_error(413)
            data=json.loads(self.rfile.read(n))
            if self.path=='/api/business':return self.send(encode(economics(data)),'application/json')
            if self.path=='/api/agents':return self.send(evaluate(data,read_state,ledger),'application/json')
            return self.send(ledger(data),'application/json')
        except BlockingIOError:
            return self.send_error(429,'Agent review in progress')
        except (ValueError,TypeError):
            return self.send_error(409,'Record changed. Refresh.')
    def do_GET(self):
        path=urlsplit(self.path).path
        if self.headers.get('Host','').split(':')[0] not in ('127.0.0.1','localhost'):return self.send_error(403)
        if path=='/api/agents':
            try:
                mid=parse_qs(urlsplit(self.path).query).get('part',[''])[0]
                return self.send(evaluate({'part':mid},read_state,ledger,preview=True),'application/json')
            except (TypeError,ValueError):return self.send_error(400,'Unknown part')
        if path=='/api/version':
            return self.send(str((ROOT/'dist/index.html').stat().st_mtime_ns).encode(),'text/plain')
        if path=='/api/events':return self.send(ledger(),'application/json')
        if path in ('/state.json','/api/state'):
            try:return self.send(read_state(),'application/json; charset=utf-8')
            except Exception:
                return self.send_error(503,'History unavailable')
        if re.fullmatch('/source/[a-f0-9]{64}',path):
            if not DB.exists():return self.send_error(404)
            with contextlib.closing(open_db()) as db:
                row=db.execute('select path,content from files join objects using(sha256) where sha256=? limit 1',(path[8:],)).fetchone()
                if not row or hashlib.sha256(row[1]).hexdigest()!=path[8:]:return self.send_error(404)
                file=re.sub('[^0-9A-Za-z._-]','_',Path(row[0]).name)
                return self.send(row[1],'application/octet-stream',file)
        if path=='/':path='/index.html'
        if path!='/index.html' and not re.fullmatch(r'/assets/[a-zA-Z0-9_\-.]+',path):return self.send_error(404)
        file=ROOT/'dist'/path[1:]
        if not file.is_file():return self.send_error(404)
        return self.send(file.read_bytes(),mimetypes.guess_type(file.name)[0] or 'application/octet-stream')
    def log_message(self,*a):pass

if __name__=='__main__':
    port=int(sys.argv[1]) if len(sys.argv)>1 else 5194
    srv=ThreadingHTTPServer(('127.0.0.1',port),Handler)
    print(f'Walter is running at http://127.0.0.1:{port}/',flush=True)
    srv.serve_forever()
