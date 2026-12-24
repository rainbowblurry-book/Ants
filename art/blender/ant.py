"""The Little Adventurer 2.0 ant in 3D (OVR-061).

    python ant.py <out dir> <team> [name ...]        renders the frames (all of them without names)
    SAMPLES=64 SCALE=100 python ant.py ...           quality; SCALE is a percentage of the atlas size

One unit is about 100 px of the reference sheet. The ant faces +x; the camera looks along +y.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *  # noqa: E402,F403
from mathutils import Matrix  # noqa: E402

TEAM = {'blue': ('#0072B2', '#00527F'), 'amber': ('#E69F00', '#A66F00')}
# The arm points at these angles; src/render/sprites.ts picks the nearest.
AIM_DEG = (-20, 10, 40, 60, 80)
FEET = [(-1.95, -.75), (1.55, -.75), (-.55, .75), (.75, .75)]
SIDE_TURN, FRONT_TURN = -24, -52  # degrees the ant turns to the viewer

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


def wave(k, n, off=0.0):
    return math.sin(k / n * TAU + off)


def side(name, k=0, a=0):
    """A side pose: body lift, pitch, nod, gaster wag, feet, how high each is lifted, hands, face."""
    p = dict(lift=0.0, pitch=0.0, nod=0.0, wag=0.0, feet=list(FEET), up=[0, 0, 0, 0], face='smile', ph=0.0,
             hands=[(1.75, -.95, 1.35), (2.3, .75, 1.95)], point=None, elbow=None, spin=0.0, yaw=0.0, turn=SIDE_TURN, grip='mitt')
    if name in ('idle', 'blink'):
        n = 8
        p.update(lift=.07 * wave(k, n), nod=.035 * wave(k, n, -.6), wag=.05 * wave(k, n, .8), ph=k / n * TAU)
        p['hands'] = [(x, y, z + .09 * wave(k, n, -.4)) for x, y, z in p['hands']]
        if name == 'blink':
            p['face'] = 'blink'
    elif name == 'walk':
        # Diagonal pairs: a foot slides back for half the cycle, then swings forward.
        n = 8
        for q, off in enumerate((0, .5, .5, 0)):
            t = (k / n + off) % 1
            swing = t >= .5
            u = (t - .5) * 2 if swing else t * 2
            p['feet'][q] = (FEET[q][0] + (.15 if q == 0 else 0) + (-.65 + 1.3 * u if swing else .65 - 1.3 * u), FEET[q][1])
            p['up'][q] = .55 * math.sin(math.pi * u) if swing else 0
        p.update(lift=.1 * abs(wave(k, n)), pitch=.03 * wave(k * 2, n), nod=.05 * wave(k * 2, n, -1),
                 wag=.08 * wave(k, n), ph=k / n * TAU)
        p['hands'] = [(1.75 + .4 * wave(k, n), -.95, 1.45), (2.2 - .4 * wave(k, n), .75, 1.85)]
    elif name == 'aim':
        n = 4
        r = math.radians(a)
        b = .035 * wave(k, n)
        p.update(pitch=.05 + .06 * r, nod=.05 + .14 * r, face='focus', lift=b, ph=k / n * TAU, wag=.03 * wave(k, n, .8),
                 # The forearm points from an elbow held forward, so it passes under the chin, not over the face.
                 elbow=(2.35 + .25 * max(0, r), -1.25, 2.5 + b), hands=[(2.35 + .25 * max(0, r) + 1.2 * math.cos(r), -1.35, 2.5 + b + 1.2 * math.sin(r)), (2.1, .8, 1.9 + b)], point=r)
    elif name == 'hop':
        rise = k == 0
        p.update(lift=.5 if rise else .45, pitch=.2 if rise else -.06, wag=-.2 if rise else .12, nod=-.1,
                 face='joy' if rise else 'smile',
                 feet=[(-2.5, -.75), (.8, -.75), (-1.5, .75), (.1, .75)] if rise else [(-1.9, -.75), (1.75, -.75), (-.7, .75), (1.0, .75)],
                 up=[.35, .6, .5, .75] if rise else [.3, .25, .4, .35],
                 hands=[(3.4, -.9, 2.2), (3.5, .8, 2.9)] if rise else [(1.3, -2.2, 3.7), (2.4, 1.7, 3.9)])
    elif name == 'flip':
        # Tucked up small; the whole ant turns about its middle, backwards.
        p.update(lift=.35, pitch=.12, nod=-.45, wag=.35, face='joy', spin=k / 8 * TAU or 1e-6,
                 feet=[(-1.0, -.7), (.9, -.7), (-.6, .7), (.7, .7)], up=[1.15, 1.2, 1.25, 1.3],
                 hands=[(1.35, -.85, 1.5), (1.6, .8, 1.7)])
    elif name == 'ko':
        p.update(lift=-1.05, pitch=-.05, nod=-.35, face='dizzy', turn=SIDE_TURN,
                 feet=[(-2.6, -.95), (2.1, -.95), (-1.2, .9), (1.4, .9)], hands=[(2.2, -1.1, 1.4), (2.9, .9, 1.4)])
    return p


def hero(name):
    """The 3/4 poses: the body reared up, the face to the viewer."""
    p = side('idle')
    p.update(lift=0.0, pitch=.5, nod=-.5, wag=-.42, turn=FRONT_TURN, yaw=-20, feet=[(-1.5, -1.25), (1.5, -1.35), (-1.0, 1.3), (1.5, 1.35)])
    low = (.4, -1.05, 1.95)  # a hand on the hip
    if name == 'idle':
        p.update(hands=[low, (1.35, 2.35, 4.0)], face='smile', grip='open')
    elif name == 'cocky':
        p.update(hands=[low, (1.6, 1.95, 3.85)], face='cocky', grip='fist', nod=-.42)
    elif name == 'win':
        p.update(hands=[(1.2, -2.6, 4.9), (1.2, 2.6, 4.9)], face='joy', grip='fist', lift=.12)
    else:
        p.update(hands=[(1.5, -1.35, 1.6), (1.5, 1.3, 1.6)], face='oops', nod=-.62, lift=-.12)
    return p


def build(p, team, head_only=False):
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
    lids = mat('#B4532A', .5, .15)
    lift, pitch, nod, wag, face, ph = (p[q] for q in ('lift', 'pitch', 'nod', 'wag', 'face', 'ph'))
    feet, up, hands = p['feet'], p['up'], p['hands']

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
    bb = math.radians(-10 if p['turn'] == SIDE_TURN else 30)
    n = V((math.sin(bb) / 1.75, -math.cos(bb) / 1.24, 0)).normalized()
    at = g_at + rot((1.75 * math.sin(bb), 0, .22), g_a) + V((0, -1.2 * math.cos(bb), 0))
    face_on = math.atan2(n.x, -n.y)

    def disc(obj, out, sc):
        obj.scale, obj.location, obj.rotation_euler = sc, at + n * out, (0, 0, face_on)
        o.append(obj)
    disc(ball((0, 0, 0), .54, badge), -.1, (1, .36, 1))
    if team == 'blue':
        disc(ball((0, 0, 0), .37, cloth), .05, (1, .2, 1))
    else:
        tri = [(.24 * math.cos(a), 0, .24 * math.sin(a) - .04) for a in (math.pi / 2, math.pi * 7 / 6, -math.pi / 6)]
        me = bpy.data.meshes.new('tri')
        me.from_pydata(tri, [], [(0, 1, 2)])
        me.materials.append(cloth)
        disc(link(bpy.data.objects.new('tri', me)), .13, (1, 1, 1))
        edge = tube(tri, .08, cloth, True)
        for q in edge.data.splines[0].bezier_points:
            q.handle_left_type = q.handle_right_type = 'VECTOR'
        disc(edge, .13, (1, .6, 1))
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
        h = V((hx, hy, hz + (0 if p['elbow'] and sy < 0 else lift)))
        k = V(p['elbow']) if p['elbow'] and sy < 0 else knee(a, h, 1.15, 1.15, V((-.25, sy * .5, -1)))
        m = skin if sy < 0 else dark
        o.append(tube([tuple(a), tuple(a.lerp(k, .5)), tuple(k)], [.17, .2, .17], m))
        o.append(tube([tuple(k), tuple(k.lerp(h, .5)), tuple(h)], [.17, .19, .17], m))
        d = (h - k).normalized()
        o.append(ball(tuple(h + d * .12), .26, m, .92, 0, 24))
        pointing = p['point'] is not None and sy < 0
        grip = p['grip'] if sy > 0 or face == 'joy' else 'mitt'
        if pointing:
            fingers = [(0, .62)]
        elif grip == 'open':
            fingers = [(-.75, .42), (-.25, .52), (.25, .52), (.7, .42)]
        elif grip == 'fist':
            fingers = []
        else:
            fingers = [(-.5, .22), (0, .27), (.5, .22)]
        if grip == 'fist':
            o.append(ball(tuple(h + d * .2), .34, m, .95, 0, 24))
        side_v = V((0, -d.z, d.y)).normalized() if p['turn'] == FRONT_TURN else V((-d.z, 0, d.x)).normalized()
        for fa, ln in fingers:
            u = d * math.cos(fa) + side_v * math.sin(fa)
            o.append(tube([tuple(h + d * .1), tuple(h + d * .15 + u * ln)], .1, m))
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
    def stroke(pts, w=.05, m=ink):
        H.append(tube([tuple(on(a, e, 1.03)) for a, e in pts], w, m))
    arch = (-1, -.5, 0, .5, 1)
    for sy in (-1, 1):
        az = .72 * sy
        if face == 'blink' or (face == 'squint' and sy > 0):
            stroke([(az + t * .3, .13 - .12 * (1 - t * t)) for t in arch])
        elif face == 'joy':
            stroke([(az + t * .32, .08 + .2 * (1 - t * t)) for t in arch], .06)
        elif face == 'dizzy':
            stuck(ball((0, 0, 0), .5, white), az, .14, (.3, .92, 1.0), .93)
            pts = [(az + .026 * q * math.cos(q * .85) * .8, .14 + .026 * q * math.sin(q * .85)) for q in range(1, 15)]
            H.append(tube([tuple(on(a, e, 1.1)) for a, e in pts], .035, ink))
        else:
            big = 1.12 if face == 'oops' else 1.0
            look = -.1 * sy if p['turn'] == SIDE_TURN else -.09 * sy
            stuck(ball((0, 0, 0), .5, white), az, .14, (.3, .92 * big, 1.08 * big), .93)
            small = .8 if face == 'oops' else 1.0
            stuck(ball((0, 0, 0), .33 * small, iris), az + look, .12, (.3, .9, 1.1), 1.0)
            stuck(ball((0, 0, 0), .2 * small, pupil), az + look, .12, (.3, .9, 1.15), 1.055)
            stuck(ball((0, 0, 0), .1, white), az + look - .07, .27, (.35, 1, 1), 1.085)
            if face == 'cocky':
                # A lid over the top third of the eye.
                def lid(u, v, az=az):
                    t = (u - .5) * 2
                    top, bot = .62 - .1 * t * t, .27 - .02 * t * sy
                    return tuple(on(az + t * .43, top + (bot - top) * v, 1.075))
                H.append(grid(lid, 16, 8, lids))
                stroke([(az + t * .42, .265 - .02 * t * sy) for t in arch], .028)
        # Brows: calm, focused (down to the nose), smug (one up) or worried (up to the nose).
        slope = {'focus': .14, 'squint': .1, 'cocky': .05, 'oops': -.13}.get(face, 0)
        high = {'joy': .06, 'oops': .1}.get(face, 0) + (.13 if face == 'cocky' and sy > 0 else 0)
        stroke([(az + t * .28, .62 + high + .07 * (1 - t * t) + slope * t * sy) for t in (-1, 0, 1)], [.035, .07, .035])
        stuck(ball((0, 0, 0), .2, blush), 1.0 * sy, -.35, (.15, 1.2, .8), .98)
    # The mouth sits on the side that faces the viewer.
    mz = -.4 if p['turn'] == SIDE_TURN else 0.0
    my = -.5 if p['turn'] == SIDE_TURN else -.6
    if face == 'dizzy':
        stroke([(mz + t * .3, my - .1 + .05 * math.sin(t * 5)) for t in (-1, -.5, 0, .5, 1)], .045)
    elif face == 'oops':
        stuck(ball((0, 0, 0), .24, mouth), mz, my - .12, (.25, .85, 1.1), 1.03)
        stroke([(mz + .2 * math.cos(q / 12 * TAU), my - .12 + .22 * math.sin(q / 12 * TAU)) for q in range(13)], .03)
    elif face in ('focus', 'squint'):
        stroke([(mz + t * .3, my - .04 + .07 * t * t + .05 * t) for t in arch], .045)
        if face == 'squint':
            stuck(ball((0, 0, 0), .15, tongue), mz + .24, my - .06, (.4, .9, 1.2), 1.03)
    else:
        # An open smile: a dark crescent with a tongue, under a line that turns up at the ends.
        wide, deep = {'joy': (.46, .42), 'cocky': (.34, .22)}.get(face, (.4, .3))
        tilt = .1 if face == 'cocky' else 0

        def smile(u, v):
            t = (u - .5) * 2
            return tuple(on(mz + t * wide, my + .16 * t * t + tilt * t - deep * v * (1 - t * t), 1.045))
        H.append(grid(smile, 20, 8, mouth))

        def tongue_at(u, v):
            t = (u - .5) * 2
            return tuple(on(mz + t * wide * .6, my - deep * .55 - deep * .42 * v * (1 - t * t), 1.055))
        H.append(grid(tongue_at, 12, 4, tongue))
        for q in (0, 1):
            H.append(tube([smile(k / 10, q) for k in range(11)], .03, ink))
    if face == 'dizzy':
        gold = mat('#FFD978', .4, .1, .4)
        for q in range(3):
            a = q / 3 * TAU + .5
            pts = [(.27 * (1 if e % 2 == 0 else .45) * math.sin(e / 10 * TAU), 0, .27 * (1 if e % 2 == 0 else .45) * math.cos(e / 10 * TAU)) for e in range(10)]
            me = bpy.data.meshes.new('star')
            me.from_pydata(pts, [], [tuple(range(10))])
            me.materials.append(gold)
            st = link(bpy.data.objects.new('star', me))
            sd = st.modifiers.new('s', 'SOLIDIFY')
            sd.thickness, sd.offset = .12, 0
            bv = st.modifiers.new('b', 'BEVEL')
            bv.width = .04
            st.location, st.rotation_euler = (-.1 + 1.45 * math.cos(a), 1.3 * math.sin(a), 1.95 + .1 * math.sin(a)), (0, .3 * q, -math.radians(p['turn'] + p['yaw']))
            H.append(st)
    if face == 'oops':
        drop = ball((0, 0, 0), .2, mat('#9AD9F2', .1, 0, 1))
        stuck(drop, 1.18, .5, (.5, .8, 1.35), 1.08)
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
    droop = {'dizzy': -.55, 'oops': -.35, 'joy': .15}.get(face, 0) - (.6 if p['spin'] else 0)
    for sy, dx in ((-1, 0), (1, .25)):
        w = .1 * math.sin(ph + sy) + droop
        a, b = V((.3 + dx, .42 * sy, 1.45)), V((.24 + dx - w * .4, .52 * sy, 2.0 + w * .5))
        H.append(tube([tuple(a), tuple(a.lerp(b, .5)), tuple(b)], .085, dark))
        e = b + V((.95, .1 * sy, .2 + .12 * sy + w * 1.6))
        H.append(tube([tuple(b), tuple(b.lerp(e, .5)), tuple(e)], [.1, .15, .19], skin))
        H.append(ball(tuple(e), .19, skin, 1, 0, 24))
        H.append(ball(tuple(b), .1, skin, 1, 0, 16))
    head = put(H + [cap], B((1.95, 0, 4.5)), 1.12, 0, 0, -(pitch + nod))
    if p['yaw']:
        # The head alone looks further round to the viewer.
        head = put([head], (0, 0, 0))
        c = B((1.95, 0, 4.5))
        head.location = c - Matrix.Rotation(math.radians(p['yaw']), 3, 'Z') @ c
        head.rotation_euler = (0, 0, math.radians(p['yaw']))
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
    root = put([x for x in o if x.parent is None], (0, 0, 0), 1, math.radians(p['turn']))
    if head_only:
        for x in o:
            if x is not head:
                bpy.data.objects.remove(x, do_unlink=True)
        head.location, head.rotation_euler = (0, 0, 0), (0, .12, 0)
    if p['spin']:
        # Turn in the picture plane about the middle of the body.
        c = (0, 0, 3.6)
        root.location = (0, 0, -c[2])
        put([root], c, 1, 0, 0, -p['spin'])
    return root


SIDE_FRAMES = {
    **{f'side-idle-{k}': lambda k=k: side('idle', k) for k in range(8)},
    'side-blink-0': lambda: side('blink'),
    **{f'side-walk-{k}': lambda k=k: side('walk', k) for k in range(8)},
    **{f'side-aim{q}-{k}': lambda q=q, k=k: side('aim', k, AIM_DEG[q]) for q in range(len(AIM_DEG)) for k in range(4)},
    'side-hop-0': lambda: side('hop', 0),
    'side-hop-1': lambda: side('hop', 1),
    **{f'side-flip-{k}': lambda k=k: side('flip', k) for k in range(8)},
    'side-ko-0': lambda: side('ko'),
}
HERO_FRAMES = {f'hero-{n}': lambda n=n: hero(n) for n in ('idle', 'cocky', 'win', 'lose')}
FACE_FRAMES = {'face-cocky': 'cocky', 'face-aim': 'squint', 'face-oops': 'oops', 'face-dizzy': 'dizzy'}


def shoot(name, team, out, pct, samples):
    """One frame. Side and hero frames stand on the bottom edge; sizes are the atlas's (2 px per logical px)."""
    reset()
    big = name.endswith('@big')
    n = name.removesuffix('@big')
    if n in FACE_FRAMES:
        p = side('idle')
        p.update(face=FACE_FRAMES[n], turn=FRONT_TURN - 14, pitch=0, nod=0)
        build(p, team, True)
        frame(-2.4, -1.75, 4.9, 4.9, (480 if big else 128) / 4.9)
    elif n in HERO_FRAMES:
        build(HERO_FRAMES[n](), team)
        frame(-3.65, -.05, 7.2, 9.0, (560 if big else 320) / 9.0)
    else:
        build(SIDE_FRAMES[n](), team)
        # 9 px per unit in the game. A flip frame is a square about the body's middle.
        w = (96 if 'flip' in n else 88) / 9
        if 'flip' in n:
            frame(-w / 2, 3.6 - w / 2, w, w, 18)
        else:
            frame(-w / 2 + .15, -.02, w, 80 / 9, 18)
    light('#DCEBFF', .62, 2.7, (1, .93, .8), (46, 8, -30), 1.4, (-62, 0, -28))
    render(out, pct, samples)


if __name__ == '__main__':
    out, team = sys.argv[1], sys.argv[2]
    names = sys.argv[3:]
    if not names:
        names = [*SIDE_FRAMES, *HERO_FRAMES]
        names += [*FACE_FRAMES, 'face-aim@big', 'face-cocky@big'] if team == 'blue' else ['hero-cocky@big']
    for nm in names:
        shoot(nm, team, f'{out}/{nm}-{team}.png', int(os.environ.get('SCALE', 100)), int(os.environ.get('SAMPLES', 64)))
        print('frame', nm, team, flush=True)
