"""Los Andreas: the crepe is tossed like a pancake while the tag flips from the old price to the new one."""
from cardkit import *

def build():
    c = Card('losandreas-crepe-m1'); d = c.dur
    c.glow((34, 22, 18), (164, 90, 52), .74)
    c.powder()
    at, dur = .75, .95; land = at + dur
    def crepe(t):
        a = arc(t, at, dur); crouch = -.05 * math.sin(math.pi * seg(t, at - .22, at)) + ring(t, land, -.05, 6, 19)
        g = 1 + .03 * a + crouch
        return dict(x=922, y=226 - 58 * a, up=58 * a, lift=a, rot=-8 - 360 * smooth(seg(t, at, land)) + 360 * (t >= land) + ring(t, land, 2.2, 4, 13), sx=g, sy=g)
    c.item('crepe', load('crepe.png'), 385, crepe)
    # price tag: new price -> flips to the old one -> struck out -> flips back
    x, y = 1098, 104; f1, f2 = .45, land + .05
    new = coin([('4€', .40, .50, INK, 'Black'), ('ΠΡΟΣΦΟΡΑ', .112, .76, INK, 'Black'), ('από 4,50€', .105, .235, (150, 78, 20), 'SemiBold')])
    old = coin([('4,50€', .27, .50, (92, 84, 78), 'Bold')], color=(236, 228, 214), rim=(170, 160, 148))
    turn = lambda t: math.cos(math.pi * smooth(seg(t, f1, f1 + .3))) if t < 1.2 else -math.cos(math.pi * smooth(seg(t, f2, f2 + .3)))
    def tag(front):
        def fn(t):
            k = turn(t); s = 1 + ring(t, f2 + .24, .30, 4.6, 14); show = (k > 0) == front
            return dict(x=x, y=y, rot=-10 + 5 * wave(t, d, 2), sx=max(.02, abs(k)) * s, sy=s, o=1. if show else 0.)
        return fn
    c.item('old price', old, 172, tag(False), blur=8, drop=(4, 7))
    bar = Image.new('RGBA', (300, 30)); ImageDraw.Draw(bar).rounded_rectangle([0, 0, 299, 29], 14, fill=RED)
    c.image('strike', c.picture(bar), lambda t: dict(x=x - 56, y=y + 13, rot=-22 + 5 * wave(t, d, 2), sx=max(.01, out(seg(t, 1.05, 1.32))), o=1. if 1.05 <= t <= f2 + .13 else 0.), w=118, anchor=(0, .5), t0=1.0, t1=f2 + .14)
    c.item('new price', new, 172, tag(True), blur=8, drop=(4, 7))
    c.confetti(x, y, f2 + .16, n=16, power=.8, seed=5)
    return c
