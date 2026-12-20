"""Draws the stone, cracked-earth and sand textures. Run from the repository root."""
import numpy as np,cv2,os
OUT=os.environ.get('OUT','films/yusuf/public')+'/'
r=np.random.default_rng(4)
def fbm(h,w,o=6,s=4):
    a=np.zeros((h,w),np.float32);g=1
    for i in range(o):
        n=s*2**i;q=r.random((n+1,max(2,int(n*w/h))+1)).astype(np.float32);q[-1]=q[0];q[:,-1]=q[:,0];a+=g*cv2.resize(q,(w,h),interpolation=cv2.INTER_CUBIC);g*=.55
    return (a-a.min())/(a.max()-a.min())
# ashlar stone wall, tileable horizontally by wrap drawing
S=2048;H=np.zeros((S,S),np.float32);T=np.zeros((S,S),np.float32)
y=0
rows=[]
while y<S:
    h=int(r.integers(170,290)); 
    if S-y-h<150:h=S-y
    rows.append((y,h));y+=h
warp=fbm(S,S,4,10)*14;
M=np.zeros((S,S),np.uint8);T8=np.zeros((S,S),np.uint8)
for y,h in rows:
    x=int(r.integers(-250,0));x0=x
    while x<x0+S:
        w=int(r.integers(220,560))
        if x0+S-x-w<180:w=x0+S-x
        for k in (0,S):
            p=np.array([[x+k+9+r.integers(0,9),y+9+r.integers(0,7)],[x+k+w-9-r.integers(0,9),y+9+r.integers(0,9)],[x+k+w-9-r.integers(0,9),y+h-9-r.integers(0,7)],[x+k+9+r.integers(0,9),y+h-9-r.integers(0,9)]])
            if k==0:pp=p
            cv2.fillPoly(M,[pp+[k,0]],255);
            if k==0:t=int(r.integers(90,170))
            cv2.fillPoly(T8,[pp+[k,0]],t)
        x+=w
d=cv2.distanceTransform(M,cv2.DIST_L2,5);edge=np.clip(d/26,0,1)**.6
gx,gy=np.meshgrid(np.arange(S),np.arange(S));w1=fbm(S,S,4,10)*26
mp=lambda a:cv2.remap(a,(gx+w1-13).astype(np.float32),(gy+np.roll(w1,300,1)-13).astype(np.float32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_WRAP)
edge=mp(edge);tone=mp(T8.astype(np.float32))/130
n=fbm(S,S,8,6);n2=fbm(S,S,7,24)
Ht=edge*.75+n*.25+n2*.18-.22*np.clip((n2-.62)*5,0,1)*edge
col=np.zeros((S,S,3),np.float32);base=np.array([92,128,158],np.float32)
v=(.38+.62*edge)*(.62+.38*tone)*(.6+.75*n)*(.8+.4*n2)
col=base*v[...,None];col[...,0]*=.92+.2*fbm(S,S,4,5)
cv2.imwrite(OUT+'stone.jpg',np.clip(col,0,255).astype(np.uint8),[1,90])
hb=cv2.GaussianBlur(Ht.astype(np.float32),(0,0),1.6);dx=cv2.Sobel(hb,cv2.CV_32F,1,0,ksize=3)*7;dy=cv2.Sobel(hb,cv2.CV_32F,0,1,ksize=3)*7
N=np.dstack([np.ones_like(dx),dy,-dx]);N/=np.linalg.norm(N,axis=2,keepdims=True);cv2.imwrite(OUT+'stonen.jpg',((N*.5+.5)*255).astype(np.uint8),[1,92])
# cracked ground: voronoi
P=r.random((420,2))*S;pts=np.vstack([P+[a*S,b*S] for a in(-1,0,1) for b in(-1,0,1)])
pts=pts[(pts>-200).all(1)&(pts<S+200).all(1)]
from scipy.spatial import cKDTree
q=1024;X=np.stack(np.meshgrid(np.arange(q),np.arange(q)),-1).reshape(-1,2)*2.0;wb=cv2.resize(fbm(S,S,6,12),(q,q)).reshape(-1)
X=X+np.stack([wb*60,np.roll(wb,777)*60],1);D,_=cKDTree(pts).query(X,k=2);c=cv2.resize((D[:,1]-D[:,0]).reshape(q,q).astype(np.float32),(S,S))
cr=np.clip(c/11,0,1)**.7;soil=np.array([104,140,172],np.float32)*((.25+.75*cr)*(.7+.5*n))[...,None]
cv2.imwrite(OUT+'crack.jpg',np.clip(soil,0,255).astype(np.uint8),[1,90])
sand=np.array([78,118,150],np.float32)*(.6+.35*n+.35*n2)[...,None];cv2.imwrite(OUT+'soil.jpg',np.clip(sand,0,255).astype(np.uint8),[1,88])
hh=cr*.8+n2*.2;dx=cv2.Sobel(cv2.GaussianBlur(hh.astype(np.float32),(0,0),1.5),cv2.CV_32F,1,0)*6;dy=cv2.Sobel(cv2.GaussianBlur(hh.astype(np.float32),(0,0),1.5),cv2.CV_32F,0,1)*6;N=np.dstack([np.ones_like(dx),dy,-dx]);N/=np.linalg.norm(N,axis=2,keepdims=True);cv2.imwrite(OUT+'crackn.jpg',((N*.5+.5)*255).astype(np.uint8),[1,90])

