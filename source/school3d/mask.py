import cv2,numpy as np; from layout import *
W,H=1024,1804; sx=W/(GX[1]-GX[0]); sy=H/(GY[1]-GY[0])
P=lambda x,y:(int((x-GX[0])*sx),int((y-GY[0])*sy))
rng=np.random.default_rng(5)
def nz(n): r=rng.random((int(n*H/W)+4,n+4)).astype(np.float32); return cv2.resize(r,(W,H),interpolation=cv2.INTER_CUBIC)
n1=nz(14)*.55+nz(34)*.3+nz(90)*.15
g=np.zeros((H,W),np.float32); d=np.zeros((H,W),np.float32)
R=lambda im,x0,x1,y0,y1,v:cv2.rectangle(im,P(x0,y0),P(x1,y1),v,-1)
R(g,-30,75,-2.4,155,1.0)
worn=np.clip((n1-.52)*6,0,1); g*=1-.8*worn                                     # worn, dry patches on the field
for c,r in (((36,16),5),((36,80),5),((36,48),4),((3.2,33),1.6),((4.2,51),2.2)): m=np.zeros_like(g); cv2.circle(m,P(*c),int(r*sx),1,-1); g*=1-.9*cv2.GaussianBlur(m,(0,0),8)
m=np.zeros_like(g); cv2.line(m,P(2.8,50),P(15,88),1,int(1.5*sx)); cv2.line(m,P(3,30),P(22,6),1,int(1.1*sx)); g*=1-.75*cv2.GaussianBlur(m,(0,0),5)
R(d,-2.76,1.42,1,91,1); cv2.fillPoly(d,[np.array([P(-2.76,9),P(-2.4,1.2),P(-1.95,-.6),P(1.95,-.6),P(3.6,1.4),P(3.6,6.6),P(1.42,10.5)])],1)
R(d,-10,10.5,87.2,91.4,1); R(d,-13,-10.4,96,150,1); R(d,-13,-9.4,87.2,99,1); R(d,-3.4,.4,95,150,1); R(d,-13,.4,95,97.6,1); R(d,-13,4,34.6,49.4,1)
R(d,-30,75,-17,-5.6,.85)
g[:P(0,-2.4)[1]]=0
g=np.maximum(g*(1-cv2.dilate(d,np.ones((3,3)))),0)
R(g,-2.98,-2.84,6,86,.0); R(g,-30,-15,-2,99,.8)
d=cv2.GaussianBlur(d,(0,0),1.2); g=cv2.GaussianBlur(g,(0,0),1.2)
im=np.dstack([n1*0+cv2.GaussianBlur(n1,(0,0),2),np.clip(d,0,1),np.clip(g,0,1)])   # BGR -> R grass, G concrete, B variation
cv2.imwrite('web/mask.webp',(np.clip(im,0,1)*255).astype(np.uint8)[::-1],[cv2.IMWRITE_WEBP_QUALITY,92]); cv2.imwrite('out/mask.png',(np.clip(im,0,1)*255).astype(np.uint8)[::-1])
