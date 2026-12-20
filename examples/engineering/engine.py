import bpy, math, os, sys, argparse
from pathlib import Path
parser=argparse.ArgumentParser()
parser.add_argument("--out",required=True)
parser.add_argument("--mode",choices=["model","preview","full"],default="preview")
args=parser.parse_args(sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else [])
out=Path(args.out).resolve();out.mkdir(parents=True,exist_ok=True)
from mathutils import Vector
from math import sin,cos,pi,sqrt
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
S=bpy.context.scene
S.render.engine='BLENDER_WORKBENCH'
S.display.shading.light='STUDIO';S.display.shading.studiolight_rotate_z=.4
S.display.shading.color_type='MATERIAL';S.display.shading.show_shadows=True
S.display.shading.show_cavity=True;S.display.shading.cavity_type='BOTH';S.display.shading.curvature_ridge_factor=1.25
S.display.shading.curvature_valley_factor=1.0;S.display.shading.show_specular_highlight=True
S.display.shading.background_type='WORLD';S.world.color=(.018,.027,.045)
S.render.resolution_x=540;S.render.resolution_y=960;S.render.resolution_percentage=100
S.render.fps=12;S.frame_start=1;S.frame_end=576
S.render.image_settings.file_format='PNG';S.render.image_settings.color_mode='RGB';S.render.filepath=str(out/'frames')+os.sep
def mat(n,c):
 m=bpy.data.materials.new(n);m.diffuse_color=(*c,1);return m
steel=mat('Machined steel',(.56,.65,.72));dark=mat('Graphite',(.13,.19,.25));blue=mat('Cylinder cast blue',(.12,.32,.44));brass=mat('Bronze',(.83,.46,.14));silver=mat('Piston alloy',(.7,.76,.78));ringmat=mat('Piston ring',(.10,.12,.16));inletm=mat('Intake - cyan',(.04,.55,.78));exhaustm=mat('Exhaust - copper',(.83,.29,.10));gasmat=mat('Fresh mixture',(.10,.68,.90));fire=mat('Combustion', (1,.47,.04));smoke=mat('Exhaust gas',(.55,.43,.35));white=mat('Ignition',(.98,.90,.68));floor=mat('Base',(.035,.06,.09))
def assign(o,m):
 o.data.materials.append(m);return o
def bevel(o,w=.035):
 m=o.modifiers.new('Rounded machined edges','BEVEL');m.width=w;m.segments=2
 return o
def smooth(o):
 for p in o.data.polygons:p.use_smooth=True
 return o
def cylinder(n,r,h,loc,m,axis='Z',verts=48):
 bpy.ops.mesh.primitive_cylinder_add(vertices=verts,radius=r,depth=h,location=loc)
 o=bpy.context.object;o.name=n;assign(o,m)
 if axis=='Y':o.rotation_euler[0]=pi/2
 if axis=='X':o.rotation_euler[1]=pi/2
 bevel(o,min(.035,h*.16));return o
def cube(n,loc,dim,m):
 bpy.ops.mesh.primitive_cube_add(size=1,location=loc);o=bpy.context.object;o.name=n;o.dimensions=dim;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);assign(o,m);bevel(o,.055);return o
def sphere(n,r,loc,m):
 bpy.ops.mesh.primitive_uv_sphere_add(segments=16,ring_count=8,radius=r,location=loc)
 o=bpy.context.object;o.name=n;assign(o,m);smooth(o);return o
def annulus(n,ri,ro,h,z,m,lo=0,hi=2*pi,axis='Z'):
 seg=60;v=[];f=[]
 for i in range(seg+1):
  a=lo+(hi-lo)*i/seg
  for r,zz in [(ri,z-h/2),(ro,z-h/2),(ro,z+h/2),(ri,z+h/2)]:
   p=(r*cos(a),r*sin(a),zz)
   if axis=='Y':p=(p[0],p[2],p[1])
   v.append(p)
 for i in range(seg):
  for j in range(4):f.append((4*i+j,4*i+(j+1)%4,4*(i+1)+(j+1)%4,4*(i+1)+j))
 if hi-lo<2*pi-.001:f.extend([(0,3,2,1),(4*seg,4*seg+1,4*seg+2,4*seg+3)])
 me=bpy.data.meshes.new(n);me.from_pydata(v,[],f);me.update();o=bpy.data.objects.new(n,me);bpy.context.collection.objects.link(o);assign(o,m);bevel(o,.018);return o
def parent_local(o,p):
 o.parent=p
 return o
def empty(n):
 o=bpy.data.objects.new(n,None);bpy.context.collection.objects.link(o);return o
# cross-section: back 190 degrees of block, leaving camera-facing front open
lo=math.radians(0);hi=math.radians(190)
annulus('Cutaway cylinder wall',1.04,1.31,3.05,3.20,blue,lo,hi)
for z in [1.78,2.05,3.50,4.30,4.67]:
 annulus('Cast reinforcement rib',1.30,1.48,.11,z,blue,lo,hi)
# upright edges of cutaway block, bottom support and machined cylinder head
annulus('Cylinder head cutaway',.04,1.43,.37,4.96,dark,lo,hi)
annulus('Head gasket',1.02,1.43,.09,4.72,brass,lo,hi)
annulus('Lower flange',1.02,1.43,.20,1.70,dark,lo,hi)
cube('Rear pedestal',(0,.85,.14),(2.75,.65,.40),dark)
cube('Engine stand',(0,0,-1.1),(3.5,2.7,.18),floor)
for x in [-1.48,1.48]:
 cube('Mount upright',(x,.8,.15),(.22,.70,2.33),dark)
# stationary crankshaft bearings and through shaft (Y)
cylinder('Crankshaft axle',.24,2.75,(0,0,0),steel,'Y')
for y in [-1.12,1.12]:
 cylinder('Bearing collar',.43,.19,(0,y,0),brass,'Y')
# rotating crank webs, throw and counterweights
crank=empty('Crank - 720 degree rotation')
for y in [-.52,.52]:
 parent_local(cylinder('Crank web',.76,.28,(0,y,0),steel,'Y'),crank)
 parent_local(cylinder('Throw boss',.37,.30,(0,y,.69),brass,'Y'),crank)
 parent_local(cube('Counterweight',(0,y,-.54),(.94,.23,.42),dark),crank)
parent_local(cylinder('Offset crank pin',.21,1.2,(0,0,.70),brass,'Y'),crank)
# piston and piston ring assembly centered at z0 (pin)
piston=empty('Piston linear travel')
for n,r,h,z,m in [('Piston skirt',.97,.68,.05,silver),('Piston crown',1.01,.24,.51,silver),
 ('Upper ring',1.016,.075,.44,ringmat),('Middle ring',1.016,.075,.30,ringmat),('Lower ring',1.016,.075,.16,ringmat)]:
 parent_local(cylinder(n,r,h,(0,0,z),m),piston)
parent_local(cylinder('Wrist pin',.20,2.03,(0,0,0),brass,'Y'),piston)
# rectangular connecting rod and big/small connecting bearings, built facing Y
rod=empty('Connecting rod direction')
parent_local(cube('Rod I-beam',(0,0,1.42),(.28,.33,2.76),steel),rod)
parent_local(cube('Rod reinforcement',(0,-.19,1.42),(.12,.06,2.19),dark),rod)
# rings built in XY plane, then oriented Y; local centers at ends
for z,ri,ro in [(0,.21,.39),(2.85,.15,.28)]:
 o=annulus('Connecting rod bearing',ri,ro,.38,0,brass,axis='Y');o.location.z=z;parent_local(o,rod)
# valves, stem and valve head. X left and right. Head at base z4.80; opening moves down.
valves=[]
for x,m,n in [(-.55,inletm,'Intake'),(.55,exhaustm,'Exhaust')]:
 p=empty(n+' valve motion');p.location=(x,0,4.78)
 parent_local(cylinder(n+' poppet',.39,.12,(0,0,0),m),p)
 parent_local(cylinder(n+' stem',.09,.88,(0,0,.47),steel),p)
 parent_local(cylinder(n+' stem cap',.19,.12,(0,0,.90),m),p)
 cylinder(n+' guide',.19,.56,(x,.0,5.31),dark)
 # angled external port pieces, leave valve stem visible
 cube(n+' port housing',(x,0.65,4.92),(.75,.66,.39),m)
 valves.append(p)
# spark plug with insulator and metal cap
cylinder('Spark plug shell',.16,.45,(0,.05,5.16),steel)
cylinder('Ceramic insulator',.115,.42,(0,.05,5.49),white)
cylinder('Spark electrode',.045,.18,(0,.05,4.86),brass)
# particle indicators. material switches by stage via object hide/render and position
gsets=[]
for m,n in [(gasmat,'Intake mixture'),(fire,'Combustion energy'),(smoke,'Exhaust')]:
 gsets.append([sphere(n+' '+str(j),.09,(0,0,3.6),m) for j in range(14)])
# camera
bpy.ops.object.camera_add(location=(7.10,-12.6,6.25))
cam=bpy.context.object;S.camera=cam;cam.data.type='ORTHO';cam.data.ortho_scale=8.6
def aim(o,target):o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
def key(o,prop,f):o.keyframe_insert(data_path=prop,frame=f)
# 48 seconds, 6 / 9 / 9 / 9 / 9 / 6
for f in range(1,577):
 t=(f-1)/12
 if t<6: phase=0;theta=.35 + .10*sin(t*pi/6)
 elif t<42:phase=min(3,int((t-6)//9));theta=(t-6)*pi/9
 else:phase=4;theta=(t-42)*4*pi/6
 if t<6:theta=.0
 phase= -1 if t<6 else min(3,int((t-6)//9)) if t<42 else int((theta%(4*pi))/pi)
 r=.70;L=2.85;x=r*sin(theta);z=r*cos(theta);pz=z+sqrt(L*L-x*x)
 crank.rotation_euler=(0,theta,0);key(crank,'rotation_euler',f)
 piston.location=(0,0,pz);key(piston,'location',f)
 rod.location=(x,0,z);rod.rotation_euler=Vector((-x,0,pz-z)).to_track_quat('Z','Y').to_euler();key(rod,'location',f);key(rod,'rotation_euler',f)
 progress=(theta%pi)/pi
 for i,v in enumerate(valves):
  isopen=(phase==0 if i==0 else phase==3)
  v.location.z=4.78-(.28*sin(pi*progress) if isopen else 0);key(v,'location',f)
 # particles inside chamber, with visibility managed by zero scaling (easily editable)
 top=pz+.65;gap=max(.08,4.70-top)
 for k,group in enumerate(gsets):
  for j,o in enumerate(group):
   angle=j*2.399;rr=.18+.52*((j%4)/4)
   zz=top+.05+(gap-.05)*((j*.618+progress*.7)%1)
   if k==0:
    active=phase in [0,1];scale=.8 if active else 0
    if phase==0 and j<4:
     rr=.35;zz=4.58-(4.58-top)*((j*.23+progress)%1)
   elif k==1:active=phase==2;scale=(1.15-.65*progress) if active else 0
   else:active=phase==3;scale=.8 if active else 0
   o.location=(rr*cos(angle),rr*sin(angle),zz);o.scale=(scale,)*3;key(o,'location',f);key(o,'scale',f)
 # slightly orbit around front while keeping cutaway visible
 az=-1.31+.12*sin(t*.28);cam.location=(13*cos(az),13*sin(az),5.6+.25*sin(t*.19));aim(cam,(0,0,2.27))
 key(cam,'location',f);key(cam,'rotation_euler',f)
for o in bpy.data.objects:
 if o.animation_data and o.animation_data.action:
  for fc in o.animation_data.action.fcurves:
   for p in fc.keyframe_points:p.interpolation='LINEAR'
# scene labels in video overlay; actual model and animation delivered in blend
S.frame_set(92);bpy.ops.wm.save_as_mainfile(filepath=str(out/'Engine_Four_Stroke.blend'))
if args.mode in ('preview','full'):
 S.render.filepath=str(out/'preview.png');bpy.ops.render.render(write_still=True)
if args.mode=='full':
 S.render.filepath=str(out/'frames')+os.sep;bpy.ops.render.render(animation=True)
