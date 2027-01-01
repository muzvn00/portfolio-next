"""Pulls apart surfaces that lie in exactly the same place.

blender --factory-startup -b -P untangle.py -- folder [check] [name ...]
Two boxes that share a plane, like the corners of a picture frame, make the
graphics card change its mind in every frame about which one is in front. Of two
such surfaces the brighter one stays, since the darker one was baked inside the
other. A piece of the darker one that is covered whole is left out. One that is
covered in part is cut to what shows, with the uncut piece a few millimetres
behind it, so nothing shines through where they meet. Run it after bake.py, before
optimize.mjs. A check afterwards still counts a few: set back pieces that meet each
other out of sight, and slivers of a few square centimetres at most.
"""
import sys
from collections import defaultdict
from pathlib import Path
import bpy
import numpy as np

ARGS = sys.argv[sys.argv.index('--') + 1:]
FOLDER, CHECK, ONLY = Path(ARGS[0]).resolve(), 'check' in ARGS, [a for a in ARGS[1:] if a != 'check']


def read(path):
    """Triangles with everything the page needs: position, light, make and normal per corner."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(path))
    found = [o for o in bpy.data.objects if o.type == 'MESH']
    if len(found) != 1: return None
    o = found[0]; me = o.data; me.transform(o.matrix_world); o.matrix_world.identity(); me.calc_loop_triangles()
    n = len(me.loop_triangles)
    loops = np.empty(n * 3, np.int32); me.loop_triangles.foreach_get('loops', loops)
    verts = np.empty(n * 3, np.int32); me.loop_triangles.foreach_get('vertices', verts)
    co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co)
    parts = [co.reshape(-1, 3)[verts].astype(np.float64)]
    for layer in me.uv_layers:
        uv = np.empty(len(me.loops) * 2, np.float32); layer.data.foreach_get('uv', uv); parts.append(uv.reshape(-1, 2)[loops])
    way = np.empty(len(me.loops) * 3, np.float32); me.corner_normals.foreach_get('vector', way); parts.append(way.reshape(-1, 3)[loops])
    return np.concatenate(parts, 1).reshape(n, 3, -1), verts.reshape(n, 3), len(me.uv_layers)


def islands(verts):
    """Which triangles hang together."""
    top = list(range(int(verts.max()) + 1))
    def find(a):
        while top[a] != a: top[a] = top[top[a]]; a = top[a]
        return a
    for a, b, c in verts.tolist(): a, b, c = find(a), find(b), find(c); top[b] = a; top[c] = a
    return np.array([find(a) for a in verts[:, 0].tolist()])


def cut(poly, a, b, flat):
    """Splits a convex polygon along the line a-b into what lies left and right of it."""
    side = [(b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) for p in (flat(q) for q in poly)]
    left, right = [], []
    for i, p in enumerate(poly):
        j = (i + 1) % len(poly); s, t = side[i], side[j]
        if s >= 0: left.append(p)
        if s <= 0: right.append(p)
        if s * t < 0: m = p + (poly[j] - p) * (s / (s - t)); left.append(m); right.append(m)
    return left, right


def area(poly, flat):
    p = [flat(q) for q in poly]
    return abs(sum(p[i][0] * p[(i + 1) % len(p)][1] - p[(i + 1) % len(p)][0] * p[i][1] for i in range(len(p)))) / 2 if len(p) > 2 else 0


def split(poly, tri, flat):
    """What of a polygon lies inside a triangle, and the pieces outside it."""
    c = [flat(q) for q in tri]
    if (c[1][0] - c[0][0]) * (c[2][1] - c[0][1]) - (c[1][1] - c[0][1]) * (c[2][0] - c[0][0]) < 0: c.reverse()
    out = []
    for i in range(3):
        poly, rest = cut(poly, c[i], c[(i + 1) % 3], flat)
        if area(rest, flat) > 1e-9: out.append(rest)
        if area(poly, flat) <= 1e-9: return [], None
    return poly, out


def pairs(tri, near):
    """Triangles that face the same way in the same plane and overlap."""
    p = tri[:, :, :3]; n = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]); size = np.linalg.norm(n, axis=1); good = size > 2e-6; n = n / np.maximum(size, 1e-12)[:, None]
    lo, hi, off = p.min(1) - near, p.max(1) + near, (p[:, 0] * n).sum(1)
    ways = defaultdict(list)
    for i in np.flatnonzero(good): ways[tuple((n[i] * 40).round().astype(int))].append(i)
    for same in ways.values():
        same = np.array(same); same = same[np.argsort(off[same])]; far = off[same]; last = np.searchsorted(far, far + near * 2)
        for k, i in enumerate(same):
            some = same[k + 1:last[k]]
            if not len(some): continue
            some = some[((lo[some] < hi[i]) & (hi[some] > lo[i])).all(1)]
            some = some[n[some] @ n[i] > .9995]
            if len(some): some = some[np.abs((p[some] - p[i, 0]) @ n[i]).max(1) < near]
            for j in some: yield int(i), int(j), n[i]


def plane(n):
    a, b = [k for k in range(3) if k != int(np.argmax(np.abs(n)))]
    return lambda q: (q[a], q[b])


def light(path):
    """The baked picture, to see which of two surfaces was baked in the open."""
    for ext in ('.png', '.webp'):
        if path.with_suffix(ext).exists():
            img = bpy.data.images.load(str(path.with_suffix(ext))); img.colorspace_settings.name = 'Non-Color'
            w, h = img.size; px = np.empty(w * h * 4, np.float32); img.pixels.foreach_get(px); px = px.reshape(h, w, 4)
            return lambda u, v: float(px[min(h - 1, max(0, int(v * h))), min(w - 1, max(0, int(u * w))), :3].sum())
    return lambda u, v: 0.


def untangle(path):
    got = read(path)
    if not got: return print(path.stem, 'has more than one piece, left alone')
    tri, verts, layers = got
    if len(tri) < 2: return
    step = float(np.ptp(tri[:, :, :3].reshape(-1, 3), axis=0).max()) / 32767; near, back = step * 1.5 + .0003, max(.004, step * 4)
    own = islands(verts); shine = light(path); hits, glow, room = [], defaultdict(float), defaultdict(float)
    for i, j, n in pairs(tri, near):
        if own[i] == own[j]: continue
        flat = plane(n); lap = split(list(tri[i]), tri[j], flat)[0]; big = area(lap, flat)
        if big < 2e-6: continue
        other = split(list(tri[j]), tri[i], flat)[0]
        for k, poly in ((i, lap), (j, other)):
            if poly: glow[own[k]] += big * shine(*np.mean([q[3:5] for q in poly] + [q[3:5] for q in poly[:1]], 0)); room[own[k]] += big
        hits.append((i, j, n))
    print(f'{path.stem}: {len(tri)} triangles, {len(hits)} overlaps, {sum(room.values()) / 2:.3f} m2, set back {back * 1000:.1f} mm', flush=True)
    if CHECK or not hits: return
    rank = lambda k: (glow[own[k]] / max(room[own[k]], 1e-9), int(own[k]))
    under = defaultdict(list)
    for i, j, n in hits: low, high = (i, j) if rank(i) < rank(j) else (j, i); under[low].append((high, n))
    keep = [tri[k] for k in range(len(tri)) if k not in under]
    for low, tops in under.items():
        n = tops[0][1]; flat = plane(n); open_ = [list(tri[low])]
        for high, _ in tops:
            rest = []
            for poly in open_:
                inside, out = split(poly, tri[high], flat)
                if inside: rest += out
                else: rest.append(poly)
            open_ = rest
        if sum(area(poly, flat) for poly in open_) < 1e-7: continue
        for poly in open_:
            for k in range(1, len(poly) - 1): keep.append(np.array([poly[0], poly[k], poly[k + 1]]))
        behind = tri[low].copy(); behind[:, :3] -= n * back; keep.append(behind)
    write(np.array(keep), layers, path)


def write(tri, layers, path):
    flat = tri.reshape(-1, tri.shape[2]).astype(np.float32)
    one, index = np.unique(flat[:, :3].round(5), axis=0, return_inverse=True)
    faces = index.reshape(-1, 3); fine = (faces[:, 0] != faces[:, 1]) & (faces[:, 1] != faces[:, 2]) & (faces[:, 0] != faces[:, 2])
    faces, flat = faces[fine], flat.reshape(-1, 3, flat.shape[1])[fine].reshape(-1, flat.shape[1])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    me = bpy.data.meshes.new(path.stem); me.from_pydata(one.tolist(), [], faces.tolist())
    for k in range(layers): me.uv_layers.new(name=f'uv{k}').data.foreach_set('uv', flat[:, 3 + 2 * k:5 + 2 * k].ravel())
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.normals_split_custom_set(flat[:, 3 + 2 * layers:6 + 2 * layers].tolist())
    o = bpy.data.objects.new(path.stem, me); bpy.context.scene.collection.objects.link(o); o.select_set(True)
    # the same numbers as in bake.py
    bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', use_selection=True, export_materials='NONE', export_normals=True, export_texcoords=True, export_extras=False,
                              export_yup=True, export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7, export_draco_position_quantization=15, export_draco_normal_quantization=8,
                              export_draco_texcoord_quantization=14)
    print('Saved', path.name, path.stat().st_size // 1024, 'KB', len(faces), 'triangles', flush=True)


for file in sorted(FOLDER.glob('*.glb')):
    if (not ONLY or file.stem in ONLY) and any(file.with_suffix(e).exists() for e in ('.png', '.webp')): untangle(file)
