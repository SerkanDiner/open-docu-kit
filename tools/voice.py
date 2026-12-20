"""Free offline English narration with Kokoro (Apache-2.0).
  pip install kokoro-onnx soundfile
  Put kokoro-v1.0.onnx and voices-v1.0.bin (github.com/thewh1teagle/kokoro-onnx, Releases) in tools/
  python3 tools/voice.py films/starter/lines.txt films/starter/media/voice.wav bm_george
One sentence per line. Writes the WAV and a .srt with the start and end of every sentence."""
import sys,os,numpy as np,soundfile as sf
from kokoro_onnx import Kokoro
src,out=sys.argv[1:3];voice=sys.argv[3] if len(sys.argv)>3 else 'bm_george';here=os.path.dirname(os.path.abspath(__file__))
k=Kokoro(f'{here}/kokoro-v1.0.onnx',f'{here}/voices-v1.0.bin');parts=[];srt=[];t=0;GAP=.35
ts=lambda s:f'{int(s//3600):02}:{int(s//60%60):02}:{int(s%60):02},{int(s*1000%1000):03}'
for i,l in enumerate([l.strip() for l in open(src,encoding='utf-8') if l.strip()]):
    a,sr=k.create(l,voice=voice,speed=1.0,lang='en-gb' if voice[0]=='b' else 'en-us');n=np.where(np.abs(a)>.012)[0];a=a[max(0,n[0]-500):n[-1]+2500]
    d=len(a)/sr;srt.append(f'{i+1}\n{ts(t)} --> {ts(t+d)}\n{l}\n');parts+=[a,np.zeros(int(GAP*sr),a.dtype)];t+=d+GAP
os.makedirs(os.path.dirname(out) or '.',exist_ok=True);sf.write(out,np.concatenate(parts),sr);open(os.path.splitext(out)[0]+'.srt','w',encoding='utf-8').write('\n'.join(srt));print(out,round(t,2),'s')
