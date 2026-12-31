"""The light body of every other visitor, made from the visitor's own files.

blender --factory-startup -b -P crowd.py -- <public/models/worlds> [share of triangles]
Joints, layers and materials keep their names, so model/look.ts dresses both the same way.
"""
import sys
from pathlib import Path
import bpy

HOME = Path(sys.argv[sys.argv.index('--') + 1])
SHARE = float((sys.argv[sys.argv.index('--') + 2:] or ['.1'])[0])
bpy.ops.wm.read_factory_settings(use_empty=True)
for name in ('visitor', 'wardrobe'):
    bpy.ops.import_scene.gltf(filepath=str(HOME / f'{name}.glb'))

count = lambda obj: sum(len(p.vertices) - 2 for p in obj.data.polygons)
before = after = 0
for obj in [o for o in bpy.data.objects if o.type == 'MESH']:
    was = count(obj)
    before += was
    bpy.context.view_layer.objects.active = obj
    # Every face came with corners of its own. Joined, they can be simplified.
    weld = obj.modifiers.new('weld', 'WELD')
    weld.merge_threshold = .0004
    thin = obj.modifiers.new('thin', 'DECIMATE')
    # Small things would fall apart at the same share.
    thin.ratio = min(1, max(SHARE, 130 / max(was, 1)))
    with bpy.context.temp_override(object=obj, active_object=obj, selected_objects=[obj]):
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
        bpy.ops.object.modifier_apply(modifier='weld')
        bpy.ops.object.modifier_apply(modifier='thin')
        bpy.ops.object.shade_smooth_by_angle(angle=.9)
    after += count(obj)
    print('PART', obj.name, was, count(obj), [m.name for m in obj.data.materials], [a.name for a in obj.data.color_attributes])
print('ALL', before, after)
# Both files brought the same materials: one of each is enough.
for obj in [o for o in bpy.data.objects if o.type == 'MESH']:
    for slot in obj.material_slots:
        slot.material = bpy.data.materials[slot.material.name.split('.')[0]]
bpy.ops.export_scene.gltf(filepath=str(HOME / 'crowd.glb'), export_format='GLB', export_draco_mesh_compression_enable=True,
                          export_draco_mesh_compression_level=7,
                          export_draco_position_quantization=12, export_draco_normal_quantization=8,
                          export_draco_color_quantization=8, export_texcoords=False, export_apply=False, export_animations=False,
                          export_vertex_color='ACTIVE', export_all_vertex_colors=False)
