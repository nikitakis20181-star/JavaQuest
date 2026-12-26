"""Собирает dist/JavaQuest.html и dist/JavaQuest-iPhone.zip из web/.
Нужен Pillow: pip install pillow. Запуск: python tools/build.py"""
import pathlib, re, shutil, zipfile, hashlib
from PIL import Image
root = pathlib.Path(__file__).resolve().parent.parent
site, out = root / 'web', root / 'dist'
out.mkdir(exist_ok=True)
html = (site / 'index.html').read_text(encoding='utf-8')
html = re.sub(r'<link rel="stylesheet" href="https://fonts[^>]*>\n', '', html)
html = html.replace('width=device-width,initial-scale=1', 'width=device-width,initial-scale=1,viewport-fit=cover')
scripts = re.findall(r'<script src="([^"]+)"></script>', html)

# 1. Один файл
js = lambda t: '<script>' + t.replace('</script', '<\\/script').replace('<!--', '<\\!--') + '</script>'
one = html.replace('<link rel="stylesheet" href="style.css">', '<style>' + (site / 'style.css').read_text(encoding='utf-8') + '</style>')
for name in scripts:
    body = js((site / name).read_text(encoding='utf-8'))
    if name == 'sqlapp.js':
        body = js((site / 'sql-asm.js').read_text(encoding='utf-8')) + '\n' + body
    one = one.replace('<script src="%s"></script>' % name, body, 1)
one = one.replace('</body>', js((site / 'offline.js').read_text(encoding='utf-8')) + '\n</body>')
(out / 'JavaQuest.html').write_text(one, encoding='utf-8')

# 2. PWA
pwa = out / 'pwa'
pwa.mkdir(exist_ok=True)
files = ['style.css', 'sql-asm.js'] + scripts
for f in files:
    (pwa / f).parent.mkdir(parents=True, exist_ok=True)
    shutil.copy(site / f, pwa / f)
icon = Image.open(root / 'store' / 'icon-512.png').convert('RGB')
for n in (180, 192, 512):
    icon.resize((n, n), Image.LANCZOS).save(pwa / f'icon-{n}.png')
(pwa / 'manifest.webmanifest').write_text('{"name":"JavaQuest","short_name":"JavaQuest","start_url":"./","scope":"./","display":"standalone","background_color":"#eef1f8","theme_color":"#ffffff","icons":[{"src":"icon-192.png","sizes":"192x192","type":"image/png"},{"src":"icon-512.png","sizes":"512x512","type":"image/png"}]}\n', encoding='utf-8')
head = ('<link rel="manifest" href="manifest.webmanifest">\n<link rel="apple-touch-icon" href="icon-180.png">\n'
        '<meta name="apple-mobile-web-app-capable" content="yes">\n<meta name="apple-mobile-web-app-title" content="JavaQuest">\n')
page = html.replace('</head>', head + '</head>').replace('</body>', "<script>if('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js');</script>\n</body>")
(pwa / 'index.html').write_text(page, encoding='utf-8')
cache = ['./', 'index.html', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'] + files
ver = hashlib.sha256(b''.join((pwa / f).read_bytes() for f in cache[1:])).hexdigest()[:10]
(pwa / 'sw.js').write_text("""const V='jq-%s',F=%r;
self.addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(F)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method==='GET')e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request)));});
""" % (ver, cache), encoding='utf-8')
with zipfile.ZipFile(out / 'JavaQuest-iPhone.zip', 'w', zipfile.ZIP_DEFLATED) as z:
    for f in cache[1:] + ['sw.js']:
        z.write(pwa / f, f)
print('ok', ver)
