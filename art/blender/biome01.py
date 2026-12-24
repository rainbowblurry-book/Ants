"""Jungle Home (Levels 1-10): python biome01.py <part> <out.png> [percent] [samples]."""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *  # noqa: E402,F403

GREENS = ['#4FA83B', '#3E9A3A', '#6FBF3F', '#2F8A46']


def greens(thin=.35):
    return [mat(c, .45, .15, .25, thin=thin, mix=d, mixscale=.7) for c, d in
            [('#4FA83B', '#6FBF3F'), ('#2F8A46', '#4FA83B'), ('#7CCB3E', '#5DB53A'), ('#23784A', '#3E9A3A')]]


def toadstool(s=1, capc='#E2483F'):
    stem = mat('#FBEBCB', .6, .3, 0, .15, 5)
    cap = mat(capc, .3, .2, .5, mix='#EE6A45', mixscale=1.2)
    gill = mat('#F2D9AE', .7, .3)
    dot = mat('#FFF8E6', .55, .3)
    o = [lathe([(.52, -.3), (.46, .4), (.36, 1.3), (.38, 2.1), (.5, 2.6)], stem),
         lathe([(.02, 3.55), (.7, 3.45), (1.35, 3.05), (1.72, 2.5), (1.74, 2.28), (1.55, 2.25)], cap),
         lathe([(1.6, 2.26), (1.2, 2.42), (.45, 2.5), (.3, 2.4)], gill, 96, lambda r, z, a: (r, z + .03 * math.sin(a * 32))),
         lathe([(.36, 1.95), (.62, 1.72), (.7, 1.6), (.56, 1.66), (.36, 1.8)], stem, 72, lambda r, z, a: (r * (1 + .05 * math.sin(a * 9)), z))]
    for a, e, r in [(-1.5, .95, .27), (-.7, .62, .2), (-2.3, .55, .23), (-1.15, .35, .16), (-1.95, .22, .13), (-.25, .3, .18), (.6, .7, .2), (2.6, .7, .24), (-1.4, 1.35, .17)]:
        p = (1.62 * math.cos(e) * math.cos(a), 1.62 * math.cos(e) * math.sin(a), 2.45 + 1.08 * math.sin(e))
        b = ball((0, 0, 0), r, dot, .4)
        b.location, b.rotation_euler = p, (0, math.pi / 2 - e, a)
        o.append(b)
    return o


def fern(h, m, stem, bend=.5, n=15):
    """An arching frond: a stem with paired leaflets that shrink to the tip."""
    pts = [(bend * h * t * t, 0, h * (t - .33 * abs(bend) * t * t)) for t in [i / 24 for i in range(25)]]
    o = [tube(pts[::3], [.05 * h * (1 - i / 9.5) * .5 + .012 for i in range(9)], stem)]
    for i in range(3, 3 + n):
        t = i / (n + 3)
        p = Vector(pts[int(t * 24)])
        d = (Vector(pts[min(24, int(t * 24) + 1)]) - Vector(pts[int(t * 24) - 1])).normalized()
        ln = .34 * h * math.sin(math.pi * (t * .86 + .12)) ** .9
        for sd in (-1, 1):
            out = Vector((-d.z, 0, d.x)) * sd
            e = p + out * ln + d * ln * .45 + Vector((0, -.12 * ln, -.16 * ln))
            o += leaf([tuple(p), tuple(p.lerp(e, .5) + Vector((0, -.1 * ln, .06 * ln))), tuple(e)], ln * .17, m, None, .15, 4)
    return o


def fiddlehead(h, m):
    pts, rs = [(0, 0, 0), (-.05 * h, 0, .35 * h), (0, 0, .7 * h)], [.055 * h, .05 * h, .045 * h]
    for i in range(1, 19):
        a = math.pi - i * .62
        r = .2 * h * (1 - i / 21)
        pts.append((.2 * h + r * math.cos(a), -.004 * i * h, .74 * h + r * math.sin(a)))
        rs.append(.044 * h * (1 - i / 24))
    return [tube(pts, rs, m)]


def marigold(s=1):
    o = [tube([(0, 0, -.4), (.12, 0, 1.4), (0, 0, 3)], .09, mat('#3E9A3A', .5))]
    cs = [mat('#F39A2B', .5, .3, thin=.25, mix='#EE7B22', mixscale=2), mat('#F7B932', .5, .3, thin=.25), mat('#FFD257', .5, .3, thin=.2)]
    for ring, (n, r, tilt) in enumerate([(17, 1.15, .15), (15, .95, .42), (12, .72, .72), (8, .46, 1.0)]):
        for k in range(n):
            a = k * TAU / n + ring * .3
            e = (r * math.cos(tilt) * math.cos(a), -r * math.sin(tilt) * .8, 3 + r * math.cos(tilt) * math.sin(a))
            o += leaf([(0, 0, 3), (e[0] * .55, e[1] * .7, 3 + (e[2] - 3) * .55), e], .2 * r + .05, cs[min(2, ring // 2 + (k % 3 == 0))], None, .2, 3, .5)
    o.append(ball((0, -.62, 3), .28, mat('#D9691C', .7, .2, 0, .5, 14), .8))
    return o


def home():
    """The Blue Caps' anthill: a loam mound with a round door, lit windows and a roof of leaves."""
    soil = mat('#B8743C', .85, .08, 0, .5, 5, mix='#A0602F', mixscale=1.4)
    ring = mat('#7A4A24', .6, .05, .1, .3, 9)
    dark = mat('#3B2013', .9, 0)
    glow = mat('#FFD978', .5, 0, emit=1.5)
    o = [lathe([(3.5, -.4), (3.1, .7), (2.5, 2), (1.95, 3.1), (1.5, 3.9), (.9, 4.35), (.02, 4.4)], soil, 120,
               lambda r, z, a: (r * (1 + .05 * math.sin(a * 5 + z) + .06 * noise.noise(Vector((math.cos(a) * 2, math.sin(a) * 2, z * 1.3)))), z))]

    def hole(x, z, r, m, y, tilt=.0):
        b = ball((0, 0, 0), r, m, 1, 0, 32)
        b.scale, b.location, b.rotation_euler = (1, .25, 1.12), (x, y, z), (-tilt, 0, x * .32)
        o.append(b)
        k = tube([(r * 1.06 * math.cos(t), 0, r * 1.18 * math.sin(t)) for t in [i * TAU / 12 for i in range(12)]], r * .17, ring, True)
        k.location, k.rotation_euler = (x, y - .1, z), b.rotation_euler
        o.append(k)
    hole(-.1, .75, .82, dark, -3.1, .15)
    hole(1.42, 1.85, .36, glow, -2.32, .33)
    hole(-1.45, 2.05, .36, glow, -2.2, .33)
    hole(.12, 2.85, .42, glow, -2.28, .33)
    g = greens(.3)
    rib = mat('#A9DB6A', .5, .2)
    for i in range(11):
        a = -math.pi / 2 + (i - 5) * .56 + .1
        ln = 2.9 + .35 * (i % 2)
        c, s = math.cos(a), math.sin(a)
        o.extend(leaf([(c * .1, s * .1, 5.1 - .06 * (i % 3)), (c * ln * .5, s * ln * .5, 4.95 - .05 * (i % 2)), (c * ln, s * ln, 3.55 + .15 * (i % 3))], .95, g[i % 3], rib, .12, 8))
    o.append(tube([(0, 0, 4.9), (.05, 0, 5.7), (.25, 0, 6.2)], [.12, .09, .06], ring))
    return o


def height(x, y, amp=.25):
    u, v = x / 90 + .5, (y + 3) / 60
    return amp * math.sin(u * 44 + v * 9) + amp * .8 * math.sin(v * 30 + u * 17) - .15


def ground(m, amp=.25):
    grid(lambda u, v: ((u - .5) * 90, -3 + v * 60, height((u - .5) * 90, -3 + v * 60, amp)), 260, 160, m)


def wrapped(fn, x, z):
    """Draws a tile object at every wrapped place near the tile, so the picture repeats without a seam."""
    for dx in (-T, 0, T):
        for dz in (-T, 0, T):
            if -1.2 < x + dx < T + 1.2 and -1.2 < z + dz < T + 1.2:
                fn(x + dx, z + dz)


def pnoise(x, z, f, seed):
    """Noise that repeats every T units both ways."""
    a, b = x / T, z / T
    n = lambda i, j: noise.noise(Vector(((x - i * T) * f, (z - j * T) * f, seed)))  # noqa: E731
    return (n(0, 0) * (1 - a) + n(1, 0) * a) * (1 - b) + (n(0, 1) * (1 - a) + n(1, 1) * a) * b


def wall(fn, lo, hi, n=420, rough=.9):
    """A repeating wall in the XZ plane: fn(x, z) gives (relief, tint 0..1 between lo and hi)."""
    m = mat(lo, rough, .05)
    nt = m.node_tree
    at = nt.nodes.new('ShaderNodeVertexColor')
    at.layer_name = 'c'
    nt.links.new(at.outputs['Color'], nt.nodes['Principled BSDF'].inputs['Base Color'])
    tint = []

    def f(u, v):
        x, z = u * T, v * T
        d, t = fn(x, z)
        tint.append(max(0, min(1, t)))
        return (x, -d, z)
    o = grid(f, n, n, m)
    c = o.data.color_attributes.new('c', 'FLOAT_COLOR', 'POINT')
    a, b = lin(lo), lin(hi)
    for i, t in enumerate(tint):
        c.data[i].color = [p + (q - p) * t for p, q in zip(a, b)]


def tile_view(px):
    frame(0, 0, T, T, px / T, -30)
    light('#FFF3E0', .75, 2.6, (1, .93, .8), (48, 0, -28), 0, soft=.2)


T = 8.0  # a tile is 8 units wide
part, out = sys.argv[1], sys.argv[2]
pct = int(sys.argv[3]) if len(sys.argv) > 3 else 100
smp = int(sys.argv[4]) if len(sys.argv) > 4 else 48
reset()

if part == 'mid':
    moss = mat('#6DB544', .9, .15, 0, .6, 9, mix='#8CCB52', mixscale=.5)
    ground(moss)
    put(home(), (4.6, 22, 0), .98, -.12)
    put(toadstool(), (-8.0, 17.5, 0), 1.25, .3, 0, -.06)
    put(toadstool(1, '#EE7A3C'), (-5.1, 15.6, 0), .72, 1.1, 0, .14)
    put(toadstool(), (-10.2, 15.4, 0), .5, 2, 0, -.2)
    put(toadstool(1, '#EE7A3C'), (9.7, 17.2, 0), .55, .4, 0, .1)
    g = greens()
    st = mat('#5E9A3A', .55, .1)
    rib = mat('#B7E07A', .5, .2)
    for x, y, h, b, m in [(-2.4, 20, 4.3, .5, 0), (-2.7, 20.2, 3.7, -.45, 2), (-2.5, 19.6, 2.9, .75, 1), (11.0, 18.5, 4.2, -.42, 1), (11.3, 18.2, 3.4, .5, 2), (10.8, 18, 2.6, -.8, 0)]:
        put(fern(h, g[m], st, b), (x, y, -.1), 1, .1)
    for x, y, h, f in [(-.55, 19, 2.6, 1), (.35, 18.6, 1.75, -1), (8.2, 16.2, 1.7, -1)]:
        e = put(fiddlehead(h, mat('#8CCB52', .45, .25, .2)), (x, y, -.1))
        e.scale = (f, 1, 1)
    # Giant leaves rising behind everything and leaning over the scene.
    for x, y, h, dx, w, m in [(-13.5, 25, 8.6, 4.2, 1.7, 1), (-13, 26, 7.2, -1.8, 1.6, 0), (-12.4, 24, 5.8, 5.6, 1.35, 2), (14.2, 26, 9, -4.4, 1.8, 3), (14.8, 25, 7, 1.4, 1.6, 0), (13.4, 24, 5.6, -5.4, 1.3, 2)]:
        leaf([(x, y, -.3), (x + dx * .12, y, h * .5), (x + dx * .5, y - .6, h * .92), (x + dx, y - 1.6, h * .8)], w, g[m], rib, .3, 12, .8)
    put(marigold(), (1.35, 17.3, 0), .62, -.15)
    put(marigold(), (-6.9, 13.9, -.1), .42, .2)
    for i in range(42):
        x, y = random.uniform(-12, 12), random.uniform(12, 20)
        ball((x, y, height(x, y) + .02), random.uniform(.12, .34), mat(random.choice(['#B7AFA0', '#9C968A', '#C9BFA8']), .8, .1), .7, .2, 20, i)
    light('#D6F0DC', .8, 3.4, (1, .88, .62), (48, 6, -34), 2.0, (-60, 0, -28))
    view(2048, 1152, 36)
elif part == 'far':
    hz = mat('#8CC96A', 1, .1, 0, .4, 1.2, mix='#A6D97C', mixscale=.3)
    ground(hz, .5)
    trunk = mat('#A27B52', .9, .05, 0, .7, 1.2, mix='#8C6844', mixscale=.5)
    for x, y, r in [(-30, 62, 3.6), (-13, 74, 2.8), (6.5, 80, 3.2), (24, 64, 3.9), (41, 76, 3.2), (-46, 78, 3.4)]:
        lathe([(r * 2.1, -2), (r * 1.3, 2.5), (r, 8), (r * .92, 20), (r * .9, 60)], trunk, 90,
              lambda r_, z, a: (r_ * (1 + .06 * math.sin(a * 11 + z * .15) + .1 * max(0, 1 - z / 9) * math.sin(a * 5)), z)).location = (x, y, 0)
    lf = [mat(c, .9, .2, 0, .5, 1.5) for c in ['#6CBF4A', '#86CF5C', '#54AB48', '#9AD66A']]
    for i in range(46):
        x = -48 + i * 2.1 + random.uniform(-1, 1)
        ball((x, random.uniform(50, 72), random.uniform(-.5, 2.2)), random.uniform(2.6, 4.8), random.choice(lf), .8, .2, 32, i)
    for i in range(26):
        ball((random.uniform(-50, 50), random.uniform(56, 82), random.uniform(25, 33)), random.uniform(4, 7.5), random.choice(lf), .62, .22, 32, i)
    light('#E6F6D8', 1.0, 3.2, (1, .9, .62), (46, 6, -34), 1.6, (-60, 0, -28))
    view(1024, 576, 36)
elif part == 'soil':
    wall(lambda x, z: (.1 * pnoise(x, z, .7, 3) + .07 * pnoise(x, z, 2.1, 9) + .035 * pnoise(x, z, 6, 5),
                       .5 + .8 * pnoise(x, z, .5, 21) + .35 * pnoise(x, z, 3, 7)), '#8A5530', '#B47A45')
    stones = [mat(c, .75, .1, 0, .2, 5) for c in ['#A98B6B', '#94775A', '#BFA17C', '#7D6550']]
    for i in range(120):
        r = .05 + .2 * random.random() ** 3.2
        x, z, m, q = random.random() * T, random.random() * T, random.choice(stones), random.uniform(.55, .85)
        wrapped(lambda a, b: ball((a, -.02, b), r, m, q, .15, 20, i), x, z)
    root = mat('#A8774A', .85, .05)
    for i in range(7):
        x, z, a = random.random() * T, random.random() * T, random.uniform(-.9, .9)
        pts = [(k * .22, .05 * math.sin(k * 1.3 + i), a * k * .2 + .1 * math.sin(k + i)) for k in range(6)]
        wrapped(lambda p, q: tube([(p + u, -.07 + v, q + w) for u, v, w in pts], [.035, .03, .026, .02, .014, .006], root), x, z)
    tile_view(1024)
elif part == 'bark':
    def groove(x, z):
        k = pnoise(x + .25 * math.sin(z * TAU / T * 2), z * .0 + z, .25, 2)
        g = abs(math.sin((x * 9 + 3.2 * pnoise(x, z, .6, 4) + k) * TAU / T * 1.0 + 0)) ** .5
        return .2 * g + .05 * pnoise(x, z, 4, 8), .15 + .7 * g + .5 * pnoise(x, z, 1.4, 5)
    wall(groove, '#6B4022', '#A9713F')
    tile_view(512)
elif part == 'leaves':
    wall(lambda x, z: (0, 0), '#1F5E33', '#1F5E33', 20)
    g, rib = greens(.1), mat('#B7E07A', .5, .2)
    for i in range(110):
        x, z, a, ln, m, y = random.random() * T, random.random() * T, random.uniform(-2.6, -.5), random.uniform(1.2, 1.9), random.choice(g), -.1 - i * .012
        wrapped(lambda p, q: leaf([(p, y, q), (p + math.cos(a) * ln * .5, y - .14, q + math.sin(a) * ln * .5), (p + math.cos(a) * ln, y - .02, q + math.sin(a) * ln)], .42, m, rib, .12, 6), x, z)
    tile_view(512)
elif part == 'turf':
    # The grass edge: x repeats every T, z 0 is the ground line; blades above it, turf hanging below.
    g = [mat(c, .5, .2, .1, thin=.25) for c in ['#4FA83B', '#6FBF3F', '#3E9A3A', '#8CCB52']]
    base = mat('#3C8F38', .8, .15, 0, .5, 8, mix='#57AC3E', mixscale=2)

    def blade(x, y, z, h, b, m, w):
        def f(u, v):
            return (x + b * v * v * abs(h) + (u - .5) * 2 * w * (1 - v) ** .7, y + abs(u - .5) * w, z + h * v)
        for dx in (-T, 0, T):
            if -.5 < x + dx < T + .5:
                x0, x = x, x + dx
                grid(f, 4, 10, m)
                x = x0
    for i in range(150):
        x = i * T / 150
        for dx in (-T, 0, T):
            if -.4 < x + dx < T + .4:
                ball((x + dx, .05, -.075 + .02 * math.sin(i * 1.7)), .1 + .03 * abs(math.sin(i * 2.3)), base, .85, .2, 16, i % 150)
    for i in range(330):
        x = i * T / 330 + random.uniform(-.01, .01)
        blade(x, -.08 - random.random() * .09, random.uniform(-.13, .04), -random.uniform(.08, .24) * (1 if i % 3 else 1.5), random.uniform(-.35, .35), random.choice(g), .022 + random.random() * .012)
        blade(x, -.02 - random.random() * .06, -.06, random.uniform(.1, .2) * (1 if i % 7 else 1.3), random.uniform(-.6, .6), random.choice(g), .018 + random.random() * .01)
    frame(0, -.5, T, .75, 1024 / T)
    light('#F2FFE6', .9, 3, (1, .92, .7), (40, 0, -30), 0)
elif part == 'canopy':
    # Leaves hanging into the top left corner (mirrored for the right); they sway in the wind.
    g, rib = greens(.45), mat('#B7E07A', .5, .2)
    for i, (x, z, a, ln, w) in enumerate([(-.2, 4.3, -1.25, 3.0, .55), (.5, 4.5, -.95, 2.9, .6), (-.4, 3.4, -.75, 2.2, .5), (1.6, 4.6, -.7, 2.6, .55), (2.9, 4.6, -.85, 1.7, .42), (.9, 4.7, -1.5, 1.7, .45)]):
        leaf([(x, -i * .2, z), (x + math.cos(a) * ln * .5 + .15, -i * .2 - .3, z + math.sin(a) * ln * .42), (x + math.cos(a) * ln, -i * .2 - .1, z + math.sin(a) * ln)], w, g[i % 4], rib, .2, 10, .8)
    frame(0, 0, 4.5, 4, 128)
    light('#E2F6D0', .8, 3.4, (1, .9, .65), (48, 6, -34), 2.2, (-60, 0, -28))
elif part in ('tuft', 'sprout', 'bloom'):
    # Small plants that stand on the ground and sway: grass, a fern and a marigold.
    if part == 'tuft':
        g = [mat(c, .45, .2, .15, thin=.35) for c in ['#4FA83B', '#7CCB3E', '#3E9A3A', '#5DB53A']]
        for i in range(17):
            x, h, b = .9 + (i - 8) * .035, random.uniform(.8, 1.6), (i - 8) * .06 + random.uniform(-.12, .12)
            leaf([(x, -.02 * i, -.05), (x + b * .35 * h, -.02 * i, h * .55), (x + b * h, -.02 * i, h)], .075, g[i % 4], None, .4, 2, .55)
    elif part == 'sprout':
        g, st = greens(), mat('#5E9A3A', .55, .1)
        for h, b, m, y in [(1.7, .42, 0, 0), (1.55, -.45, 2, .1), (1.05, .8, 1, -.2), (1.0, -.85, 0, -.2)]:
            put(fern(h, g[m], st, b), (.9, y, -.05))
    else:
        put(marigold(), (.9, 0, 0), .4)
        leaf([(.9, 0, 0), (.6, -.1, .35), (.25, -.1, .3)], .13, greens()[0], None, .3, 4)
        leaf([(.9, 0, .1), (1.2, -.1, .5), (1.5, -.1, .45)], .12, greens()[1], None, .3, 4)
    frame(0, 0, 1.8, 1.8, 128)
    light('#E2F6D0', .8, 3.4, (1, .9, .65), (48, 6, -34), 1.6, (-60, 0, -28))
elif part == 'cloud':
    cl = mat('#FFFFFF', 1, .4)
    for x, z, r in [(2, .75, .72), (1.15, .6, .5), (2.85, .62, .55), (3.45, .5, .33), (.6, .48, .3)]:
        ball((x, 0, z), r, cl, .8, .08, 48)
    frame(0, 0, 4, 1.6, 96)
    light('#EAF6FF', .95, 2.2, (1, .93, .8), (40, 6, -34), 0)
else:
    sys.exit(f'no part {part}')
render(out, pct, smp)
