# Builds public/art/far-depth.png: an AI depth map (Depth Anything V2 Small, Apache-2.0) of the courtyard
# seen through the arch, used by src/lib/depthParallax.js. Run from the repo root:
#   pip install onnxruntime numpy pillow && python source/make_depth.py
import numpy as np, onnxruntime as ort
from PIL import Image, ImageFilter
SP = 'source/'   # put depthmodel/model.onnx here (onnx-community/depth-anything-v2-small on Hugging Face)
im = Image.open('public/art/far-full.jpg').convert('RGB'); W0, H0 = im.size
box = (1000, 290, 1730, 1190)                       # the courtyard seen through the arch (+ a margin)
crop = im.crop(box); cw, ch = crop.size
H = 728; W = int(round(H * cw / ch / 14)) * 14
x = (np.asarray(crop.resize((W, H), Image.BICUBIC), dtype=np.float32) / 255 - [0.485, 0.456, 0.406]) / [0.229, 0.224, 0.225]
sess = ort.InferenceSession(SP + 'depthmodel/model.onnx', providers=['CPUExecutionProvider'])
d = sess.run(None, {sess.get_inputs()[0].name: x.transpose(2, 0, 1)[None].astype(np.float32)})[0][0]
core = d[int(d.shape[0]*.3):int(d.shape[0]*.97), int(d.shape[1]*.1):int(d.shape[1]*.9)]   # normalise on the courtyard only
lo, hi = np.percentile(core, 1), np.percentile(core, 99.5)
d = np.clip((d - lo) / (hi - lo), 0, 1)                # 1 = nearest, 0 = sky / farthest
dm = Image.fromarray((d * 255).astype(np.uint8)).resize((cw, ch), Image.BICUBIC)
# outside the opening (hidden behind the arch) continue the edge values outward, so there is no depth cliff at the arch
arr = np.asarray(dm)
arr = np.pad(arr, ((box[1], H0 - box[3]), (box[0], W0 - box[2])), mode='edge')
full = Image.fromarray(arr)
full = full.resize((W0 // 2, H0 // 2), Image.BICUBIC).filter(ImageFilter.GaussianBlur(1.5))
full.save('public/art/far-depth.png', optimize=True)
print('saved', full.size)
