"""Start a temporary, private test journal. Use the same read-only archive."""
import sys,tempfile
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import server
with tempfile.TemporaryDirectory() as d:
    server.JOURNAL=Path(d)/'testing.sqlite3'
    httpd=server.ThreadingHTTPServer(('127.0.0.1',5196),server.Handler)
    print('Walter QA ready',flush=True)
    httpd.serve_forever()
