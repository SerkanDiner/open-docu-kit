"""The Apple film's score, played by NumPy: piano, pads, pulses and hits. Ducks under the words in src/subs.ts.
Run inside films/apple-50:  python3 music.py   ->  media/music.wav"""
import os;os.makedirs('media',exist_ok=True)
import re
import numpy as np
from scipy.signal import butter,sosfilt,fftconvolve
from scipy.io import wavfile
SR=48000;T=119.1;OFF=0;N=int(SR*T);rng=np.random.default_rng(7)
dry=np.zeros((N,2));wet=np.zeros((N,2))
f=lambda m:440*2**((m-69)/12)
def put(x,t,g=1,pan=0,rv=.3):
    i=int((t+OFF)*SR);
    if i<0: x=x[-i:];i=0
    x=x[:N-i]
    if len(x)<=0:return
    st=np.stack([x*np.cos((pan+1)*np.pi/4),x*np.sin((pan+1)*np.pi/4)],1)*g
    dry[i:i+len(x)]+=st;wet[i:i+len(x)]+=st*rv
tt=lambda d:np.arange(int(d*SR))/SR
def lp(x,c,o=2):return sosfilt(butter(o,c,'low',fs=SR,output='sos'),x)
def hp(x,c,o=2):return sosfilt(butter(o,c,'high',fs=SR,output='sos'),x)
def piano(m,d=3.2,v=1):
    t=tt(d);F=f(m);x=0
    for k in range(1,9): x=x+np.sin(2*np.pi*F*k*np.sqrt(1+.0004*k*k)*t)*np.exp(-t*(1.1+.75*k))/k**1.25
    x=x+lp(rng.normal(0,1,len(t)),1800)*np.exp(-t*70)*.12
    return x*np.minimum(t/.004,1)*v*np.minimum((d-t)/.2,1)
def pad(ms,d,c=1100,a=.8,r=1.2):
    t=tt(d+r);out=np.zeros((len(t),2))
    for m in ms:
        for ch in (0,1):
            for det in (-.07,.03,.08):
                p=rng.random();F=f(m+det*(1 if ch else -1));ph=(F*t+p)%1
                out[:,ch]+=(2*ph-1)
    e=np.minimum(t/a,1)*np.clip((d+r-t)/r,0,1)
    return np.stack([lp(out[:,0],c,4),lp(out[:,1],c,4)],1)*e[:,None]/len(ms)/3
def putst(x,t,g,rv=.3):
    i=int((t+OFF)*SR);x=x[:N-i];dry[i:i+len(x)]+=x*g;wet[i:i+len(x)]+=x*g*rv
def kick(v=1):
    t=tt(.5);return np.sin(2*np.pi*(46*t+10*(1-np.exp(-t*28))*.9))*np.exp(-t*8)*v
def boom():
    t=tt(3.2);return np.tanh(1.6*np.sin(2*np.pi*(33*t+5*(1-np.exp(-t*9)))))*np.exp(-t*1.5)+lp(rng.normal(0,1,len(t)),240)*np.exp(-t*3)*.6
def tick(c=6000):
    t=tt(.05);return hp(rng.normal(0,1,len(t)),c)*np.exp(-t*140)
def key():
    t=tt(.07);return (hp(rng.normal(0,1,len(t)),1800)*np.exp(-t*90)+np.sin(2*np.pi*310*t)*np.exp(-t*80)*.7)
def whoosh(d,pk=.7):
    t=tt(d);n=rng.normal(0,1,len(t));x=0
    e=np.where(t<d*pk,(t/(d*pk))**2.4,np.clip(1-(t-d*pk)/(d*(1-pk)),0,1)**1.6)
    a=lp(hp(n,200),900);b=hp(n,1500);b=lp(b,5000)
    return (a*(1-e*.5)+b*e*.5)*e
def bass(m,d):
    t=tt(d);return np.tanh(1.5*lp(np.sign(np.sin(2*np.pi*f(m)*t))*.5+np.sin(2*np.pi*f(m)*t),420))*np.minimum(t/.01,1)*np.minimum((d-t)/.05,1)
def pluck(m,v=1):
    t=tt(.7);ph=(f(m)*t)%1;return lp(2*ph-1+np.sin(2*np.pi*f(m)*t),2600)*np.exp(-t*7)*v*np.minimum(t/.003,1)

C=dict(D=[62,66,69,74],Bm=[59,62,66,71],G=[55,59,62,67],A=[57,61,64,69],Em=[55,59,64,67],Fs=[54,57,61,66])
R=dict(D=38,Bm=35,G=31,A=33,Em=28,Fs=30)
def bar(t,c,d=2.4,pd=.28,cut=1200,ar=.0,bs=.16,pn=.0,gr=0,at=.5):
    n=C[c];putst(pad([x-12 for x in n]+[n[3]-12+12*(cut>1500)],d*.96,cut,at,.7),t,pd)
    if ar:
        i=0
        while i*.15<d-.01: put(pluck([n[0]+12,n[1]+12,n[2]+12,n[3]+12,n[2]+12,n[1]+12][i%6],.7+.3*(i%4==0)),t+i*.15,ar,np.sin(i*.9)*.6,.35);i+=1
    if bs and not gr: put(bass(R[c]+(12 if R[c]<30 else 0),d*.96),t,bs,0,.08)
    if pn:
        for j,m in enumerate(n): put(piano(m),t+j*.3,pn,-.3+.2*j,.5)
    if gr:
        k=0
        while k*.3<d-.05: put(bass(R[c]+(12 if R[c]<30 else 0)+(12 if k%4==3 else 0),.26),t+k*.3,.19,0,.05);k+=1
        b=0
        while b*.6<d-.05:
            u=t+b*.6;put(kick(),u,.46,0,.05);put(tick(7000),u+.3,.15,.2,.1)
            if gr>1: put(tick(8000),u+.15,.07,-.3,.1);put(tick(8000),u+.45,.07,.3,.1)
            if b%2: q=tt(.25);put(hp(rng.normal(0,1,len(q)),1400)*np.exp(-q*20),u,.11,0,.4)
            b+=1
def mel(l,g=.16):
    for u,m in l: put(piano(m),u,g,rng.uniform(-.25,.25),.6)
hit=lambda t,g=.55:put(boom(),t,g,0,.5)
wh=lambda t,d=1.4,g=.36,pk=.85:put(whoosh(d,pk),t-d*pk,g,0,.4)
# fox intro
for k,(c,d) in enumerate([('D',1.2),('G',1.2),('A',1.2),('D',1.5)]):
    bar(k*1.2,c,d,ar=.055,cut=900,pd=.2,bs=.1)
mel([(0,74),(.6,78),(1.2,79),(2.4,76),(3.6,78),(4.2,81)],.1);wh(5.1,1.1,.22,.95)
OFF=5.1
putst(pad([38,50,57],2.8,700,.2),0,.32);hit(0,.4);mel([(.6,74),(1.2,69),(1.8,78),(2.4,74)],.15)
OFF=2.7
# tunnel 5.4-9
wh(8.7,3.2,.36,.95)
for k in range(50):
    u=(k+.5)/50;tm=5.4+3.15*(np.arccos(1-2*u)/np.pi);put(tick(3500),tm,.2,(-1)**k*.5,.2);put(pluck(50+[0,7,12,16,19][k%5]+12*(k//25),.8),tm,.08,(-1)**k*.4,.4)
hit(8.7)
bar(9,'D',ar=.07);bar(11.4,'Bm',ar=.08);bar(13.8,'G',1.2,ar=.09);wh(15)
# garage 15-27
bar(15,'D',pn=.13);bar(17.4,'A',pn=.13);bar(19.8,'Bm',pn=.13);bar(22.2,'Em',pn=.11);bar(24.6,'A',pn=.12)
mel([(16.2,78),(18.6,76),(21,74),(25.8,73),(26.4,74)])
q=tt(1.5);put(lp(rng.normal(0,1,len(q)),300)*(np.sin(2*np.pi*13*q)*.3+.7)*np.sin(np.pi*q/1.5)**.6,24.6,.3,-.3,.2);wh(27,1.5,.4,.92);hit(27,.45)
# board 27-38.4
for i,c in enumerate(['G','A','Bm','G']): bar(27+i*2.4,c,ar=.075,gr=1 if i else 0,cut=1300+i*150)
bar(36.6,'A',1.8,ar=.09,gr=1);mel([(34.2,74),(34.8,78),(35.4,76),(36.6,73)]);wh(38.4,1.3,.3)
# apple II
bar(38.4,'D',ar=.1,gr=2,cut=1800);bar(40.8,'G',ar=.1,gr=2,cut=1800);bar(43.2,'A',1.2,ar=.11,gr=2,cut=1900);mel([(39,78),(39.6,81),(40.8,79),(42,78),(43.2,76)]);wh(44.4,1.8,.42,.95)
for k in range(7): put(pluck(74+k*2,1),43.3+k*.15,.1,0,.3)
# mac
hit(44.4,.7);bar(44.4,'D',ar=.1,gr=2,cut=2200,at=.05,pd=.4);bar(46.8,'Bm',ar=.1,gr=2,cut=1900);bar(49.2,'G',ar=.1,gr=2,cut=1700);bar(51.6,'A',1.2,cut=1200)
mel([(44.4,74),(45.6,78),(46.2,81),(46.8,78),(48,74),(49.2,74),(50.4,71),(51.6,69)],.18)
# fox in the middle, curious and quiet
OFF=55.5
bar(0,'Bm',2.4,ar=.05,cut=800,pd=.22,bs=.1);bar(2.4,'Em',2.7,ar=.05,cut=800,pd=.22,bs=.1);mel([(0,66),(1.2,71),(2.4,67),(3.6,74),(4.2,73)],.1)
OFF=60.6
hit(0,.5);bar(0,'Bm',cut=700,bs=.18,pd=.34);bar(2.4,'Fs',2.4,cut=800,bs=.18,pd=.34);mel([(.3,66),(1.2,62),(2.4,61),(3.1,69)],.15)
wh(4.8,1.4,.3,.95);hit(4.8,.4);bar(4.8,'G',ar=.07,cut=1200);bar(7.2,'A',ar=.1,gr=1,cut=1700);mel([(4.8,74),(6,78),(7.2,76),(8.4,81)],.17);wh(9.6,1.8,.4,.95)
OFF=3.0
# imac ipod iphone
hit(67.2,.7)
for i,(c,d) in enumerate([('D',2.4),('A',2.4),('Bm',1.2)]): bar(67.2+i*2.4,c,d,ar=.11,gr=2,cut=2100,pd=.34)
wh(73.2,1,.3);
for i,(c,d) in enumerate([('G',2.4),('D',2.4),('A',1.2)]): bar(73.2+i*2.4,c,d,ar=.12,gr=2,cut=2200,pd=.34)
wh(79.2,1.2,.36);hit(79.2,.55)
for i,(c,d) in enumerate([('Bm',2.4),('G',2.4),('A',1.2)]): bar(79.2+i*2.4,c,d,ar=.12,gr=2 if i<2 else 0,cut=2300-900*(i==2),pd=.36)
mel([(67.2,78),(68.4,81),(69.6,76),(70.8,73),(72,74),(73.2,79),(74.4,78),(75.6,81),(76.8,78),(78,76),(79.2,78),(80.4,74),(81.6,79),(82.8,78),(84,76)],.17)
# jobs: almost nothing
putst(pad([38,50],6.2,420,1.2,1.5),86,.26)
mel([(86.4,66),(87.6,69),(88.8,74),(90.6,73),(91.5,69)],.17)
# park
wh(93,1.8,.3,.95);hit(93,.45);bar(93,'G',ar=.07,cut=1300,pd=.34);bar(95.4,'A',ar=.1,gr=1,cut=1700,pd=.34);bar(97.8,'Bm',ar=.11,gr=2,cut=2000,pd=.34);bar(100.2,'A',.6,ar=.1,gr=1,cut=1800)
mel([(93.6,74),(94.8,78),(96,76),(97.2,81),(98.4,78),(99.6,83)],.17);wh(100.8,1.5,.4,.95)
# globe
hit(100.8,.7);bar(100.8,'D',ar=.12,gr=2,cut=2500,at=.05,pd=.42);bar(103.2,'G',ar=.12,gr=2,cut=2400,pd=.38);bar(105.6,'A',.6,ar=.1,cut=1800)
mel([(100.8,86),(102,81),(102.6,78),(103.2,83),(104.4,79),(105,81)],.18)
# end and the last fox
OFF=109.2
hit(0,.5);bar(0,'D',2.4,cut=1000,pd=.34,at=.1);bar(2.4,'G',2.4,cut=1000,pd=.3);mel([(.6,74),(1.2,69),(1.8,66),(2.7,78),(3.6,76)],.17)
bar(4.8,'A',2.4,ar=.05,cut=900,pd=.22,bs=.1);putst(pad([38,50,57,62,66],2.0,1000,.2,.9),7.2,.34);mel([(4.8,73),(6,76),(7.2,78),(7.5,81),(7.8,86),(7.8,50)],.15)
OFF=0
# reverb
L=int(2.8*SR);ir=np.stack([lp(hp(rng.normal(0,1,L),180),5200) for _ in (0,1)],1)*np.exp(-np.arange(L)/SR*2.3)[:,None];ir[:int(.018*SR)]=0;ir/=np.sqrt((ir**2).sum(0))
rev=np.stack([fftconvolve(wet[:,c],ir[:,c])[:N] for c in (0,1)],1)

x=dry+rev*.7;x=np.stack([hp(x[:,c],28) for c in (0,1)],1)
x*=np.clip((T-np.arange(N)/SR)/1.6,0,1)[:,None]
import soundfile as sf
from scipy.signal import resample_poly
x/=np.abs(x).max()
t=np.arange(N)/SR
env=np.sqrt(np.maximum(fftconvolve((x**2).mean(1),np.hanning(SR*3)/np.hanning(SR*3).sum(),'same'),1e-8))
tgt=np.interp(t,[0,4.9,5.3,11,55.2,55.7,60.4,60.8,65,65.6,88.4,89,95.8,96.2,109,109.4,114,114.4,119.1],[.07,.07,.12,.13,.14,.07,.07,.09,.09,.13,.15,.055,.055,.12,.15,.1,.08,.07,.07]);x*=np.clip((tgt/env)**.75,.2,4)[:,None]
g=np.zeros(N)
for l in open('src/subs.ts'):
    q=re.match(r"\[([\d.]+),([\d.]+),'(.*)'\]",l)
    if q:
        w=[float(v) for v in re.findall(r' (\d+\.?\d*)(?= |$)',q[3]) if float(q[1])<=float(v)<float(q[1])+11];s0,a0=float(q[1]),float(q[2])
        e=a0+max(w)-s0+.1
        if a0==30.1:e=40.4
        g[int((a0-.1)*SR):int(e*SR)]=1;print(a0,round(e,2))
for a0,e in [(.4,5.0),(55.6,60.5),(114.5,118.6)]: g[int(a0*SR):int(e*SR)]=1
g=fftconvolve(g,np.hanning(int(.35*SR))/np.hanning(int(.35*SR)).sum(),'same')
x*=(1-.62*np.clip(g,0,1))[:,None]
x*=np.clip((T-t)/.9,0,1)[:,None]
y=np.tanh(x*1.2);print('peak',np.abs(y).max(),'rms',np.sqrt((y**2).mean()))
wavfile.write('media/music.wav',SR,(y*32767).astype(np.int16))
