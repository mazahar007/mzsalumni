"""Make the painted (artistic) layers for the Embers-style gate hero.
Inputs (in site dir): gate.jpg, behind.jpg, far.jpg  (1360x680)
Outputs (in site dir/art): bg.webp, far.webp(alpha), fg-l.webp, fg-c.webp, fg-r.webp (alpha),
                           leaf-l.webp, leaf-r.webp (alpha), poster.jpg
"""
import cv2, numpy as np, sys, os
d = sys.argv[1]; out = os.path.join(d, 'art'); os.makedirs(out, exist_ok=True)
K = 1.5                                   # upscale factor for crisper strokes
W0, H0 = 1360, 680; W, H = int(W0*K), int(H0*K)
rng = np.random.default_rng(7)
paper = cv2.GaussianBlur((rng.random((H, W))*255).astype(np.uint8), (0, 0), 1.4).astype(np.float32)/255
fibre = cv2.GaussianBlur((rng.random((H//6, W//6))*255).astype(np.uint8), (0, 0), 2)
fibre = cv2.resize(fibre, (W, H), interpolation=cv2.INTER_CUBIC).astype(np.float32)/255

def dusk(im):
    """replace the pale daytime sky with a painted dusk gradient"""
    hsv = cv2.cvtColor(im, cv2.COLOR_BGR2HSV)
    b, g, r = [im[..., i].astype(np.int16) for i in range(3)]
    sky = ((b - r > 6) & (hsv[..., 2] > 140) & (hsv[..., 1] < 110)).astype(np.uint8)
    sky[int(H*.62):] = 0
    n, lab, st, _ = cv2.connectedComponentsWithStats(sky, 8)
    keep = np.zeros_like(sky)
    for i in range(1, n):
        if st[i, cv2.CC_STAT_TOP] < H*.05 or st[i, cv2.CC_STAT_AREA] > W*H*.01: keep[lab == i] = 1
    keep = cv2.morphologyEx(keep, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    a = cv2.GaussianBlur(keep.astype(np.float32), (0, 0), 1.5)[..., None]
    y = np.linspace(0, 1, H)[:, None]
    stops = [(0, (20, 14, 24)), (.24, (26, 28, 64)), (.44, (44, 70, 150)), (.58, (90, 150, 236))]   # BGR: night → ember → amber
    grad = np.zeros((H, 1, 3), np.float32)
    for c in range(3):
        grad[:, 0, c] = np.interp(y[:, 0], [p for p, _ in stops], [col[c] for _, col in stops])
    grad = np.repeat(grad, W, axis=1)
    # keep some of the original cloud texture
    tex = (im.astype(np.float32) - cv2.GaussianBlur(im, (0, 0), 8).astype(np.float32)) * .6
    # golden-hour light on everything that is not sky
    warm = im.astype(np.float32) * np.array([.70, .84, .98], np.float32) * .86
    return np.clip(warm*(1-a) + (grad + tex)*a, 0, 255).astype(np.uint8)

def style(path, ss=50, sr=0.42):
    im = dusk(cv2.resize(cv2.imread(path), (W, H), interpolation=cv2.INTER_CUBIC))
    st = cv2.stylization(im, sigma_s=ss, sigma_r=sr).astype(np.float32)
    gray = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY)
    ink = cv2.Canny(cv2.GaussianBlur(gray, (5, 5), 0), 50, 130)
    ink = cv2.GaussianBlur(ink, (0, 0), 0.9).astype(np.float32)/255
    st = st * (1 - 0.42*ink[..., None])
    st = st * (0.9 + 0.1*paper[..., None]) * (0.95 + 0.07*fibre[..., None])
    f = np.clip(st/255, 0, 1)
    # warm late-afternoon grade: deeper contrast, brick-warm mids, slightly dimmed
    f = np.clip((f - .5)*1.15 + .5, 0, 1)
    b, g, r = f[..., 0], f[..., 1], f[..., 2]
    lum = .3*r + .59*g + .11*b
    r = r + .07*(1-lum)*lum*2; g = g + .015*(1-lum); b = b - .05*(1-lum)
    hi = np.clip((lum - .7)/.3, 0, 1)            # warm the highlights a touch
    r = r + .04*hi; b = b - .05*hi
    f = np.dstack([b, g, r])*.9 + .02
    return np.clip(f*255, 0, 255).astype(np.uint8)

def save(name, bgr, alpha=None, q=82):
    img = bgr if alpha is None else np.dstack([bgr, alpha])
    cv2.imwrite(os.path.join(out, name), img, [cv2.IMWRITE_WEBP_QUALITY, q])

S_gate, S_behind, S_far = style(f'{d}/gate.jpg'), style(f'{d}/behind.jpg'), style(f'{d}/far.jpg', 90, 0.6)
P = lambda pts: (np.array(pts, np.float32)*K).astype(np.int32)

save('bg.webp', S_behind, q=80)
cv2.imwrite(os.path.join(out, 'poster.jpg'), S_gate, [cv2.IMWRITE_JPEG_QUALITY, 84])

# arch opening (inside of the arch)
cx, cy, rx, ry = 682, 262, 186, 128
open_m = np.zeros((H, W), np.uint8)
cv2.rectangle(open_m, tuple(P([(cx-rx, cy)])[0]), tuple(P([(cx+rx, 592)])[0]), 255, -1)
cv2.ellipse(open_m, tuple(P([(cx, cy)])[0]), (int(rx*K), int(ry*K)), 0, 180, 360, 255, -1)

# far: only what is seen through the arch, with a soft margin
far_a = cv2.GaussianBlur(cv2.dilate(open_m, np.ones((int(18*K), int(18*K)), np.uint8)), (0, 0), 6)
save('far.webp', S_far, far_a)

# foreground pieces
def poly_mask(pts):
    m = np.zeros((H, W), np.uint8); cv2.fillPoly(m, [P(pts)], 255); return m
left = poly_mask([(0,372),(205,372),(205,290),(215,276),(265,276),(275,290),(275,372),(412,372),(412,680),(0,680)])
right = poly_mask([(952,372),(1058,372),(1058,290),(1068,276),(1120,276),(1130,290),(1130,372),(1360,372),(1360,680),(952,680)])
center = poly_mask([(408,46),(956,46),(956,680),(408,680)])
center[open_m > 0] = 0
center[(P([(0, 592)])[0][1]):, :] = np.where(open_m[(P([(0, 592)])[0][1]):, :] > 0, 255, center[(P([(0, 592)])[0][1]):, :])
soft = lambda m: cv2.GaussianBlur(m, (0, 0), 1.2)
# pieces overlap 2px so no seams show
left = cv2.dilate(left, np.ones((1, 5), np.uint8)); right = cv2.dilate(right, np.ones((1, 5), np.uint8))
def crop_save(name, m):
    ys, xs = np.where(m > 0); x0, x1, y0, y1 = xs.min(), xs.max()+1, ys.min(), ys.max()+1
    save(name, S_behind[y0:y1, x0:x1], soft(m)[y0:y1, x0:x1])
    return [round(v, 5) for v in (x0/W, y0/H, (x1-x0)/W, (y1-y0)/H)]
boxes = {'fg-l': crop_save('fg-l.webp', left), 'fg-c': crop_save('fg-c.webp', center), 'fg-r': crop_save('fg-r.webp', right)}

# gate leaves: painted gate photo cut with the original leaf alpha
for name, src, x0 in [('leaf-l.webp', 'leaf-left.png', 500), ('leaf-r.webp', 'leaf-right.png', 680)]:
    a = cv2.imread(f'{d}/{src}', cv2.IMREAD_UNCHANGED)[..., 3]
    h, w = a.shape
    a2 = cv2.resize(a, (int(w*K), int(h*K)), interpolation=cv2.INTER_LINEAR)
    X0, Y0 = int(x0*K), int(384*K)
    save(name, S_gate[Y0:Y0+a2.shape[0], X0:X0+a2.shape[1]], a2, q=88)
print(boxes)

# layers for the scroll walk-through home hero (old layout, painted look)
near_a = cv2.GaussianBlur(255 - open_m, (0, 0), 1.2)
save('near.webp', S_behind, near_a, q=82)
cv2.imwrite(os.path.join(out, 'far-full.jpg'), S_far, [cv2.IMWRITE_JPEG_QUALITY, 84])
