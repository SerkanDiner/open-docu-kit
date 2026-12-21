"""Places the 17 recorded Apollo 8 lines at their film times, inside the shots that were already rendered.
DLDIR holds the lines as l00.mp3 ... l16.mp3 (one file per line, from one voiceover job).
Pauses inside a line are kept, up to a cap; line 13 (Lovell's words) gets a radio filter.
Usage: python -I place.py DLDIR OUT.wav   -> OUT.wav and OUT.json (each line's start, end and spoken phrases)"""
import sys,site,json,subprocess,wave
sys.path.append(site.getusersitepackages())
import numpy as np
from scipy.signal import butter,sosfilt
sys.stdout.reconfigure(encoding='utf-8',errors='replace')
D=sys.argv[1]; OUT=sys.argv[2]; SR=48000; T=88.0
SHOT_END=[3.2,8.0,10.8,17.7,22.6,28.2,35.0,38.5,44.0,50.0,53.6,59.2,62.3,65.9,69.8,77.4,88.0]  # the shot each line must end inside
# line: (film start, tempo, longest pause kept)
PLAN=[(0.25,1.0,.3),(3.3,1.0,.35),(8.25,1.0,.25),(11.0,1.0,.4),(17.9,1.0,.25),(22.8,1.0,.25),(28.2,1.05,.25),(35.3,1.0,.25),
      (38.8,1.0,.35),(44.2,1.0,.4),(50.2,1.0,.3),(53.8,1.0,.4),(59.65,1.0,.4),(62.5,1.0,.36),(66.1,1.0,.25),(70.1,1.0,.4),(82.5,1.0,.4)]
END_BY=[3.2,8.0,10.8,17.7,22.6,28.2,35.0,38.5,44.0,50.0,53.6,59.2,62.3,65.9,69.8,77.4,88.0]
RADIO={13}
def load(f,tempo):
    af=f'atempo={tempo}' if tempo!=1 else 'anull'
    r=subprocess.run(['ffmpeg','-v','error','-i',f,'-af',af,'-ar',str(SR),'-ac','1','-f','f32le','-'],capture_output=True,check=True)
    return np.frombuffer(r.stdout,dtype=np.float32).copy()
def radio(x):
    """a 1968 air-to-ground voice: narrow band, a little drive, a thin hiss under it"""
    rms=np.sqrt(np.mean(x**2))
    y=sosfilt(butter(4,[380,2700],'band',fs=SR,output='sos'),x)
    y=np.tanh(y/np.abs(y).max()*2.2)
    y+=sosfilt(butter(2,[600,3200],'band',fs=SR,output='sos'),np.random.default_rng(8).normal(0,1,len(y)))*.012
    return (y*rms/np.sqrt(np.mean(y**2))*1.1).astype(np.float32)
def segments(x):
    h=int(.01*SR);n=len(x)//h;db=20*np.log10(np.sqrt(np.mean(x[:n*h].reshape(n,h)**2,axis=1)+1e-12));on=db>-40;segs=[];i=0
    while i<n:
        if on[i]:
            j=i
            while j<n and on[j]:j+=1
            segs.append([i*h,j*h]);i=j
        else:i+=1
    m=[]
    for s in segs:
        if m and s[0]-m[-1][1]<.08*SR:m[-1][1]=s[1]
        else:m.append(s)
    return m
track=np.zeros(int(T*SR),np.float32);info=[];prev_end=0
for k,(st,tempo,cap) in enumerate(PLAN):
    x=load(f'{D}/l{k:02d}.mp3',tempo);segs=segments(x);pad=int(.02*SR)
    parts=[];seg_t=[];t=0
    for i,(a,b) in enumerate(segs):
        a=max(0,a-pad);b=min(len(x),b+pad);y=x[a:b].copy();fl=min(len(y)//4,int(.01*SR))
        y[:fl]*=np.linspace(0,1,fl);y[-fl:]*=np.linspace(1,0,fl)
        if i:
            g=min((segs[i][0]-segs[i-1][1])/SR,cap);parts.append(np.zeros(int(g*SR),np.float32));t+=g
        seg_t.append([round(st+t,3),round(st+t+len(y)/SR,3)]);parts.append(y);t+=len(y)/SR
    y=np.concatenate(parts)
    if k in RADIO:y=radio(y)
    i0=int(st*SR)
    assert st>=prev_end-1e-6,f'line {k} overlaps the one before ({st} < {prev_end:.2f})'
    track[i0:i0+len(y)]+=y;prev_end=st+len(y)/SR
    info.append({'line':k,'start':round(st,3),'end':round(prev_end,3),'segments':seg_t})
    print(f'l{k:02d} {st:6.2f}-{prev_end:6.2f}  shot ends {END_BY[k]:5.1f}  {"OK " if prev_end<=END_BY[k]-.03 else "OVER"}  {len(segs)} phrases')
pk=np.abs(track).max();track*=.89/pk
with wave.open(OUT,'wb') as w:w.setnchannels(1);w.setsampwidth(2);w.setframerate(SR);w.writeframes((np.clip(track,-1,1)*32767).astype('<i2').tobytes())
json.dump(info,open(OUT.replace('.wav','.json'),'w'),indent=1)
print('peak was',round(float(pk),3))
