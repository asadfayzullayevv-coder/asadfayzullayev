"""Package the Vite build as a single file without remote runtime dependencies."""
from pathlib import Path
import re,base64,mimetypes
root=Path('dist')
h=(root/'index.html').read_text()
css=next(root.glob('assets/index*.css')).read_text()
js=next(root.glob('assets/index*.js')).read_text()
def data(f):
 mime=mimetypes.guess_type(f.name)[0] or 'application/octet-stream'
 return 'data:'+mime+';base64,'+base64.b64encode(f.read_bytes()).decode()
for f in root.glob('assets/*.woff2'):css=css.replace('./'+f.name,data(f))
for f in [root/'mark.svg',root/'mesh/458.bin',root/'city.bin',*sorted(root.glob('fleet/*.bin'))]:
 rel='./'+str(f.relative_to(root))
 assert rel in h or rel in js,rel
 d=data(f);h=h.replace(rel,d);js=js.replace(rel,d)
h=re.sub(r'<script type="module".*?</script>','',h)
h=re.sub(r'<link rel="stylesheet".*?>',lambda _:'<style>'+css+'</style>',h)
h=h.replace('</body>','<script type="module">'+js.replace('</script',r'<\/script')+'</script></body>')
Path('../Ferrari-458.html').write_text(h)
