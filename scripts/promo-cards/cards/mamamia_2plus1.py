"""Ma Mamma Mia: 1 ... 2 ... and the third pizza lands as the gift."""
from cardkit import *

def build():
    c = Card('mamamia-2plus1-m1'); d = c.dur; spin = 13.                 # degrees per second, always turning
    c.glow((26, 16, 12), (168, 54, 30), .76)
    pizza = load('pizza.png')
    leave = lambda t, a: 1 - seg(t, a, a + .24) ** 2.2
    def small(x, y, r0, gone, at):
        def fn(t):
            if t < at: s = leave(t, gone); return dict(x=x, y=y, rot=r0 + spin * (t + d) + 70 * (1 - s), sx=s, sy=s, o=1. if s > .01 else 0., lift=1 - s)
            u = seg(t, at, at + .42); e = out(u); s = .35 + .65 * back(u)
            return dict(x=x + 330 * (1 - e), y=y - 190 * (1 - e), up=60 * (1 - e), rot=r0 + spin * t + 300 * (1 - e), sx=s, sy=s, o=seg(t, at, at + .08), lift=1 - e)
        return fn
    def number(x, y, gone, at):
        def fn(t):
            s = leave(t, gone) if t < at else back(seg(t, at, at + .3), 3.2)
            return dict(x=x, y=y, sx=max(.01, s), sy=max(.01, s), o=1. if s > .02 else 0.)
        return fn
    c.item('pizza 1', pizza, 184, small(776, 290, 15, .42, .60), px=340); c.image('1', c.picture(badge('1')), number(776, 290, .39, .96), w=50)
    c.item('pizza 2', pizza, 184, small(902, 298, 40, .38, 1.06), px=340); c.image('2', c.picture(badge('2')), number(902, 298, .35, 1.42), w=50)
    hit = 1.94
    def gift(t):
        x, y = 1046, 186
        if t < 1.56: s = leave(t, .33); return dict(x=x, y=y, rot=spin * (t + d) + 70 * (1 - s), sx=s, sy=s, o=1. if s > .01 else 0., lift=1 - s)
        u = seg(t, 1.56, hit); s = 1 + 1.25 * (1 - u ** 2) * (u < 1) + ring(t, hit, -.075, 6, 17)      # falls from the viewer onto the table
        return dict(x=x, y=y, up=40 * (1 - u), rot=spin * t - 50 * (1 - u), sx=s, sy=s, o=seg(t, 1.56, 1.71), lift=1 - u ** 2)
    c.item('gift pizza', pizza, 296, gift, px=340)
    c.confetti(1046, 190, hit, n=26, power=1.15, seed=4)
    def st(t):
        s = leave(t, .28) if t < hit + .12 else back(seg(t, hit + .12, hit + .46), 3.4)
        return dict(x=1108, y=88, rot=9 + 6 * wave(t, d, 2), sx=max(.01, s), sy=max(.01, s), o=1. if s > .02 else 0.)
    c.item('gift star', star('ΔΩΡΟ', 150), 150, st, blur=8, drop=(4, 7))
    return c
