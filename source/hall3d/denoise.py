# Intel denoiser over the baked light: Cycles photographs the light map, laid out flat, and cleans the photo. python denoise.py in.npy
import bpy, sys, numpy as np
D = __import__('os').path.abspath('out')+'/'  # scratch folder
a = np.load(sys.argv[1]).astype(np.float32); n = a.shape[0]; bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
im = bpy.data.images.new('a', n, n, float_buffer=True, is_data=True); im.pixels.foreach_set(np.dstack([a, np.ones((n,n,1),np.float32)]).ravel()); im.update(); im.pack()
me = bpy.data.meshes.new('p'); me.from_pydata([(0,0,0),(1,0,0),(1,1,0),(0,1,0)],[],[(0,1,2,3)]); u = me.uv_layers.new()
for i,q in enumerate([(0,0),(1,0),(1,1),(0,1)]): u.data[i].uv = q
o = bpy.data.objects.new('p', me); sc.collection.objects.link(o); m = bpy.data.materials.new('m'); m.use_nodes = True; T = m.node_tree; T.nodes.clear(); me.materials.append(m)
i = T.nodes.new('ShaderNodeTexImage'); i.image = im; i.interpolation = 'Closest'; e = T.nodes.new('ShaderNodeEmission'); out = T.nodes.new('ShaderNodeOutputMaterial'); T.links.new(i.outputs[0], e.inputs[0]); T.links.new(e.outputs[0], out.inputs[0])
c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = 1; co = bpy.data.objects.new('c', c); co.location = (.5,.5,1); sc.collection.objects.link(co); sc.camera = co
sc.render.engine = 'CYCLES'; k = sc.cycles; k.samples = 1; k.use_denoising = True; k.denoiser = 'OPENIMAGEDENOISE'; k.denoising_input_passes = 'RGB'; k.denoising_prefilter = 'NONE'; k.pixel_filter_type = 'BOX'; k.filter_width = .01; k.use_adaptive_sampling = False
sc.render.resolution_x = sc.render.resolution_y = n; sc.render.resolution_percentage = 100; sc.view_settings.view_transform = 'Raw'; sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_depth = '16'; sc.render.filepath = D+'lm_out.exr'; bpy.ops.render.render(write_still=True)
r = bpy.data.images.load(D+'lm_out.exr'); r.colorspace_settings.name = 'Non-Color'; b = np.zeros(n*n*4, np.float32); r.pixels.foreach_get(b); b = b.reshape(n,n,4)[...,:3]; np.save('out/lmd.npy', b.astype(np.float16)); print('DENOISED', a.mean(), b.mean(), abs(a-b).mean())
