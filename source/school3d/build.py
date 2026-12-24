import bpy, sys, math; sys.path.insert(0, '.')
import model as M
from mathutils import Vector as V
bpy.ops.wm.read_factory_settings(use_empty=True)
NOLM = {'grille','cityA','cityB','cityC','roof'}
def uvbox(pts, n):
    a = max(range(3), key=lambda i: abs(n[i]))
    if a == 0: s = 1 if n.x > 0 else -1; return [(p.y*s, p.z) for p in pts]
    if a == 1: s = -1 if n.y > 0 else 1; return [(p.x*s, p.z) for p in pts]
    return [(p.x, p.y) for p in pts]
def mk(name, F, weld=True):
    mats = sorted(F); vs = []; fs = []; mi = []; uvs = []; idx = {}
    for k, m in enumerate(mats):
        for pts, uv in F[m]:
            n = V((0,0,0))
            for i in range(1, len(pts)-1): n += (pts[i]-pts[0]).cross(pts[i+1]-pts[0])
            if n.length < 1e-10: continue
            n.normalize(); u = uv or uvbox(pts, n); f = []
            for p in pts:
                key = (k, round(p.x,4), round(p.y,4), round(p.z,4))
                if key not in idx: idx[key] = len(vs); vs.append(p)
                f.append(idx[key])
            if len(set(f)) != len(f): continue
            fs.append(f); mi.append(k); uvs.append(u)
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in vs], [], fs)
    for m in mats: me.materials.append(bpy.data.materials.get(m) or bpy.data.materials.new(m))
    l = me.uv_layers.new(name='UVMap')
    for p in me.polygons:
        p.material_index = mi[p.index]; p.use_smooth = True
        for li, u in zip(p.loop_indices, uvs[p.index]): l.data[li].uv = u
    me.set_sharp_from_angle(angle=math.radians(24)); me.update()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o
stat = mk('static', {k: v for k, v in M.F.items() if k not in NOLM})
far = mk('nolm', {k: v for k, v in M.F.items() if k in NOLM})
for k, F in M.LEAF.items(): mk(k, F)
print({o.name: (len(o.data.vertices), len(o.data.polygons)) for o in bpy.data.objects})
# faces nothing can see (inside floors, under slabs): found with a first quick light test, removed so the visible ones get more detail
import os, json
if os.path.exists('out/cull.json'):
    import bmesh; kill = set(json.load(open('out/cull.json'))); bm = bmesh.new(); bm.from_mesh(stat.data); bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.index in kill], context='FACES'); bm.to_mesh(stat.data); bm.free(); print('culled', len(kill))
# lightmap UVs
bpy.context.view_layer.objects.active = stat; stat.select_set(True)
l2 = stat.data.uv_layers.new(name='LM'); stat.data.uv_layers.active = l2
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(40), island_margin=0, area_weight=0, scale_to_bounds=False)
bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale()
bpy.ops.object.mode_set(mode='OBJECT')
d = stat.data; l2 = d.uv_layers['LM']
for p in d.polygons:                       # more light detail where the camera passes close by, less far away
    c = p.center; k = 1.0
    if abs(c.x) < 4 and abs(c.y) < 1.6: k = 2.3
    elif -4.3 < c.x < 3.6 and 34.5 < c.y < 49.5: k = 1.5
    elif c.y > 88 or c.x > 12 or c.x < -9 or c.y < -2.6: k = .5
    elif c.z > 4.9 and abs(c.y) > 2: k = .7
    for li in p.loop_indices: l2.data[li].uv *= k
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
bpy.ops.uv.pack_islands(rotate=True, margin_method='FRACTION', margin=.0009, shape_method='AABB')
bpy.ops.object.mode_set(mode='OBJECT')
import numpy as np
l2 = stat.data.uv_layers['LM']; uv = np.zeros(len(stat.data.loops)*2); l2.data.foreach_get('uv', uv); uv = uv.reshape(-1,2)
A3 = sum(p.area for p in stat.data.polygons); A2 = 0
for p in stat.data.polygons:
    q = uv[list(p.loop_indices)]; x, y = q[:,0], q[:,1]; A2 += abs(np.dot(x, np.roll(y,-1))-np.dot(y, np.roll(x,-1)))/2
print('area m2', A3, 'uv fill', A2, 'texel/m at 2048', 2048*math.sqrt(A2/A3), uv.min(), uv.max())
stat.data.uv_layers.active = stat.data.uv_layers['UVMap']; stat.data.uv_layers['UVMap'].active_render = True
bpy.ops.wm.save_as_mainfile(filepath='out/scene.blend')
