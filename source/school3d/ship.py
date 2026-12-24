# final textures -> public/school3d (full size for computers, "-m" half size for phones)
import cv2,os,glob,shutil
O='/home/user/mzsalumni/public/school3d/'; tot=[0,0]
for f in sorted(glob.glob('web/*')):
    n=os.path.basename(f); 
    if n in('campus.glb',): shutil.copy(f,O+n); s=os.path.getsize(O+n); tot[0]+=s; tot[1]+=s; continue
    b=n[:-5]
    if b.endswith('-m') or b=='grass_n': continue
    im=cv2.imread(f,cv2.IMREAD_UNCHANGED); h,w=im.shape[:2]; lm=b in('ssun','sind','gsun','gind','sky','mask')
    if not lm and b in('aged','conc','dirt','brick_n','plaster','plaster_n') and w>768: im=cv2.resize(im,(768,768),interpolation=cv2.INTER_AREA) if 0 else im
    if lm: shutil.copy(f,O+n)
    else: cv2.imwrite(O+n,im,[cv2.IMWRITE_WEBP_QUALITY,78 if w>=1024 else 88])
    tot[0]+=os.path.getsize(O+n)
    if w>=512 and b not in('board','sign','noise','cityA','cityB','cityC'):
        cv2.imwrite(O+b+'-m.webp',cv2.resize(im,(w//2,h//2),interpolation=cv2.INTER_AREA),[cv2.IMWRITE_WEBP_QUALITY,84 if not lm else 90]); tot[1]+=os.path.getsize(O+b+'-m.webp')
    else: tot[1]+=os.path.getsize(O+n)
print('desktop',tot[0]//1024,'KB phone',tot[1]//1024,'KB'); print(sorted(os.listdir(O)))
