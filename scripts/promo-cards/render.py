"""Render the cards with the website's own player (lottie-web) in Chrome.

python3 render.py                 still picture (frame 0) for every card -> public/brand/promos/<name>.jpg
python3 render.py preview.mp4     the cards as they look in the Android app, with text, as a video
"""
import io, json, os, subprocess, sys
from playwright.sync_api import sync_playwright
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..', '..'); OUT = os.path.join(ROOT, 'public', 'brand', 'promos')
LOTTIE = os.environ.get('LOTTIE') or os.path.join(ROOT, 'node_modules', 'lottie-web', 'build', 'player', 'lottie_light.min.js')
CARDS = json.load(open(os.path.join(HERE, 'cards.json')))                 # name + the text the app writes on it
CHROME = next((p for p in ('/usr/bin/google-chrome', '/usr/bin/chromium') if os.path.exists(p)), None)

CSS = '''*{margin:0;box-sizing:border-box}body{background:#fff6ea;font-family:Roboto,sans-serif}
.c{position:relative;width:343px;height:136px;border-radius:24px;overflow:hidden;margin:16px;background:#2a1410}.a{position:absolute;inset:0}
.s{position:absolute;inset:0;background:linear-gradient(90deg,rgba(0,0,0,.42),rgba(0,0,0,.16) 34%,transparent 50%)}
.t{position:absolute;left:18px;right:148px;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center;align-items:flex-start;color:#fff}
.g{font:700 12px/16px Roboto;letter-spacing:.5px;opacity:.92}.h{font:700 16px/22px Roboto}.u{font:400 12px/15px Roboto;opacity:.92}
.b{margin-top:6px;background:#fde047;color:#7c2d12;font:800 12px/16px Roboto;letter-spacing:.5px;padding:4px 10px;border-radius:99px}'''

def page_html(cards, text):
    rows = ''.join(f'<div class="c"><div class="a"></div>' + (f'<div class="s"></div><div class="t"><div class="g">{c["tag"]}</div><div class="h">{c["title"]}</div><div class="u">{c["subtitle"]}</div><div class="b">Παράγγειλε →</div></div>' if text else '') + '</div>' for c in cards)
    data = ','.join(open(os.path.join(OUT, c['name'] + '.json')).read() for c in cards)
    size = '' if text else '.c{width:1200px;height:400px;border-radius:0;margin:0}'
    return f'<style>{CSS}{size}</style>{rows}<script>{open(LOTTIE).read()}</script><script>const D=[{data}];window.P=[...document.querySelectorAll(".a")].map((e,i)=>lottie.loadAnimation({{container:e,renderer:"svg",loop:false,autoplay:false,animationData:D[i],rendererSettings:{{preserveAspectRatio:"xMaxYMid slice"}}}}));window.go=f=>P.forEach(p=>p.goToAndStop(f,true))</script>'

def open_page(pw, html, w, h, dpr):
    b = pw.chromium.launch(executable_path=CHROME, args=['--no-sandbox', '--force-color-profile=srgb']); p = b.new_page(viewport={'width': w, 'height': h}, device_scale_factor=dpr)
    p.set_content(html); p.evaluate('Promise.all([...document.querySelectorAll("image")].map(i=>new Promise(r=>{const m=new Image();m.onload=m.onerror=r;m.src=i.href.baseVal})))'); p.evaluate('document.fonts.ready.then(()=>1)'); p.wait_for_timeout(300)
    return b, p

if __name__ == '__main__':
    args = sys.argv[1:]; video = next((a for a in args if a.endswith('.mp4')), None); only = [a for a in args if not a.endswith('.mp4')]
    cards = [c for c in CARDS if not only or c['name'] in only]
    with sync_playwright() as pw:
        if not video:
            for c in cards:
                b, p = open_page(pw, page_html([c], False), 1200, 400, 1); p.evaluate('go(0)')
                Image.open(io.BytesIO(p.screenshot())).convert('RGB').save(os.path.join(OUT, c['name'] + '.jpg'), quality=90, optimize=True); b.close(); print(c['name'] + '.jpg')
        else:
            h = 16 + 152 * len(cards); b, p = open_page(pw, page_html(cards, True), 375, h, 2.88); fps = 60; n = max(json.load(open(os.path.join(OUT, c['name'] + '.json')))['op'] for c in cards)
            ff = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', str(fps), '-i', '-', '-vf', 'crop=trunc(iw/2)*2:trunc(ih/2)*2,loop=2:%d' % n, '-c:v', 'libx264', '-crf', '20', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', video], stdin=subprocess.PIPE)
            for f in range(n): p.evaluate(f'go({f})'); ff.stdin.write(p.screenshot(type='jpeg', quality=93))
            ff.stdin.close(); ff.wait(); b.close(); print(video, n, 'frames x3')
