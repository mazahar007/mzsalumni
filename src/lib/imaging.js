// Browser-side picture work for the dashboard: background removal (MediaPipe selfie model),
// the shared 600×720 portrait framing, and the 851×315 cover crop.
import { loadImg } from './util.js';

export const OUT_W = 600, OUT_H = 720, COVER_W = 851, COVER_H = 315;
const BASE = '/vendor/mediapipe/';

let segP = null;
export function segmenter() {
  if (!segP) segP = (async () => {
    const { ImageSegmenter } = await import('@mediapipe/tasks-vision');
    const files = { wasmLoaderPath: BASE + 'wasm/vision_wasm_internal.js', wasmBinaryPath: BASE + 'wasm/vision_wasm_internal.wasm' };
    // the .tflite model is stored with a .wasm name so every static host serves it; it is read as raw bytes
    const model = new Uint8Array(await (await fetch(BASE + 'selfie-segmenter-model.wasm')).arrayBuffer());
    return ImageSegmenter.createFromOptions(files, { baseOptions: { modelAssetBuffer: model }, runningMode: 'IMAGE', outputConfidenceMasks: true, outputCategoryMask: false });
  })();
  return segP;
}

export async function personMask(im) {
  try {
    const seg = await segmenter();
    const r = seg.segment(im), m = r.confidenceMasks[0];
    const a = Float32Array.from(m.getAsFloat32Array()); const w = m.width, h = m.height; r.close && r.close();
    for (let i = 0; i < a.length; i++) a[i] = Math.min(1, Math.max(0, (a[i] - .3) / .4));       // sharpen the confidence a little
    return { a, w, h, ml: true };
  } catch (err) { console.warn('segmenter unavailable, using colour fallback', err); return colourMask(im); }
}

// fallback: flood-fill a plain background from the edges
function colourMask(im) {
  const W = im.width, H = im.height, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'); x.drawImage(im, 0, 0);
  const px = x.getImageData(0, 0, W, H).data, N = W * H;
  const edge = [], B = Math.max(2, Math.round(W * .015));
  for (let y = 0; y < H; y++) for (let i = 0; i < B; i++) edge.push((y * W + i) * 4, (y * W + W - 1 - i) * 4);
  for (let xx = 0; xx < W; xx++) for (let i = 0; i < B; i++) edge.push((i * W + xx) * 4);
  let m = [0, 0, 0]; edge.forEach(o => { m[0] += px[o]; m[1] += px[o + 1]; m[2] += px[o + 2]; }); m = m.map(v => v / edge.length);
  const dist = o => Math.hypot(px[o] - m[0], px[o + 1] - m[1], px[o + 2] - m[2]);
  let sd = 0; edge.forEach(o => { sd += dist(o) ** 2; }); sd = Math.sqrt(sd / edge.length);
  if (sd > 38) return null;
  const T = Math.max(30, sd * 2.6), bg = new Uint8Array(N), q = new Int32Array(N); let h = 0, t = 0;
  const seed = i => { if (!bg[i] && dist(i * 4) < T) { bg[i] = 1; q[t++] = i; } };
  for (let y = 0; y < H; y++) { seed(y * W); seed(y * W + W - 1); } for (let xx = 0; xx < W; xx++) seed(xx);
  while (h < t) { const i = q[h++], xx = i % W; if (xx > 0) seed(i - 1); if (xx < W - 1) seed(i + 1); if (i >= W) seed(i - W); if (i < N - W) seed(i + W); }
  if (t / N < .05 || t / N > .92) return null;
  const a = new Float32Array(N); for (let i = 0; i < N; i++) a[i] = bg[i] ? 0 : 1;
  return { a, w: W, h: H, ml: false };
}

// soft edge + cut-out + the same framing for everyone (person standing on the bottom edge)
export function frame(im, mk) {
  const W = im.width, H = im.height;
  const mc = document.createElement('canvas'); mc.width = mk.w; mc.height = mk.h;
  const mx = mc.getContext('2d'), md = mx.createImageData(mk.w, mk.h);
  for (let i = 0; i < mk.a.length; i++) md.data[i * 4 + 3] = Math.round(mk.a[i] * 255);
  mx.putImageData(md, 0, 0);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  x.filter = 'blur(' + Math.max(1, W / 400).toFixed(1) + 'px)'; x.drawImage(mc, 0, 0, W, H); x.filter = 'none';
  x.globalCompositeOperation = 'source-in'; x.drawImage(im, 0, 0); x.globalCompositeOperation = 'source-over';
  const d = x.getImageData(0, 0, W, H).data; let x0 = W, y0 = H, x1 = 0, y1 = 0;
  for (let y = 0; y < H; y += 2) for (let xx = 0; xx < W; xx += 2) if (d[(y * W + xx) * 4 + 3] > 140) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 <= x0 || y1 <= y0 || (x1 - x0) * (y1 - y0) < W * H * .03) return null;
  const o = document.createElement('canvas'); o.width = OUT_W; o.height = OUT_H;
  const ox = o.getContext('2d'), bw = x1 - x0, bh = y1 - y0;
  const s = Math.min(OUT_H * .9 / bh, OUT_W * .96 / bw), dw = bw * s, dh = bh * s;
  const bottom = y1 >= H - 6 ? OUT_H : OUT_H - 10;
  ox.drawImage(c, x0, y0, bw, bh, (OUT_W - dw) / 2, bottom - dh, dw, dh);
  return o.toDataURL('image/png');
}
// no cut-out possible: same 600×720 frame, the photo fills it
export function coverFrame(im) {
  const o = document.createElement('canvas'); o.width = OUT_W; o.height = OUT_H; const ox = o.getContext('2d');
  const s = Math.max(OUT_W / im.width, OUT_H / im.height);
  ox.drawImage(im, (OUT_W - im.width * s) / 2, (OUT_H - im.height * s) / 2, im.width * s, im.height * s);
  return o.toDataURL('image/jpeg', .85);
}
/** the whole background-removal pipeline for one cropped square: → { photo, original, cut } */
export async function cutOut(src) {
  const im = await loadImg(src), mk = await personMask(im);
  const cut = mk ? frame(im, mk) : null, original = coverFrame(im);
  return { photo: cut || original, original, cut: !!cut };
}
/** 851×315 cover cut from the picture at the chosen position (stored at up to 2x for sharp screens) */
export async function renderCover(src, [x, y]) {
  const im = await loadImg(src), r = COVER_W / COVER_H; let sw = im.width, sh = im.height, sx = 0, sy = 0;
  if (im.width / im.height > r) { sw = im.height * r; sx = (im.width - sw) * x / 100; } else { sh = im.width / r; sy = (im.height - sh) * y / 100; }
  const k = Math.max(1, Math.min(2, sw / COVER_W)), c = document.createElement('canvas'); c.width = Math.round(COVER_W * k); c.height = Math.round(COVER_H * k);
  c.getContext('2d').drawImage(im, sx, sy, sw, sh, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .85);
}
