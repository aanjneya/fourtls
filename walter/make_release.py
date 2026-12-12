from pathlib import Path
import re,json,zipfile,sys
from agents.briefs import previews
root=Path(__file__).resolve().parent
dist=root/'dist'
outdir=Path(sys.argv[1]).resolve() if len(sys.argv)>1 else root.parent
outdir.mkdir(exist_ok=True,parents=True)
HTML=(dist/'index.html').read_text()
script=re.search(r'<script type="module" crossorigin src="([^"]+)"></script>',HTML)
css=re.search(r'<link rel="stylesheet" crossorigin href="([^"]+)">',HTML)
state=(root/'src/current.json').read_text().replace('<',r'\u003c')
js=(dist/script[1]).read_text().replace('</script',r'<\/script')
styles=(dist/css[1]).read_text()
briefs=json.dumps(previews(json.loads(state)),ensure_ascii=False).replace('<',r'\u003c')
body='<script>window.__BRIEFS__='+briefs+';window.__WALTER__='+state+'</script><script type="module">'+js+'</script>'
out=HTML.replace(script[0],'').replace(css[0],'<style>'+styles+'</style>').replace('</body>',body+'</body>')
assert 'team_' not in out and 'Bearer team' not in out
dest=outdir/'Walter.html'
dest.write_text(out)
dest.chmod(0o600)
print('Standalone file',dest.stat().st_size)
with zipfile.ZipFile(outdir/'Walter-source.zip','w',zipfile.ZIP_DEFLATED) as z:
    for f in ('frontend/src/pump.ts','scripts/walter-os.sh'):
        if (root.parent/f).is_file():z.write(root.parent/f,f)
    for f in ('schema.sql','sync.py','test_sync.py'):z.write(root/'history'/f,'walter/history/'+f)
    for folder in ('src','public','tests','agents'):
        for file in (root/folder).rglob('*'):
            if file.is_file() and file.name!='state.json' and not file.name.startswith('.') and '__pycache__' not in file.parts: z.write(file,'walter/'+str(file.relative_to(root)))
    for f in ('index.html','package.json','package-lock.json','workflow.py','documents.py','AGENT_GUIDE.md','BUSINESS.md','requirements-agents.txt','terms.json','README.md','RESEARCH.md','vite.config.js','engine.py','server.py','make_release.py','.gitignore'):
        if (root/f).is_file():z.write(root/f,'walter/'+f)
(outdir/'Walter-source.zip').chmod(0o600)
