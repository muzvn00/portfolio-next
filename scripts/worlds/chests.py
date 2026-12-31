"""Seven chests, one for each skill, that open into something about that skill.

Pictures: blender --factory-startup -b -P chests.py -- out_folder samples [width] [id,id] [closed,open]
The site's model: blender --factory-startup -b -P chests.py -- web chests.glb [texture size] [id,id]
A chest stands at the origin and faces -y, on a base no wider than its stand in the
room (1.4). Everything that moves is a part() with its own hinge and its open place.
"""
import os
import sys
from collections import namedtuple
from contextlib import contextmanager
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
bpy.ops.wm.read_factory_settings(use_empty=True)
import kit
from medina import *

ARGS = sys.argv[sys.argv.index('--') + 1:]
WEB = ARGS[0] == 'web'  # fewer triangles, and one model instead of pictures
OUT, SPP = (Path(ARGS[1]), 64) if WEB else (Path(ARGS[0]), int(ARGS[1]))
WIDE = int(ARGS[2]) if len(ARGS) > 2 else 1024 if WEB else 1200
ONLY = ARGS[3].split(',') if len(ARGS) > 3 else None
STATES = ARGS[4].split(',') if len(ARGS) > 4 else ['closed', 'open']
S = setup(WIDE, WIDE * 3 // 4, SPP, exposure=.1)
rad = math.radians
few = lambda n, least=3: max(least, round(n * .5)) if WEB else n
if WEB:
    turned, curved, changed, cut = kit.lathe, kit.tube, kit.mod, kit.plate

    def lathe(profile, m, at=(0, 0, 0), seg=40, *a, **k): return turned(profile, m, at, seg if seg == 8 else max(8, min(28, round(seg * .55))), *a, **k)
    def ball(at, r, m, scale=(1, 1, 1), name='ball', seg=32, rot=(0, 0, 0)):
        n = max(4, seg // 5); return turned([(max(1e-4, r * math.sin(math.pi * i / n)), -r * math.cos(math.pi * i / n)) for i in range(n + 1)], m, at, max(6, round(seg * .5)), name, rot, scale)
    def tube(points, r, m, name='tube', cyclic=False, res=6): return curved(points, r, m, name, cyclic, 1 if r > .008 else 0)
    def mod(o, kind, **kw):
        if 'segments' in kw: kw['segments'] = 1
        return changed(o, kind, **kw)
    def plate(*a, **k):
        o = cut(*a, **k); o.data.bevel_resolution = 0; return o
    kit.lathe, kit.mod = lathe, mod


# ---------- materials ----------
def timber(name, dark, light, rough=.42):
    """One wood for each direction the grain can run."""
    out = []
    for axis in range(3):
        m = mat(f'{name} {axis}', light, rough, Coat_Weight=.25, Coat_Roughness=.3); n, b, t = nodes(m)
        far = n('VectorMath', {0: n('TexCoord').outputs['Object'], 1: n('CombineXYZ', {i: n.math('MULTIPLY', n('ObjectInfo').outputs['Random'], 7.) for i in range(3)}).outputs[0]}, operation='ADD').outputs[0]
        s = [26., 26., 26.]; s[axis] = 2.2
        g = n('TexNoise', {'Vector': n('Mapping', {'Vector': far, 'Scale': s}).outputs[0], 'Scale': 1.6, 'Detail': 7., 'Distortion': .5}).outputs[0]
        t.links.new(n.ramp(g, [(.30, dark), (.52, tuple((p + q) / 2 for p, q in zip(dark, light))), (.72, light)]), b.inputs['Base Color'])
        bump(n, b, g, .22, .006); out.append(m)
    return out


def aged(name, color, rough):
    m = mat(name, color, rough, 1.); n, b, t = nodes(m)
    g = n('TexNoise', {'Vector': n('TexCoord').outputs['Object'], 'Scale': 9., 'Detail': 6.}).outputs[0]
    t.links.new(n.mix(n.ramp(g, [(.35, (0, 0, 0)), (.7, (1, 1, 1))]), tuple(v * .55 for v in color), color), b.inputs['Base Color'])
    t.links.new(n.math('ADD', n.math('MULTIPLY', g, .28), rough - .14), b.inputs['Roughness']); return m


def skin(name, color, scale=130., rough=.55):
    m = mat(name, color, rough, Sheen_Weight=.15); n, b, t = nodes(m)
    bump(n, b, n('TexVoronoi', {'Vector': n('TexCoord').outputs['Object'], 'Scale': scale}).outputs[0], .3, .004); return m


def lit(name, color, power=.42): return mat(name, tuple(v * .75 for v in color), .4, emit=color, power=power)


walnut = timber('walnut', (.050, .019, .009), (.19, .080, .032))
thuya = timber('thuya', (.15, .050, .016), (.40, .165, .055))
lemon = timber('lemonwood', (.42, .25, .10), (.66, .44, .20))
gold = aged('aged brass', (.80, .50, .17), .30)
steel = aged('steel', (.52, .53, .55), .34)
black = aged('blued iron', (.062, .070, .085), .46)
inlay = tiled('marquetry', image('marquetry', zellige(pal=[(.022, .008, .005), (.13, .036, .011), (.235, .092, .030), (.44, .27, .11), (.05, .017, .008)])), 2.6, .38)
inlay.node_tree.nodes['Principled BSDF'].inputs['Coat Weight'].default_value = .15
green, blue, rust = (mat(n_, c, .32, Coat_Weight=.6) for n_, c in (('green enamel', (.010, .125, .095)), ('blue enamel', (.012, .050, .145)), ('rust enamel', (.42, .075, .022))))
saffron, cream, ink = mat('saffron', (.80, .36, .035), .45), mat('ivory', (.80, .71, .55), .5), mat('ink', (.022, .020, .026), .4)
velvet = mat('velvet', (.27, .012, .018), .9, Sheen_Weight=1.); lining = mat('lining', (.018, .085, .080), .95, Sheen_Weight=.6)
leather, tan = skin('green leather', (.012, .060, .048)), skin('tan leather', (.30, .115, .040))
TEAL, AMBER, ROSE, SKY = (.012, .42, .31), (.95, .34, .035), (.80, .095, .050), (.035, .22, .66)
g_teal, g_amber, g_rose, g_sky, g_cream = lit('glow teal', TEAL), lit('glow amber', AMBER), lit('glow rose', ROSE), lit('glow sky', SKY), lit('glow cream', (.90, .76, .55), .30)
g_line = lit('data', (.015, .95, .55), 2.6)
lamp = mat('check lamp', (1, .4, .05), .3, emit=(1, .30, .02), power=1.)


# ---------- moving parts ----------
PARTS = []
Part = namedtuple('Part', 'node pivot move turn grow inside when swing')


@contextmanager
def part(name, pivot=(0, 0, 0), move=(0, 0, 0), turn=(0, 0, 0), grow=False, when=(.18, .5), inside=False, swing=None):
    """What is built inside moves as one, about an axis (turn) and along a line (move).

    grow: it comes out of nothing while the chest opens. inside: nobody sees it while the
    chest is shut. when: its share of the opening. swing: carried by an arm (from, turn).
    """
    before = set(bpy.data.objects); yield
    e = bpy.data.objects.new(name, None); bpy.context.collection.objects.link(e); e.location = pivot
    for o in set(bpy.data.objects) - before - {e}:
        if not o.parent: o.parent = e; o.matrix_parent_inverse = Matrix.Translation(pivot).inverted()
    PARTS.append(Part(e, Vector(pivot), Vector(move), Vector(turn), grow, grow or inside, when, swing and (Vector(swing[0]), Vector(swing[1]))))


def about(turn, t): return Matrix.Rotation(turn.length * t, 4, turn.normalized()) if turn.length else Matrix()


def pose(t, whole=False):
    for e, pivot, move, turn, grow, _, _, swing in PARTS:
        e.location = pivot + (about(swing[1], t) @ swing[0] - swing[0] if swing else move * t)
        e.rotation_mode = 'QUATERNION'; e.rotation_quaternion = about(turn, t).to_quaternion(); e.scale = (max(t, .001) if grow and not whole else 1.,) * 3
        if grow and not whole: [setattr(o, 'hide_render', t == 0) for o in e.children_recursive]
    b = lamp.node_tree.nodes['Principled BSDF']; c = (.015, .80, .10, 1) if t else (.80, .09, .008, 1)
    b.inputs['Base Color'].default_value = b.inputs['Emission Color'].default_value = c; b.inputs['Emission Strength'].default_value = 2.6 if t else .5


# ---------- small carpentry ----------
def W(at, size, tone=walnut, bev=.010, rot=(0, 0, 0)):
    return box(at, size, tone[max(range(3), key=lambda i: size[i])] if isinstance(tone, list) else tone, bev, rot)


def rr(w, h, r, n=few(7)):
    """A rounded rectangle around the origin."""
    return [(sx * (w / 2 - r) + r * math.cos(a0 + math.pi / 2 * i / n), sy * (h / 2 - r) + r * math.sin(a0 + math.pi / 2 * i / n))
            for sx, sy, a0 in ((1, 1, 0), (-1, 1, math.pi / 2), (-1, -1, math.pi), (1, -1, math.pi * 1.5)) for i in range(n + 1)]


def slab(at, w, h, r, depth, m, holes=(), bev=.006, rot=up): return plate(rr(w, h, r), list(holes), max(depth - bev * 2, .001), m, at, rot, bev)


def words(s, at, size, m, depth=.006, rot=up):
    c = bpy.data.curves.new('words', 'FONT'); c.body = s; c.size = size; c.extrude = depth; c.bevel_depth = .001; c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.resolution_u = few(4, 2); c.offset = size * .012
    o = bpy.data.objects.new('words', c); bpy.context.collection.objects.link(o); c.materials.append(m); o.location = at; o.rotation_euler = rot; return o


def disc(at, r, depth, m, rot=up, seg=32, bev=.006):
    return lathe([(.0005, -depth / 2), (r - bev, -depth / 2), (r, -depth / 2 + bev), (r, depth / 2 - bev), (r - bev, depth / 2), (.0005, depth / 2)], m, at, seg, 'disc', rot, smooth=False)


def hoop(at, r, thick, m, rot=up, n=48):
    n = few(n, 10); q = Matrix.LocRotScale(Vector(at), __import__('mathutils').Euler(rot), None)
    return tube([q @ Vector((r * math.cos(a), r * math.sin(a), 0)) for a in np.linspace(0, math.tau, n, endpoint=False)], thick, m, cyclic=True, res=3)


def stud(at, r=.014, m=None, d=(1, .6, 1)): return ball(at, r, m or gold, d, 'stud', 12)


def star8(r, k=.62): return [((r if i % 2 == 0 else r * k) * math.cos(i / 16 * math.tau), (r if i % 2 == 0 else r * k) * math.sin(i / 16 * math.tau)) for i in range(16)]


def cog(r, teeth, hole):
    p = []
    for i in range(teeth):
        for q, s in ((-.30, .82), (-.19, 1.), (.19, 1.), (.30, .82)): a = (i + q) / teeth * math.tau; p.append((r * s * math.cos(a), r * s * math.sin(a)))
    return p, [[(hole * math.cos(a), hole * math.sin(a)) for a in np.linspace(0, math.tau, 24, endpoint=False)]]


def tick(at, s, m, depth=.012): return plate([(-.5 * s, .02 * s), (-.34 * s, .18 * s), (-.12 * s, -.05 * s), (.36 * s, .42 * s), (.52 * s, .27 * s), (-.12 * s, -.36 * s)], [], depth, m, at, bev=.002)


def corners(w, d, z0, z1, m=None, s=.09, t=.012):
    """Metal shoes on the eight corners of a box."""
    for sx in (-1, 1):
        for sy in (-1, 1):
            for z, k in ((z0, 1), (z1, -1)):
                x, y = sx * w / 2, sy * d / 2
                W((x - sx * s / 2, y + sy * t / 2, z + k * s / 2), (s + t, t, s), m or gold, .004); W((x + sx * t / 2, y - sy * s / 2, z + k * s / 2), (t, s, s), m or gold, .004)
                stud((x - sx * s / 2, y + sy * t, z + k * s / 2), .011)


# ---------- 1. frontend: a small theatre where a page puts itself together ----------
def frontend():
    W((0, 0, .05), (1.40, .78, .10)); W((0, 0, .125), (1.32, .72, .05), thuya); W((0, -.362, .125), (1.22, .012, .034), inlay, 0)
    for s in (-1, 1): W((s * .60, .02, .55), (.05, .62, .80)); W((s * .628, .02, .55), (.012, .46, .62), inlay, 0)
    W((0, .33, .55), (1.24, .04, .80)); W((0, .305, .55), (1.14, .01, .78), lining, 0); W((0, 0, .155), (1.16, .62, .02), thuya, 0)
    for s in (-1, 1):  # turned columns
        lathe([(.052, 0), (.052, .05), (.030, .07), (.040, .10), (.026, .13), (.034, .38), (.026, .64), (.040, .67), (.030, .70), (.052, .73), (.052, .79)], thuya[2], (s * .60, -.33, .15), 24)
        for z in (.225, .845): hoop((s * .60, -.33, z), .036, .008, gold, (0, 0, 0), 24)
    W((0, -.01, .965), (1.40, .80, .05)); W((0, -.01, 1.005), (1.46, .84, .035), gold, .008); W((0, -.335, .905), (1.14, .05, .08), thuya); W((0, -.362, .905), (1.08, .008, .045), inlay, 0)
    crest = [(-.70, 0), (.70, 0), (.68, .06), (.55, .08), (.46, .15), (.32, .17), (.24, .27), (.10, .31), (0, .40), (-.10, .31), (-.24, .27), (-.32, .17), (-.46, .15), (-.55, .08), (-.68, .06)]
    crest = crest[:2] + [((1 - q) ** 2 * a[0] + 2 * q * (1 - q) * b[0] + q * q * c[0], (1 - q) ** 2 * a[1] + 2 * q * (1 - q) * b[1] + q * q * c[1]) for a, b, c in (((.70, .03), (.50, .03), (.44, .13)), ((.44, .13), (.26, .13), (.20, .25)), ((.20, .25), (.05, .28), (0, .41)), ((0, .41), (-.05, .28), (-.20, .25)), ((-.20, .25), (-.26, .13), (-.44, .13)), ((-.44, .13), (-.50, .03), (-.70, .03))) for q in np.linspace(0, .9, 9)]
    plate(crest, [], .05, walnut[0], (0, -.33, 1.02)); plate([(x * .87, z * .83 + .022) for x, z in crest], [], .008, gold, (0, -.376, 1.02), bev=.003); plate([(x * .84, z * .79 + .028) for x, z in crest], [], .008, inlay, (0, -.383, 1.02), bev=.002)
    disc((0, -.392, 1.16), .086, .022, gold); plate(star8(.066), [], .012, rust, (0, -.406, 1.16), bev=.002)
    for s in (-1, 1): W((s * .572, -.335, .52), (.034, .05, .74), thuya); W((0, .02, 1.05), (1.24, .62, .06), walnut); stud((0, -.33, 1.46), .028, d=(1, 1, 1))
    for s in (-1, 1): lathe([(.03, 0), (.018, .03), (.035, .07), (.012, .11), (.001, .15)], gold, (s * .66, -.33, 1.02), 16)
    for s in (-1, 1):  # doors
        with part('door', (s * .555, -.345, .5), turn=(0, 0, s * rad(124)), when=(.18, .46)):
            x = s * .279; W((x, -.345, .515), (.548, .03, .70)); W((x, -.366, .515), (.44, .012, .60), thuya, .004); W((x, -.326, .515), (.44, .012, .60), inlay, 0)
            plate(horseshoe(.135, .20, z0=-.18), [], .010, inlay, (x, -.374, .46), bev=0); plate(horseshoe(.158, .20, z0=-.20), [horseshoe(.135, .20, z0=-.18)], .016, gold, (x, -.378, .46), bev=.003)
            plate(star8(.055), [], .010, gold, (x, -.384, .60), bev=.002)
            for q in (.25, .79): W((s * .49, -.366, q), (.13, .010, .035), gold, .003); stud((s * .44, -.372, q), .009)
            hoop((s * .055, -.392, .50), .034, .007, gold); stud((s * .055, -.378, .535), .016)
    # curtains drawn to the sides, and a valance
    for s in (-1, 1):
        v, f = [], []; nx, nz = few(60), few(14)
        for j in range(nz + 1):
            for i in range(nx + 1):
                a, c = i / nx, j / nz; w = .20 - .10 * math.sin(math.pi * min(1, c * 1.35)) ** 2 * (c < .74); v.append((s * (.565 - a * w), -.17 + .022 * math.sin(a * 44), .165 + .72 * (1 - c)))
        for j in range(nz):
            for i in range(nx): p = j * (nx + 1) + i; f.append((p, p + 1, p + nx + 2, p + nx + 1))
        obj('curtain', mesh('curtain', v, f, True), velvet); hoop((s * .53, -.17, .385), .058, .010, gold, (0, 0, 0), 24)
    for k in range(6): x = -.475 + k * .19; plate([(-.10, 0), (.10, 0), *[(.10 * math.cos(a), -.11 * math.sin(a)) for a in np.linspace(.05, math.pi - .05, 14)]], [], .02, velvet, (x, -.235 - .01 * (k % 2), .872), bev=.006)
    for k in range(7): stud((-.42 + k * .14, -.30, .178), .020, g_amber, (1, 1, 1))
    # the page
    Y = -.20
    with part('page', (0, -.05, .34), (0, -.26, .10), grow=True, when=(.36, .64)):
        slab((0, Y, .52), .84, .56, .03, .022, cream); slab((0, Y - .016, .765), .84, .070, .025, .016, ink)
        for k, m in enumerate((g_rose, g_amber, g_teal)): disc((-.375 + k * .035, Y - .028, .765), .011, .006, m, seg=16, bev=.001)
        slab((.06, Y - .028, .765), .52, .034, .016, .006, cream, bev=.002)
        with part('hero', (-.14, Y, .59), (0, -.07, 0), when=(.58, .80)): slab((-.14, Y - .022, .605), .50, .19, .018, .016, g_teal); [slab((-.24 - q * .025, Y - .036, .655 - q * .042), .24 - q * .05, .020, .009, .006, cream, bev=.002) for q in range(2)]; slab((-.315, Y - .036, .552), .10, .036, .016, .010, g_amber, bev=.003)
        with part('picture', (.26, Y, .59), (.05, -.16, .05), (0, 0, rad(-9)), when=(.63, .86)):
            slab((.26, Y - .022, .605), .24, .19, .018, .016, g_sky); disc((.315, Y - .034, .655), .024, .006, g_amber, bev=.001); plate([(-.11, -.085), (.11, -.085), (.045, .01), (.015, -.03), (-.045, .045)], [], .006, blue, (.26, Y - .034, .605), bev=.001)
        for k, (m, mv, tn) in enumerate(((g_rose, (-.07, -.12, -.03), .12), (g_amber, (0, -.21, -.015), 0.), (g_teal, (.10, -.13, -.05), -.16))):
            x = -.265 + k * .265
            with part('card', (x, Y, .36), mv, (0, 0, tn), when=(.68 + k * .05, .88 + k * .05)): slab((x, Y - .022, .375), .235, .20, .018, .016, g_cream); slab((x, Y - .034, .425), .20, .075, .012, .008, m, bev=.002); [slab((x - .02 * q, Y - .034, .350 - q * .028), .19 - .04 * q, .013, .006, .005, ink, bev=.001) for q in range(3)]
        with part('cursor', (.2, Y, .5), (.02, -.24, -.02), when=(.78, 1.)): plate([(0, 0), (0, -.135), (.032, -.104), (.056, -.152), (.078, -.141), (.055, -.095), (.098, -.093)], [], .012, cream, (.13, Y - .05, .53), bev=.004); plate([(.008, -.018), (.008, -.115), (.034, -.090), (.058, -.138), (.066, -.134), (.043, -.085), (.080, -.083)], [], .010, ink, (.13, Y - .058, .53), bev=.002)
    return (0, -.24, .82), 9, (1, .70, .42)


# ---------- 2. backend: an iron safe, drawers of data and the light between them ----------
def backend():
    for sx in (-1, 1):
        for sy in (-1, 1): lathe([(.075, 0), (.085, .02), (.045, .05), (.06, .09), (.06, .11)], gold, (sx * .42, sy * .27, 0), 20)
    w, d, z0, z1, t = 1.06, .72, .10, 1.14, .10; c = (z0 + z1) / 2
    W((0, 0, z0 + t / 2), (w, d, t), black, .02); W((0, 0, z1 - t / 2), (w, d, t), black, .02); W((0, d / 2 - .04, c), (w, .08, z1 - z0), black, .02)
    for s in (-1, 1): W((s * (w / 2 - t / 2), 0, c), (t, d, z1 - z0), black, .02)
    W((0, .27, c), (w - t * 2, .02, z1 - z0 - t * 2), lining, 0); W((0, 0, z1 + .02), (w + .06, d + .06, .045), gold, .012); W((0, 0, z1 + .055), (w - .06, d - .06, .04), black, .012); W((0, 0, z1 + .077), (w - .16, d - .16, .008), green, .003); plate(rr(w - .13, d - .13, .03), [rr(w - .18, d - .18, .02)], .014, gold, (0, 0, z1 + .078), (0, 0, 0), .003); plate(star8(.15), [star8(.115)], .010, gold, (0, 0, z1 + .084), (0, 0, 0), .003); [stud((sx * .40, sy * .24, z1 + .088), .016, d=(1, 1, .6)) for sx in (-1, 1) for sy in (-1, 1)]
    for s in (-1, 1):
        for z in (z0 + .16, z1 - .16):
            W((s * (w / 2 + .006), 0, z), (.014, d - .02, .06), gold, .004); [stud((s * (w / 2 + .014), y, z), .014, black, (.6, 1, 1)) for y in (-.28, -.1, .1, .28)]
        W((s * (w / 2 + .004), 0, c), (.010, .42, .44), green, .003)
        for z in np.linspace(z0 + .06, z1 - .06, 9): stud((s * (w / 2 - .035), -d / 2 - .002, z), .013)
        for z in (.36, .88): rod((-.485, -d / 2 - .035, z - .07), (-.485, -d / 2 - .035, z + .07), .026, gold); 
    with part('door', (-.485, -d / 2 - .035, c), turn=(0, 0, rad(-112))):
        Y = -d / 2 - .045; x = .0; W((x, Y, c), (.94, .075, .92), black, .016); W((x, Y - .040, c), (.82, .012, .82), green, .006); W((x, Y + .045, c), (.76, .03, .76), steel, .01)
        for a in (0, 1, 2, 3):
            v = Vector((.400, .400)); q = Matrix.Rotation(a * math.pi / 2, 2) @ v; stud((x + q.x, Y - .048, c + q.y), .020)
        plate(rr(.86, .86, .05), [rr(.80, .80, .03)], .014, gold, (x, Y - .045, c), bev=.003)
        for sx in (-1, 1):
            for sz in (-1, 1): plate(star8(.040), [], .010, gold, (x + sx * .285, Y - .050, c + sz * .285), bev=.002)
        disc((x, Y - .055, c + .02), .255, .022, gold, seg=64); disc((x, Y - .068, c + .02), .225, .016, ink, seg=64); disc((x, Y - .078, c + .02), .150, .016, steel, seg=48)
        for k in range(40):
            a = k / 40 * math.tau; L = .030 if k % 5 == 0 else .016; r0 = .212
            rod((x + (r0 - L) * math.sin(a), Y - .078, c + .02 + (r0 - L) * math.cos(a)), (x + r0 * math.sin(a), Y - .078, c + .02 + r0 * math.cos(a)), .0028, cream, seg=6)
        disc((x, Y - .115, c + .02), .042, .07, gold)
        for k in range(5):
            a = k / 5 * math.tau; e = (x + .175 * math.sin(a), Y - .135, c + .02 + .175 * math.cos(a)); rod((x, Y - .135, c + .02), e, .013, gold, .010); ball(e, .026, rust, seg=16)
        for z in (.36, .62, .88): rod((.36, Y + .055, z), (.415, Y + .055, z), .026, gold)  # the bolts
        for z in (.40, .62, .84): W((x, Y + .066, z), (.60, .02, .045), gold, .006)
        plate(*cog(.10, 14, .03), .02, gold, (x, Y + .085, .62), bev=.003); plate(*cog(.065, 10, .02), .02, rust, (x + .155, Y + .085, .665), bev=.003)
    # drawers on the left, the database on the right
    out = (.05, .17, .09, .22)
    for k in range(4):
        z = .285 + k * .222; X = -.19
        W((X, .02, z - .108), (.46, .46, .012), gold, .003)
        with part('drawer', (X, 0, z), (0, -out[k], 0), when=(.40 + k * .05, .66 + k * .05), inside=True):
            W((X, -.20, z), (.43, .025, .185), thuya, .006); W((X, -.215, z), (.36, .008, .12), inlay, 0); W((X, 0, z - .08), (.40, .40, .015), walnut, 0); [W((X + s * .20, 0, z - .025), (.014, .40, .12), walnut, 0) for s in (-1, 1)]
            W((X - .07, -.222, z + .01), (.15, .010, .055), gold, .003); W((X - .07, -.229, z + .01), (.125, .006, .036), cream, 0); stud((X + .12, -.235, z), .020, d=(1, 1, 1))
            for q in range(8): W((X, -.17 + q * .042, z + .005), (.36, .006, .125), (g_cream, g_teal, g_cream, g_amber)[q % 4], .002)
    W((.05, .02, c), (.012, .46, .84), gold, 0)
    with part('database', (.235, 0, .5), (0, -.13, 0), when=(.44, .70), inside=True):
        for k in range(3):
            z = .275 + k * .215; lathe([(.001, 0), (.135, 0), (.145, .012), (.145, .148), (.135, .16), (.001, .16)], (blue, green, blue)[k], (.235, 0, z), 48); hoop((.235, 0, z + .018), .147, .008, gold, (0, 0, 0)); hoop((.235, 0, z + .142), .147, .008, gold, (0, 0, 0))
            for q in range(3): stud((.235 + (q - 1) * .040, -.146 + abs(q - 1) * .005, z + .08), .010, g_line, (1, 1, 1))
            if k < 2: lathe([(.125, .16), (.125, .215)], g_line, (.235, 0, z), 48)
        lathe([(.001, .0), (.16, 0), (.16, .05), (.001, .05)], gold, (.235, 0, .222), 48)
    with part('light', (.0, -.3, .6), grow=True, when=(.74, .98)):
        for k in range(4):
            z = .285 + k * .222; y0 = -.24 - out[k]; zz = .355 + min(k, 2) * .215 + (.03 if k == 3 else 0)
            pts = [(-.07, y0, z), (-.01, y0 - .035, z), (.06, (y0 - .33) / 2 - .02, z + (zz - z) * .35), (.12, -.31, zz), (.17, -.285, zz), (.20, -.272, zz)]
            fine = [Vector(pts[0]).lerp(Vector(pts[1]), 0)]
            for i in range(len(pts) - 1):
                p0, p1, p2, p3 = (Vector(pts[max(0, min(len(pts) - 1, j))]) for j in (i - 1, i, i + 1, i + 2))
                for q in np.linspace(1 / few(8), 1, few(8)): fine.append(.5 * ((2 * p1) + (p2 - p0) * q + (2 * p0 - 5 * p1 + 4 * p2 - p3) * q * q + (3 * p1 - p0 - 3 * p2 + p3) * q ** 3))
            tube(fine, .0042, g_line, res=2); [ball(fine[j], .011, g_line, seg=12) for j in (0, few(16), len(fine) - 1)]
    return (.0, -.20, .98), 7, (.62, 1., .86)


# ---------- 3. mobile: a slim case, the phone inside it and its apps ----------
def mobile():
    W((0, 0, .045), (1.02, .66, .09)); W((0, -.332, .045), (.92, .010, .045), inlay, 0); W((0, .01, .11), (.90, .54, .05), thuya)
    for s in (-1, 1): plate([(-.22, 0), (.26, 0), (.20, .10), (.17, .30), (.09, .34), (.05, .16), (-.10, .09)], [], .05, walnut[2], (s * .375, .02, .13), (math.pi / 2, 0, math.pi / 2)); stud((s * .405, .13, .30), .022, d=(.6, 1, 1))
    corners(1.02, .66, .0, .09, s=.06)
    before = set(bpy.data.objects)
    H, zc = 1.14, .73
    slab((0, .075, zc), .66, H, .11, .03, tan); plate(rr(.66, H, .11), [rr(.56, H - .10, .07)], .15, walnut[2], (0, -.005, zc), bev=.008)
    for y in (-.083, .078): plate(rr(.675, H + .015, .117), [rr(.635, H - .025, .097)], .008, gold, (0, y, zc), bev=.003)
    slab((0, .055, zc), .56, H - .10, .07, .01, lining, bev=.001)
    for z in (.95, .82): W((.342, 0, z), (.02, .035, .085), gold, .007)  # its side buttons
    with part('lid', (-.33, -.085, zc), turn=(0, 0, rad(-128))):
        Y = -.105; slab((0, Y, zc), .66, H, .11, .035, leather); plate(rr(.665, H + .005, .112), [rr(.62, H - .04, .09)], .040, gold, (0, Y, zc), bev=.003); slab((0, Y + .021, zc), .58, H - .08, .08, .006, inlay, bev=.001)
        slab((-.155, Y - .024, zc + .36), .21, .28, .06, .022, gold)
        for z in (.425, .295): disc((-.155, Y - .044, zc + z), .048, .03, ink, seg=32); hoop((-.155, Y - .058, zc + z), .046, .007, gold, n=28); stud((-.155, Y - .058, zc + z), .024, blue)
        disc((.02, Y - .022, zc + .40), .022, .010, g_amber, seg=20, bev=.002)
        plate(star8(.17), [star8(.135)], .010, gold, (.0, Y - .022, zc - .13), bev=.003); plate(star8(.10), [], .010, green, (0, Y - .022, zc - .13), bev=.003); hoop((0, Y - .022, zc - .13), .205, .006, gold)
        W((.31, Y - .012, zc - .13), (.07, .035, .12), gold, .010)
    with part('phone', (0, 0, .62), (0, -.13, .30), when=(.40, .68), inside=True):
        Y = -.02; w, h, z = .48, .96, .72
        slab((0, Y, z), w, h, .075, .06, steel, bev=.012); slab((0, Y - .031, z), w - .025, h - .025, .064, .006, ink, bev=.002); slab((0, Y - .035, z), w - .055, h - .055, .052, .004, lit('screen', (.012, .055, .075), .7), bev=.001)
        slab((0, Y - .040, z + .425), .13, .026, .012, .004, ink, bev=.001); words('9:41', (0, Y - .040, z + .315), .125, g_cream, .002)
        for r in range(3):
            for q in range(3): slab(((q - 1) * .125, Y - .040, z + .155 - r * .135), .092, .092, .024, .006, (g_teal, g_amber, g_rose, g_sky, g_cream)[(r * 2 + q) % 5], bev=.002)
        slab((0, Y - .039, z - .355), .39, .125, .035, .004, lit('dock', (.05, .15, .17), .5), bev=.001); [slab(((q - 1) * .115, Y - .045, z - .355), .082, .082, .022, .006, (g_rose, g_teal, g_sky)[q], bev=.002) for q in range(3)]
    for o in set(bpy.data.objects) - before:  # the case leans back
        if not o.parent: o.matrix_world = Matrix.Translation((0, 0, .15)) @ Matrix.Rotation(rad(-9), 4, 'X') @ Matrix.Translation((0, .05, -.15)) @ o.matrix_basis
    fix = Matrix.Translation((0, 0, .15)) @ Matrix.Rotation(rad(-9), 4, 'X') @ Matrix.Translation((0, .05, -.15))
    LEAN.append(fix)

    def app(at, m, art, turn=0.):
        k = sum(p.grow for p in PARTS) * .045
        with part('app', (0, .0, .9), Vector(at) - Vector((0, 0, .9)), (0, 0, turn), grow=True, when=(.50 + k, .76 + k)): slab((0, 0, .9), .235, .235, .062, .05, m, bev=.012); art(-.030)
    def compass(y): hoop((0, y, .9), .078, .008, cream); plate([(0, .070), (.020, 0), (-.020, 0)], [], .008, g_rose, (0, y, .9), bev=.001); plate([(0, -.070), (-.020, 0), (.020, 0)], [], .008, cream, (0, y, .9), bev=.001)
    def sun(y): disc((0, y, .9), .040, .012, g_amber, bev=.003); [rod((.056 * math.cos(a), y, .9 + .056 * math.sin(a)), (.084 * math.cos(a), y, .9 + .084 * math.sin(a)), .0065, g_amber, seg=8) for a in np.linspace(0, math.tau, 8, endpoint=False)]
    def book(y): [plate([(s * .006, -.050), (s * .080, -.036), (s * .080, .060), (s * .006, .046)][::s], [], .010, cream, (0, y, .9), bev=.002) for s in (-1, 1)]
    def chat(y): plate(rr(.150, .100, .035), [], .010, cream, (0, y, .912), bev=.002); plate([(-.045, .0), (-.010, .0), (-.050, -.040)], [], .010, cream, (0, y, .868), bev=.002); [disc(((q - 1) * .036, y - .009, .912), .010, .006, ink, seg=12, bev=.001) for q in range(3)]
    def pin(y): plate([(.050 * math.cos(a), .022 + .050 * math.sin(a)) for a in np.linspace(rad(-28), rad(208), 24)] + [(0, -.075)], [[(.019 * math.cos(a), .022 + .019 * math.sin(a)) for a in np.linspace(0, math.tau, 16, endpoint=False)]], .010, cream, (0, y, .9), bev=.002)
    def note(y): disc((-.028, y, .858), .024, .010, cream, bev=.002); disc((.044, y, .872), .024, .010, cream, bev=.002); rod((-.008, y, .86), (-.008, y, .955), .005, cream); rod((.064, y, .875), (.064, y, .97), .005, cream); rod((-.008, y, .950), (.064, y, .965), .009, cream)
    app((.66, -.36, 1.19), green, compass, -.26); app((.67, -.40, .89), blue, sun, -.28); app((.54, -.46, .60), rust, book, -.22)
    app((-.42, -.46, 1.44), rust, note, .2); app((.52, -.32, 1.49), saffron, chat, -.18); app((-.50, -.60, 1.08), blue, pin, .24)
    return (0, -.55, 1.0), 6, (1, .82, .62)


LEAN = []


# ---------- 4. tools: a toolbox whose trays climb out of it ----------
def tools():
    w, d, h = .96, .62, .30
    for sx in (-1, 1):
        for sy in (-1, 1): ball((sx * .40, sy * .24, .035), .045, gold, seg=16)
    W((0, 0, .075), (w + .06, d + .06, .035), walnut); z0 = .09
    W((0, 0, z0 + .015), (w, d, .03), green, .004); [W((s * (w / 2 - .012), 0, z0 + h / 2), (.024, d, h), green, .008) for s in (-1, 1)]; [W((0, s * (d / 2 - .012), z0 + h / 2), (w, .024, h), green, .008) for s in (-1, 1)]
    corners(w, d, z0, z0 + h, s=.075); W((0, -d / 2 - .006, z0 + .15), (.62, .010, .15), ink, 0); plate(rr(.66, .19, .02), [rr(.61, .14, .01)], .012, gold, (0, -d / 2 - .008, z0 + .15), bev=.003)
    words('{ }', (0, -d / 2 - .02, z0 + .155), .17, gold, .008)
    q0, L, T = Vector((-.20, 0, .15)), .25, None; a0, a1 = math.atan2(.15, -.20), rad(60); T = Vector((L * math.cos(a1), 0, L * math.sin(a1))) - q0

    def tray(s, z, m, fill, more=None, lid=False):
        x, hw = s * w / 4, w / 2 - .004
        with part('tray', (x, 0, z), swing=((s * q0.x, 0, q0.z), (0, s * (a0 - a1), 0)), when=(.30, .62)):
            W((x, 0, z + .012), (hw, d, .022), m, .004); [W((x + k * (hw / 2 - .010), 0, z + .07), (.020, d, .135), m, .006) for k in (-1, 1)]; [W((x, k * (d / 2 - .010), z + .07), (hw, .020, .135), m, .006) for k in (-1, 1)]
            W((x, 0, z + .026), (hw - .03, d - .03, .006), lining, 0); W((x, -d / 2 - .003, z + .118), (hw, .010, .022), gold, .003); fill(x, z + .03)
            if more: more()
        for y in (-d / 2 - .016, d / 2 + .016):  # its two arms
            p = Vector((s * .19, y, z - .08)); e = p + Vector((s * q0.x, 0, q0.z))
            with part('arm', p, turn=(0, s * (a0 - a1), 0), when=(.30, .62)): rod(p, e, .010, gold); [rod(v - Vector((0, .010, 0)), v + Vector((0, .010, 0)), .021, gold) for v in (p, e)]

    def drivers(x, z):
        for k in range(4):
            y = -.20 + k * .13; m = (rust, saffron, blue, rust)[k]; rod((x - .17, y, z + .045), (x - .01, y, z + .045), .026, m, .020); rod((x - .01, y, z + .045), (x + .16, y, z + .045), .008, steel); hoop((x - .01, y, z + .045), .018, .005, gold, (0, math.pi / 2, 0), 16)
    def packs(x, z):
        for i in range(3):
            for j in range(4):
                p = (x - .13 + i * .13, -.21 + j * .14, z + .055); m = (rust, thuya, saffron, blue, green)[(i * 2 + j) % 5]; W(p, (.105, .105, .105), m, .008); W((p[0], p[1], p[2] + .001), (.020, .107, .107), gold, 0); W((p[0], p[1], p[2] + .001), (.107, .020, .107), gold, 0)
    def spanners(x, z):
        for k in range(4):
            y = -.21 + k * .14; r = .045; o = plate([(-.15, -.016), (.11, -.016), (.13, -.045), (.18, -.040), (.150, -.013), (.150, .013), (.18, .040), (.13, .045), (.11, .016), (-.15, .016)], [], .016, steel, (x, y, z + .04), (rad(28), 0, 0), .004)
    def swatches(x, z):
        for k in range(9): W((x - .02 + (k % 2) * .02, -.24 + k * .06, z + .075), (.30, .016, .15), (blue, rust, cream, green, saffron)[k % 5], .003, (rad(-12), 0, 0))

    def cap(s, z):
        def go():
            x = s * w / 4
            with part('lid', (s * (w / 2 - .01), 0, z + .14), turn=(0, s * rad(98), 0), when=(.18, .44)):
                hw = w / 2 - .004; me = mesh('cap', [(x - s * hw / 2, y, z + .195) for y in (-d / 2, d / 2)] + [(x + s * hw / 2, y, z + .150) for y in (-d / 2, d / 2)] + [(x - s * hw / 2, y, z + .138) for y in (-d / 2, d / 2)] + [(x + s * hw / 2, y, z + .138) for y in (-d / 2, d / 2)],
                                                [f if s > 0 else f[::-1] for f in ((0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5))])
                o = obj('cap', me, green); mod(o, 'BEVEL', width=.008, segments=2)
                t = math.atan2(.045, hw); W((x, 0, z + .179), (hw * .74, d * .72, .010), inlay, 0, (0, s * t, 0)); [W((x, k * d * .38, z + .179), (hw * .80, .016, .014), gold, .003, (0, s * t, 0)) for k in (-1, 1)]
                hx = x - s * (hw / 2 - .030); [rod((hx, y, z + .18), (hx, y, z + .27), .013, gold) for y in (-.17, .17)]; rod((hx, -.20, z + .27), (hx, .20, z + .27), .024, walnut[2]); s > 0 and (W((0, -d / 2 - .02, z + .09), (.10, .020, .11), gold, .006), disc((0, -d / 2 - .034, z + .085), .020, .012, ink, bev=.002)); [ball((hx, y, z + .27), .027, gold, seg=16) for y in (-.205, .205)]
        return go

    for s, low, top in ((1, spanners, packs), (-1, swatches, drivers)):
        z = z0 + h + .004
        tray(s, z, green, low, lambda s=s, z=z, top=top: tray(s, z + .145, thuya, top, cap(s, z + .145)))
    for k, (x, y, a) in enumerate(((-.24, -.10, .2), (.02, .08, -.3), (.25, -.08, .1), (-.10, -.16, -.1))):  # finished packages, ready to hand out
        m = (saffron, rust, blue, cream)[k]; W((x, y, z0 + .11), (.17, .15, .15), m, .008, (0, 0, a)); W((x, y, z0 + .11), (.032, .154, .154), gold, .002, (0, 0, a))
    with part('gear', (0, 0, .30), (0, -.05, .62), grow=True, when=(.50, .78)):
        plate(*cog(.21, 14, .140), .05, gold, (0, 0, .34), bev=.008); disc((0, .012, .34), .143, .02, ink); words('{ }', (0, -.012, .352), .215, g_teal, .014)
    for s, m in ((-1, 0), (1, 1)):  # a spanner and a hammer, crossed behind the gear
        with part('hand tool', (0, .06 + .05 * m, .34), (0, .0, .56), (0, s * rad(38), 0), grow=True, when=(.62, .92)):
            y = .06 + .05 * m
            if m: rod((0, y, .02), (0, y, .74), .030, thuya[2], .022); rod((0, y, .02), (0, y, .12), .034, gold, .032); W((0, y, .77), (.25, .080, .095), steel, .014); W((.145, y, .77), (.06, .100, .115), black, .012); W((-.13, y, .795), (.06, .060, .045), steel, .012)
            else: plate([(-.028, -.32), (.028, -.32), (.028, .34), (.080, .385), (.088, .48), (.038, .52), (.034, .42), (-.034, .42), (-.038, .52), (-.088, .48), (-.080, .385), (-.028, .34)], [], .036, steel, (0, y, .34), bev=.007); hoop((0, y, .02), .044, .014, steel)
    return (0, -.12, .95), 6, (1, .78, .5)


# ---------- 5. quality: an inspection box with three locks that turn green ----------
def quality():
    r = .66; ap = r * math.cos(math.pi / 8); e = (0, 0, math.pi / 8); oct_ = lambda p, m, z=0: lathe(p, m, (0, 0, z), 8, rot=e, smooth=False)
    oct_([(.001, 0), (r + .05, 0), (r + .05, .05), (r + .01, .08), (r + .01, .10), (.001, .10)], walnut[0]); oct_([(r, .10), (r, .56), (r - .05, .56), (r - .05, .12)], thuya[2]); oct_([(r - .05, .46), (.001, .46)], lining)
    for z in (.115, .545): oct_([(r - .01, z - .016), (r + .012, z - .016), (r + .012, z + .016), (r - .01, z + .016)], gold)
    fw = 2 * r * math.sin(math.pi / 8)
    for k in range(8):
        a = k / 8 * math.tau - math.pi / 2; n_ = Vector((math.cos(a), math.sin(a), 0)); yaw = a + math.pi / 2; P = lambda o_, q, z: n_ * (ap + o_) + Vector((-n_.y, n_.x, 0)) * q + Vector((0, 0, z))
        W(P(.002, 0, .33), (fw * .78, .010, .33), inlay, 0, (0, 0, yaw)); b = a + math.pi / 8; rod((r * math.cos(b), r * math.sin(b), .11), (r * math.cos(b), r * math.sin(b), .55), .016, gold, seg=10)
        if k in (0, 1, 7):  # a lock and its lamp
            slab(P(.016, 0, .345), .215, .30, .04, .024, gold, rot=(math.pi / 2, 0, yaw)); slab(P(.030, 0, .345), .180, .265, .03, .010, black, rot=(math.pi / 2, 0, yaw), bev=.002)
            disc(P(.040, 0, .425), .044, .018, gold, (math.pi / 2, 0, yaw)); ball(P(.046, 0, .425), .033, lamp, seg=20)
            disc(P(.038, 0, .300), .030, .010, gold, (math.pi / 2, 0, yaw)); disc(P(.044, 0, .306), .010, .006, ink, (math.pi / 2, 0, yaw), 16, .001); W(P(.044, 0, .286), (.008, .006, .030), ink, 0, (0, 0, yaw))
            with part('hasp', P(.03, 0, .575), turn=tuple(Vector((-n_.y, n_.x, 0)) * rad(-100)), when=(.14, .30)): W(P(.040, 0, .535), (.075, .016, .13), gold, .006, (0, 0, yaw)); stud(P(.050, 0, .50), .014)
    with part('lid', (0, ap, .565), turn=(rad(-108), 0, 0), when=(.26, .52)):
        oct_([(r - .05, .565), (r + .015, .565), (r + .015, .60), (r - .04, .64), (r - .20, .76), (r - .36, .82), (.001, .84)], thuya[0]); oct_([(.001, .80), (r - .21, .72), (r - .06, .572)], lining); oct_([(r - .062, .664), (r - .185, .758)], inlay, .004); oct_([(r - .225, .776), (r - .345, .822), (.12, .845)], green, .003); oct_([(r - .02, .585), (r + .028, .585), (r + .028, .612), (r - .02, .612)], gold)
        for k in range(8): b = (k + .5) / 8 * math.tau - math.pi / 2; f = lambda q, z: (q * math.cos(b), q * math.sin(b), z); tube([f(r + .008, .606), f(r - .04, .645), f(r - .20, .765), f(r - .36, .825), f(.08, .846)], .014, gold)
        lathe([(.09, .84), (.10, .855), (.05, .875), (.03, .90), (.055, .94), (.03, .975), (.001, .985)], gold, seg=24)
        tick((0, .0, .0), .001, gold)
    # a test bench inside: the part being checked and the three answers
    lathe([(.001, .46), (.32, .46), (.32, .50), (.29, .53), (.001, .53)], walnut[0], seg=40); hoop((0, 0, .53), .30, .009, gold, (0, 0, 0))
    with part('piece', (0, 0, .42), (0, -.02, .34), grow=True, when=(.42, .64)):
        W((0, 0, .47), (.17, .17, .17), blue, .014, (0, 0, .6)); [W((0, 0, .47 + s * .082), (.178, .178, .016), gold, .004, (0, 0, .6)) for s in (-1, 1)]; plate(*cog(.055, 10, .02), .012, gold, (-.0, -.122, .47), (math.pi / 2, 0, 0), .002)
    with part('lens', (.12, -.14, .5), (.10, -.22, .36), grow=True, when=(.52, .76)):
        c = Vector((.02, -.20, .50)); glass = mat('lens', (.55, .85, .90), .04, Alpha=.13)
        hoop(c, .185, .020, gold); hoop(c, .168, .008, black); lathe([(.001, -.012), (.08, -.010), (.166, 0), (.08, .010), (.001, .012)], glass, c, 48, rot=up)
        v = Vector((.66, 0, -.75)).normalized(); rod(c + v * .20, c + v * .27, .017, gold); rod(c + v * .27, c + v * .50, .030, thuya[2], .024); ball(c + v * .505, .027, gold, seg=16)
    for k, x in enumerate((-.40, 0, .40)):
        with part('check', (x * .5, 0, .5), (x * .42 + .02, -.10, .76 + .12 * (k == 1)), grow=True, when=(.60 + k * .08, .80 + k * .08)):
            c = (x * .5, 0, .5); disc(c, .118, .035, gold); disc((c[0], -.020, .5), .098, .012, lit('pass', (.012, .36, .075), .5)); tick((c[0], -.034, .492), .115, cream, .012)
    with part('proof', (-.25, -.2, .4), (-.20, -.13, .30), (0, 0, .25), grow=True, when=(.70, .92)):
        slab((-.25, -.2, .48), .24, .32, .02, .016, cream); W((-.25, -.215, .635), (.10, .022, .035), gold, .006)
        for q in range(4): tick((-.325, -.212, .580 - q * .060), .034, g_teal, .004); slab((-.225, -.211, .580 - q * .060), .125 - .02 * (q % 2), .012, .005, .004, ink, bev=.001)
    return (0, -.15, .72), 6, (.70, 1., .76)


# ---------- 6. design: a painter's case, and colours on their way to a finished page ----------
def design():
    w, d = 1.26, .76; z0, z1 = .30, .47
    for sx in (-1, 1):
        for sy in (-1, 1): a, b = Vector((sx * .47, sy * .25, .31)), Vector((sx * .575, sy * .36, .03)); rod(b, a, .020, walnut[2], .030); rod(b - (a - b).normalized() * .03, b + (a - b) * .16, .023, gold, .025); 
    for sy in (-1, 1): rod((-.50, sy * .285, .22), (.50, sy * .285, .22), .013, gold)
    W((0, 0, z0 + .012), (w, d, .024), thuya); [W((s * (w / 2 - .0125), 0, (z0 + z1) / 2), (.025, d, z1 - z0), thuya, .006) for s in (-1, 1)]; [W((0, s * (d / 2 - .0125), (z0 + z1) / 2), (w, .025, z1 - z0), thuya, .006) for s in (-1, 1)]
    corners(w, d, z0, z1, s=.07); W((0, 0, z0 + .035), (w - .05, d - .05, .02), lining, 0)
    tube([(-.13, -d / 2 - .01, .40), (-.13, -d / 2 - .055, .385), (-.09, -d / 2 - .075, .375), (.09, -d / 2 - .075, .375), (.13, -d / 2 - .055, .385), (.13, -d / 2 - .01, .40)], .016, tan); [W((s * .13, -d / 2 - .008, .40), (.045, .018, .05), gold, .005) for s in (-1, 1)]
    with part('case lid', (0, d / 2 - .01, z1), turn=(rad(-104), 0, 0)):
        W((0, 0, z1 + .045), (w, d, .085), thuya, .010); W((0, 0, z1 + .088), (w - .16, d - .16, .008), inlay, 0); plate(rr(w - .13, d - .13, .02), [rr(w - .17, d - .17, .01)], .012, gold, (0, 0, z1 + .091), (0, 0, 0), .003); corners(w, d, z1 + .002, z1 + .088, s=.07)
        pal = [(.30 * math.cos(a) * (1 + .10 * math.sin(2 * a + .5)), .19 * math.sin(a) * (1 - .18 * math.cos(a))) for a in np.linspace(0, math.tau, 44, endpoint=False)]
        plate(pal, [[(.15 + .036 * math.cos(a), -.045 + .030 * math.sin(a)) for a in np.linspace(0, math.tau, 18, endpoint=False)]], .016, lemon[0], (0, 0, z1 + .101), (0, 0, 0), .004)
        for k, m in enumerate((rust, saffron, cream, green, blue)): a = 2.75 - k * .52; ball((.20 * math.cos(a) - .02, .115 * math.sin(a) + .008, z1 + .112), .034, m, (1.1, .9, .42), seg=20)
        for s in (-1, 1): W((s * .38, -d / 2 - .008, z1 + .012), (.075, .016, .085), gold, .006); stud((s * .38, -d / 2 - .018, z1 + .010), .013)
        # the finished page, on the inside
        Z = z1 - .004; flat = (math.pi, 0, 0); at = lambda x, y, q=0.: (x, y, Z - q); W(at(0, 0), (w - .07, d - .07, .008), walnut, 0); slab(at(0, 0, .010), 1.06, .60, .012, .014, cream, rot=flat, bev=.003)
        # the lid hangs upside down: +y of the page is down here
        up_ = lambda x, y, q=.020: at(x, -y, q)
        slab(up_(-.30, .02), .36, .46, .02, .006, green, rot=flat, bev=.001); disc(up_(-.30, .09, .026), .115, .006, saffron, (0, 0, 0), 40, .001); plate([(-.18, -.21), (.18, -.21), (.18, -.10), (.06, .01), (-.05, -.10), (-.12, -.04), (-.18, -.09)], [], .004, rust, up_(-.30, .02, .031), flat, .001)
        words('Aa', up_(.05, .14, .020), .24, ink, .003, flat); [slab(up_(.075 - q * .02, -.005 - q * .040), .24 - q * .04, .014, .006, .004, ink, rot=flat, bev=.001) for q in range(3)]
        for q, m in enumerate((rust, saffron, green, blue)): disc(up_(-.02 + q * .070, -.175), .028, .006, m, (0, 0, 0), 24, .001)
        slab(up_(.38, .11), .22, .24, .02, .006, blue, rot=flat, bev=.001); slab(up_(.38, -.13), .22, .16, .02, .006, saffron, rot=flat, bev=.001); hoop(up_(.38, .11, .026), .070, .006, cream, (0, 0, 0))
    # inside: pans of colour, brushes, a ruler
    for i in range(6):
        for j in range(2):
            x, y = -.50 + i * .105, -.245 + j * .115; m = (rust, saffron, cream, green, blue, velvet, tan, g_sky, g_rose, g_teal, lemon[0], ink)[i + j * 6]; W((x, y, z1 - .050), (.092, .100, .040), gold, .006); W((x, y, z1 - .030), (.076, .084, .016), m, .006)
    for k in range(5): y = .02 + k * .055; rod((-.52, y, z1 - .04), (-.10, y, z1 - .04), .009, (rust, walnut[0], blue, green, walnut[0])[k], .013); rod((-.10, y, z1 - .04), (-.03, y, z1 - .04), .014, gold); lathe([(.013, 0), (.018, .025), (.010, .06), (.001, .085)], (tan, ink, tan, cream, ink)[k], (-.03, y, z1 - .04), 14, rot=(0, math.pi / 2, 0))
    W((.34, -.29, z1 - .035), (.50, .055, .012), lemon, .002); [W((.105 + k * .030, -.272 - .004 * (k % 5 == 0), z1 - .028), (.003, .018 + .008 * (k % 5 == 0), .003), ink, 0) for k in range(17)]
    for k, m in enumerate((rust, saffron, green, blue)):  # tubes of paint
        x = .20 + k * .105; rod((x, -.16, z1 - .035), (x, .02, z1 - .035), .036, cream, .034); rod((x, -.10, z1 - .035), (x, -.03, z1 - .035), .0375, m); rod((x, .02, z1 - .035), (x, .055, z1 - .035), .020, ink)
    for k in range(6): W((.38 + .008 * k, .19, z1 - .05 + k * .008), (.30, .20, .005), (cream, g_sky, cream, saffron, cream, rust)[k], 0, (0, 0, -.12 + k * .06))
    with part('colours', (-.24, -.18, z1), grow=True, when=(.44, .78)):
        for k, (m, x0, x1, zt) in enumerate(((rust, -.50, -.46, .86), (saffron, -.395, -.30, 1.00), (green, -.185, -.16, .84), (blue, -.08, .20, .70))):
            v, f = [], []; a, b, c, e_ = Vector((x0, -.245, z1 - .01)), Vector((x0 - .05, -.50, .80 + .05 * k)), Vector((x1 + .05, -.22, 1.12)), Vector((x1, .33, zt)); n = few(40)
            for i in range(n + 1):
                q = i / n; p = a * (1 - q) ** 3 + 3 * b * q * (1 - q) ** 2 + 3 * c * q * q * (1 - q) + e_ * q ** 3; hw = .030 * (1 - .45 * q) * (.55 + .45 * min(1, q * 8)); tw = math.sin(q * 5 + k) * .7; s = Vector((math.cos(tw), 0, math.sin(tw))) * hw; v += [p - s, p + s]
            for i in range(n): f.append((i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2))
            o = obj('paint', mesh('paint', v, f, True), m); mod(o, 'SOLIDIFY', thickness=.008); [ball(Vector(v[i * 2]).lerp(Vector(v[i * 2 + 1]), .5) + Vector((.05 * (-1) ** i, -.03, .02)), .012 + .004 * (i % 3), m, seg=12) for i in (few(9), few(17), few(24))]
    with part('pen', (.42, -.1, .55), (0, -.12, .16), grow=True, when=(.70, .96)):  # the curve every drawing tool is made of
        P0, P1, P2, P3 = (Vector(p) for p in ((.24, -.14, .50), (.44, -.14, .50), (.34, -.14, .68), (.54, -.14, .68))); tube([P0 * (1 - q) ** 3 + 3 * P1 * q * (1 - q) ** 2 + 3 * P2 * q * q * (1 - q) + P3 * q ** 3 for q in np.linspace(0, 1, 30)], .010, g_teal, res=3)
        for a, b in ((P0, P1), (P3, P2)): rod(a, b, .0045, gold, seg=8); W(a, (.040, .040, .040), cream, .005); ball(b, .020, gold, seg=16)
    return (.0, -.10, .92), 5, (1, .86, .66)


# ---------- 7. ai: a brass bud that flowers around a thinking web ----------
def ai():
    lathe([(.001, 0), (.40, 0), (.42, .03), (.38, .06), (.24, .085), (.13, .12), (.10, .17), (.15, .20), (.10, .225), (.13, .25)], walnut[0], seg=48); [hoop((0, 0, z), r_, .010, gold, (0, 0, 0)) for z, r_ in ((.035, .420), (.200, .152), (.245, .128))]
    lathe([(.375, .067), (.262, .087)], inlay, (0, 0, .001), 48); [hoop((0, 0, z), r_, .006, gold, (0, 0, 0)) for z, r_ in ((.068, .376), (.088, .260))]
    R0, c = .43, Vector((0, 0, .68)); lo = rad(-52)
    lathe([(R0 * math.cos(q), c.z + R0 * math.sin(q)) for q in np.linspace(rad(-88), lo, 9)], gold, seg=48); hoop((0, 0, c.z + R0 * math.sin(lo)), R0 * math.cos(lo) + .006, .014, gold, (0, 0, 0))
    N_ = 8; rim = R0 * math.cos(lo); hz = c.z + R0 * math.sin(lo)

    def leaf(a, r_, m, wide, q0, q1, thick, name):
        v, f = [], []; nu, nv = few(26), few(10)
        for i in range(nu + 1):
            q = q0 + (q1 - q0) * i / nu
            for j in range(nv + 1): b = a + (j / nv - .5) * math.tau / N_ * wide(i / nu); v.append((r_ * math.cos(q) * math.cos(b), r_ * math.cos(q) * math.sin(b), c.z + r_ * math.sin(q)))
        for i in range(nu):
            for j in range(nv): p = i * (nv + 1) + j; f.append((p, p + 1, p + nv + 2, p + nv + 1))
        o = obj(name, mesh(name, v, f, True), m); mod(o, 'SOLIDIFY', thickness=thick, offset=-1); return v
    for k in range(N_):
        a = (k + .5) / N_ * math.tau - math.pi / 2; t_ = Vector((-math.sin(a), math.cos(a), 0)); hinge = Vector((rim * math.cos(a), rim * math.sin(a), hz))
        front = math.sin(a) < -.3
        with part('petal', hinge, turn=tuple(t_ * rad(80 if front else 62)), when=(.18 + k * .02, .52 + k * .02)):
            leaf(a, R0, gold, lambda q: .985, lo, rad(89), .012, 'petal'); leaf(a, R0 - .013, lining, lambda q: .93, lo + .03, rad(84), .003, 'petal lining')
            leaf(a, R0 + .006, (green, blue)[k % 2], lambda q: .70 * math.sin(math.pi * min(1, q * .98 + .02)) ** .6, rad(-38), rad(62), .008, 'enamel')
            leaf(a, R0 + .011, gold, lambda q: .26 * math.sin(math.pi * q) ** .8 + .01, rad(-20), rad(36), .006, 'seed')
            for s in (-1, 1): tube([((R0 + .004) * math.cos(q) * math.cos(a + s * .485 * math.tau / N_), (R0 + .004) * math.cos(q) * math.sin(a + s * .485 * math.tau / N_), c.z + (R0 + .004) * math.sin(q)) for q in np.linspace(lo, rad(86), few(26))], .0065, gold, res=2)
            stud((.030 * math.cos(a), .030 * math.sin(a), c.z + R0 + .004), .015, d=(1, 1, 1))
    lathe([(.001, .36), (.20, .36), (.17, .40), (.07, .43), (.05, .50), (.001, .50)], gold, seg=40)
    g = (1 + 5 ** .5) / 2; ico = [Vector(p).normalized() for p in ((0, 1, g), (0, -1, g), (0, 1, -g), (0, -1, -g), (1, g, 0), (-1, g, 0), (1, -g, 0), (-1, -g, 0), (g, 0, 1), (-g, 0, 1), (g, 0, -1), (-g, 0, -1))]
    with part('web', (0, 0, .62), (0, 0, .30), (0, 0, .5), grow=True, when=(.44, .80)):
        q = Vector((0, 0, .62)); pts = [q + v * (.315 + .045 * ((i * 7) % 3 - 1)) for i, v in enumerate(ico)]
        ball(q, .086, lit('heart', (1, .42, .07), 2.6), seg=32); [hoop(q, .118, .005, gold, rt) for rt in ((.4, .2, 0), (1.5, .5, 0), (1.1, -1.0, 0))]
        for i, p in enumerate(pts):
            ball(p, .034 + .012 * (i % 3 == 0), (g_teal, g_rose, g_sky, g_teal, g_amber)[i % 5], seg=20); rod(q, p, .0050, g_line if i % 2 else gold, seg=8)
            for j in range(i): 
                if (ico[i] - ico[j]).length < 1.1: rod(p, pts[j], .0055, gold, seg=8)
        for i, j, f_ in ((0, 1, .4), (4, 8, .6), (6, 1, .5), (9, 11, .3), (7, 9, .55), (8, 1, .35)): ball(pts[i].lerp(pts[j], f_), .014, g_line, seg=12)
    return (0, -.02, .55), 6, (1, .74, .42)


# ---------- the corner of the room they are shown in ----------
def corner():
    lathe([(.001, .42), (.86, .42), (.92, .38), (.92, .32), (.86, .28), (.86, 0)][::-1], zelw, (0, 0, -.42), 8, smooth=False)
    plaster = earthen('room plaster', (.20, .115, .080), (.29, .175, .12)); box((0, 1.2, -.47), (9, 8, .1), floor_t, 0); box((0, 2.5, 1.6), (9, .2, 4.4), plaster, 0); box((0, 2.36, .30), (9, .12, .09), wood, .01)
    for s in (-1, 1): lantern((s * 1.75, 2.1, 1.55), 1.1, 30, .9)
    a = light('AREA', (-2.0, -2.8, 2.9), 165, (1, .84, .68), 1.0); aim(a, (0, 0, .5)); b = light('AREA', (2.8, -1.6, 1.8), 40, (.74, .84, 1.), 1.6); aim(b, (0, 0, .6)); q = light('AREA', (1.2, 1.9, 2.7), 90, (1, .62, .34), .9); aim(q, (0, 0, .7))
    camera((1.35, -4.0, 1.75), (0, -.05, .72), 50, 4., (0, -.3, .7))
    w = bpy.data.worlds.new('room'); S.world, w.use_nodes = w, True; w.node_tree.nodes['Background'].inputs[0].default_value = (.42, .30, .26, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .30


# ---------- the model the site draws ----------
def source(m, name):
    """What feeds an input of a material: a socket, or a plain value."""
    i = m.node_tree.nodes['Principled BSDF'].inputs[name]; return i.links[0].from_socket if i.links else i.default_value


def kind(m):
    if m == lamp: return 'lamp'
    if m == inlay: return 'inlay'
    if m.name.startswith('lens'): return 'lens'
    power = m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value
    return 'paint' if not power else 'glow' if power < 1 else 'light'


def painting(o, size, colour):
    """Bakes something of every material as plain light. colour(node helper, material) gives a socket or a colour."""
    img = bpy.data.images.new('bake', size, size, float_buffer=True, is_data=True); undo = []
    for m in {s.material for s in o.material_slots}:
        t = m.node_tree; n = N(t); target = n('TexImage', image=img); t.nodes.active = target; e = n('Emission', {'Color': colour(n, m)}); out = next(q for q in t.nodes if q.type == 'OUTPUT_MATERIAL')
        was = out.inputs['Surface'].links[0].from_socket; t.links.new(e.outputs[0], out.inputs['Surface']); undo.append((t, was, out))
    S.cycles.samples = 8; bpy.ops.object.bake(type='EMIT', margin=6, margin_type='EXTEND', use_clear=True)
    for t, was, out in undo: t.links.new(was, out.inputs['Surface'])
    return img


def pixels(img):
    px = np.empty(img.size[0] * img.size[1] * 4, np.float32); img.pixels.foreach_get(px); return px.reshape(img.size[1], img.size[0], 4)


def picture(name, px, srgb):
    out = bpy.data.images.new(name, px.shape[1], px.shape[0], is_data=not srgb); px = px.copy(); px[..., 3] = 1
    if srgb: px[..., :3] = np.where(px[..., :3] <= .0031308, px[..., :3] * 12.92, 1.055 * np.clip(px[..., :3], 1e-9, 1) ** (1 / 2.4) - .055)
    out.pixels.foreach_set(np.clip(px, 0, 1).ravel()); out.pack(); return out


def plain(name, img=None, orm=None, color=(1, 1, 1, 1), glow=0., rough=.5, metal=0.):
    """A material a browser understands."""
    m = bpy.data.materials.new(name); m.use_nodes = True; n, b, t = nodes(m); b.inputs['Base Color'].default_value = color; b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if img:
        x = n('TexImage', image=img); t.links.new(x.outputs[0], b.inputs['Base Color'])
        if glow: t.links.new(x.outputs[0], b.inputs['Emission Color'])
    elif glow: b.inputs['Emission Color'].default_value = color
    b.inputs['Emission Strength'].default_value = glow
    if orm: q = n('SeparateColor', {0: n('TexImage', image=orm).outputs[0]}); t.links.new(q.outputs[1], b.inputs['Roughness']); t.links.new(q.outputs[2], b.inputs['Metallic'])
    if color[3] < 1: b.inputs['Alpha'].default_value = color[3]; m.surface_render_method = 'BLENDED'
    return m


def model(id_, made, size, shared):
    """One chest: a node for every part, all of them painted from one picture."""
    owners = {p.node: p for p in PARTS}

    def owner(o):
        while o and o not in owners: o = o.parent
        return o
    things = [o for o in made if o.type in ('MESH', 'CURVE', 'FONT')]
    pose(0, True); bpy.context.view_layer.update(); rest = {o: o.matrix_world.copy() for o in made}
    pose(1, True); bpy.context.view_layer.update(); deps = bpy.context.evaluated_depsgraph_get()
    cols = {k: [] for k in ('co', 'own', 'local', 'rnd', 'loop', 'start', 'total', 'mat', 'smooth', 'part', 'tile')}; mats, base, at = {}, 0, 0
    roots = [None] + [p.node for p in PARTS]
    for o in things:
        me = bpy.data.meshes.new_from_object(o.evaluated_get(deps), depsgraph=deps)
        if not me.polygons: continue
        bm = bmesh.new(); bm.from_mesh(me)
        if all(e.is_manifold for e in bm.edges) and bm.calc_volume(signed=True) < 0: me.flip_normals()
        bm.free(); nv, nl, np_ = len(me.vertices), len(me.loops), len(me.polygons)
        get = lambda of, name, n, t: (lambda a: (of.foreach_get(name, a), a)[1])(np.empty(n, t))
        co = get(me.vertices, 'co', nv * 3, np.float32).reshape(-1, 3); by = owner(o)
        through = lambda q: co @ np.array(q.to_3x3(), np.float32).T + np.array(q.translation, np.float32)
        loop = get(me.loops, 'vertex_index', nl, np.int32); total = get(me.polygons, 'loop_total', np_, np.int32); normal = get(me.polygons, 'normal', np_ * 3, np.float32).reshape(-1, 3)
        cols['co'].append(through(o.matrix_world)); cols['own'].append(through((rest[by].inverted() if by else Matrix()) @ rest[o])); cols['local'].append(co + R.random() * 7); cols['rnd'].append(np.zeros(nv, np.float32))
        cols['loop'].append(loop + base); cols['start'].append(get(me.polygons, 'loop_start', np_, np.int32) + at); cols['total'].append(total); cols['smooth'].append(get(me.polygons, 'use_smooth', np_, bool))
        slot = [mats.setdefault(m, len(mats)) for m in me.materials]; cols['mat'].append(np.array(slot, np.int32)[np.clip(get(me.polygons, 'material_index', np_, np.int32), 0, len(slot) - 1)]); cols['part'].append(np.full(np_, roots.index(by), np.int32))
        away = np.repeat(abs(normal).argmax(1), total); cols['tile'].append(np.stack([np.choose(away, [co[loop, 1], co[loop, 0], co[loop, 0]]), np.choose(away, [co[loop, 2], co[loop, 2], co[loop, 1]])], 1) * 2.6 + .5)
        base += nv; at += nl
    c = {k: np.concatenate(v) for k, v in cols.items()}

    def whole(name, faces, where):
        """A mesh from some of the faces, with their corners packed together again."""
        keep = np.repeat(faces, c['total']); used, loop = np.unique(c['loop'][keep], return_inverse=True); total = c['total'][faces]; me = bpy.data.meshes.new(name)
        me.vertices.add(len(used)); me.vertices.foreach_set('co', where[used].astype(np.float32).ravel()); me.loops.add(len(loop)); me.loops.foreach_set('vertex_index', loop.astype(np.int32))
        me.polygons.add(len(total)); me.polygons.foreach_set('loop_start', np.concatenate([[0], np.cumsum(total)[:-1]]).astype(np.int32)); me.polygons.foreach_set('use_smooth', c['smooth'][faces])
        return me, keep, used
    me, _, _ = whole(id_, np.ones(len(c['total']), bool), c['co'])
    for m in mats: me.materials.append(m)
    me.polygons.foreach_set('material_index', c['mat']); me.update(calc_edges=True); a = me.attributes.new('spot', 'FLOAT_VECTOR', 'POINT'); a.data.foreach_set('vector', c['local'].astype(np.float32).ravel())
    o = bpy.data.objects.new(id_ + ' baked', me); bpy.context.collection.objects.link(o)
    for m in mats:  # every object had its own middle; the attribute remembers it
        t = m.node_tree; spot = t.nodes.new('ShaderNodeAttribute'); spot.attribute_name = 'spot'
        for l in [l for l in t.links if l.from_socket.name == 'Object']: t.links.new(spot.outputs['Vector'], l.to_socket)
    for q in things: q.hide_render = True
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; me.uv_layers.new(name='UVMap')
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=rad(66), island_margin=.0015); bpy.ops.object.mode_set(mode='OBJECT')
    uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    tone = pixels(painting(o, size, lambda n, m: source(m, 'Emission Color' if kind(m) in ('glow', 'light') else 'Base Color')))
    skin_ = pixels(painting(o, size // 2, lambda n, m: n('CombineColor', {0: 1., 1: source(m, 'Roughness'), 2: source(m, 'Metallic')}).outputs[0]))
    # soft shadow in every seam, taken from the open chest
    shade = painting(o, size, lambda n, m: n('AmbientOcclusion', {'Distance': .22}, samples=16).outputs['Color']); shade = pixels(shade)[..., :1]
    tone[..., :3] *= .30 + .70 * np.clip(shade, 0, 1) ** 1.2
    img, orm = picture(id_, tone, True), picture(id_ + ' surface', skin_, False)
    use = {'paint': plain(id_ + ' paint', img, orm), 'glow': plain(id_ + ' glow', img, glow=.28), 'light': plain(id_ + ' light', img, glow=1.), **shared}
    names = list(use); group = np.array([names.index(kind(m)) for m in mats])[c['mat']]; nodes_ = {}; faces = 0
    for k, by in enumerate(roots):
        mine = c['part'] == k
        if not mine.any(): continue
        me, keep, _ = whole(f'{id_} {k}', mine, c['own']); g = group[mine]; have = sorted(set(g))
        for q in have: me.materials.append(use[names[q]])
        me.polygons.foreach_set('material_index', np.searchsorted(have, g).astype(np.int32)); me.update(calc_edges=True)
        corner_ = np.where(np.repeat(group == names.index('inlay'), c['total'])[keep][:, None], c['tile'][keep], uv[keep]); me.uv_layers.new(name='UVMap').data.foreach_set('uv', corner_.astype(np.float32).ravel()); me.validate()
        n = bpy.data.objects.new(id_ if not by else f"{id_}-{by.name.split('.')[0].replace(' ', '-')}-{k}", me); bpy.context.collection.objects.link(n); nodes_[by] = n; n.modifiers.new('tri', 'TRIANGULATE'); faces += int((c['total'][mine] - 2).sum())
    root = nodes_[None]; pose(0, True); page = lambda v: [round(q, 5) for q in (v[0], v[2], -v[1])]
    for p in PARTS:
        n = nodes_[p.node]; up_ = owner(p.node.parent); n.parent = nodes_[up_]; n.matrix_basis = (rest[up_].inverted() if up_ else Matrix()) @ rest[p.node]
        # the page's own axes: its y is up and its z comes toward the visitor
        frame = rest[p.node.parent].to_3x3() if p.node.parent and not up_ else Matrix.Identity(3); n['move'] = page(frame @ p.move); n['turn'] = page(p.turn); n['when'] = list(p.when)
        for flag in ('grow', 'inside'):
            if getattr(p, flag): n[flag] = 1
        if p.swing: n['arm'] = page(p.swing[0]); n['swing'] = page(p.swing[1])
    bpy.context.view_layer.update(); bpy.data.objects.remove(o); print('CHEST', id_, faces, 'triangles', len(nodes_), 'nodes', flush=True); return list(nodes_.values())


def export_model():
    tile = bpy.data.images['marquetry']; tile.scale(512, 512); shared = {'inlay': plain('inlay', tile, rough=.42), 'lamp': plain('lamp', color=(.8, .09, .008, 1), glow=1.), 'lens': plain('lens', color=(.30, .55, .60, .16), rough=1.)}
    out = []; first = set(bpy.data.objects)
    for make in (frontend, backend, mobile, tools, quality, design, ai):
        if ONLY and make.__name__ not in ONLY: continue
        PARTS.clear(); LEAN.clear(); before = set(bpy.data.objects); at, _, color = make(); lean()
        made = set(bpy.data.objects) - before; kept = model(make.__name__, made, WIDE, shared); kept[0]['lamp'] = [at[0], at[2], -at[1]]; kept[0]['tint'] = list(color); out += kept
        for o in made: bpy.data.objects.remove(o)
        for o in kept: o.hide_render = True
    bpy.ops.object.select_all(action='DESELECT')
    for o in out: o.select_set(True)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_extras=True, export_image_format='WEBP', export_image_quality=82, export_animations=False,
                              export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7, export_draco_position_quantization=13, export_draco_normal_quantization=8, export_draco_texcoord_quantization=12)
    print('Saved', OUT, OUT.stat().st_size // 1024, 'KB')


def lean():
    """Parts of a leaning case open in its own frame."""
    if not LEAN: return
    e = bpy.data.objects.new('lean', None); bpy.context.collection.objects.link(e); e.matrix_world = LEAN[0]
    for p in PARTS:
        if p.node.name.split('.')[0] in ('lid', 'phone'): p.node.parent = e


corner()
if WEB: export_model(); sys.exit()
OUT.mkdir(parents=True, exist_ok=True)
for make in (frontend, backend, mobile, tools, quality, design, ai):
    if ONLY and make.__name__ not in ONLY: continue
    PARTS.clear(); LEAN.clear(); before = set(bpy.data.objects)
    at, power, color = make(); inner = light('POINT', at, power, color, .12)
    lean()
    made = set(bpy.data.objects) - before
    bpy.context.view_layer.update(); deps = bpy.context.evaluated_depsgraph_get(); tris = 0
    for o in made:
        if o.type in ('MESH', 'CURVE', 'FONT'): m = o.evaluated_get(deps).to_mesh(); m.calc_loop_triangles(); tris += len(m.loop_triangles); o.evaluated_get(deps).to_mesh_clear()
    print('CHEST', make.__name__, tris, 'triangles', len(PARTS), 'moving parts', flush=True)
    for state in STATES:
        pose(float(state == 'open')); S.camera.data.lens = 50 if state == 'open' else 60; inner.hide_render = state != 'open'; render(OUT / f'{make.__name__}-{state}.png')
    for o in made: bpy.data.objects.remove(o)
