#!/usr/bin/env python3
# SPDX-License-Identifier: MPL-2.0
"""Package the pinned upstream distribution; validate CDN assets against upstream SRI."""
import base64, hashlib, html, json, pathlib, re, shutil, sys, time, urllib.request
from urllib.parse import urlparse

def download(url, timeout=60):
    # Retry only temporary network/CDN failures; never bypass integrity checks.
    for attempt in range(5):
        try:
            with urllib.request.urlopen(url, timeout=timeout) as response:
                return response.read()
        except urllib.error.HTTPError as error:
            if error.code not in (408, 429, 500, 502, 503, 504) or attempt == 4:
                raise
        except (urllib.error.URLError, TimeoutError):
            if attempt == 4:
                raise
        delay = 2 ** (attempt + 1)
        print(f'Temporary download failure: {url}; retry in {delay}s', flush=True)
        time.sleep(delay)

root = pathlib.Path(__file__).resolve().parents[1]
src = pathlib.Path(sys.argv[1]).resolve()
out = root / 'app/src/main/assets'
if out.exists(): shutil.rmtree(out)
out.mkdir(parents=True)
for name in ['evolve','lib','font','strings','wiki','LICENSE','index.html','wiki.html','save.html','package.json','evolved.ico','evolved-light.ico']:
    p = src / name
    if p.is_dir(): shutil.copytree(p,out/name)
    else: shutil.copy2(p,out/name)
vendor = out / 'vendor'
vendor.mkdir()
# Pinned, checked-in Game-icons.net originals. Preserve artwork, discard only
# the default black background and recolor the foreground to the current theme.
icon_root = root/'mobile/icons'
icon_map = {
    'amount': ('delapouite/wooden-crate.svg', 0),
    'capacity': ('delapouite/stack.svg', 0),
    'rate': ('delapouite/chart.svg', 0),
    'time': ('lorc/hourglass.svg', 0),
    'gain': ('delapouite/upgrade.svg', 0),
    'loss': ('delapouite/upgrade.svg', 180),
    'modifier': ('lorc/clockwork.svg', 0),
    'crafting': ('lorc/hammer-drop.svg', 0),
    'people': ('delapouite/three-friends.svg', 0),
    'military': ('lorc/crossed-swords.svg', 0),
    'relations': ('delapouite/shaking-hands.svg', 0),
    'economy': ('delapouite/coins.svg', 0),
    'unrest': ('lorc/hazard-sign.svg', 0),
    'health': ('lorc/heart-bottle.svg', 0),
    'chevron': ('guard13007/play-button.svg', 0),
    'info': ('delapouite/info.svg', 0),
    'settings': ('lorc/clockwork.svg', 0),
}
icons = {}
for key,(name,angle) in icon_map.items():
    source=(icon_root/name).read_text().strip()
    assert source.startswith('<svg ') and 'viewBox="0 0 512 512"' in source and source.endswith('</svg>'), name
    body=source[source.index('>')+1:-6]
    assert body.startswith('<path d="M0 0h512v512H0z"/>'), name
    body=body.replace('<path d="M0 0h512v512H0z"/>','',1).replace('fill="#fff"','fill="currentColor"')
    if angle: body='<g transform="rotate('+str(angle)+' 256 256)">'+body+'</g>'
    icons[key]={'source':name,'body':body}
(out/'pe-icons.js').write_text('/* Game-icons.net, CC BY 3.0; see licenses.html */\n'+
    '(()=>{const icons='+json.dumps(icons,separators=(',',':'))+
    ';window.peIconMarkup=(name,cls="")=>{const i=icons[name];if(!i)throw Error("Unknown icon "+name);return \'<svg class="pe-game-icon \'+cls+\'" data-game-icon="\'+i.source+\'" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="16" height="16" fill="currentColor" aria-hidden="true" focusable="false">\'+i.body+\'</svg>\';};})();\n')
from urllib.parse import quote
mask='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">'+icons['chevron']['body'].replace('currentColor','#fff')+'</svg>'
(out/'pe-icons.css').write_text(':root{--pe-icon-chevron:url("data:image/svg+xml,'+quote(mask,safe='')+'");}\n')
shutil.copytree(icon_root,out/'game-icons')
(out/'game-icons'/'ATTRIBUTION.txt').write_text(
    'Icons made by Lorc, Delapouite and Guard13007 via https://game-icons.net/\n'
    'Creative Commons Attribution 3.0 Unported: https://creativecommons.org/licenses/by/3.0/\n'
    'Source: https://github.com/game-icons/icons/tree/82d948812bfe3f269ef8f731dcdb07b08160edc4\n'
    'Adaptations: transparent background, theme foreground color, size and rotation.\n\n'+
    '\n'.join('https://game-icons.net/1x1/'+name.replace('.svg','.html') for name in sorted({p for p,a in icon_map.values()}))+'\n')

seen = {}
version = re.search(r"versionName\s+'([^']+)'", (root/'app/build.gradle').read_text()).group(1)
engine_version = json.loads((src/'package.json').read_text())['version']
for path in out.glob('*.html'):
    text = path.read_text()
    def local(match):
        tag = match.group(0)
        url = re.search(r'src="(https://unpkg.com/[^"]+)"',tag)
        integrity = re.search(r'integrity="sha384-([^"]+)"',tag)
        if not url or not integrity: raise ValueError(f'Unpinned CDN dependency: {tag}')
        url = url.group(1)
        filename = pathlib.PurePosixPath(urlparse(url).path).name
        expected = integrity.group(1)
        if url not in seen:
            data = download(url)
            if base64.b64encode(hashlib.sha384(data).digest()).decode() != expected: raise ValueError(f'SRI mismatch: {url}')
            (vendor/filename).write_bytes(data)
            # Download license from the same exact npm version, not an unpinned package.
            parts = urlparse(url).path.strip('/').split('/')
            package = 'https://unpkg.com/' + '/'.join(parts[:2] if parts[0].startswith('@') else parts[:1])
            for license_name in ['LICENSE','LICENSE.md','LICENSE.txt','LICENSE-MIT']:
                try:
                    notice = download(package+'/'+license_name,timeout=20)
                    (vendor/(filename+'.LICENSE')).write_bytes(notice)
                    break
                except urllib.error.HTTPError as e:
                    if e.code != 404: raise
            else: raise RuntimeError(f'No vendor license: {package}')
            seen[url]=filename
        return '<script src="vendor/'+seen[url]+'"></script>'
    text = re.sub(r'<script[^>]+src="https://unpkg.com/[^"]+"[^>]*></script>',local,text)
    text = re.sub(r'<link[^>]+fonts[.]googleapis[.]com[^>]*>', '', text)
    text = re.sub(r'<script[^>]+googletagmanager[.]com[^>]*></script>', '', text)
    text = re.sub(r'<script>\s*window[.]dataLayer[\s\S]*?</script>', '<script>function gtag(){}</script>', text)
    if path.name == 'index.html':
        metadata = '<meta name="pe-version" content="'+html.escape(version, quote=True)+'">\n'
        metadata += '<meta name="pe-upstream-version" content="'+html.escape(engine_version, quote=True)+'">\n'
        text = text.replace('</head>',metadata+'</head>')
        text=text.replace('<head>','<head>\n<script src="pe-icons.js"></script>\n<link rel="stylesheet" href="pe-icons.css">',1)
        assert '<script src="pe-icons.js"></script>' in text
        text=text.replace('</head>','<link rel="stylesheet" href="mobile.css">\n<script defer src="mobile.js"></script>\n</head>')
    if re.search(r'(?:src|href)="https://(?:unpkg|fonts[.]googleapis|www[.]googletagmanager)',text): raise ValueError(path)
    path.write_text(text)
# Keep version checks local; the remainder of the pinned game bundle is unchanged.
main=out/'evolve/main.js'
text=main.read_text()
needle='https://pmotschmann.github.io/Evolve/package.json'
if needle not in text: raise ValueError('Expected upstream version check not found')
main.write_text(text.replace(needle,'package.json'))
for file in ['mobile.css','mobile.js']: shutil.copy2(root/'mobile'/file,out/file)
(out/'UPSTREAM.txt').write_text('Evolve Idle by Peter Motschmann and contributors\nMPL-2.0\nhttps://github.com/pmotschmann/Evolve/tree/3436358dcd03d9f9e071d51ea071e0a78c0322e4\n')
print(f'Bundled {len(list(out.rglob("*")))} assets; verified {len(seen)} vendor scripts.')

# Notices are available offline inside Settings, as well as in the APK assets.
notices = [out/'LICENSE', out/'game-icons'/'ATTRIBUTION.txt', out/'game-icons'/'license.txt', *sorted(vendor.glob('*.LICENSE'))]
sections = ''.join('<details><summary>'+html.escape(p.name)+'</summary><pre>'+html.escape(p.read_text(errors='replace'))+'</pre></details>' for p in notices)
(out/'licenses.html').write_text('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Open source licenses</title><style>body{font:16px system-ui,sans-serif;background:#242424;color:#eee;margin:16px}a{color:#a5d69b}summary{padding:10px 0}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:13px monospace}</style><h1>Open source licenses</h1><p><a href="index.html">Return to game</a> (Android Back returns to the previous screen.)</p><p>Evolve Idle by Peter Motschmann and contributors; modified source: https://github.com/kd40000-dot/physics-evolved</p>'+sections+'</html>')
