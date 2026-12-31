"""The little ship a visitor flies in front of the black holes, seen from above.

blender --factory-startup -b -P ship.py -- <sheet.png> [samples]
One row for each dye of model/look.ts, one column for each bank: left, level, right.
Then: node -e "require('sharp')('sheet.png').webp({quality:84,alphaQuality:90,effort:6}).toFile('public/images/ships.webp')"
"""
import math
import re
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import bpy
import numpy as np
bpy.ops.wm.read_factory_settings(use_empty=True)
from kit import setup

ARGS = sys.argv[sys.argv.index('--') + 1:]
OUT, SPP = Path(ARGS[0]).resolve(), int((ARGS[1:] or ['96'])[0])
CELL, BANKS = 144, (-42, -28, -14, 0, 14, 28, 42)
LOOK = (Path(__file__).resolve().parents[2] / 'components/worlds/model/look.ts').read_text(encoding='utf8')
DYES = re.findall(r'cloth: "(#\w+)",\s*over: "(#\w+)",\s*sash: "(#\w+)"', LOOK)
assert len(DYES) == 6, DYES

linear = lambda c: c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
colour = lambda code: tuple(linear(int(code[i:i + 2], 16) / 255) for i in (1, 3, 5)) + (1,)

def material(name, base='#ffffff', metal=0., rough=.4, glow=0., coat=0.):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = colour(base)
    p.inputs['Metallic'].default_value, p.inputs['Roughness'].default_value = metal, rough
    p.inputs['Coat Weight'].default_value = coat
    p.inputs['Emission Color'].default_value = colour(base)
    p.inputs['Emission Strength'].default_value = glow
    return m

shell = material('shell', '#f1e6d6', rough=.34, coat=.5)
cloth, over, sash = (material(n, rough=.42, coat=.4) for n in ('cloth', 'over', 'sash'))
brass = material('brass', '#d79a4e', metal=1, rough=.28)
dark = material('dark', '#1b1720', metal=.6, rough=.45)
glass = material('glass', '#1c2c4a', rough=.05, glow=.35, coat=1)
flame = material('flame', '#ffc27a', glow=5)

ship = bpy.data.objects.new('ship', None)
bpy.context.collection.objects.link(ship)

def mesh(name, points, faces, mat, bevel=.03, smooth=2):
    data = bpy.data.meshes.new(name)
    data.from_pydata(points, [], faces)
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    data.materials.append(mat)
    obj.parent = ship
    if bevel:
        b = obj.modifiers.new('bevel', 'BEVEL')
        b.width, b.segments, b.limit_method = bevel, 3, 'ANGLE'
    if smooth:
        for poly in data.polygons: poly.use_smooth = True
    return obj

def hull(name, rings, mat, sides=32):
    """Rings along y: (y, half width, half height, z)."""
    points = [(w * math.cos(a), y, z + h * math.sin(a)) for y, w, h, z in rings
              for a in (2 * math.pi * i / sides for i in range(sides))]
    faces = [(r * sides + i, r * sides + (i + 1) % sides, (r + 1) * sides + (i + 1) % sides, (r + 1) * sides + i)
             for r in range(len(rings) - 1) for i in range(sides)]
    faces += [tuple(range(sides))[::-1], tuple(range((len(rings) - 1) * sides, len(rings) * sides))]
    return mesh(name, points, faces, mat, bevel=0)

def plate(name, outline, z, thick, mat, bevel=.025):
    n = len(outline)
    points = [(x, y, z + zz) for zz in (0, thick) for x, y in outline]
    faces = [tuple(range(n))[::-1], tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    obj = mesh(name, points, faces, mat, bevel, smooth=0)
    return obj

def both(name, outline, z, thick, mat, bevel=.025, lift=0.):
    """A plate on each side. lift raises its outer edge."""
    for side in (1, -1):
        shape = [(side * x, y) for x, y in (outline if side > 0 else outline[::-1])]
        obj = plate(f'{name} {side}', shape, z, thick, mat, bevel)
        obj.rotation_euler.y = -side * lift

# The nose points up the picture, along +y.
hull('body', [(1.42, .015, .015, .02), (1.3, .1, .08, .02), (1.0, .2, .16, .03), (.5, .29, .23, .05), (0, .32, .26, .05),
              (-.5, .29, .23, .04), (-.85, .2, .17, .03), (-.95, .17, .14, .03)], shell)
hull('nose', [(1.425, .018, .018, .02), (1.31, .104, .086, .02), (1.12, .172, .142, .027), (1.1, .165, .13, .027)], sash)
hull('belt', [(-.32, .312, .25, .045), (-.3, .33, .27, .045), (-.16, .335, .275, .048), (-.14, .318, .255, .05)], brass)
hull('collar', [(.86, .222, .18, .04), (.84, .243, .2, .04), (.78, .255, .212, .042), (.76, .24, .195, .04)], brass)
hull('cabin', [(.74, .02, .02, .2), (.7, .1, .08, .2), (.5, .165, .14, .22), (.25, .17, .15, .23), (.05, .1, .09, .23), (0, .02, .02, .22)], glass)
hull('rim', [(.79, .02, .02, .17), (.72, .14, .05, .19), (.5, .2, .06, .2), (.22, .2, .06, .21), (0, .13, .05, .21), (-.06, .02, .02, .2)], brass)
# Swept wings, cut like the visitor's coat: cloth, a trim, and a tile star's points.
both('wing', [(.2, .42), (.62, .02), (1.12, -.52), (1.16, -.8), (.72, -.62), (.2, -.58)], -.03, .07, cloth, lift=.1)
both('trim', [(.24, .3), (.6, -.05), (1.04, -.53), (1.06, -.64), (.62, -.2), (.24, .14)], .035, .025, over, lift=.1)
both('edge', [(.2, .45), (.64, .04), (1.15, -.52), (1.2, -.84), (1.12, -.56), (.6, -.03), (.2, .37)], -.02, .075, brass, .012, lift=.1)
both('fin', [(.14, -.55), (.34, -.86), (.36, -1.12), (.14, -.92)], .06, .06, over, lift=-.25)
for side in (1, -1):
    pod = hull(f'pod {side}', [(.05, .02, .02, 0), (-.02, .075, .075, 0), (-.3, .11, .11, 0), (-.78, .1, .1, 0), (-.86, .075, .075, 0)], shell)
    ring = hull(f'ring {side}', [(-.5, .112, .112, 0), (-.52, .125, .125, 0), (-.62, .123, .123, 0), (-.64, .108, .108, 0)], sash)
    jet = hull(f'jet {side}', [(-.84, .085, .085, 0), (-.95, .098, .098, 0), (-.96, .07, .07, 0)], dark)
    fire = hull(f'fire {side}', [(-.955, .068, .068, 0), (-.98, .055, .055, 0)], flame)
    for each in (pod, ring, jet, fire): each.location = (side * .56, -.1, .07)
hull('engine', [(-.92, .15, .125, .03), (-1.04, .17, .14, .03), (-1.05, .125, .1, .03)], dark)
hull('heart', [(-1.045, .12, .097, .03), (-1.07, .1, .08, .03)], flame)
# The eight-pointed star of the riad, on its back.
star = [((.13 if i % 2 == 0 else .093) * math.sin(i * math.pi / 8), -.55 + (.13 if i % 2 == 0 else .093) * math.cos(i * math.pi / 8)) for i in range(16)]
plate('star', star[::-1], .255, .025, brass, .006)

scene = setup(CELL, CELL, SPP)
scene.view_settings.view_transform, scene.view_settings.look = 'AgX', 'AgX - Punchy'
scene.render.film_transparent = True
scene.render.image_settings.file_format, scene.render.image_settings.color_mode = 'PNG', 'RGBA'
camera = bpy.data.objects.new('eye', bpy.data.cameras.new('eye'))
bpy.context.collection.objects.link(camera)
camera.data.type, camera.data.ortho_scale = 'ORTHO', 2.75
camera.location = (0, .16, 6)
scene.camera = camera
def light(name, place, power, tint, size):
    data = bpy.data.lights.new(name, 'AREA')
    data.energy, data.color, data.size = power, tint, size
    obj = bpy.data.objects.new(name, data)
    obj.location = place
    obj.rotation_euler = (-obj.location).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.collection.objects.link(obj)
# The holes light it from two sides, each in its own colour. Not from above: the wings would only mirror that.
light('sun', (0, 4.2, 3.6), 300, (1, .95, .88), 1.6)
light('violet', (-4, 0, 1.4), 170, (.7, .45, 1), 2)
light('teal', (4, 0, 1.4), 170, (.35, .85, 1), 2)
world = bpy.data.worlds.new('sky')
scene.world = world
world.use_nodes = True
world.node_tree.nodes['Background'].inputs[0].default_value = (.12, .11, .18, 1)

sheet = np.zeros((CELL * len(DYES), CELL * len(BANKS), 4), np.float32)
for row, dye in enumerate(DYES):
    for mat, code in zip((cloth, over, sash), dye):
        mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = colour(code)
    for column, bank in enumerate(BANKS):
        ship.rotation_euler = (0, math.radians(bank), 0)
        scene.render.filepath = str(OUT.with_name('cell.png'))
        bpy.ops.render.render(write_still=True)
        cell = bpy.data.images.load(scene.render.filepath, check_existing=False)
        px = np.empty(CELL * CELL * 4, np.float32)
        cell.pixels.foreach_get(px)
        top = len(DYES) - 1 - row
        sheet[top * CELL:(top + 1) * CELL, column * CELL:(column + 1) * CELL] = px.reshape(CELL, CELL, 4)
        bpy.data.images.remove(cell)
result = bpy.data.images.new('sheet', sheet.shape[1], sheet.shape[0], alpha=True)
result.pixels.foreach_set(sheet.ravel())
result.filepath_raw, result.file_format = str(OUT), 'PNG'
result.save()
print('SHEET', OUT)
