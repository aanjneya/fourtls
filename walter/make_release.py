from pathlib import Path
import re,json,zipfile
root=Path(__file__).resolve().parent
dist=root/'dist'
HTML=(dist/'index.html').read_text()
script=re.search(r'<script type="module" crossorigin src="([^"]+)"></script>',HTML)
css=re.search(r'<link rel="stylesheet" crossorigin href="([^"]+)">',HTML)
state=(dist/'state.json').read_text().replace('<',r'\u003c')
js=(dist/script[1]).read_text().replace('</script',r'<\/script')
styles=(dist/css[1]).read_text()
body='<script>window.__WALTER__='+state+'</script><script type="module">'+js+'</script>'
out=HTML.replace(script[0],'').replace(css[0],'<style>'+styles+'</style>').replace('</body>',body+'</body>')
assert 'team_' not in out and 'Bearer team' not in out
dest=root.parent/'Walter.html'
dest.write_text(out)
dest.chmod(0o600)
print('Standalone file',dest.stat().st_size)
with zipfile.ZipFile(root.parent/'Walter-source.zip','w',zipfile.ZIP_DEFLATED) as z:
    for folder in ('src','public','tests'):
        for file in (root/folder).rglob('*'):
            if file.is_file() and not file.name.startswith('.'): z.write(file,'walter/'+str(file.relative_to(root)))
    for f in ('index.html','package.json','README.md','RESEARCH.md','vite.config.js','engine.py','server.py','make_release.py','.gitignore'):
        if (root/f).is_file():z.write(root/f,'walter/'+f)
(root.parent/'Walter-source.zip').chmod(0o600)
