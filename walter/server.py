"""Walter local application service. Read-only archive and separate writable event journal."""
from pathlib import Path
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
import sqlite3,os,datetime
import json,mimetypes,sys,contextlib,re,threading,hashlib
from urllib.parse import urlsplit
from http.client import HTTPConnection, HTTPException
from engine import build,open_db,ROOT,DB

cached={}
guard=threading.Lock()
def read_state():
    if not DB.exists() or os.environ.get('MOCK_MODE','').lower()=='true':
        snapshot='src/recording.json' if os.environ.get('MOCK_MODE','').lower()=='true' else 'src/current.json'
        state=json.loads((ROOT/snapshot).read_text(encoding='utf-8'))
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

PRODUCT_READS = re.compile(
    r'/api/(?:assignments|agents/active|trace|orders(?:/status|/[A-Z0-9-]+)?|atlas(?:/sources/[0-9]+)?|changes|contracts/audits|outbox|inbox|'
    r'profiles/(?:suppliers(?:/[A-Z0-9-]+)?|materials/[A-Z0-9-]+/activity)|risk|'
    r'contracts/amendments|negotiation/comparable-rfq/[A-Z0-9-]+|'
    r'sourcing/(?:capacity|opportunities|supplier-updates|(?:advisor|scout)/[A-Z0-9-]+))'
)
PRODUCT_WRITES = re.compile(
    r'/api/(?:assignments/[0-9]+/prepare|orders(?:/poll|/benchmark-nudge|/[A-Z0-9-]+/(?:proceed|push|approve|cancel|read))?|'
    r'chaser/(?:outreach|drafts/[0-9]+/review)|negotiation/comparable-rfq/[A-Z0-9-]+|atlas/demo/reset-ecp48)'
)


class Handler(BaseHTTPRequestHandler):
    def send(self,b,mime,attachment=None,*,status=200,disposition=None):
        self.send_response(status)
        self.send_header('Content-Type',mime)
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Cache-Control','private, no-store')
        self.send_header('Content-Length',str(len(b)))
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('Cross-Origin-Resource-Policy','same-origin')
        self.send_header('X-Frame-Options','DENY')
        if disposition:self.send_header('Content-Disposition',disposition)
        elif attachment:self.send_header('Content-Disposition','attachment; filename="'+attachment+'"')
        self.end_headers()
        if self.command!='HEAD':self.wfile.write(b)
    def do_HEAD(self): self.do_GET()

    def product_api(self, body=None, content_type='application/json'):
        conn = HTTPConnection('127.0.0.1', int(os.environ.get('WALTER_PRODUCT_API_PORT', '8017')), timeout=90)
        try:
            headers = {'Content-Type': content_type} if body is not None else {}
            conn.request(self.command, self.path, body, headers)
            upstream = conn.getresponse()
            payload = upstream.read()
        except (OSError, HTTPException):
            return self.send(b'{"detail":"The Product API is unavailable. Retry after it starts."}',
                             'application/json', status=503)
        finally:
            conn.close()
        return self.send(payload, upstream.headers.get('Content-Type', 'application/octet-stream'),
                         status=upstream.status, disposition=upstream.headers.get('Content-Disposition'))

    def do_POST(self):
        path = urlsplit(self.path).path
        product = PRODUCT_WRITES.fullmatch(path)
        importing = path == '/api/atlas/import'
        if not product and not importing and self.path!='/api/events':return self.send_error(404)
        if self.headers.get('Host','').split(':')[0] not in ('127.0.0.1','localhost') or self.headers.get('Origin')!='http://'+self.headers['Host']:return self.send_error(403)
        if importing:
            if self.headers.get_content_type() != 'multipart/form-data':
                return self.send_error(415)
            try:
                size = int(self.headers.get('Content-Length', 0))
            except ValueError:
                return self.send_error(400)
            if not 0 < size <= 81 * 1024 * 1024:
                return self.send_error(413)
            return self.product_api(self.rfile.read(size), self.headers['Content-Type'])
        if self.headers.get_content_type()!='application/json':return self.send_error(415)
        try:
            n=int(self.headers.get('Content-Length',0))
            if n>48000 or n<=0:return self.send_error(413)
            data=json.loads(self.rfile.read(n))
            if product:
                if not isinstance(data, dict): return self.send_error(400)
                if path == '/api/chaser/outreach':
                    data['draft_only'] = True
                return self.product_api(json.dumps(data).encode('utf-8'))
            return self.send(ledger(data),'application/json')
        except (ValueError,TypeError):
            return self.send_error(409,'Record changed. Refresh.')
    def do_GET(self):
        path=urlsplit(self.path).path
        if self.headers.get('Host','').split(':')[0] not in ('127.0.0.1','localhost'):return self.send_error(403)
        if path=='/api/version':
            return self.send(str((ROOT/'dist/index.html').stat().st_mtime_ns).encode(),'text/plain')
        if path=='/api/events':return self.send(ledger(),'application/json')
        if path in ('/state.json','/api/state'):
            try:return self.send(read_state(),'application/json; charset=utf-8')
            except Exception:
                return self.send_error(503,'History unavailable')
        if PRODUCT_READS.fullmatch(path):
            return self.product_api()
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
    port=int(sys.argv[1]) if len(sys.argv)>1 else 5177
    srv=ThreadingHTTPServer(('127.0.0.1',port),Handler)
    print(f'Walter is running at http://127.0.0.1:{port}/',flush=True)
    srv.serve_forever()
