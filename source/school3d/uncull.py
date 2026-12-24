# faces removed by cull.py that can in fact be glimpsed at their rim (undersides of roof slabs…): list them again so export.py puts them back
import bpy, json, random, math
from mathutils import Vector as V; from mathutils.bvhtree import BVHTree
bpy.ops.wm.open_mainfile(filepath='out/scene_full.blend'); random.seed(2)
A = bpy.data.objects['static'].data; vs = [v.co.copy() for v in A.vertices]; T = BVHTree.FromPolygons(vs, [tuple(p.vertices) for p in A.polygons]); kill = json.load(open('out/cull.json')); back = []
def rd(n):
    while True:
        d = V((random.gauss(0,1), random.gauss(0,1), random.gauss(0,1))).normalized()
        if d.dot(n) > .05: return d
def sky(p): return any(T.ray_cast(p, rd(V((0,0,1))))[0] is None for _ in range(14))
for i in kill:
    p = A.polygons[i]; q = [vs[k] for k in p.vertices]; c = p.center; S = []
    for a, b in zip(q, q[1:]+q[:1]):
        for t in (.04,.2,.35,.5,.65,.8,.96):
            e = a.lerp(b, t); S.append(e + (c-e).normalized()*min(.05, (c-e).length*.5))
    ok = 0
    for s in S:
        s = s + p.normal*.002
        for _ in range(12):
            d = rd(p.normal); h = T.ray_cast(s, d)
            if h[0] is not None: continue
            if d.z >= 0: ok += 1; break
            g = s + d*(s.z/-d.z)
            if s.z > .01 and sky(g+V((0,0,.01))): ok += 1; break
    if ok >= 2: back.append(i)
json.dump(back, open('out/uncull.json','w')); print('back', len(back), [(A.materials[A.polygons[i].material_index].name, [round(x,1) for x in A.polygons[i].center], round(A.polygons[i].area,1)) for i in back][:60])
