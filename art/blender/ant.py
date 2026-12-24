"""The Little Adventurer 2.0 ant in 3D: python ant.py <anim> <frame> <team> <out.png> [percent] [samples].

One unit is about 100 px of the reference sheet. The ant faces +x; the camera looks along +y.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *  # noqa: E402,F403

ANIMS = {'idle': 8, 'walk': 8, 'aim': 1, 'hop': 1, 'ko': 1}
TEAM = {'blue': ('#0072B2', '#00527F'), 'amber': ('#E69F00', '#A66F00')}
TURN = math.radians(-24)  # the ant turns a little to the viewer, so its face shows

V = Vector


def rot(p, a):
    """Turns a point about the y axis: positive a tips the front up."""
    c, s = math.cos(a), math.sin(a)
    return V((p[0] * c - p[2] * s, p[1], p[0] * s + p[2] * c))


def knee(a, b, l1, l2, out):
    """Two-bone leg: where the knee goes between hip a and foot b, bending to `out`."""
    d = b - a
    n = min(d.length, (l1 + l2) * .999)
    k = (l1 * l1 - l2 * l2 + n * n) / (2 * n)
    h = math.sqrt(max(0, l1 * l1 - k * k))
    u = d.normalized()
    o = (out - u * out.dot(u)).normalized()
    return a + u * k + o * h


def build(anim, i, team):
    n = ANIMS[anim]
    ph = i / n * TAU
    skin = mat('#CC5F26', .45, .12, .2, mix='#D66C2E', mixscale=1.2)
    dark = mat('#A3441D', .55, .2, .1)
    line = mat('#8A3817', .6, .1)
    cloth = mat(TEAM[team][0], .65, .08, 0, .12, 26)
    cloth2 = mat(TEAM[team][1], .65, .08)
    white = mat('#FFF8EC', .25, .1, .6)
    iris = mat('#5A2A17', .15, 0, 1)
    pupil = mat('#1E0F12', .1, 0, 1)
    ink = mat('#4A2418', .5, 0)
    blush = mat('#EE9A5E', .6, .2)
    mouth = mat('#5A1E2A', .5, 0)
    tongue = mat('#E8456B', .4, .2)
    badge = mat('#FFFFFF', .5, .1)

    # Pose: body lift and pitch, head nod, gaster wag, blink, feet and hands.
    lift, pitch, nod, wag, blink = 0.0, 0.0, 0.0, 0.0, 0.0
    feet = [(-1.95, -.75), (1.55, -.75), (-.55, .75), (.75, .75)]
    up = [0, 0, 0, 0]
    hands = [(1.75, -.95, 1.35), (2.3, .75, 1.95)]
    if anim == 'idle':
        lift, nod, wag = .07 * math.sin(ph), .035 * math.sin(ph - .6), .05 * math.sin(ph + .8)
        blink = 1 if i == 5 else 0
        hands = [(x, y, z + .09 * math.sin(ph - .4)) for x, y, z in hands]
    elif anim == 'walk':
        # Diagonal pairs: a foot slides back for half the cycle, then swings forward.
        for j, off in enumerate((0, .5, .5, 0)):
            t = (i / n + off) % 1
            swing = t >= .5
            s = (t - .5) * 2 if swing else t * 2
            feet[j] = (feet[j][0] + (-.55 + 1.1 * s if swing else .55 - 1.1 * s), feet[j][1])
            up[j] = .55 * math.sin(math.pi * s) if swing else 0
        lift, pitch, nod, wag = .1 * abs(math.sin(ph)), .03 * math.sin(ph * 2), .05 * math.sin(ph * 2 - 1), .08 * math.sin(ph)
        hands = [(1.75 + .4 * math.sin(ph), -.95, 1.45), (2.2 - .4 * math.sin(ph), .75, 1.85)]
    elif anim == 'aim':
        pitch, nod, hands = .08, .06, [(3.75, -.75, 3.0), (2.1, .8, 1.9)]
    elif anim == 'hop':
        lift, pitch, wag, nod = .9, .28, -.2, -.1
        feet, up = [(-2.3, -.75), (.9, -.75), (-1.3, .75), (.2, .75)], [.9, 1.0, 1.1, 1.1]
        hands = [(3.6, -.9, 2.9), (3.7, .8, 3.5)]
    elif anim == 'ko':
        lift, pitch, nod, blink = -1.05, -.05, -.35, 1
        feet = [(-2.6, -.95), (2.1, -.95), (-1.2, .9), (1.4, .9)]
        hands = [(2.2, -1.1, .3), (2.9, .9, .3)]

    hip = V((0, 0, 2.5 + lift))
    B = lambda p: hip + rot(V(p) - V((0, 0, 2.5)), pitch)  # noqa: E731
    o = []

    def part(obj, at, ry=0.0):
        obj.location, obj.rotation_euler = at, (0, -ry, 0)
        o.append(obj)

    # Gaster: an egg along x with a pointed tail, thin seams and the team badge on its near side.
    g_at, g_a = B((-1.75, 0, 2.55)), pitch + .1 + wag
    prof = [(.02, 1.55), (.62, 1.4), (1.05, .95), (1.24, .3), (1.18, -.35), (.93, -1.0), (.5, -1.55), (.02, -1.95)]
    g = lathe(prof, skin, 72)
    g.rotation_euler = (0, math.pi / 2 - g_a, 0)
    g.location = g_at
    o.append(g)
    for z, r in ((.72, 1.15), (.02, 1.25), (-.62, 1.1), (-1.15, .84)):
        k = tube([(r * math.cos(t), r * math.sin(t), z) for t in [j * TAU / 16 for j in range(16)]], .022, line, True)
        k.rotation_euler, k.location = g.rotation_euler, g_at
        o.append(k)
    at = g_at + rot((-.3, 0, .22), g_a)
    for r, y, m in ((.52, -1.13, badge), (.37, -1.27, cloth)):
        if m is cloth and team == 'amber':
            pts = [(at.x + .25 * math.cos(a), y - .09, at.z + .25 * math.sin(a) - .04) for a in (math.pi / 2, math.pi * 7 / 6, -math.pi / 6)]
            me = bpy.data.meshes.new('tri')
            me.from_pydata(pts, [], [(0, 1, 2)])
            me.materials.append(m)
            o.append(link(bpy.data.objects.new('tri', me)))
            o.append(tube(pts, .075, m, True))
            o[-1].data.splines[0].bezier_points[0].handle_left_type = 'VECTOR'
            for p in o[-1].data.splines[0].bezier_points:
                p.handle_left_type = p.handle_right_type = 'VECTOR'
        else:
            b = ball((0, 0, 0), r, m)
            b.scale, b.location = (1, .36 if m is badge else .16, 1), (at.x, y, at.z)
            o.append(b)
    part(ball((0, 0, 0), .52, skin), B((-.15, 0, 2.5)))
    th = ball((0, 0, 0), .74, skin)
    th.scale = (1.05, .92, .9)
    part(th, B((.72, 0, 2.75)), pitch + .3)
    o.append(tube([tuple(B((.95, 0, 3.0))), tuple(B((1.35, 0, 3.4))), tuple(B((1.6, 0, 3.8)))], .3, skin))

    # Legs and shoes: far ones first, a little darker.
    for j, (hx, hy) in enumerate([(-.35, -.35), (.45, -.45), (-.2, .35), (.35, .4)]):
        a = B((hx, hy, 2.3))
        f = V((feet[j][0], feet[j][1], .3 + up[j]))
        k = knee(a, f, 1.35, 1.35, V((1 if feet[j][0] > hx else -1, 0, .75)))
        m = skin if hy < 0 else dark
        o.append(tube([tuple(a), tuple(a.lerp(k, .5)), tuple(k)], [.2, .23, .2], m))
        o.append(tube([tuple(k), tuple(k.lerp(f, .5)), tuple(f)], [.2, .22, .22], m))
        o.append(ball(tuple(k), .215, m, 1, 0, 24))
        s = ball((0, 0, 0), .36, m)
        s.scale, s.location = (1.25, .85, .66), (f.x + .14, f.y, f.z - .06)
        o.append(s)

    # Arms with mitten hands.
    for (hx, hy, hz), sy in zip(hands, (-1, 1)):
        a = B((.95, .6 * sy, 3.0))
        h = V((hx, hy, hz + lift))
        k = knee(a, h, 1.15, 1.15, V((-.25, sy * .5, -1)))
        m = skin if sy < 0 else dark
        o.append(tube([tuple(a), tuple(a.lerp(k, .5)), tuple(k)], [.15, .18, .15], m))
        o.append(tube([tuple(k), tuple(k.lerp(h, .5)), tuple(h)], [.15, .17, .15], m))
        d = (h - k).normalized()
        o.append(ball(tuple(h + d * .12), .26, m, .92, 0, 24))
        fingers = [(.0, 0)] if anim == 'aim' and sy < 0 else [(-.5, .75), (.0, .9), (.5, .75)]
        for fa, ln in fingers:
            u = rot(d, fa)
            e = h + d * .15 + u * (.62 if anim == 'aim' and sy < 0 else .3 * ln)
            o.append(tube([tuple(h + d * .1), tuple(e)], .1, m))
        o.append(tube([tuple(h), tuple(h + rot(d, .9) * .3 + V((0, -.12, 0)))], .095, m))

    # Head: everything on it hangs from one empty.
    H = []
    hd = ball((0, 0, 0), 1.32, skin, 1, 0, 64)
    hd.scale = (1.06, 1, .96)
    H.append(hd)
    sn = ball((0, 0, 0), .5, skin)
    sn.scale, sn.location = (.9, 1, .8), (1.12, 0, -.32)
    H.append(sn)

    def on(az, el, r=1.0):
        return V((1.4 * math.cos(el) * math.cos(az), 1.32 * math.cos(el) * math.sin(az), 1.27 * math.sin(el))) * r

    def stuck(obj, az, el, sc, r=1.0):
        obj.scale, obj.location, obj.rotation_euler = sc, on(az, el, r), (0, -el, az)
        H.append(obj)
    for sy in (-1, 1):
        az = .82 * sy
        if blink:
            pts = [on(az + t * .3, .13 - .12 * (1 - t * t), 1.02) for t in (-1, -.5, 0, .5, 1)]
            H.append(tube([tuple(p) for p in pts], .05, ink))
        else:
            stuck(ball((0, 0, 0), .5, white), az, .14, (.3, .92, 1.08), .93)
            stuck(ball((0, 0, 0), .33, iris), az - .1 * sy, .12, (.3, .9, 1.1), 1.0)
            stuck(ball((0, 0, 0), .2, pupil), az - .1 * sy, .12, (.3, .9, 1.15), 1.055)
            stuck(ball((0, 0, 0), .1, white), az - .1 * sy - .07, .27, (.35, 1, 1), 1.085)
        pts = [on(az + t * .28, .62 + .07 * (1 - t * t) + (.06 if anim == 'aim' else 0) * t * sy, 1.0) for t in (-1, 0, 1)]
        H.append(tube([tuple(p) for p in pts], [.035, .07, .035], ink))
        stuck(ball((0, 0, 0), .2, blush), .98 * sy, -.35, (.15, 1.2, .8), .98)
    if anim == 'ko':
        pts = [on(-.35 + t * .22, -.62 + .05 * math.sin(t * 5), 1.04) for t in (-1, -.5, 0, .5, 1)]
        H.append(tube([tuple(p) for p in pts], .045, ink))
    else:
        # An open smile: a dark crescent with a tongue, under a line that turns up at the ends.
        def smile(u, v):
            t = (u - .5) * 2
            return tuple(on(-.4 + t * .4, -.5 + .16 * t * t - .3 * v * (1 - t * t), 1.045))
        H.append(grid(smile, 20, 8, mouth))

        def tongue_at(u, v):
            t = (u - .5) * 2
            return tuple(on(-.4 + t * .24, -.66 - .13 * v * (1 - t * t), 1.055))
        H.append(grid(tongue_at, 12, 4, tongue))
        for q in (0, 1):
            H.append(tube([smile(k / 10, q) for k in range(11)], .03, ink))
    # Cap: a dome tipped back, a brim to the front, a button and seams.
    C = []

    def dome(u, v):
        a, b = u * TAU, v * math.pi / 2
        return (1.44 * math.cos(b) * math.cos(a), 1.38 * math.cos(b) * math.sin(a), 1.18 * math.sin(b))
    C.append(grid(dome, 64, 20, cloth, True))

    def brim(u, v):
        a = (u - .5) * 2.1
        r = 1.36 + .95 * v * math.cos(a * .72) ** .6
        return (r * math.cos(a), r * math.sin(a) * .98, .04 - .12 * v * v - .16 * a * a * v + .05)
    br = grid(brim, 40, 10, cloth)
    sd = br.modifiers.new('s', 'SOLIDIFY')
    sd.thickness = .1
    C.append(br)
    C.append(tube([(1.4 * math.cos(a), 1.36 * math.sin(a), .06) for a in [(j / 8 - .5) * 2.1 for j in range(9)]], .045, cloth2))
    C.append(ball((0, 0, 1.18), .14, cloth2))
    for a in (0, math.pi / 3, -math.pi / 3):
        C.append(tube([(1.45 * math.cos(t) * math.cos(a), 1.39 * math.cos(t) * math.sin(a), 1.19 * math.sin(t)) for t in [j / 8 * math.pi for j in range(9)]], .018, cloth2))
    cap = put(C, (-.16, 0, .48), 1, 0, 0, -.3)
    # Antennae come through the cap, elbowed, with club tips.
    droop = -.55 if anim == 'ko' else 0
    for sy, dx in ((-1, 0), (1, .25)):
        w = .1 * math.sin(ph + sy) + droop
        a, b = V((.3 + dx, .42 * sy, 1.45)), V((.24 + dx - w * .4, .52 * sy, 2.2 + w * .5))
        H.append(tube([tuple(a), tuple(a.lerp(b, .5)), tuple(b)], .085, dark))
        e = b + V((1.0, .1 * sy, .26 + .14 * sy + w * 1.6))
        H.append(tube([tuple(b), tuple(b.lerp(e, .5)), tuple(e)], [.1, .15, .19], skin))
        H.append(ball(tuple(e), .19, skin, 1, 0, 24))
        H.append(ball(tuple(b), .1, skin, 1, 0, 16))
    head = put(H + [cap], B((1.95, 0, 4.5)), 1.12, 0, 0, -(pitch + nod))
    o.append(head)

    # Neckerchief: a rolled band, a front flap and two tails behind.
    ring = [B((1.32 + .62 * math.cos(t), .72 * math.sin(t), 3.42 + .3 * math.cos(t) * .9)) for t in [j * TAU / 12 for j in range(12)]]
    o.append(tube([tuple(p) for p in ring], .17, cloth, True))

    def flap(u, v):
        w = (u - .5) * 2 * (1 - v * .97)
        return tuple(B((1.72 + .28 * (1 - w * w) - .1 * v, -.12 + w * .72, 3.45 - 1.05 * v)))
    o.append(grid(flap, 16, 12, cloth))
    for dz, m in ((.32, cloth), (-.02, cloth2)):
        wv = .1 * math.sin(ph + dz * 4)
        o += leaf([tuple(B((.72, -.3, 3.45))), tuple(B((.2, -.42, 3.6 + dz + wv))), tuple(B((-.35, -.4, 3.62 + dz * 1.4 + wv)))], .24, m, None, .1, 2)
    return put([x for x in o if x.parent is None], (0, 0, 0), 1, TURN)


if __name__ == '__main__':
    anim, i, team, out = sys.argv[1], int(sys.argv[2]), sys.argv[3], sys.argv[4]
    reset()
    build(anim, i, team)
    # 140 x 100 art px as before: 8 units tall, feet on the bottom edge.
    frame(-5.1, -.02, 11.2, 8.0, 25)
    light('#DCEBFF', .62, 2.7, (1, .93, .8), (46, 8, -30), 1.4, (-62, 0, -28))
    render(out, int(sys.argv[5]) if len(sys.argv) > 5 else 100, int(sys.argv[6]) if len(sys.argv) > 6 else 48)
