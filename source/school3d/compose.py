import numpy as np,cv2,os
L=lambda n:np.load(f'out/bk_{n}.npy').astype(np.float32)[::-1]          # image row order
def dn(a,s=3,r=.06):
    # smooth sampling noise but keep shadow edges
    b=np.sqrt(np.maximum(a,0)).astype(np.float32)
    for d,q in ((7,r),(9,r*.8),(7,r*.6)): b=cv2.bilateralFilter(b,d,q,s)
    return b*b
enc=lambda v:np.where(v<=.0031308,v*12.92,1.055*np.maximum(v,1e-9)**(1/2.4)-.055)
def out(name,im,q,half=True):
    im=(np.clip(im,0,1)*255+.5).astype(np.uint8); cv2.imwrite(f'web/{name}.webp',im,[cv2.IMWRITE_WEBP_QUALITY,q])
    if half: cv2.imwrite(f'web/{name}-m.webp',cv2.resize(im,None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA),[cv2.IMWRITE_WEBP_QUALITY,q])
for p in 'sg':
    try: sun=L(p+'sun')
    except Exception: continue
    s=sun.mean(2); s=cv2.GaussianBlur(s,(0,0),.6); out(p+'sun',s,90)
    sky=L(p+'sky'); b=dn(L(p+'bnc'),4,.10); 
    if b.shape!=sky.shape: b=cv2.resize(b,(sky.shape[1],sky.shape[0]),interpolation=cv2.INTER_CUBIC)
    sky=np.minimum(sky,2); g=sky.mean(2,keepdims=True); sky=sky*.62+g*.38                      # a little less blue than the raw sky
    ind=dn(sky*.92+b*np.array([1.,1.04,1.1])*1.15); print(p,'ind',np.percentile(ind,[50,90,99.5]).round(3)); out(p+'ind',enc(ind)[...,::-1],90)
sk=cv2.imread('web/sky.webp'); cv2.imwrite('web/sky-m.webp',cv2.resize(sk,None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA),[cv2.IMWRITE_WEBP_QUALITY,84])
