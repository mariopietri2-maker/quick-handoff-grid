"""Pizza Pan 1+1: steaming pizza, the free can jumps in place and lands with a wobble."""
from cardkit import *

def build():
    c = Card('pizzapan-drink-m1'); d = c.dur
    c.photo('pizzapan-photo.jpg')
    c.steam(870, 1140)
    can = load('pizzapan-can.png'); w = 150; h = w * can.height / can.width; x, base = 800, 388
    at, dur = .55, .72; land = at + dur
    def fn(t):
        a = arc(t, at, dur); q = -.09 * math.sin(math.pi * seg(t, at - .22, at)) * (t < at) - (.12 * math.exp(-8 * (t - land)) * math.cos(22 * (t - land)) * min(1., (t - land) / .03) if t > land else 0)
        ang = -15 * math.sin(2 * math.pi * seg(t, at, land)) + (ring(t, land, 8.5, 3.1, 13.5) if t > land else 0)
        r = math.radians(ang); up = 104 * a + abs(math.sin(r)) * w * .42; sy = 1 + q
        return dict(x=x + math.sin(r) * h / 2 * (1 if a else 1), y=base - up - math.cos(r) * h * sy / 2, up=up * .9, lift=min(1., a), rot=ang, sx=1 - q * .55, sy=sy)
    c.item('can', can, w, fn, drop=(12, 12))
    c.confetti(x, 150, land, n=20, power=.95, seed=9)
    def st(t):
        s = 1 + ring(t, land, .34, 4.6, 14) - .10 * math.sin(math.pi * seg(t, at - .15, at + .25))
        return dict(x=x - 66, y=88 - 26 * arc(t, at + .05, dur), rot=-12 + 6 * wave(t, d, 2), sx=s, sy=s)
    c.item('star', star('ΔΩΡΟ', 138), 138, st, blur=8, drop=(4, 7))
    return c
