import bpy, json, os
bpy.ops.wm.open_mainfile(filepath='out/scene.blend')
# put back the faces that show a thin rim (see uncull.py); they all share one evenly shaded spot of the light map
import numpy as np, bmesh
ind = np.load('out/bk_ssky.npy').astype(np.float32).mean(-1); sun = np.load('out/bk_ssun.npy').astype(np.float32).mean(-1); n = ind.shape[0]
B = 16; m = ind[:n//B*B,:n//B*B].reshape(n//B,B,n//B,B); mean = m.mean((1,3)); dev = m.std((1,3)); su = sun.reshape(n//B,B,n//B,B).max((1,3))
score = np.abs(mean-.13) + dev*3 + su*10; y, x = np.unravel_index(score.argmin(), score.shape); spot = ((x+.5)*B/n, (y+.5)*B/n); print('spot', spot, mean[y,x], dev[y,x])
with bpy.data.libraries.load('out/scene_full.blend') as (a, b): b.meshes = [k for k in a.meshes if k == bpy.data.objects['static'].data.name]
full = b.meshes[0]; st = bpy.data.objects['static'].data; bm = bmesh.new(); bm.from_mesh(st); u0 = bm.loops.layers.uv['UVMap']; u1 = bm.loops.layers.uv['LM']; names = [q.name for q in st.materials]
# small faces buried inside other walls got no light at all: drop them, or they flicker as black specks
rng = np.random.default_rng(1); dead = []
for f in bm.faces:
    q = np.array([l[u1].uv[:] for l in f.loops]); w = rng.dirichlet(np.ones(len(q))*.7, 80) @ q; ix = np.clip((w*n).astype(int), 0, n-1)
    if ind[ix[:,1], ix[:,0]].max() < .002 and f.calc_area() < .6: dead.append(f)
# the same inside the portico's end walls: an end cap lies 1 mm behind the field wall and would flicker through it
for f in bm.faces:
    c = [l.vert.co for l in f.loops]
    if f not in dead and names[f.material_index] == 'brick' and all(abs(v.x-2.6) < .0005 for v in c) and (max(v.y for v in c) < 36.06 or min(v.y for v in c) > 47.94): dead.append(f); print('cap', [tuple(round(x,3) for x in v) for v in c])
print('dead', len(dead)); bmesh.ops.delete(bm, geom=dead, context='FACES')
for i in json.load(open('out/uncull.json')):
    p = full.polygons[i]
    if full.materials[p.material_index].name.startswith('brick'): continue      # these lie exactly inside other brick faces
    p = full.polygons[i]; f = bm.faces.new([bm.verts.new(full.vertices[k].co) for k in p.vertices]); f.material_index = names.index(full.materials[p.material_index].name.split('.')[0])
    for l, k in zip(f.loops, p.loop_indices): l[u0].uv = full.uv_layers['UVMap'].data[k].uv; l[u1].uv = spot
# where two portico piers overlap at a corner the bake is black: cover the overlap with a thin patch lit like the brick beside it
bm.faces.ensure_lookup_table(); X1, T = 2.6, .55
def lit(mat, x, y, z):                      # light-map position of the +x face passing through this point
    for f in bm.faces:
        if f.material_index != names.index(mat): continue
        v = [l.vert.co for l in f.loops]
        if max(abs(c.x-x) for c in v) > .004 or not (min(c.y for c in v) <= y <= max(c.y for c in v) and min(c.z for c in v) <= z <= max(c.z for c in v)): continue
        a, b, c = f.loops[0], f.loops[1], f.loops[2]; M = np.array([[b.vert.co.y-a.vert.co.y, c.vert.co.y-a.vert.co.y], [b.vert.co.z-a.vert.co.z, c.vert.co.z-a.vert.co.z]])
        if abs(np.linalg.det(M)) < 1e-6: continue
        s_, t_ = np.linalg.solve(M, [y-a.vert.co.y, z-a.vert.co.z]); A, B_, C = (np.array(q[u1].uv[:]) for q in (a, b, c)); return tuple(A + s_*(B_-A) + t_*(C-A))
for yc, side in ((35.5+T, -1), (48.5-T, 1)):
    for mat, z0, z1, o, w in (('brick',0,.30,.12,.14), ('brick',.30,.40,.06,.08), ('brick',.40,2.30,.001,.035), ('white',2.30,2.50,.045,.07), ('brick',2.50,4.22,.001,.035)):
        uvL = lit(mat, X1+o, yc+side*(w+.12), (z0+z1)/2)
        if uvL is None: print('no light for', mat, yc, z0); continue
        P = [(yc-w, z0), (yc+w, z0), (yc+w, z1), (yc-w, z1)]; f = bm.faces.new([bm.verts.new((X1+o+.005, a, b)) for a, b in P]); f.material_index = names.index(mat)
        for l, (a, b) in zip(f.loops, P): l[u0].uv = (a, b); l[u1].uv = uvL
        if o > .05: 
            f = bm.faces.new([bm.verts.new(q) for q in ((X1-.01,yc-w,z1+.003), (X1+o+.005,yc-w,z1+.003), (X1+o+.005,yc+w,z1+.003), (X1-.01,yc+w,z1+.003))]); f.material_index = names.index(mat)
            for l in f.loops: l[u0].uv = (l.vert.co.y, l.vert.co.x); l[u1].uv = uvL
bm.to_mesh(st); bm.free(); print('faces', len(st.polygons))
for name in ('rain','round','bush','climb'):
    d = json.load(open(f'out/tree_{name}.json'))
    for k in 'bl':
        if k == 'b' and name in ('bush','climb'): continue
        q = d[k]; P = [(q['p'][i], -q['p'][i+2], q['p'][i+1]) for i in range(0,len(q['p']),3)]; F = [tuple(q['i'][i:i+3]) for i in range(0,len(q['i']),3)]
        me = bpy.data.meshes.new(f'T_{name}_{k}'); me.from_pydata(P,[],F); u = me.uv_layers.new(name='UVMap')
        for l in me.loops: v = q['u'][l.vertex_index*2:l.vertex_index*2+2]; u.data[l.index].uv = v
        for p in me.polygons: p.use_smooth = True
        o = bpy.data.objects.new(me.name, me); bpy.context.scene.collection.objects.link(o)
bpy.ops.export_scene.gltf(filepath=os.path.abspath('out/raw.glb'), export_format='GLB', export_yup=True, export_apply=False, export_normals=True, export_texcoords=True, export_materials='EXPORT', export_animations=False)
