"""Sculpts people, camels and cows as meshes from smooth distance functions.
Run from the repository root:  python3 tools/sculpt.py   ->  films/yusuf/public/*.bin
File layout: uint32 vertices, uint32 triangles, then float32 position, normal, color, leg and uint32 indices."""
import numpy as np,struct,os
OUT=os.environ.get('OUT','films/yusuf/public')
from skimage.measure import marching_cubes
def smin(a,b,k):
    h=np.clip(.5+.5*(b-a)/k,0,1);return b*(1-h)+a*h-k*h*(1-h)
def ell(P,c,r):
    q=(P-np.array(c))/np.array(r);k0=np.linalg.norm(q,axis=-1);k1=np.linalg.norm(q/np.array(r),axis=-1);return k0*(k0-1)/np.maximum(k1,1e-6)
def cap(P,a,b,ra,rb=None):
    rb=ra if rb is None else rb;a=np.array(a,float);b=np.array(b,float);ba=b-a;h=np.clip(((P-a)@ba)/(ba@ba),0,1);return np.linalg.norm(P-a-h[...,None]*ba,axis=-1)-(ra+(rb-ra)*h)
def chain(P,pts,k):
    d=None
    for i in range(len(pts)-1):
        e=cap(P,pts[i][0],pts[i+1][0],pts[i][1],pts[i+1][1]);d=e if d is None else smin(d,e,k)
    return d
def mesh(name,lo,hi,h,parts,merge,legs=None):
    ax=[np.arange(lo[i],hi[i]+h,h,dtype=np.float32) for i in range(3)]
    G=np.stack(np.meshgrid(*ax,indexing='ij'),-1)
    def ev(P):
        D=[f(P) for f,_,_ in parts];d=D[0]
        for e,(f,c,k) in zip(D[1:],parts[1:]): d=smin(d,e,k) if k>0 else np.minimum(d,e)
        return d,D
    d,_=ev(G)
    v,f,_,_=marching_cubes(d,0);v=v*h+np.array(lo)
    v=v.astype(np.float32);e=h*.7;n=np.stack([ev(v+np.eye(3)[i]*e)[0]-ev(v-np.eye(3)[i]*e)[0] for i in range(3)],-1);n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9
    _,D=ev(v);D=np.stack(D,-1);w=np.exp(-np.clip(D-D.min(-1,keepdims=True),0,9)/(h*.6));w/=w.sum(-1,keepdims=True)
    C=np.array([p[1] for p in parts]);c=w@C
    L=np.zeros(len(v))
    if legs is not None:L=legs(v)
    f=f[:,::-1] if np.einsum('ij,ij->i',np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]]),n[f[:,0]]).mean()<0 else f
    with open(f'{OUT}/{name}.bin','wb') as o:
        o.write(struct.pack('<II',len(v),len(f)));o.write(v.astype('<f4').tobytes());o.write(n.astype('<f4').tobytes());o.write(c.astype('<f4').tobytes());o.write(L.astype('<f4').tobytes());o.write(f.astype('<u4').tobytes())
    print(name,len(v),len(f))
R=(1.,1.,1.);W=(.0,.0,.0)   # robe white = tinted later ; special colours carry marker through value
def human(name,walk=False,staff=False,H=1.0,arms='down',child=False):
    def robe(P):
        x,y,z=P[...,0],P[...,1],P[...,2];t=np.clip(y/1.42,0,1)
        zz=z-(.10*(1-t)**2*(1 if walk else 0))
        r=.285-.10*t+.05*(1-t)**3-.035*np.exp(-((y-.95)/.12)**2)
        a=np.arctan2(zz*1.15,x);fold=.016*np.sin(a*11+3*np.sin(y*2.2))*(1-t)**.7+.010*np.sin(a*23+y*4)*(1-t)
        q=np.sqrt(x*x+(zz*1.22)**2);d=(q-r-fold)*.8
        return np.maximum(np.maximum(d,y-1.44),-y+.02)
    sh=lambda P:ell(P,(0,1.36,0),(.235,.12,.135))
    cape=lambda P:ell(P,(0,1.2,-.035),(.25,.32,.15))
    neck=lambda P:cap(P,(0,1.4,0),(0,1.52,.01),.07)
    head=lambda P:ell(P,(0,1.64,.0),(.112,.145,.128))
    def cloth(P):
        x,y,z=P[...,0],P[...,1],P[...,2];a=np.arctan2(z,x)
        o=ell(P,(0,1.655,-.018),(.138,.165,.152))
        dr=cap(P,(0,1.58,-.05),(0,1.36,-.085),.135,.175)+.008*np.sin(a*14)
        o=smin(o,dr,.06)
        o=smin(o,ell(P,(0,1.585,.055),(.098,.085,.095))+.006*np.sin(y*95+x*9),.035);o=smin(o,ell(P,(0,1.475,.03),(.15,.07,.125))+.008*np.sin(y*70+x*14),.03);face=ell(P,(0,1.668,.15),(.066,.017,.075));return np.maximum(o,-face)
    band=lambda P:np.abs(np.linalg.norm(np.stack([np.sqrt((P[...,0])**2+((P[...,2]+.018)*.92)**2)-.142,P[...,1]-1.70+.25*(P[...,2]*-.12)],-1),axis=-1))-.016
    void=lambda P:ell(P,(0,1.665,.045),(.075,.03,.075))
    if arms=='down':
        al=lambda P:np.minimum(chain(P,[((-.235,1.36,0),.07),((-.295,1.08,.02),.072),((-.27,.86,.10),.078)],.04),chain(P,[((.235,1.36,0),.07),((.295,1.08,.02),.072),((.27,.86,.10),.078)],.04));hd=lambda P:np.minimum(ell(P,(-.268,.80,.12),(.032,.055,.032)),ell(P,(.268,.80,.12),(.032,.055,.032)))
    elif arms=='staff':
        al=lambda P:np.minimum(chain(P,[((-.235,1.36,0),.07),((-.295,1.08,.0),.072),((-.27,.86,.04),.078)],.04),chain(P,[((.235,1.36,0),.07),((.33,1.12,.10),.072),((.33,1.16,.32),.075)],.04));hd=lambda P:np.minimum(ell(P,(-.268,.80,.06),(.032,.055,.032)),ell(P,(.335,1.18,.39),(.04,.045,.04)))
    else: # hands held out
        al=lambda P:np.minimum(chain(P,[((-.235,1.36,0),.07),((-.28,1.12,.06),.072),((-.12,1.10,.33),.07)],.04),chain(P,[((.235,1.36,0),.07),((.28,1.12,.06),.072),((.12,1.10,.33),.07)],.04));hd=lambda P:np.minimum(ell(P,(-.08,1.11,.40),(.04,.025,.06)),ell(P,(.08,1.11,.40),(.04,.025,.06)))
    skin=(.42,.26,.17)
    parts=[(robe,R,0),(sh,R,.06),(cape,R,.05),(al,R,.035),(neck,(.1,.07,.05),.02),(cloth,(2.,2.,2.),.02),(void,(.012,.008,.006),0),(band,(.06,.04,.03),0),(hd,skin,0)]
    if staff:parts.append((lambda P:cap(P,(.345,.0,.42),(.335,1.86,.40),.016,.021),(.16,.085,.04),0));parts.append((lambda P:chain(P,[((.335,1.86,.40),.021),((.33,1.95,.36),.02),((.33,1.93,.29),.018)],.01),(.16,.085,.04),0))
    mesh(name,(-.5,0,-.45),(.5,2.02,.55),.0155,parts,0)
human('man1',arms='down');human('man2',walk=True,staff=True,arms='staff');human('man3',arms='out')
def beast(name,cow=False,fat=1.0,load=False):
    if not cow:
        hide=(.42,.24,.115);hip=1.02
        body=lambda P:ell(P,(0,1.36,0),(.27,.34,.66))
        hump=lambda P:ell(P,(0,1.72,-.06),(.14,.27,.28))
        neck=lambda P:chain(P,[((0,1.36,.55),.20),((0,1.20,.86),.14),((0,1.42,1.10),.105),((0,1.80,1.16),.09),((0,2.02,1.20),.088)],.08)
        head=lambda P:smin(ell(P,(0,2.06,1.28),(.088,.10,.15)),ell(P,(0,2.0,1.45),(.062,.065,.13)),.06)
        ear=lambda P:np.minimum(cap(P,(-.07,2.13,1.2),(-.10,2.19,1.17),.022,.012),cap(P,(.07,2.13,1.2),(.10,2.19,1.17),.022,.012))
        tail=lambda P:chain(P,[((0,1.42,-.64),.035),((0,1.05,-.74),.022),((0,.92,-.74),.034)],.02)
        L=[(-.15,.42),(.15,.42),(-.15,-.42),(.15,-.42)]
        def leg(P):
            d=None
            for x,z in L:
                e=chain(P,[((x*.9,1.22,z),.13),((x,.66,z+(.02 if z>0 else -.06)),.062),((x,.62,z+(.02 if z>0 else -.06)),.066),((x,.10,z+.0),.036)],.03);e=smin(e,ell(P,(x,.045,z+.03),(.07,.045,.09)),.03);d=e if d is None else np.minimum(d,e)
            return d
        parts=[(body,hide,0),(hump,hide,.16),(neck,hide,.12),(head,hide,.06),(ear,hide,.01),(tail,(.3,.2,.12),.02),(leg,hide,.07)]
        if load:
            parts+=[(lambda P:ell(P,(0,1.60,-.04),(.30,.16,.42)),(.36,.10,.07),.0),(lambda P:np.minimum(ell(P,(-.36,1.34,-.05),(.17,.27,.34)),ell(P,(.36,1.34,-.05),(.17,.27,.34)))+.01*np.sin(P[...,2]*40),(.50,.36,.20),0),(lambda P:ell(P,(0,1.98,-.06),(.25,.15,.33))+.008*np.sin(P[...,0]*38),(.42,.28,.15),0),(lambda P:np.maximum(np.abs(P[...,2]+.06)-.02,np.abs(ell(P,(0,1.62,-.06),(.545,.535,.44)))-.012),(.12,.07,.04),0)]
        lo,hi,h=(-.62,0,-.85),(.62,2.3,1.68),.021
    else:
        F=fat;hide=(.30,.115,.045) if F>1 else (.40,.35,.30);hip=.72
        rib=(lambda P:.018*np.sin(P[...,2]*46)*np.exp(-((P[...,1]-.98)/.16)**2)*(np.abs(P[...,2]-.05)<.42)) if F<1 else (lambda P:0*P[...,0])
        body=lambda P:ell(P,(0,1.0-.02*(F>1),0),(.30*F,.33*F**.8,.72))+rib(P)
        sho=lambda P:ell(P,(0,1.12,.48),(.22*F**.7,.28*F**.5,.24))
        rump=lambda P:ell(P,(0,1.14,-.52),(.22*F**.8,.22*F**.5,.22))
        neck=lambda P:chain(P,[((0,1.14,.6),.18*F**.6),((0,1.14,.92),.12*F**.5),((0,1.16,1.06),.11)],.06)
        head=lambda P:smin(ell(P,(0,1.18,1.12),(.115,.12,.14)),ell(P,(0,1.04,1.30),(.078,.085,.16)),.07)
        horn=lambda P:np.minimum(chain(P,[((-.08,1.28,1.08),.028),((-.24,1.40,1.08),.022),((-.24,1.60,1.12),.008)],.01),chain(P,[((.08,1.28,1.08),.028),((.24,1.40,1.08),.022),((.24,1.60,1.12),.008)],.01))
        ear=lambda P:np.minimum(ell(P,(-.18,1.2,1.06),(.09,.03,.04)),ell(P,(.18,1.2,1.06),(.09,.03,.04)))
        tail=lambda P:chain(P,[((0,1.2,-.70),.03),((0,.75,-.80),.018),((0,.5,-.80),.04)],.02)
        L=[(-.17,.46),(.17,.46),(-.17,-.52),(.17,-.52)]
        def leg(P):
            d=None
            for x,z in L:
                e=chain(P,[((x*.9,.92,z),.13*F**.8),((x,.48,z-(.05 if z<0 else 0)),.062*F**.4),((x,.12,z),.042*F**.3)],.03);e=smin(e,ell(P,(x,.05,z+.02),(.055,.05,.065)),.02);d=e if d is None else np.minimum(d,e)
            return d
        parts=[(body,hide,0),(sho,hide,.10),(rump,hide,.10),(neck,hide,.10),(head,hide,.05),(horn,(.75,.68,.55),0),(ear,hide,.02),(tail,hide,.02),(leg,hide,.06)]
        if F>1:parts.append((lambda P:ell(P,(0,.66,-.36),(.13,.10,.15)),(.62,.42,.32),.05))
        lo,hi,h=(-.62,0,-.95),(.62,1.7,1.55),.0195
    def legs(v):
        l=np.zeros(len(v));m=v[:,1]<hip
        for i,(x,z) in enumerate(L):
            g=m&(np.sign(v[:,0])==np.sign(x))&(np.abs(v[:,2]-z)<.26)&(np.abs(v[:,0])<.27);l[g]=i+1
        return l
    mesh(name,lo,hi,h,parts,0,legs)
beast('camel');beast('camell',load=True);beast('cowf',cow=True,fat=1.55);beast('cowt',cow=True,fat=.62)
