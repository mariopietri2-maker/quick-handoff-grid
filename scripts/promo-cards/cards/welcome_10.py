"""WELCOME coupon: the discount counts up on the ticket and -10% slams in."""
from cardkit import *

CREAM, ORANGE = (255, 244, 222), (234, 88, 12)

def ticket(w=424, h=222, scale=2, stub=104):
    """Paper coupon with two round notches, a dashed tear line and the shop's name on the stub."""
    k = scale * 2; im = Image.new('RGBA', (w * k, h * k)); d = ImageDraw.Draw(im); x = (w - stub) * k
    d.rounded_rectangle([0, 0, w * k - 1, h * k - 1], 30 * k, fill=CREAM)
    d.rounded_rectangle([x, 0, w * k - 1, h * k - 1], 30 * k, fill=ORANGE); d.rectangle([x, 0, x + 40 * k, h * k], fill=ORANGE)
    r = 17 * k
    for y in (0, h * k): d.ellipse([x - r, y - r, x + r, y + r], fill=(0, 0, 0, 0))
    for y in range(28, h - 24, 17): d.line([x, y * k, x, (y + 9) * k], fill=(255, 214, 170), width=3 * k)
    d.text(((w - stub) * k / 2, h * k * .80), 'WELCOME', font=font(int(35 * k), 'ExtraBold'), fill=INK, anchor='mm')
    name = Image.new('RGBA', (h * k, stub * k)); ImageDraw.Draw(name).text((h * k / 2, stub * k * .48), 'Fresh2GO', font=font(int(40 * k)), fill=(255, 255, 255), anchor='mm')
    im.alpha_composite(name.rotate(90, expand=True), (x, 0))
    return im.resize((w * scale, h * scale), Image.LANCZOS)

def number(text, size=118, scale=2, color=RED):
    f = font(size * scale * 2); b = f.getbbox(text); im = Image.new('RGBA', (b[2] - b[0] + 24, b[3] - b[1] + 24))
    ImageDraw.Draw(im).text((12 - b[0], 12 - b[1]), text, font=f, fill=color); return im.resize((im.width // 2, im.height // 2), Image.LANCZOS)

def sparkle(size=70):
    s = size * 4; im = Image.new('RGBA', (s, s)); c = s / 2
    ImageDraw.Draw(im).polygon([(c + (c if i % 2 == 0 else c * .2) * math.cos(math.pi * i / 4), c + (c if i % 2 == 0 else c * .2) * math.sin(math.pi * i / 4)) for i in range(8)], fill=(255, 250, 225))
    return im.resize((size, size), Image.LANCZOS)

def build():
    c = Card('welcome-10-m1'); d = c.dur; cx, cy, hit = 970, 200, 1.86
    c.glow((26, 16, 12), (214, 92, 14), .77)
    def move(t):
        k = seg(t, .55, hit - .1) * (t < hit)                             # trembles more and more while counting
        return dict(rot=-7 + 1.1 * wave(t, d, 1) + 1.5 * k * math.sin(t * 46) + ring(t, hit, 5, 4, 17), y=cy + 5 * wave(t, d, 2) + ring(t, hit, 13, 5, 19), s=1 + .035 * k + ring(t, hit, -.075, 5, 17))
    def paper(t): m = move(t); return dict(x=cx, y=m['y'], rot=m['rot'], sx=m['s'], sy=m['s'])
    def on(dx, dy, fn):
        """Something glued on the ticket at (dx, dy) from its middle."""
        def g(t):
            m = move(t); a = math.radians(m['rot']); v = fn(t); s = m['s']
            return dict(x=cx + s * (dx * math.cos(a) - dy * math.sin(a)), y=m['y'] + s * (dx * math.sin(a) + dy * math.cos(a)), rot=m['rot'], sx=v['s'] * s, sy=v['s'] * s, o=v.get('o', 1.))
        return g
    c.item('ticket', ticket(), 424, paper, px=720)
    nx, ny, step = -52, -27, .118
    for i in range(1, 10):                                                # -1% ... -9%
        a = .72 + (i - 1) * step; pic = number(f'−{i}%', 98, 1, INK)
        c.image(f'{i}', c.picture(pic, 80), on(nx, ny, lambda t, a=a: dict(s=.72 + .28 * out(seg(t, a, a + .09)))), t0=a, t1=a + step, loose=2)
    ten = number('−10%', 109, 2)
    def big(t):
        if t < hit - .22: return dict(s=max(.01, 1 - seg(t, .42, .66) ** 2), o=1. if t < .66 else 0.)
        u = seg(t, hit - .22, hit); return dict(s=1 + 1.5 * (1 - u ** 2) + ring(t, hit, .12, 6, 18), o=seg(t, hit - .22, hit - .1))
    c.image('ten', c.picture(ten), on(nx, ny, big), w=ten.width / 2)
    c.confetti(cx - 30, cy - 10, hit, n=30, power=1.25, seed=8)
    sp = c.picture(sparkle())
    for x, y, w, at, laps in ((1162, 62, 62, .10, 2), (778, 66, 44, .42, 2), (1150, 340, 40, .74, 2), (790, 344, 30, .25, 2)):
        def tw(t, x=x, y=y, a=at, l=laps): k = max(.03, .5 + .5 * wave(t, d, l, a)); return dict(x=x, y=y, rot=30 * wave(t, d, l, a + .25), sx=k, sy=k, o=min(1., k * 1.6))
        c.image('sparkle', sp, tw, w=w, loose=2)
    return c
