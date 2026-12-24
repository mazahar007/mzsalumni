import cv2, numpy as np, math, json
O='web/'
def rd(n): return cv2.imread('src/'+n).astype(np.float32)/255
def wr(n, im, s=None, q=82):
    im=np.clip(im,0,1); im=(im*255+.5).astype(np.uint8)
    if s: im=cv2.resize(im,(s,s),interpolation=cv2.INTER_AREA)
    cv2.imwrite(O+n+'.webp',im,[cv2.IMWRITE_WEBP_QUALITY,q])
def flat(g, sig=140):                       # take away large light/dark areas so tiles repeat invisibly
    k=int(sig); w=cv2.copyMakeBorder(g,k*2,k*2,k*2,k*2,cv2.BORDER_WRAP); b=cv2.GaussianBlur(w,(0,0),k)[k*2:-k*2,k*2:-k*2]; return g/b*b.mean()
def gray(n, mean, con, sig=160):
    g=cv2.cvtColor(rd(n),cv2.COLOR_BGR2GRAY); g=flat(g,sig); g=(g/g.mean()-1)*con+1; return np.clip(g*mean,0,1)
wr('brick', gray('painted_worn_brick_diff.jpg',.72,1.0),1024,84); wr('brick_n', rd('painted_worn_brick_nor_gl.jpg'),1024,86)
wr('plaster', gray('white_plaster_02_diff.jpg',.78,.75),1024,80); wr('plaster_n', rd('white_plaster_02_nor_gl.jpg'),1024,84)
wr('conc', gray('dirty_concrete_diff.jpg',.62,1.0),1024,82)
a=rd('white_plaster_rough_01_diff.jpg'); g=cv2.cvtColor(a,cv2.COLOR_BGR2GRAY); g=(g/g.mean()-1)*1.5+1; wr('aged',np.clip(g*.66,0,1),1024,80)
wr('drive', gray('concrete_wall_008_diff.jpg',.66,1.6)*.6+gray('gravelly_sand_diff.jpg',.66,.7)*.4,1024,82); wr('drive_n', rd('gravelly_sand_nor_gl.jpg'),512,84)
d=rd('gravelly_sand_diff.jpg'); dg=cv2.cvtColor(d,cv2.COLOR_BGR2GRAY)[...,None]; wr('dirt',np.clip((d*.45+dg*.55)*1.12,0,1),1024,80)
g=rd('Grass004/Grass004_1K-JPG_Color.jpg'); g=flat(g,120) if False else np.dstack([flat(g[...,i],150) for i in range(3)]); wr('grass',g,1024,80); wr('grass_n',rd('Grass004/Grass004_1K-JPG_NormalGL.jpg'),512,82)
# tiling value noise: R large, G medium, B fine
rng=np.random.default_rng(3)
def noise(n,s=512):
    r=rng.random((n,n)).astype(np.float32); r=np.pad(r,4,mode='wrap'); k=s/n; b=cv2.resize(r,None,fx=k,fy=k,interpolation=cv2.INTER_CUBIC); o=int(4*k); return b[o:o+s,o:o+s]
def fbm(n,o=4): v=sum(noise(n*2**i)*.5**i for i in range(o)); return (v-v.min())/(v.max()-v.min())
wr('noise',np.dstack([fbm(16,4),fbm(8,5),fbm(4,5)]),512,88)
# leaves + bark
import os
T='nd/node_modules/@dgreenheck/ez-tree/src/lib/assets/'
from PIL import Image
im=Image.open(T+'leaves/ash_color.png').convert('RGBA'); A=np.array(im).astype(np.float32)
al=A[...,3:]/255; rgb=A[...,:3]; bl=rgb*al; w=al.copy()
for s in (4,16,64): b=cv2.GaussianBlur(bl,(0,0),s); ww=cv2.GaussianBlur(w,(0,0),s)[...,None] if w.ndim==2 else cv2.GaussianBlur(w[...,0],(0,0),s)[...,None]; fill=b/np.maximum(ww,1e-4); rgb=np.where((al<.5)&(ww>.002),fill,rgb) if s==4 else np.where((al<.02)&(ww>.002)&(rgb.sum(-1,keepdims=True)<30),fill,rgb)
Image.fromarray(np.dstack([np.clip(rgb,0,255),A[...,3]]).astype(np.uint8),'RGBA').resize((512,512),Image.LANCZOS).save(O+'leaf.webp',quality=84,exact=True)
print('leaf mean',(rgb*al).sum((0,1))/al.sum())
b=cv2.imread(T+'bark/oak_color_1k.jpg'); cv2.imwrite(O+'bark.webp',cv2.resize(b,(512,512),interpolation=cv2.INTER_AREA),[cv2.IMWRITE_WEBP_QUALITY,78])
# sky
os.environ['OPENCV_IO_ENABLE_OPENEXR']='1'
h=cv2.imread('src/sky.hdr',cv2.IMREAD_UNCHANGED); H,W=h.shape[:2]; L=h.mean(2); L2=cv2.GaussianBlur(L,(0,0),5); y,x=np.unravel_index(L2.argmax(),L2.shape)
el=90-180*(y+.5)/H; az=360*(x+.5)/W; print('sun el',el,'u',(x+.5)/W,'max',L.max(),'zenith',h[100].mean(0),'horizon',h[H//2-40].mean(0))
json.dump({'sunU':(x+.5)/W,'sunEl':el},open('out/sky.json','w'))
c=h[:int(H*.56)]*float(os.environ.get('SKYEXP','1.25')); t=c*(1+c/6)/(1+c); t=np.clip(t,0,1)**(1/2.2)
hs=cv2.cvtColor((t).astype(np.float32),cv2.COLOR_BGR2HSV); hs[...,0]=np.where((hs[...,0]>200)&(hs[...,0]<260),hs[...,0]-10,hs[...,0]); hs[...,1]=np.clip(hs[...,1]*1.08,0,1); t=cv2.cvtColor(hs,cv2.COLOR_HSV2BGR)
cv2.imwrite(O+'sky.webp',(t*255).astype(np.uint8),[cv2.IMWRITE_WEBP_QUALITY,86]); cv2.imwrite('out/sky_prev.jpg',cv2.resize((t*255).astype(np.uint8),None,fx=.35,fy=.35))
sm=cv2.resize(np.minimum(h,h[...].mean()*8),(1024,512),interpolation=cv2.INTER_AREA); cv2.imwrite('out/world.hdr',sm)
# city facades: one floor x one bay
def fac(name,wall,seed):
    r=np.random.default_rng(seed); n=4; S=128; im=np.zeros((S*n,S*n,3),np.uint8)
    for j in range(n):
        for i in range(n):
            c=np.full((S,S,3),wall,np.float32); c*=r.uniform(.96,1.03); c[:6]*=.72; c[6:10]*=1.08
            wx=26; wy0,wy1=34,92; gl=np.array([92,86,74],np.float32)*r.uniform(.55,1.25); k=r.random()
            if k<.62: c[wy0-4:wy1+4,wx-4:S-wx+4]*=1.12; c[wy0:wy1,wx:S-wx]=gl; c[wy0:wy1,S//2-2:S//2+2]=230; c[wy0:wy0+12,wx:S-wx]*=.6; c[wy0-10:wy0-5,wx-8:S-wx+8]*=.7
            else: c[22:104,14:S-14]=np.array(wall)*.42; c[74:104,12:S-12]=np.array(wall)*.9; c[78:100:5,12:S-12]*=.55; c[30:74,60:92]=gl*.6
            if r.random()<.25: c[96:110,88:110]=205; c[100:106,92:104]=90
            im[j*S:(j+1)*S,i*S:(i+1)*S]=np.clip(c,0,255)
    g=np.clip(im*(.9+.2*cv2.resize(noise(8,512),(S*n,S*n))[...,None]),0,255).astype(np.uint8); cv2.imwrite(O+name+'.webp',g,[cv2.IMWRITE_WEBP_QUALITY,78])
fac('cityA',(188,182,176),1); fac('cityB',(176,190,200),2); fac('cityC',(168,184,198),5)
