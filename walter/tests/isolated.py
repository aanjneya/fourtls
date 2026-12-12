"""Start a temporary, private test journal. Use the same read-only archive."""
import sys,tempfile
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import server
if 'test-agents' in sys.argv:
    import agents.service as review
    from evaluate_agents import WEATHER_FIXTURE
    server.read_state=lambda:(server.ROOT/'src/current.json').read_bytes()
    review.feeds=lambda **kwargs:WEATHER_FIXTURE
with tempfile.TemporaryDirectory() as d:
    server.JOURNAL=Path(d)/'testing.sqlite3'
    httpd=server.ThreadingHTTPServer(('127.0.0.1',5196),server.Handler)
    print('Walter QA ready',flush=True)
    httpd.serve_forever()
