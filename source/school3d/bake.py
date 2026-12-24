import bpy, sys, math, json, time, os; sys.path.insert(0,'.'); from pal import *; from layout import *; from mathutils import Vector as V, Matrix
RES, SPP, what = int(sys.argv[1]), int(sys.argv[2]), sys.argv[3]
bpy.ops.wm.open_mainfile(filepath='out/scene.blend'); sc = bpy.context.scene
AZ, EL = math.radians(-44), math.radians(47.86); S = V((math.cos(EL)*math.cos(AZ), math.cos(EL)*math.sin(AZ), math.sin(EL)))
def mat(m, col, alpha=None):
    m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*col,1); b.inputs['Roughness'].default_value = 1; b.inputs['Specular IOR Level'].default_value = 0
    if alpha is not None: b.inputs['Alpha'].default_value = alpha
    return m
for m in list(bpy.data.materials): mat(m, lin(PAL[m.name]), .55 if m.name == 'grille' else None)
for n in ('leafL','leafR'): bpy.data.objects.remove(bpy.data.objects[n])
# ground
me = bpy.data.meshes.new('ground'); (x0,x1),(y0,y1) = GX,GY; me.from_pydata([(x0,y0,0),(x1,y0,0),(x1,y1,0),(x0,y1,0)],[],[(0,1,2,3)]); uv = me.uv_layers.new(name='LM')
for i,u in enumerate([(0,0),(1,0),(1,1),(0,1)]): uv.data[i].uv = u
g = bpy.data.objects.new('ground', me); sc.collection.objects.link(g); gm = mat(bpy.data.materials.new('ground'), (.25,.25,.16)); me.materials.append(gm)
t = gm.node_tree.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(os.path.abspath('out/mask.png')); t.image.colorspace_settings.name = 'Non-Color'
sp = gm.node_tree.nodes.new('ShaderNodeSeparateColor'); mx = gm.node_tree.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; L = gm.node_tree.links
L.new(t.outputs[0], sp.inputs[0]); L.new(sp.outputs[0], mx.inputs[0]); mx.inputs[6].default_value = (.30,.25,.19,1); mx.inputs[7].default_value = (.10,.16,.035,1); L.new(mx.outputs[2], gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
# trees
leaf = mat(bpy.data.materials.new('leaf'), (.10,.18,.04)); im = leaf.node_tree.nodes.new('ShaderNodeTexImage'); im.image = bpy.data.images.load(os.path.abspath('nd/node_modules/@dgreenheck/ez-tree/src/lib/assets/leaves/ash_color.png')); leaf.node_tree.links.new(im.outputs[1], leaf.node_tree.nodes['Principled BSDF'].inputs['Alpha'])
bark = mat(bpy.data.materials.new('bark'), (.16,.12,.09)); TM = {}
def tm(name):
    if name in TM: return TM[name]
    d = json.load(open(f'out/tree_{name}.json')); r = []
    for k, m in (('b',bark),('l',leaf)):
        if k == 'b' and name in ('bush','climb'): continue
        q = d[k]; P = [(q['p'][i], -q['p'][i+2], q['p'][i+1]) for i in range(0,len(q['p']),3)]; F = [tuple(q['i'][i:i+3]) for i in range(0,len(q['i']),3)]
        me = bpy.data.meshes.new(name+k); me.from_pydata(P,[],F); u = me.uv_layers.new(name='UVMap'); 
        for l in me.loops: u.data[l.index].uv = q['u'][l.vertex_index*2:l.vertex_index*2+2]
        me.materials.append(m); r.append(me)
    TM[name] = r; return r
def put(name,x,y,z,s,r):
    for me in tm(name): o = bpy.data.objects.new(me.name, me); o.location=(x,y,z); o.scale=(s,s,s); o.rotation_euler=(0,0,r); sc.collection.objects.link(o)
for q in json.load(open('out/layout.json')): put(q['t'],q['x'],q['y'],0,q['s'],q['r'])
for a,b,n in ((8,32.5,9),(52.5,83,11)):
    for i in range(n): put('climb' if i%3==1 else 'bush', -3.2, a+(i+.5)*(b-a)/n, .3, .8, i*1.7)
# light
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; N = w.node_tree; bg = N.nodes['Background']; e = N.nodes.new('ShaderNodeTexEnvironment'); e.image = bpy.data.images.load(os.path.abspath('out/world.hdr')); mp = N.nodes.new('ShaderNodeMapping'); tc = N.nodes.new('ShaderNodeTexCoord')
u = json.load(open('out/sky.json'))['sunU']; mp.inputs['Rotation'].default_value = (0,0,-(AZ-(.5-u)*2*math.pi)) ; N.links.new(tc.outputs['Generated'],mp.inputs[0]); N.links.new(mp.outputs[0],e.inputs[0]); N.links.new(e.outputs[0],bg.inputs[0])
su = bpy.data.lights.new('s','SUN'); su.energy = math.pi; su.angle = math.radians(.9); so = bpy.data.objects.new('s',su); so.rotation_euler = S.to_track_quat('Z','Y').to_euler(); sc.collection.objects.link(so)
sc.render.engine = 'CYCLES'; c = sc.cycles; c.samples = SPP; c.use_adaptive_sampling = False; c.max_bounces = 5; c.diffuse_bounces = 4; c.transparent_max_bounces = 10; c.use_denoising = False
sc.render.bake.margin = 6; sc.render.bake.margin_type = 'EXTEND'; sc.render.bake.use_clear = True
def bake(obj, name, w_, h_, sun, sky, passes):
    so.hide_render = not sun; bg.inputs[1].default_value = 1.0 if sky else 0.0
    img = bpy.data.images.new(name, w_, h_, float_buffer=True, is_data=True)
    for m in obj.data.materials:
        nt = m.node_tree; n = nt.nodes.get('BK') or nt.nodes.new('ShaderNodeTexImage'); n.name = 'BK'; n.image = img; nt.nodes.active = n
    obj.data.uv_layers.active = obj.data.uv_layers['LM']
    bpy.ops.object.select_all(action='DESELECT'); obj.select_set(True); bpy.context.view_layer.objects.active = obj; t0 = time.time()
    bpy.ops.object.bake(type='DIFFUSE', pass_filter=passes)
    import numpy as np; a = np.zeros(w_*h_*4, np.float32); img.pixels.foreach_get(a); np.save(f'out/bk_{name}.npy', a.reshape(h_,w_,4)[...,:3].astype(np.float16)); print(name, round(time.time()-t0,1),'s max', a.max(), flush=True)
o = bpy.data.objects['static' if what[0]=='s' else 'ground']; W_, H_ = (RES,RES) if what[0]=='s' else (RES*3//4,RES*4//3)
k = what[1:]
if k == 'sun': bake(o, what, W_, H_, True, False, {'DIRECT'})
if k == 'sky': bake(o, what, W_, H_, False, True, {'DIRECT','INDIRECT'})
if k == 'bnc': bake(o, what, W_, H_, True, False, {'INDIRECT'})
