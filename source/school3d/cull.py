
import bpy,json,numpy as np,random
bpy.ops.wm.open_mainfile(filepath='out/scene.blend'); d=bpy.data.objects['static'].data
a=np.load('out/bk_ssky.npy').astype(np.float32).max(-1); n=a.shape[0]; uv=d.uv_layers['LM'].data; out=[]; area=0
for p in d.polygons:
    q=np.array([uv[i].uv[:] for i in p.loop_indices]); m=0
    for _ in range(40):
        w=np.random.dirichlet(np.ones(len(q))); u=w@q; m=max(m,a[min(n-1,int(u[1]*n)),min(n-1,int(u[0]*n))])
    if m<.0015 and p.area>.25: out.append(p.index); area+=p.area
json.dump(out,open('out/cull.json','w')); print('cull',len(out),area)
