import os, math, time, subprocess, wave, textwrap, json, argparse
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont
parser=argparse.ArgumentParser();parser.add_argument("--out",required=True);args=parser.parse_args();os.chdir(Path(args.out).resolve())
W,H=720,1280
FONT=os.environ.get('DOCU_FONT_BOLD','DejaVuSans-Bold.ttf')
REG=os.environ.get('DOCU_FONT_REGULAR','DejaVuSans.ttf')
def ft(s,b=True):return ImageFont.truetype(FONT if b else REG,s)
sections=[
(0,6,'HOW AN ENGINE WORKS','THE FOUR-STROKE CYCLE','Inside a four-stroke engine, a piston turns fuel energy into rotation.','Fuel energy becomes rotation.',(157,198,221)),
(6,15,'01 / INTAKE','PISTON MOVES DOWN','The intake valve opens. The piston travels down, drawing a mixture of air and fuel into the cylinder.','Intake valve opens  •  mixture enters',(73,198,244)),
(15,24,'02 / COMPRESSION','PISTON MOVES UP','Both valves close. The piston moves up, compressing the mixture into a small space above it.','Both valves closed  •  mixture compressed',(106,198,244)),
(24,33,'03 / POWER','PISTON MOVES DOWN','A spark ignites the compressed mixture. Expanding gases force the piston down, turning the crankshaft.','Spark ignition  •  expanding gases',(255,176,75)),
(33,42,'04 / EXHAUST','PISTON MOVES UP','The exhaust valve opens. The piston travels back up, pushing spent gases out of the cylinder.','Exhaust valve opens  •  gases leave',(235,139,93)),
(42,48,'THE CYCLE REPEATS','720° OF CRANKSHAFT ROTATION','Four strokes, two crankshaft revolutions. Then the cycle starts again.','4 strokes  •  2 revolutions',(157,198,221))
]
def txt(d,x,y,s,sz,col=(239,245,250),a='la',bold=True):d.text((x,y),s,font=ft(sz,bold),fill=col,anchor=a)
def audio():
 fs=48000;voice=np.zeros(48*fs,np.float32);music=np.zeros_like(voice)
 for start,end,_,_,ss,_,_ in sections:
  Path('speech.txt').write_text(ss)
  subprocess.run(['ffmpeg','-v','error','-y','-f','lavfi','-i','flite=textfile=speech.txt:voice=slt','-ar',str(fs),'-ac','1','speech.wav'],check=True)
  def read(p):
   with wave.open(p,'rb') as w:return np.frombuffer(w.readframes(w.getnframes()),dtype='<i2').astype(np.float32)/32768
  a=read('speech.wav');lim=int((end-start-.5)*fs)
  if len(a)>lim:
   subprocess.run(['ffmpeg','-v','error','-y','-i','speech.wav','-af',f'atempo={len(a)/lim:.6f}','-ar',str(fs),'speech-fit.wav'],check=True);a=read('speech-fit.wav')
  st=int((start+.17)*fs);a=a[:lim];voice[st:st+len(a)]=a*.9
 # original electronic rhythm and subtle metal pulse
 rng=np.random.default_rng(19)
 for j in range(96):
  start=j*fs//2;tt=np.arange(fs//2)/fs;note=[36,36,43,36,39,39,46,39][j%8];f=440*2**((note-69)/12)
  wave1=.08*np.sin(2*np.pi*f*tt)*np.exp(-tt*7)
  if j%2==0:wave1+=.06*np.sin(2*np.pi*(65*tt+3*(1-np.exp(-tt*18))))*np.exp(-tt*16)
  else:wave1+=.02*rng.normal(size=len(tt))*np.exp(-tt*30)
  wave1[:96]*=np.linspace(0,1,96);music[start:start+len(tt)]+=wave1
 for n in [48,55,60]:
  tt=np.arange(48*fs)/fs;music+=.008*np.sin(2*np.pi*440*2**((n-69)/12)*tt)*np.minimum(tt,1)*np.minimum(48-tt,1)
 def write(name,a):
  with wave.open(name,'wb') as w:w.setnchannels(1);w.setsampwidth(2);w.setframerate(fs);w.writeframes(np.int16(np.clip(a,-1,1)*32767).tobytes())
 write('voice.wav',voice);write('music.wav',music)
def frame(n):
 t=(n-1)/12;idx=next(i for i,s in enumerate(sections) if s[0]<=t<s[1]);start,end,title,sub,_,caption,c=sections[idx]
 # use whichever render worker has finished this frame
 dirs=['frames'];p=None
 while p is None:
  for v in dirs:
   q=Path(v)/f'{n:04d}.png'
   if q.exists():
    try:
     img=Image.open(q);img.load();p=q;break
    except Exception:pass
  if p is None:raise FileNotFoundError(f'Missing rendered frame {n:04d}.png; run the Blender full example first.')
 base=Image.new('RGB',(W,H),(28,39,54))
 img=img.resize((620,1102),Image.Resampling.LANCZOS);base.paste(img,(50,76))
 d=ImageDraw.Draw(base)
 # cover top and bottom edges with matched dark panels to preserve object silhouette
 d.rectangle((0,0,W,145),fill=(17,27,40));d.rectangle((0,1154,W,H),fill=(17,27,40))
 txt(d,32,26,'OPEN DOCU KIT   /   ENGINEERING',19,(157,198,221))
 txt(d,32,54,title,39 if len(title)<22 else 33,c)
 txt(d,34,103,sub,24,(226,232,240))
 # tiny progress strip, only stroke portion
 for k in range(4):
  color=c if idx==k+1 else (55,70,86)
  d.rounded_rectangle((35+k*164,136,35+k*164+155,141),radius=2,fill=color)
 txt(d,360,1174,caption,22,(240,247,252),'ma',False)
 txt(d,34,1230,'SIMPLIFIED 3D CUTAWAY',17,(151,176,197),bold=False)
 txt(d,687,1230,f'{t:04.1f}s / 48s',17,(151,176,197),'ra',False)
 if idx in (1,2,3,4):
  # movement arrow at left, placed outside the engine geometry
  x=58;top=620;bottom=732;down=idx in (1,3)
  a=(x,top if down else bottom);b=(x,bottom if down else top)
  d.line((a,b),width=5,fill=c)
  d.polygon([b,(x-10,b[1]+(-18 if down else 18)),(x+10,b[1]+(-18 if down else 18))],fill=c)
 return base
if __name__=='__main__':
 audio()
 p=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pixel_format','rgb24','-video_size','720x1280','-framerate','6','-i','-','-vf','fps=24','-c:v','libx264','-preset','veryfast','-crf','20','-pix_fmt','yuv420p','-threads','3','visual.mp4'],stdin=subprocess.PIPE)
 for i,n in enumerate(range(1,577,2)):
  im=frame(n)
  if n in (1,73,181,289,397,505):im.save(f'preview_{n}.jpg')
  p.stdin.write(im.tobytes())
  if i%48==0:print('Composited',i,flush=True)
 p.stdin.close();assert p.wait()==0
 Path('edit.json').write_text(json.dumps({'width':720,'height':1280,'fps':24,'clips':[{'file':'visual.mp4','seconds':48}],'voice':{'file':'voice.wav','volume':1},'music':{'file':'music.wav','volume':.5},'output':'Engine_Four_Stroke_3D.mp4'},indent=2))
 subprocess.run(['node',str(Path(__file__).resolve().parents[2]/'scripts'/'assemble.mjs'),'edit.json'],check=True)
