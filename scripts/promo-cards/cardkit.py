"""Fresh2GO moving offer cards.

A card is a short recipe (see cards/*.py). It is saved as a Lottie file (a few hundred KB at most,
60 fps, played by the Android app and the website) and render.py makes the still picture from frame 0
for app versions that can't play it. Frame 0 must therefore always be the complete card.

The canvas is 1200x400. The app shows it right-aligned and cuts the left side on narrow phones, and it
writes the card's text over the left: keep moving things at x >= 690.
"""
import base64, io, json, math, os
import cv2, numpy as np
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
FONTS = '/usr/share/fonts/truetype/google-fonts/ofl/firasans/FiraSans-'
W, H, FPS = 1200, 400, 60
YELLOW, INK, RED = (255, 210, 40), (112, 28, 10), (205, 32, 38)

# ---------- time helpers (seconds) ----------
def seg(t, a, b): return min(1., max(0., (t - a) / (b - a)))
def smooth(x): return x * x * (3 - 2 * x)
def out(x, p=3): return 1 - (1 - x) ** p
def back(x, k=1.9): return 1 + (k + 1) * (x - 1) ** 3 + k * (x - 1) ** 2      # ease-out with overshoot
def ring(t, at, amp=1., damp=4.5, freq=15.):
    """Damped wobble that starts at `at` (0 before it)."""
    k = t - at
    return amp * math.exp(-k * damp) * math.sin(k * freq) if k > 0 else 0.
def arc(t, at, dur): x = seg(t, at, at + dur); return 4 * x * (1 - x)       # 0 -> 1 -> 0 jump curve
def wave(t, dur, cycles=1, phase=0.): return math.sin(2 * math.pi * (cycles * t / dur + phase))

def simplify(ts, V, tol):
    V = np.asarray(V, float).reshape(len(ts), -1); ts = np.asarray(ts, float)
    keep, todo = {0, len(ts) - 1}, [(0, len(ts) - 1)]
    while todo:
        a, b = todo.pop()
        if b - a < 2: continue
        u = ((ts[a + 1:b] - ts[a]) / (ts[b] - ts[a]))[:, None]
        e = np.abs(V[a + 1:b] - (V[a] + (V[b] - V[a]) * u)).max(1); i = int(e.argmax())
        if e[i] > tol: m = a + 1 + i; keep.add(m); todo += [(a, m), (m, b)]
    return sorted(keep)

def prop(ts, V, tol, nd):
    V = np.asarray(V, float).reshape(len(ts), -1)
    r = lambda v: [round(float(x), nd) for x in v]
    if np.abs(V - V[0]).max() <= tol / 2:
        v = r(V[0]); return {'a': 0, 'k': v if len(v) > 1 else v[0]}
    ks = [{'t': int(ts[i]), 's': r(V[i]), 'i': {'x': 1, 'y': 1}, 'o': {'x': 0, 'y': 0}} for i in simplify(ts, V, tol)]
    ks[-1] = {'t': ks[-1]['t'], 's': ks[-1]['s']}
    return {'a': 1, 'k': ks}

# ---------- pictures ----------
def font(size, weight='Black'): return ImageFont.truetype(f'{FONTS}{weight}.ttf', size)
def load(name, w=None):
    im = Image.open(os.path.join(HERE, 'assets', name)); im = im.convert('RGBA' if im.mode in ('RGBA', 'LA', 'P') else 'RGB')
    return im if not w or w >= im.width else im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)

def star(text, size=148, points=18, color=YELLOW, ink=INK, scale=2):
    s = size * scale; k = 3; im = Image.new('RGBA', (s * k, s * k)); d = ImageDraw.Draw(im); c = s * k / 2
    P = lambda r0, r1: [(c + (r0 if i % 2 == 0 else r1) * math.cos(math.pi * i / points), c + (r0 if i % 2 == 0 else r1) * math.sin(math.pi * i / points)) for i in range(points * 2)]
    d.polygon(P(c * .985, c * .86), fill=color); f = font(10)
    fs = int(c * .62)
    while font(fs).getlength(text) > c * 1.42: fs -= 2
    d.text((c, c), text, font=font(fs), fill=ink, anchor='mm')
    return im.resize((s, s), Image.LANCZOS)

def coin(lines, size=176, color=(255, 206, 38), rim=(150, 70, 0), scale=2):
    """Round price tag. lines: [(text, height 0-1, centre y 0-1, colour, weight)]."""
    s = size * scale * 2; im = Image.new('RGBA', (s, s)); d = ImageDraw.Draw(im)
    d.ellipse([4, 4, s - 5, s - 5], fill=color); m = s * .045; d.ellipse([m, m, s - m, s - m], outline=rim, width=int(s * .013))
    for text, h, y, ink, weight in lines: d.text((s / 2, s * y), text, font=font(int(s * h), weight), fill=ink, anchor='mm')
    return im.resize((s // 2, s // 2), Image.LANCZOS)

def badge(text, size=52, scale=2):
    s = size * scale * 2; im = Image.new('RGBA', (s, s)); d = ImageDraw.Draw(im)
    d.rounded_rectangle([2, 2, s - 3, s - 3], s * .26, fill=(255, 246, 232)); d.text((s / 2, s * .49), text, font=font(int(s * .68)), fill=(196, 40, 28), anchor='mm')
    return im.resize((s // 2, s // 2), Image.LANCZOS)

class Card:
    def __init__(self, name, dur=5.):
        self.name, self.dur, self.n = name, dur, round(dur * FPS); self.assets, self.layers = [], []   # layers: bottom first

    # ----- low level -----
    def picture(self, im, quality=88):
        b = io.BytesIO(); im.save(b, 'WEBP', quality=quality, method=6, alpha_quality=92)
        p = 'data:image/webp;base64,' + base64.b64encode(b.getvalue()).decode()
        for a in self.assets:
            if a['p'] == p: return a['id'], a['w'], a['h']                  # same picture used twice: stored once
        i = f'i{len(self.assets)}'; self.assets.append({'id': i, 'w': im.width, 'h': im.height, 'u': '', 'p': p, 'e': 1})
        return i, im.width, im.height

    def _transform(self, fn, f0, f1, anchor, loose=1.):
        fs = np.arange(f0, f1 + 1); v = [fn(f / FPS) for f in fs]
        g = lambda k, d: [x.get(k, d) for x in v]
        sx, sy = np.array(g('sx', 1.)), np.array(g('sy', 1.))
        return {'o': prop(fs, np.clip(g('o', 1.), 0, 1) * 100, 1.2 * loose, 0), 'r': prop(fs, g('rot', 0.), .2 * loose, 1),
                'p': prop(fs, np.c_[g('x', W / 2), g('y', H / 2), np.zeros(len(fs))], .3 * loose, 1),
                'a': {'a': 0, 'k': [round(anchor[0], 2), round(anchor[1], 2), 0]},
                's': prop(fs, np.c_[sx * 100, sy * 100, np.full(len(fs), 100.)], .2 * loose, 1)}

    def _push(self, name, body, fn, t0, t1, anchor, loose=1.):
        f0, f1 = round(t0 * FPS), self.n if t1 is None else min(self.n, round(t1 * FPS))
        self.layers.append({'ddd': 0, 'nm': name, 'sr': 1, 'ao': 0, 'bm': 0, 'ip': f0, 'op': f1, 'st': 0, **body, 'ks': self._transform(fn, f0, f1, anchor, loose)})

    def image(self, name, pic, fn, w=None, t0=0., t1=None, anchor=(.5, .5), loose=1.):
        """Place a picture `w` canvas pixels wide. fn(t) -> dict(x, y, rot, sx, sy, o); x/y is where `anchor` sits."""
        i, pw, ph = pic; k = (w or pw) / pw
        def g(t): v = dict(fn(t)); v['sx'] = v.get('sx', 1.) * k; v['sy'] = v.get('sy', 1.) * k; return v
        self._push(name, {'ty': 2, 'refId': i}, g, t0, t1, (pw * anchor[0], ph * anchor[1]), loose)

    # ----- building blocks -----
    def glow(self, lo, hi, cx=.75):
        xs = np.linspace(0, 1, W)[None]; ys = np.linspace(0, 1, H)[:, None]
        g = np.clip(1 - np.sqrt(((xs - cx) * 1.6) ** 2 + (ys - .5) ** 2), 0, 1)[..., None] ** 1.6
        a = np.float32(lo) + (np.float32(hi) - np.float32(lo)) * g + np.random.default_rng(1).normal(0, .8, (H, W, 1))
        self.image('background', self.picture(Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)), 90), lambda t: {})

    def photo(self, src, x0=520, zoom=(1.02, 1.07), lo=(17, 11, 8)):
        """Real photo on the right that breathes slowly, melting into a dark left side."""
        im = load(src); w = W - x0; k = max(w / im.width, H / im.height); d = self.dur
        self.image('photo', self.picture(im, 84), lambda t: dict(x=W + 4, y=H / 2, sx=1, sy=1) | (lambda z: dict(sx=z, sy=z))(zoom[0] + (zoom[1] - zoom[0]) * (.5 - .5 * math.cos(2 * math.pi * t / d))), w=im.width * k, anchor=(1, .5))
        al = np.clip(1 - (np.arange(W) - x0 - 6) / 270., 0, 1); al = al * al * (3 - 2 * al)
        a = np.zeros((8, W, 4), np.uint8); a[..., :3] = lo; a[..., 3] = (al * 255).astype(np.uint8)
        i, pw, ph = self.picture(Image.fromarray(a), 100)
        self._push('fade', {'ty': 2, 'refId': i}, lambda t: dict(x=W / 2, y=H / 2, sy=H / 8 + 1), 0, None, (pw / 2, ph / 2))

    def shadow_of(self, im, w, blur=15, op=.75):
        """Soft shadow picture for `im` shown `w` wide (stored small: it is only a blur)."""
        k = w / im.width; a = cv2.resize(np.asarray(im)[..., 3], (round(w), round(im.height * k)), interpolation=cv2.INTER_AREA)
        p = blur * 3; a = cv2.GaussianBlur(cv2.copyMakeBorder(a, p, p, p, p, cv2.BORDER_CONSTANT, value=0), (0, 0), blur)
        full = a.shape[1]; a = cv2.resize(a, None, fx=1 / 3, fy=1 / 3, interpolation=cv2.INTER_AREA)
        o = np.zeros(a.shape + (4,), np.uint8); o[..., :3] = (8, 4, 2); o[..., 3] = (a * op).astype(np.uint8)
        return self.picture(Image.fromarray(o), 70), full

    def item(self, name, im, w, fn, shadow=True, blur=15, drop=(9, 15), t0=0., t1=None, px=None):
        """A cut-out with a shadow. fn(t) may also return lift (0 = lying down, 1 = highest)
        and up (how far it has moved up, so the shadow stays on the table). px: stored picture width."""
        if shadow:
            pic, full = self.shadow_of(im, w, blur)
            def s(t):
                v = dict(fn(t)); l = v.pop('lift', 0.); k = 1 + .10 * l
                return v | dict(x=v['x'] + drop[0] + 26 * l, y=v['y'] + v.pop('up', 0.) + drop[1] + 34 * l, sx=v.get('sx', 1.) * k, sy=v.get('sy', 1.) * k, o=v.get('o', 1.) * (1 - .55 * l))
            self.image(name + ' shadow', pic, s, w=full, t0=t0, t1=t1, loose=2.5)
        def i(t): v = dict(fn(t)); v.pop('lift', 0); v.pop('up', 0); return v
        k = min(1., (px or w * 1.3) / im.width); im = im if k == 1 else im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
        self.image(name, self.picture(im), i, w=w, t0=t0, t1=t1)

    def confetti(self, x, y, at, n=22, power=1., seed=3, life=1.35):
        rng = np.random.default_rng(seed); cols = [(255, 210, 40), (240, 96, 20), (255, 246, 232), (52, 168, 83)]
        for i in range(n):
            a = rng.uniform(-math.pi * .97, -math.pi * .03); v = rng.uniform(190, 460) * power; c = cols[i % 4]
            w, h = rng.uniform(11, 17), rng.uniform(7, 10); r0, r1, q = rng.uniform(0, 360), rng.uniform(-560, 560), rng.uniform(0, 6)
            def fn(t, a=a, v=v, r0=r0, r1=r1, q=q):
                k = max(0., t - at); g = (1 - math.exp(-1.5 * k)) / 1.5
                return dict(x=x + math.cos(a) * v * 1.25 * g, y=y + math.sin(a) * v * 1.25 * g + 330 * k * k, rot=r0 + r1 * k, sy=.25 + .75 * abs(math.cos(q + 7 * k)), o=seg(t, at + life, at + life - .35))
            shape = {'ty': 'gr', 'it': [{'ty': 'rc', 'd': 1, 'p': {'a': 0, 'k': [0, 0]}, 's': {'a': 0, 'k': [round(w, 1), round(h, 1)]}, 'r': {'a': 0, 'k': 1.5}},
                                        {'ty': 'fl', 'c': {'a': 0, 'k': [round(q / 255, 3) for q in c] + [1]}, 'o': {'a': 0, 'k': 100}, 'r': 1},
                                        {'ty': 'tr', 'p': {'a': 0, 'k': [0, 0]}, 'a': {'a': 0, 'k': [0, 0]}, 's': {'a': 0, 'k': [100, 100]}, 'r': {'a': 0, 'k': 0}, 'o': {'a': 0, 'k': 100}}]}
            self._push('confetti', {'ty': 4, 'shapes': [shape]}, fn, at, at + life, (0, 0), 5.)

    def steam(self, x0, x1, y0=300, y1=-40, n=7, op=.34, seed=2):
        yy, xx = np.mgrid[-1:1:96j, -1:1:96j]; g = np.clip(1 - np.sqrt(xx ** 2 + yy ** 2), 0, 1) ** 1.7
        a = np.full((96, 96, 4), 255, np.uint8); a[..., 3] = (g * 255).astype(np.uint8); pic = self.picture(Image.fromarray(a), 80)
        rng = np.random.default_rng(seed); d = self.dur
        for i in range(n):
            x, ph, w, q = rng.uniform(x0, x1), (i + rng.uniform(-.2, .2)) / n % 1, rng.uniform(150, 240), rng.uniform(0, 6)
            def fn(t, off, x=x, w=w, q=q):
                u = min(1., max(0., t / d + off)); k = .55 + .75 * u
                return dict(x=x + 26 * math.sin(5 * u + q), y=y0 + (y1 - y0) * u, sx=k, sy=k * 1.15, o=op * math.sin(math.pi * u) ** 1.3)
            cut = (1 - ph) * d                                            # one puff = two pieces, so the loop has no jump
            if cut > .05: self.image('steam', pic, lambda t, f=fn, p=ph: f(t, p), w=w, t1=cut, loose=5.)
            if ph > .02: self.image('steam', pic, lambda t, f=fn, p=ph: f(t, p - 1), w=w, t0=cut, loose=5.)

    def powder(self, x0=600, x1=W, layers=((46, 1.5, 1, .55), (20, 2.7, 2, .9)), seed=6):
        """Falling sugar / snow. layers: (dots, radius, screens per loop, opacity)."""
        rng = np.random.default_rng(seed); w = x1 - x0
        for dots, r, laps, op in layers:
            tile = np.zeros((H, w), np.uint8)
            for _ in range(dots):
                px, py, rr = rng.uniform(6, w - 6), rng.uniform(0, H), r * rng.uniform(.7, 1.3)
                for o in (-H, 0, H): cv2.circle(tile, (int(px * 16), int((py + o) * 16)), int(rr * 16), int(rng.uniform(170, 255)), -1, cv2.LINE_AA, 4)
            tall = np.concatenate([tile] * (laps + 1)); a = np.full(tall.shape + (4,), 255, np.uint8); a[..., 3] = tall
            self.image('powder', self.picture(Image.fromarray(a), 80), lambda t, l=laps, o=op: dict(x=x0 + w / 2 + 7 * wave(t, self.dur), y=-l * H + l * H * t / self.dur, o=o), anchor=(.5, 0))

    # ----- output -----
    def save(self, folder):
        ls = [dict(l, ind=i + 1) for i, l in enumerate(reversed(self.layers))]
        doc = {'v': '5.7.4', 'fr': FPS, 'ip': 0, 'op': self.n, 'w': W, 'h': H, 'nm': self.name, 'ddd': 0, 'assets': self.assets, 'layers': ls, 'markers': []}
        path = os.path.join(folder, self.name + '.json')
        with open(path, 'w') as f: json.dump(doc, f, separators=(',', ':'))
        return path
