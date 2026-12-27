# light for the memory hall. python bakehall.py size samples [preview]
import bpy, sys, math, time, numpy as np
RES, SPP = int(sys.argv[1]), int(sys.argv[2]); bpy.ops.wm.open_mainfile(filepath='out/hall.blend'); sc = bpy.context.scene
COL = dict(brick=(.34,.055,.04), white=(.80,.76,.70), cream=(.74,.67,.57), floor=(.42,.33,.27), hallfloor=(.42,.30,.24), carpet=(.22,.028,.022), wood=(.10,.045,.025), brass=(.5,.33,.12), seat=(.22,.03,.022), ceil=(.72,.67,.60))
EMI = dict(glass=((.36,.52,1.0),.55), lamp=((1,.76,.50),9.0))
for m in bpy.data.materials:
    m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = 1; b.inputs['Specular IOR Level'].default_value = 0
    if m.name in EMI: b.inputs['Base Color'].default_value = (0,0,0,1); c,s = EMI[m.name]; b.inputs['Emission Color'].default_value = (*c,1); b.inputs['Emission Strength'].default_value = s
    else: b.inputs['Base Color'].default_value = (*COL[m.name],1)
o = bpy.data.objects['hall']
for k in range(1,8): c = bpy.data.objects.new(f'c{k}', o.data.copy()); c.rotation_euler = (0,0,k*math.pi/4); sc.collection.objects.link(c)
W = (1,.80,.58)
def area(loc, rot, sx, sy, e, col=W, k=0):
    l = bpy.data.lights.new('a','AREA'); l.shape = 'RECTANGLE'; l.size = sx; l.size_y = sy; l.energy = e; l.color = col; q = bpy.data.objects.new('a', l)
    from mathutils import Matrix, Euler; q.matrix_world = Matrix.Rotation(k*math.pi/4,4,'Z') @ Matrix.Translation(loc) @ Euler(rot).to_matrix().to_4x4(); sc.collection.objects.link(q)
for k in range(8):
    for s in (-1,1):
        for i in range(5): area((s*(2.7-.42),8.6+1+(i+.5)*4,3.14), (0, s*math.radians(20), 0), .07, 1.86, 15, k=k)      # picture lamps, tipped to the wall
    area((0,7.86,5.62), (math.radians(180-14),0,0), 6.2, .1, 42, k=k)                     # hidden cove light washing the dome
    area((0,30.6+.1,.25), (math.radians(180-6),0,0), 2.2, .12, 16, k=k)                      # niche, from below
    for sx in (-1,1): area((sx*2.45,7.55,4.9), (math.radians(-14),0,0), .5, .12, 13, k=k)    # on the pictures in the hall
sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True; sc.world.node_tree.nodes['Background'].inputs[1].default_value = 0
sc.render.engine = 'CYCLES'; c = sc.cycles; c.samples = SPP; c.use_adaptive_sampling = False; c.max_bounces = 7; c.diffuse_bounces = 6; c.sample_clamp_indirect = 4
if len(sys.argv) > 3:
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 20; sc.render.resolution_x = 800; sc.render.resolution_y = 450; c.use_denoising = True
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.exposure = 1
    for n,loc,rot in (('a',(0,-6.5,1.65),(94,0,0)),('b',(0,9.5,1.65),(90,0,0)),('c',(-1,16,1.65),(90,0,-75)),('d',(3,-5,1.65),(110,0,20))):
        cam.location = loc; cam.rotation_euler = [math.radians(a) for a in rot]; sc.render.filepath = f'//pv_{n}.png'; bpy.ops.render.render(write_still=True)
    sys.exit()
img = bpy.data.images.new('lm', RES, RES, float_buffer=True, is_data=True)
for m in o.data.materials:
    n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = img; m.node_tree.nodes.active = n
o.data.uv_layers.active = o.data.uv_layers['LM']; sc.render.bake.margin = 6; sc.render.bake.margin_type = 'EXTEND'
bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; t = time.time()
bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT','INDIRECT'})
a = np.zeros(RES*RES*4, np.float32); img.pixels.foreach_get(a); a = a.reshape(RES,RES,4)[...,:3]; np.save('out/lm.npy', a.astype(np.float16)); print('BAKED', round(time.time()-t), 's', np.percentile(a,[50,90,99,99.9]))
