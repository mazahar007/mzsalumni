"""Clear gouache / poster-paint layers for the home page gate.
Run from the site folder:  python3 source/paint.py
Inputs : source/gate.jpg, source/behind.jpg, source/far.jpg, source/leaf-left.png, source/leaf-right.png (1360x680)
Outputs: art/bg.webp, art/near.webp, art/far-full.jpg, art/leaf-l.webp, art/leaf-r.webp, art/poster.jpg (2720x1360)
"""
import cv2, numpy as np, os
K = 2
W, H = 1360 * K, 680 * K
os.makedirs('art', exist_ok=True)

def paint(path, flat=24):
    im = cv2.resize(cv2.imread(path), (W, H), interpolation=cv2.INTER_LANCZOS4)
    im = cv2.addWeighted(im, 1.5, cv2.GaussianBlur(im, (0, 0), 1.2), -.5, 0)          # recover detail
    ep = cv2.edgePreservingFilter(im, flags=1, sigma_s=20, sigma_r=.18)                 # paint-like flat areas
    Z = ep.reshape(-1, 3).astype(np.float32)
    _, _, cent = cv2.kmeans(Z[::9], flat, None, (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 8, 1.0), 1, cv2.KMEANS_PP_CENTERS)
    lab = np.empty(len(Z), np.int32)
    for i in range(0, len(Z), 250000):
        lab[i:i + 250000] = np.argmin(((Z[i:i + 250000, None, :] - cent[None]) ** 2).sum(-1), 1)
    q = cent[lab].reshape(im.shape).astype(np.uint8)
    # clearer mix: a little flat paint, mostly edge-preserved photo detail
    out = (q.astype(np.float32) * .22 + ep.astype(np.float32) * .38 + im.astype(np.float32) * .40)
    out = np.clip(out, 0, 255).astype(np.uint8)
    out = cv2.detailEnhance(out, sigma_s=8, sigma_r=.12)                                    # crisp textures (bricks, bars, letters)
    g = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY)
    ed = cv2.Canny(cv2.GaussianBlur(g, (3, 3), 0), 70, 160)
    ed = cv2.GaussianBlur(ed, (0, 0), .8).astype(np.float32) / 255
    f = out.astype(np.float32) * (1 - .22 * ed[..., None]) / 255                      # thin crisp outlines
    f = np.clip((f - .5) * 1.08 + .5, 0, 1); f[..., 2] *= 1.03; f[..., 0] *= .96         # light warm grade
    f = np.clip(f * 255, 0, 255).astype(np.uint8)
    return cv2.addWeighted(f, 1.35, cv2.GaussianBlur(f, (0, 0), 1.0), -.35, 0)          # final light sharpen

def save(name, bgr, alpha=None, q=84):
    img = bgr if alpha is None else np.dstack([bgr, alpha])
    cv2.imwrite(os.path.join('art', name), img, [cv2.IMWRITE_WEBP_QUALITY, q])

G, B, F = paint('source/gate.jpg'), paint('source/behind.jpg'), paint('source/far.jpg')
cv2.imwrite('art/poster.jpg', G, [cv2.IMWRITE_JPEG_QUALITY, 86])
save('bg.webp', cv2.resize(B, (W // 2, H // 2), interpolation=cv2.INTER_AREA), q=70)   # only used blurred

# near layer = everything except the inside of the arch
cx, cy, rx, ry = 682 * K, 262 * K, 186 * K, 128 * K
m = np.zeros((H, W), np.uint8)
cv2.rectangle(m, (cx - rx, cy), (cx + rx, 592 * K), 255, -1)
cv2.ellipse(m, (cx, cy), (rx, ry), 0, 180, 360, 255, -1)
save('near.webp', B, cv2.GaussianBlur(255 - m, (0, 0), 1.5))

# far layer: only what is seen THROUGH the arch. Everything outside the opening (the arch itself,
# walls) is replaced by a soft continuation of the courtyard, so no ghost of the arch peeks out
# when the near layer moves ahead of it.
inside = cv2.erode(m, np.ones((9 * K, 9 * K), np.uint8))
sw, sh = W // 6, H // 6
small = cv2.resize(F, (sw, sh), interpolation=cv2.INTER_AREA)
smask = cv2.resize(255 - inside, (sw, sh), interpolation=cv2.INTER_NEAREST)
ext = cv2.inpaint(small, smask, 15, cv2.INPAINT_TELEA)
ext = cv2.GaussianBlur(cv2.resize(ext, (W, H), interpolation=cv2.INTER_CUBIC), (0, 0), 10)
k = cv2.GaussianBlur(inside.astype(np.float32) / 255, (0, 0), 6)[..., None]
Ff = np.clip(F * k + ext * (1 - k), 0, 255).astype(np.uint8)
cv2.imwrite('art/far-full.jpg', Ff, [cv2.IMWRITE_JPEG_QUALITY, 86])

for name, src, x0 in [('leaf-l.webp', 'source/leaf-left.png', 500), ('leaf-r.webp', 'source/leaf-right.png', 680)]:
    a = cv2.imread(src, cv2.IMREAD_UNCHANGED)[..., 3]
    a = cv2.resize(a, (a.shape[1] * K, a.shape[0] * K), interpolation=cv2.INTER_LINEAR)
    X0, Y0 = x0 * K, 384 * K
    save(name, G[Y0:Y0 + a.shape[0], X0:X0 + a.shape[1]], a, q=90)
print('done')
