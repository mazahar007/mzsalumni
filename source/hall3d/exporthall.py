# geometry -> out/raw.glb ; light -> web/light.webp (+ phone size)
import bpy, numpy as np, cv2, json, os
os.makedirs('web', exist_ok=True); a = np.load('out/lmd.npy').astype(np.float32)[::-1]; n = a.shape[0]
med = np.median(a[a.sum(2) > .05], 0); g = np.array([1.0,.835,.665])/(med/med[0]); b = np.maximum(a*g, 0)          # the eye gets used to lamp light: take part of the orange out
print('balance', g)
MAX = 2.0; x = np.clip(b/MAX,0,1); s = np.where(x<=.0031308, x*12.92, 1.055*np.power(np.maximum(x,1e-9),1/2.4)-.055)
s = np.clip(s*255+np.random.default_rng(1).random(s.shape)-.5,0,255).round().astype(np.uint8)[...,::-1]
for f,k in (('light',2048),('light-m',1024)): cv2.imwrite(f'web/{f}.webp', cv2.resize(s,(k,k),interpolation=cv2.INTER_AREA) if n != k else s, [cv2.IMWRITE_WEBP_QUALITY, 90]); print(f, os.path.getsize(f'web/{f}.webp')//1024, 'KB')
import sys
if len(sys.argv) > 1: sys.exit()
bpy.ops.wm.open_mainfile(filepath='out/hall.blend'); bpy.ops.export_scene.gltf(filepath='out/raw.glb', export_format='GLB', export_materials='EXPORT', export_yup=True, export_apply=True, export_tangents=False)
