import os, math, subprocess, wave, textwrap, json, argparse
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont
W,H,FPS=720,1280,24
parser=argparse.ArgumentParser();parser.add_argument("--out",required=True);parser.add_argument("--preview",action="store_true");args=parser.parse_args();D=Path(args.out).resolve();D.mkdir(parents=True,exist_ok=True);os.chdir(D)
font=os.environ.get('DOCU_FONT_BOLD','DejaVuSans-Bold.ttf')
regular=os.environ.get('DOCU_FONT_REGULAR','DejaVuSans.ttf')
def ft(s,b=True):
    return ImageFont.truetype(font if b else regular,s)
Y=(255,216,116); BLUE=(115,199,252); WHITE=(242,246,252); MUTED=(151,176,197)
rng=np.random.default_rng(830)
xx,yy=np.meshgrid(np.arange(W),np.arange(H))
glow=np.exp(-(((xx-350)/490)**2+((yy-570)/760)**2)*2)
bg=Image.fromarray(np.uint8(np.stack([5+glow*9,11+glow*15,25+glow*29],axis=-1)))
d=ImageDraw.Draw(bg)
for x,y,r in zip(rng.integers(18,W-18,220),rng.integers(0,H,220),rng.choice([1,1,1,2],220)):
    c=int(rng.integers(40,150));d.ellipse((x-r,y-r,x+r,y+r),fill=(c,c,min(255,c+30)))
def txt(d,x,y,s,size=30,color=WHITE,anchor='la',bold=True):
    d.text((x,y),s,font=ft(size,bold),fill=color,anchor=anchor)
def rr(d,box,fill,outline=None,r=18):d.rounded_rectangle(box,radius=r,fill=fill,outline=outline,width=2)
def line(d,p,fill,width=3):d.line(p,fill=fill,width=width)
def arrow(d,a,b,c=Y,w=4):
    d.line((a,b),fill=c,width=w);ang=math.atan2(b[1]-a[1],b[0]-a[0]);l=13
    d.polygon([b,(b[0]-l*math.cos(ang-.5),b[1]-l*math.sin(ang-.5)),(b[0]-l*math.cos(ang+.5),b[1]-l*math.sin(ang+.5))],fill=c)
def globe(R,light):
    N=2*R+2;y,x=np.mgrid[-R:R+2,-R:R+2]/R
    r=x*x+y*y;mask=r<=1;z=np.sqrt(np.maximum(0,1-r));lx,ly,lz=light
    sh=np.maximum(0,x*lx+y*ly+z*lz);lat=-y
    # Mathematical surface relief, decorative not an actual world map.
    q=np.sin(9*x+4*z)*np.cos(8*y-3*z)+.45*np.sin(17*x-11*y+6*z)+.32*np.cos(23*y+7*z)
    land=q>.30;cloud=(np.sin(17*x+9*y+8*z)+np.sin(25*y-8*x+6*z)>.98)
    col=np.where(land[...,None],np.array([61,124,105]),np.array([25,96,162])).astype(float)
    col=np.where((np.abs(y)>.85)[...,None],col*.45+np.array([213,232,238])*.55,col)
    col=np.where(cloud[...,None],col*.72+np.array([205,226,242])*.28,col)
    col*= (.18+.82*sh)[...,None]
    rim=(np.maximum(0,1-z)**3)*(.25+.75*sh)
    col+=rim[...,None]*np.array([36,89,160])
    a=(mask*255).astype(np.uint8)
    return Image.fromarray(np.dstack((np.clip(col,0,255).astype(np.uint8),a)),'RGBA')
def sun(R):
    y,x=np.mgrid[-R:R+1,-R:R+1]/R;r=x*x+y*y
    n=.5+.5*np.sin(40*x+12*np.sin(15*y))*np.cos(28*y)
    a=(r<=1)*255
    arr=np.stack([255+0*r,160+54*(1-r)+24*n,40+60*(1-r)+20*n,np.zeros_like(r)+a],axis=-1)
    return Image.fromarray(np.clip(arr,0,255).astype(np.uint8),'RGBA')
G={}
for R in (36,55,72,108,150,170):
    for k,l in [('left',(-.91,0,.41)),('right',(.91,0,.41)),('front',(0,-.18,.98))]: G[R,k]=globe(R,l)
S={r:sun(r) for r in (48,70,108,147,190)}
def pasted(im,s,x,y,r):im.paste(s,(int(x-r),int(y-r)),s)
def earth(im,x,y,r,k='front',axis=True):
    pasted(im,G[r,k],x,y,r)
    d=ImageDraw.Draw(im);d.ellipse((x-r-2,y-r-2,x+r+2,y+r+2),outline=(55,134,199),width=2)
    if axis:
        a=math.radians(23.5); dx=-math.sin(a)*(r+23);dy=-math.cos(a)*(r+23)
        line(d,[(x-dx,y-dy),(x+dx,y+dy)],WHITE,3)
        d.ellipse((x+dx-4,y+dy-4,x+dx+4,y+dy+4),fill=WHITE)
        txt(d,x+dx-8,y+dy-10,'N',18,WHITE,'rs')
def star(im,x,y,r):
    d=ImageDraw.Draw(im)
    for q in range(35,0,-4):
        c=int(60*(1-q/39));d.ellipse((x-r-q,y-r-q,x+r+q,y+r+q),outline=(c+45,c+22,c),width=2)
    pasted(im,S[r],x,y,r)
shots=[
("WHY DO WE HAVE","SEASONS?", "If summer means Earth is closer to the Sun, why is it winter in Australia when it is summer in Britain? Distance is not the answer."),
("THE REAL REASON","23.5° AXIAL TILT", "Earth spins around an imaginary axis tilted about twenty three and a half degrees. It keeps pointing almost the same way throughout its yearly orbit."),
("SUNLIGHT","ANGLE MATTERS", "Direct sunlight concentrates energy on a smaller area. Slanted sunlight spreads the same energy over more ground. Longer summer days also deliver more sunlight."),
("JUNE SOLSTICE","NORTH: SUMMER", "In June, the northern half tilts toward the Sun. Britain has longer days, while Australia has shorter days and winter."),
("DECEMBER SOLSTICE","SOUTH: SUMMER", "Six months later, Earth is on the opposite side of its orbit. The southern half now tilts toward the Sun, so Australia has summer."),
("THE YEARLY CYCLE","TILT, NOT DISTANCE", "Around March and September, day and night are nearly equal. The seasons repeat because Earth's tilt changes sunlight angle and day length.")
]
def wrap_words(text,n=36):return textwrap.wrap(text,width=n,break_long_words=False)
def header(im,i,t):
    d=ImageDraw.Draw(im)
    txt(d,42,53,'OPEN DOCU KIT  /  SCIENCE',18,BLUE,bold=True)
    txt(d,42,110,shots[i][0],25,MUTED)
    txt(d,42,147,shots[i][1],47 if len(shots[i][1])<21 else 39,WHITE)
    for k in range(6):
        d.rounded_rectangle((42+k*107,220,42+k*107+100,225),radius=2,fill=BLUE if k<=i else (39,60,78))
def footer(im,i,t):
    d=ImageDraw.Draw(im)
    rr(d,(30,1010,690,1201),(11,20,38),(42,62,83),21)
    # Two short captions per scene, timed to the narration midpoint.
    chunks=[('If summer means Earth is closer to the Sun,','why is it winter in Australia when it is summer in Britain? Distance is not the answer.'),('Earth spins around an imaginary axis tilted about twenty three and a half degrees.','It keeps pointing almost the same way throughout its yearly orbit.'),('Direct sunlight concentrates energy on a smaller area.','Slanted sunlight spreads the same energy over more ground. Longer summer days also deliver more sunlight.'),('In June, the northern half tilts toward the Sun.','Britain has longer days, while Australia has shorter days and winter.'),('Six months later, Earth is on the opposite side of its orbit.','The southern half now tilts toward the Sun, so Australia has summer.'),('Around March and September, day and night are nearly equal.','The seasons repeat because Earth\'s tilt changes sunlight angle and day length.')];st=chunks[i][0 if t<4.5 else 1]
    for n,l in enumerate(wrap_words(st,41)[:5]):txt(d,360,1033+n*30,l,25,WHITE,'mt',False)
    txt(d,42,1235,'SCHEMATIC • NOT TO SCALE',16,MUTED)
    txt(d,678,1235,f'{i+1:02d} / 06',16,MUTED,'ra')
def panel(d,x,y,w,h,label,sub,color):
    rr(d,(x,y,x+w,y+h),(16,31,49),(52,76,94),18)
    txt(d,x+16,y+12,label,25,color)
    txt(d,x+16,y+51,sub,19,WHITE,bold=False)
def frame(i,t):
    im=bg.copy();d=ImageDraw.Draw(im);header(im,i,t)
    p=(1-math.cos(math.pi*min(t/10,1)))/2
    if i==0:
        star(im,155,470,108);earth(im,535,515+int(24*math.sin(t*.55)),108,'left')
        d=ImageDraw.Draw(im);arrow(d,(278,490),(412,490))
        txt(d,155,617,'SUN',25,Y,'ma');txt(d,535,660,'EARTH',25,BLUE,'ma')
        panel(d,40,742,315,120,'BRITAIN','Northern summer',Y)
        panel(d,365,742,315,120,'AUSTRALIA','Southern winter',BLUE)
        txt(d,360,928,'Same planet. Opposite seasons.',28,WHITE,'ma')
    elif i==1:
        earth(im,360,590,170,'left',False)
        d=ImageDraw.Draw(im);line(d,[(360,340),(360,828)],(92,119,140),3)
        a=math.radians(23.5);x=360-240*math.sin(a);y=590-240*math.cos(a)
        line(d,[(720-x,1180-y),(360,590),(x,y)],WHITE,5)
        d.arc((360-105,590-105,360+105,590+105),246.5,270,fill=Y,width=5)
        # use separate angle label away from line
        txt(d,150,385,'23.5°',39,Y,'ma')
        txt(d,x+12,y-18,'NORTH',18,WHITE,'ls')
        txt(d,360,855,'Tilt is measured from vertical',25,WHITE,'ma')
        txt(d,360,900,'relative to the orbital plane.',22,MUTED,'ma',False)
    elif i==2:
        for y0,direct in [(335,True),(670,False)]:
            rr(d,(42,y0,678,y0+260),(15,27,46),(43,67,91),18)
            txt(d,68,y0+15,'DIRECT SUNLIGHT' if direct else 'SLANTED SUNLIGHT',26,Y if direct else BLUE)
            base=y0+192;d.line((85,base,635,base),width=7,fill=(115,154,166))
            if direct:
                starts=[270,310,350,390];ends=[270,310,350,390]
            else:
                starts=[100,146,192,238];ends=[340,394,448,502]
            for j,(x1,x2) in enumerate(zip(starts,ends)):arrow(d,(x1,y0+72+int(3*math.sin(t*4+j))),(x2,base-5),Y,4)
            d.line((ends[0],base+9,ends[-1],base+9),fill=Y if direct else BLUE,width=8)
            txt(d,360,base+33,'Concentrated' if direct else 'Spread across more land',22,WHITE,'ma')
    elif i in (3,4):
        june=i==3
        sx,ex=(132,538) if june else (588,182)
        star(im,sx,515,108)
        for k in [-45,0,45]:
            if june:arrow(d,(sx+124,515+k),(ex-125,515+k),Y,4)
            else:arrow(d,(sx-124,515+k),(ex+125,515+k),Y,4)
        earth(im,ex,515,108,'left' if june else 'right')
        d=ImageDraw.Draw(im)
        txt(d,sx,654,'SUN',24,Y,'ma');txt(d,ex,654,'EARTH',24,BLUE,'ma')
        panel(d,42,734,636,100,'NORTHERN HEMISPHERE','Longer days • summer' if june else 'Shorter days • winter',Y if june else BLUE)
        panel(d,42,850,636,100,'SOUTHERN HEMISPHERE','Shorter days • winter' if june else 'Longer days • summer',BLUE if june else Y)
    else:
        cx,cy=360,620;rx,ry=237,232
        d.ellipse((cx-rx,cy-ry,cx+rx,cy+ry),outline=(97,133,163),width=3)
        star(im,cx,cy,70)
        for name,x,y,k in [('MARCH',cx,cy-ry,'front'),('JUNE',cx+rx,cy,'left'),('SEPT',cx,cy+ry,'front'),('DEC',cx-rx,cy,'right')]:
            earth(im,x,y,36,k)
            d=ImageDraw.Draw(im)
            if name=='MARCH':txt(d,x+65,y-47,name,19,WHITE,'ma')
            elif name=='SEPT':txt(d,x,y+51,name,19,WHITE,'ma')
            elif name=='JUNE':txt(d,x,y+52,name,19,Y,'ma')
            else:txt(d,x,y+52,name,19,BLUE,'ma')
        theta=2*math.pi*p-math.pi/2;ox=cx+rx*math.cos(theta);oy=cy+ry*math.sin(theta)
        d.ellipse((ox-11,oy-11,ox+11,oy+11),fill=Y,outline=WHITE,width=2)
        txt(d,360,935,'One orbit. Four seasons.',28,WHITE,'ma')
        txt(d,360,971,'March & September: near-equal days',20,MUTED,'ma',False)
    footer(im,i,t)
    # subtle fade at boundaries
    fade=min(1,(t+.15)/.24,(10-t+.1)/.24)
    return Image.blend(bg,im,fade) if fade<1 else im
def audio():
    fs=48000;voice=np.zeros(fs*60,np.float32)
    for i,(_,_,s) in enumerate(shots):
        Path('line.txt').write_text(s)
        subprocess.run(['ffmpeg','-v','error','-y','-f','lavfi','-i','flite=textfile=line.txt:voice=slt','-ar',str(fs),'-ac','1','line.wav'],check=True)
        with wave.open('line.wav','rb') as w: a=np.frombuffer(w.readframes(w.getnframes()),dtype='<i2').astype(np.float32)/32768
        if len(a)>fs*9.4:
            ratio=len(a)/(fs*9.4)
            subprocess.run(['ffmpeg','-v','error','-y','-i','line.wav','-af',f'atempo={ratio:.5f}','-ar',str(fs),'faster.wav'],check=True)
            with wave.open('faster.wav','rb') as w:a=np.frombuffer(w.readframes(w.getnframes()),dtype='<i2').astype(np.float32)/32768
        start=i*10*fs+int(.25*fs);n=min(len(a),int(9.5*fs));voice[start:start+n]=a[:n]*.95
    def write(name,s):
        with wave.open(name,'wb') as w:w.setnchannels(1);w.setsampwidth(2);w.setframerate(fs);w.writeframes(np.int16(np.clip(s,-1,1)*32767).tobytes())
    write('voice.wav',voice)
    music=np.zeros(fs*60,np.float32)
    chord_seq=[[48,55,60,64],[45,52,57,60],[41,48,53,57],[43,50,55,59]]
    for k in range(15):
        ch=chord_seq[k%4];start=k*4*fs;tt=np.arange(4*fs)/fs;env=np.minimum(tt/.5,1)*np.minimum((4-tt)/.65,1)
        for n in ch:
            f=440*2**((n-69)/12);music[start:start+len(tt)]+=.027*env*(np.sin(2*np.pi*f*tt)+.2*np.sin(2*np.pi*f*2*tt))
        for j,n in enumerate(ch*2):
            a=start+int(j*.5*fs);u=np.arange(int(.48*fs))/fs;f=440*2**((n+12-69)/12);music[a:a+len(u)]+=.035*np.exp(-u*6)*np.sin(2*np.pi*f*u)
    write('music.wav',music)
if __name__=='__main__':
    for i in range(6):frame(i,4).save(f'preview-{i+1}.jpg')
    if args.preview: raise SystemExit(0)
    audio()
    proc=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pixel_format','rgb24','-video_size',f'{W}x{H}','-framerate',str(FPS),'-i','-','-c:v','libx264','-preset','veryfast','-crf','21','-pix_fmt','yuv420p','-threads','4','visual.mp4'],stdin=subprocess.PIPE)
    for i in range(6):
        for j in range(10*FPS):proc.stdin.write(frame(i,j/FPS).tobytes())
        print('Rendered shot',i+1,flush=True)
    proc.stdin.close();assert proc.wait()==0
    Path('edit.json').write_text(json.dumps({'width':W,'height':H,'fps':FPS,'clips':[{'file':'visual.mp4','seconds':60}],'voice':{'file':'voice.wav','volume':1},'music':{'file':'music.wav','volume':.32},'output':'Earth_Seasons_Education.mp4'},indent=2))
    subprocess.run(['node',str(Path(__file__).resolve().parents[2]/'scripts'/'assemble.mjs'),'edit.json'],check=True)
