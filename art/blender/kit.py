"""Shared Blender helpers for the 3D biome art. Run with the free `bpy` module: see README.md."""
import math
import random

import bpy  # first: it brings the other Blender modules
import addon_utils
import bmesh
from mathutils import Vector, noise

TAU = math.tau


def lin(h):
    v = [int(h.lstrip('#')[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [(c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4) for c in v] + [1]


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    addon_utils.enable('cycles')
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 6
    sc.view_settings.view_transform = 'Standard'
    sc.render.film_transparent = True
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA'
    random.seed(7)


def mat(hexc, rough=.62, sss=.12, coat=0, bump=0, scale=6, thin=0, mix=None, mixscale=3, emit=0):
    """A soft clay-like material. `thin` lets light shine through (leaves), `mix` mottles in a second colour."""
    m = bpy.data.materials.new('m')
    m.use_nodes = True
    n, L = m.node_tree.nodes, m.node_tree.links
    b = n.get('Principled BSDF')
    b.inputs['Base Color'].default_value = lin(hexc)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Subsurface Weight'].default_value = sss
    b.inputs['Subsurface Radius'].default_value = (.4, .25, .15)
    b.inputs['Coat Weight'].default_value = coat
    if emit:
        b.inputs['Emission Color'].default_value = lin(hexc)
        b.inputs['Emission Strength'].default_value = emit
    col = None
    if mix:
        t = n.new('ShaderNodeTexNoise')
        t.inputs['Scale'].default_value = mixscale
        t.inputs['Detail'].default_value = 3
        r = n.new('ShaderNodeMapRange')
        r.inputs['From Min'].default_value, r.inputs['From Max'].default_value = .4, .62
        x = n.new('ShaderNodeMix')
        x.data_type = 'RGBA'
        x.inputs[6].default_value, x.inputs[7].default_value = lin(hexc), lin(mix)
        L.new(t.outputs['Fac'], r.inputs['Value'])
        L.new(r.outputs['Result'], x.inputs[0])
        L.new(x.outputs[2], b.inputs['Base Color'])
        col = x.outputs[2]
    if bump:
        t = n.new('ShaderNodeTexNoise')
        t.inputs['Scale'].default_value = scale
        t.inputs['Detail'].default_value = 4
        u = n.new('ShaderNodeBump')
        u.inputs['Strength'].default_value = bump
        u.inputs['Distance'].default_value = .1
        L.new(t.outputs['Fac'], u.inputs['Height'])
        L.new(u.outputs['Normal'], b.inputs['Normal'])
    if thin:
        tr = n.new('ShaderNodeBsdfTranslucent')
        tr.inputs['Color'].default_value = lin(hexc)
        if col:
            L.new(col, tr.inputs['Color'])
        ms = n.new('ShaderNodeMixShader')
        ms.inputs[0].default_value = thin
        L.new(b.outputs[0], ms.inputs[1])
        L.new(tr.outputs[0], ms.inputs[2])
        L.new(ms.outputs[0], n.get('Material Output').inputs['Surface'])
    return m


def link(o):
    bpy.context.scene.collection.objects.link(o)
    return o


def grid(f, nu, nv, m, closed=False):
    vs = [f(i / nu, j / nv) for j in range(nv + 1) for i in range(nu + 1)]
    w = nu + 1
    fs = [(j * w + i, j * w + i + 1, (j + 1) * w + i + 1, (j + 1) * w + i) for j in range(nv) for i in range(nu)]
    me = bpy.data.meshes.new('g')
    me.from_pydata(vs, [], fs)
    me.materials.append(m)
    if closed:
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(me)
        bm.free()
    for p in me.polygons:
        p.use_smooth = True
    return link(bpy.data.objects.new('g', me))


def spline(p, k=6):
    """Catmull-Rom through profile points, for rounded lathes."""
    q, o = [p[0]] + list(p) + [p[-1]], []
    for i in range(1, len(q) - 2):
        for j in range(k):
            t = j / k
            o.append(tuple(.5 * (2 * q[i][c] + (q[i + 1][c] - q[i - 1][c]) * t
                                 + (2 * q[i - 1][c] - 5 * q[i][c] + 4 * q[i + 1][c] - q[i + 2][c]) * t * t
                                 + (3 * q[i][c] - q[i - 1][c] - 3 * q[i + 1][c] + q[i + 2][c]) * t ** 3)
                           for c in range(len(p[0]))))
    return o + [p[-1]]


def lathe(prof, m, n=72, disp=None):
    prof = [(max(.01, r), z) for r, z in spline(prof)]

    def f(u, v):
        k = v * (len(prof) - 1)
        i = min(int(k), len(prof) - 2)
        t = k - i
        r, z = (prof[i][c] * (1 - t) + prof[i + 1][c] * t for c in (0, 1))
        a = u * TAU
        if disp:
            r, z = disp(r, z, a)
        return (r * math.cos(a), r * math.sin(a), z)
    return grid(f, n, len(prof) - 1, m, True)


def tube(pts, r, m, closed=False):
    """A round tube through points; `r` is one radius or one per point."""
    cu = bpy.data.curves.new('t', 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = 1
    cu.bevel_resolution = 6
    cu.use_fill_caps = True
    s = cu.splines.new('BEZIER')
    s.bezier_points.add(len(pts) - 1)
    for i, (p, q) in enumerate(zip(s.bezier_points, pts)):
        p.co = q
        p.radius = r[i] if isinstance(r, (list, tuple)) else r
        p.handle_left_type = p.handle_right_type = 'AUTO'
    s.use_cyclic_u = closed
    cu.materials.append(m)
    return link(bpy.data.objects.new('t', cu))


def ball(loc, r, m, squash=1, nz=0, seg=40, seed=0):
    off = Vector(loc) * .37 + Vector((seed, seed, 0))

    def f(u, v):
        a, b = u * TAU, (v - .5) * math.pi
        d = Vector((math.cos(b) * math.cos(a), math.cos(b) * math.sin(a), math.sin(b)))
        k = r * (1 + nz * noise.noise(d * 2.2 + off) + nz * .45 * noise.noise(d * 6 + off))
        return (loc[0] + d.x * k, loc[1] + d.y * k, loc[2] + d.z * k * squash)
    return grid(f, seg, seg // 2, m, True)


def put(os, loc=(0, 0, 0), s=1, rz=0, rx=0, ry=0):
    e = link(bpy.data.objects.new('e', None))
    e.location, e.scale, e.rotation_euler = loc, (s, s, s), (rx, ry, rz)
    for o in os:
        o.parent = e
    return e


def leaf(path, width, m, rib=None, fold=.25, veins=9, tip=.75, cup=.0):
    """A leaf along a 3D path: pointed tip, folded at the midrib, ribbed by its veins."""
    pts = [Vector(p) for p in spline(path, 10)]
    up = Vector((0, -1, .35)).normalized()

    def f(u, v):
        k = v * (len(pts) - 1)
        i = min(int(k), len(pts) - 2)
        p = pts[i].lerp(pts[i + 1], k - i)
        t = (pts[i + 1] - pts[i]).normalized()
        side = t.cross(up).normalized()
        nrm = side.cross(t).normalized()
        x = (u - .5) * 2
        w = width * (math.sin(math.pi * min(1, v ** tip * .97 + .02)) ** .75)
        rip = .035 * width * math.sin((v * veins - abs(x) * 1.6) * TAU) * min(1, abs(x) * 3) * (1 - v)
        return tuple(p + side * x * w + nrm * (abs(x) * fold * w + rip - cup * x * x * w))
    o = [grid(f, 24, 80, m)]
    if rib:
        n = len(pts)
        idx = list(range(0, n, 6))
        o.append(tube([tuple(pts[i] - Vector((0, .015, 0))) for i in idx], [.045 * width * (1 - i / n) + .008 for i in idx], rib))
    return o


def frame(x0, z0, w, h, px, y=-40):
    """An orthographic front view of x0..x0+w by z0..z0+h, `px` pixels per unit."""
    sc = bpy.context.scene
    cam = bpy.data.cameras.new('c')
    cam.type = 'ORTHO'
    cam.ortho_scale = max(w, h)
    co = link(bpy.data.objects.new('c', cam))
    co.location, co.rotation_euler = (x0 + w / 2, y, z0 + h / 2), (math.pi / 2, 0, 0)
    sc.camera = co
    sc.render.resolution_x, sc.render.resolution_y = round(w * px), round(h * px)


def view(w, h, lens=35, z=1.15, y=-4, shift=0):
    """The ant's-eye camera: level, close to the ground."""
    sc = bpy.context.scene
    cam = bpy.data.cameras.new('c')
    cam.lens, cam.shift_y = lens, shift
    co = link(bpy.data.objects.new('c', cam))
    co.location, co.rotation_euler = (0, y, z), (math.pi / 2, 0, 0)
    sc.camera = co
    sc.render.resolution_x, sc.render.resolution_y = w, h


def light(sky='#CFE9F2', fill=.85, sun=3.6, col=(1, .86, .66), rot=(50, 8, -38), rim=1.7, rimrot=(-62, 0, -25), soft=.09):
    sc = bpy.context.scene
    w = bpy.data.worlds.new('w')
    sc.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    bg.inputs[0].default_value, bg.inputs[1].default_value = lin(sky), fill
    for e, c, r in ((sun, col, rot), (rim, (1, .78, .55), rimrot)):
        if not e:
            continue
        d = bpy.data.lights.new('s', 'SUN')
        d.energy, d.color, d.angle = e, c, soft
        o = link(bpy.data.objects.new('s', d))
        o.rotation_euler = [math.radians(a) for a in r]


def render(out, pct=100, samples=48):
    sc = bpy.context.scene
    sc.render.resolution_percentage = pct
    sc.cycles.samples = samples
    sc.render.filepath = out
    bpy.ops.render.render(write_still=True)
