import {VIEWS} from './valley-theme.js';

const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
export const CUT_MS=2200;
const ENTRY_MS=1280, DAMPING=2.7, BREATH_SECONDS=14;
const blend=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);

// 电影运镜：十个镜头、约 96 秒一轮，缓慢地交代场景。按“交代全景 → 中景 → 近景 → 揭示”组织，
// 角度在顶视、高空俯拍、平视、低角度仰拍之间轮换，每个镜头有自己的焦距（fov）。
//  · 转场：默认硬切（带着速度切，下一个镜头延续运动）；只有开场 / 循环结尾用黑场，光柱冲进极光那一下用白光。
//  · 速度：镜头内按弧长匀速运动（不会在控制点附近忽快忽慢）；只有整段的开头缓起、结尾缓停。
//  · 路径都按地形排过；开运镜时再沿路径预算一次离地高度，得到一条平滑的抬升曲线，不会逐帧“顶”镜头。
//  · 顶视镜头单独给出画面朝向（up 向量），正对地面时不会突然翻转。
// clear：离地最小高度；enter：fade 黑场渐入 / cut 硬切 / flash 白光；exit：fade 黑场渐出；spin：顶视镜头的旋转量（弧度）
export const CINEMA_SHOTS=[
 // 一轮约 96 秒：交代全景的镜头 11～12 秒、运动很慢；细节镜头 7～9 秒，几乎静止或缓慢移动
 {name:'初雪红树谷',move:'高空俯瞰',duration:12000,fov:50,enter:'fade',
  eye:[[4,92,70],[1,86,61]],aim:[[-4,0,22],[-5,0,14]]},
 {name:'雪谷',move:'飞越',duration:11000,fov:56,
  eye:[[2,64,132],[0,55,117],[-2,47,104]],aim:[[0,18,-40],[-4,14,-12],[-8,10,8]]},
 {name:'谷底木屋',move:'低角度',duration:8000,fov:24,clear:1.7,
  eye:[[7,2.4,63],[6,2.5,62.3]],aim:[[-15,4.4,34],[-15,4.7,34]]},
 {name:'谷底木屋',move:'环绕',duration:9000,fov:44,
  eye:[[2.2,6,42],[0.6,6.3,44.9],[-1.6,6.6,47.4]],aim:[[-15,3.6,34],[-15,3.7,34],[-15,3.8,33.8]]},   // 半径约 19 米，只绕约 20°
 {name:'灯笼小路',move:'跟拍',duration:9000,fov:46,clear:2.4,
  eye:[[6,4,14],[7.5,4.2,5],[8.5,4.4,-4]],aim:[[4,3,-18],[5,3.3,-30],[5,3.8,-42]]},
 {name:'谷中红树',move:'仰拍',duration:7000,fov:36,clear:2,
  eye:[[2,5,18],[2.8,5.3,17.2]],aim:[[22,26,-22],[22,27,-22.4]]},
 {name:'谷中红树',move:'升镜',duration:9000,fov:48,
  eye:[[12,13,6],[12.5,22,6],[13,31,5]],aim:[[23,25,-23],[14,27,-70],[-6,26,-128]]},
 {name:'极光光阵',move:'顶视',duration:8000,fov:50,top:true,spin:[.5,.8],
  eye:[[-2.5,46,-123.5],[-2.8,40,-123.8]],aim:[[-6,12,-128],[-6,12,-128]]},
 {name:'极光光阵',move:'仰摇',duration:11000,fov:52,enter:'flash',
  eye:[[5,14,-98],[3.5,15,-101],[2,16,-104]],aim:[[-6,15,-128],[-7,40,-175],[-8,82,-230]]},
 {name:'初雪红树谷',move:'拉远',duration:12000,fov:54,exit:'fade',
  eye:[[0,15,60],[2,25,80],[4,36,98]],aim:[[0,20,-70],[0,20,-74],[0,19,-78]]}
];
const BASE_FOV=57,FADE_MS=2000,FLASH_MS=1400;
const ease=t=>t*t*(3-2*t);
const quart=t=>t<.5?8*t**4:1-8*(1-t)**4;
// 整段的开头缓起、结尾缓停；中间的镜头匀速（硬切时速度连续，才不会显得一顿一顿）
function ramp(t,startSoft,endSoft){
 const a=startSoft?.3:0,b=endSoft?.3:0,v=1/(1-a/2-b/2);
 if(t<a)return .5*v*t*t/a;
 if(t>1-b)return 1-.5*v*(1-t)**2/b;
 return v*(t-a/2);
}
// 均匀 Catmull-Rom：经过每个控制点，段与段之间切线连续
function spline(points,t){
 const n=points.length-1;if(n===1)return blend(points[0],points[1],t);
 const seg=Math.min(n-1,Math.floor(t*n)),u=t*n-seg;
 const p0=points[Math.max(0,seg-1)],p1=points[seg],p2=points[seg+1],p3=points[Math.min(n,seg+2)];
 return p1.map((_,i)=>.5*(2*p1[i]+(-p0[i]+p2[i])*u+(2*p0[i]-5*p1[i]+4*p2[i]-p3[i])*u*u+(-p0[i]+3*p1[i]-3*p2[i]+p3[i])*u*u*u));
}
// 弧长重参数化：返回一张“匀速进度 → 曲线参数”的表，镜头内速度均匀
const ARC_SAMPLES=96;
function arcTable(points){
 const len=[0];let prev=spline(points,0);
 for(let k=1;k<=ARC_SAMPLES;k++){const p=spline(points,k/ARC_SAMPLES);len.push(len[k-1]+Math.hypot(p[0]-prev[0],p[1]-prev[1],p[2]-prev[2]));prev=p;}
 const total=len[ARC_SAMPLES]||1;
 return s=>{const target=s*total;let i=1;while(i<ARC_SAMPLES&&len[i]<target)i++;const span=len[i]-len[i-1]||1;return (i-1+(target-len[i-1])/span)/ARC_SAMPLES;};
}
// 沿路径采样离地所需的抬升量，先“膨胀”（提前开始抬）再多次平滑，得到一条连续的抬升曲线
function liftCurve(points,groundHeight,clear=3){
 const raw=[],r=clear<2.5?2.5:4;
 for(let k=0;k<=ARC_SAMPLES;k++){
  const [x,y,z]=spline(points,k/ARC_SAMPLES);let g=groundHeight(x,z);
  for(let a=0;a<8;a++)g=Math.max(g,groundHeight(x+r*Math.cos(a*Math.PI/4),z+r*Math.sin(a*Math.PI/4)));
  raw.push(Math.max(0,g+clear-y));
 }
 let lift=raw.map((_,k)=>Math.max(...raw.slice(Math.max(0,k-8),k+9)));
 for(let pass=0;pass<3;pass++)lift=lift.map((_,k)=>{const w=lift.slice(Math.max(0,k-5),k+6);return w.reduce((a,b)=>a+b,0)/w.length;});
 return lift.map((v,k)=>Math.max(v,raw[k]));
}
const sampleCurve=(curve,t)=>{const f=t*ARC_SAMPLES,i=Math.min(ARC_SAMPLES-1,Math.floor(f));return curve[i]+(curve[i+1]-curve[i])*(f-i);};
function orbit(eye,aim){
 const [x,y,z]=eye.map((v,i)=>v-aim[i]);
 return {radius:Math.hypot(x,y,z),yaw:Math.atan2(x,z),pitch:Math.atan2(y,Math.hypot(x,z))};
}
function eyeAt({radius,yaw,pitch},aim){
 return [aim[0]+radius*Math.cos(pitch)*Math.sin(yaw),aim[1]+radius*Math.sin(pitch),aim[2]+radius*Math.cos(pitch)*Math.cos(yaw)];
}
const SAFE_BOUNDS={minX:-76,maxX:76,minZ:-92,maxZ:110,maxY:76,clearance:3.5,probe:3};
const VIEW_LIMITS={
 overview:{yaw:.48,pitchMin:-.16,pitchMax:.34,zoomMin:.62,zoomMax:1.08},
 profile:{yaw:.72,pitchMin:-.12,pitchMax:.42,zoomMin:.55,zoomMax:1.35},
 roots:{yaw:.72,pitchMin:-.14,pitchMax:.42,zoomMin:.55,zoomMax:1.35},
 stars:{yaw:.78,pitchMin:-.24,pitchMax:.54,zoomMin:.46,zoomMax:1.12}
};
function safeEye(point,groundHeight){
 const x=clamp(point[0],SAFE_BOUNDS.minX,SAFE_BOUNDS.maxX);
 const z=clamp(point[2],SAFE_BOUNDS.minZ,SAFE_BOUNDS.maxZ);
 const p=SAFE_BOUNDS.probe;
 const floor=Math.max(
  groundHeight(x,z),groundHeight(x-p,z),groundHeight(x+p,z),
  groundHeight(x,z-p),groundHeight(x,z+p)
 )+SAFE_BOUNDS.clearance;
 return [x,clamp(Math.max(point[1],floor),floor,SAFE_BOUNDS.maxY),z];
}
function lookAngles(eye,aim){
 const [x,y,z]=aim.map((v,i)=>v-eye[i]);
 return {dist:Math.hypot(x,y,z),yaw:Math.atan2(x,z),pitch:Math.atan2(y,Math.hypot(x,z))};
}
function aimAt({dist,yaw,pitch},eye){
 return [eye[0]+dist*Math.cos(pitch)*Math.sin(yaw),eye[1]+dist*Math.sin(pitch),eye[2]+dist*Math.cos(pitch)*Math.cos(yaw)];
}
export function createCamera({camera,initial,groundHeight}){
 let activeId=initial;
 let eye=safeEye(VIEWS[initial].eye,groundHeight), aim=VIEWS[initial].aim.slice(), move;
 let clock=0;
 let baseOrbit=orbit(eye,aim), currentOrbit={...baseOrbit}, desired={...baseOrbit};
 let baseLook=lookAngles(eye,aim), currentLook={...baseLook}, desiredLook={...baseLook};
 let skyLift=0, desiredLift=0, cine=null, tint='black';
 function setOrbit(resetBase=false){
  currentOrbit=orbit(eye,aim);
  if(resetBase){baseOrbit={...currentOrbit};baseLook=lookAngles(eye,aim);skyLift=desiredLift=0;}
  desired={...currentOrbit};
  currentLook=lookAngles(eye,aim);
  desiredLook={...currentLook};
 }
 function clampDesired(){
  if(activeId==='stars'){
   desiredLook.yaw=clamp(desiredLook.yaw,baseLook.yaw-.92,baseLook.yaw+.92);
   desiredLook.pitch=clamp(desiredLook.pitch,Math.min(-.18,baseLook.pitch-.12),1.18);
   desiredLift=clamp(desiredLift,-8,38);
   return;
  }
  const lim=VIEW_LIMITS[activeId]||VIEW_LIMITS.overview;
  desired.yaw=clamp(desired.yaw,baseOrbit.yaw-lim.yaw,baseOrbit.yaw+lim.yaw);
  desired.pitch=clamp(desired.pitch,
   Math.max(-.42,baseOrbit.pitch+lim.pitchMin),
   Math.min(.78,baseOrbit.pitch+lim.pitchMax));
  desired.radius=clamp(desired.radius,
   Math.max(14,baseOrbit.radius*lim.zoomMin),
   Math.min(172,baseOrbit.radius*lim.zoomMax));
 }
 function tween(toEye,toAim,duration,curve,finish){
  move={fromEye:eye.slice(),fromAim:aim.slice(),toEye:safeEye(toEye,groundHeight),toAim,duration,curve,finish,start:clock};
 }
 function takeOver(){if(move?.finish)return;
  if(move){move=null;setOrbit(false);clampDesired();}}
 return {
  go(id){
   activeId=id;
   const {eye:toEye,aim:toAim}=VIEWS[id];
   const safeTo=safeEye(toEye,groundHeight);
   baseOrbit=orbit(safeTo,toAim);
   baseLook=lookAngles(safeTo,toAim);
   skyLift=desiredLift=0;
   tween(toEye,toAim,CUT_MS,quart);
  },
  snap(id){
   activeId=id;
   move=null;
   eye=safeEye(VIEWS[id].eye,groundHeight);
   aim=VIEWS[id].aim.slice();
   setOrbit(true);
  },
  drag(dx,dy){
   takeOver();
   if(activeId==='stars'){
    desiredLook.yaw+=dx*.0024;
    desiredLook.pitch-=dy*.0022;
   }else{
    desired.yaw-=dx*.0024;
    desired.pitch+=dy*.0020;
   }
   clampDesired();
  },
  zoom(delta){
   takeOver();
   if(activeId==='stars'){
    desiredLift-=clamp(delta,-180,180)*.045;
   }else{
    desired.radius*=Math.exp(clamp(delta,-180,180)*.00072);
   }
   clampDesired();
  },
  // shots：镜头表；onShot(index,shot) 在每个镜头开始时回调
  cinema(shots,onShot){
   move=null;
   const prepared=shots.map(shot=>{const arc=arcTable(shot.eye);return {arc,lift:liftCurve(shot.eye,groundHeight,shot.clear)};});
   cine={shots,prepared,index:0,start:clock,onShot};tint='black';onShot?.(0,shots[0]);
  },
  get cinematic(){return Boolean(cine);},
  // 当前转场层的颜色：black 黑场 / white 白光
  get tint(){return tint;},
  // 结束运镜：从当前画面平滑飞回全景
  stopCinema(){
   if(!cine)return;
   cine=null;tint='black';camera.up.set(0,1,0);
   this.go('overview');
  },
  enter(id,finish){
   activeId=id;
   const anchor=VIEWS[id].anchor;
   const target=[anchor[0],anchor[1]+3,anchor[2]];
   tween(blend(eye,target,.76),target,ENTRY_MS,t=>t**2.5,finish);
  },
  update(now,dt){
   clock=now;
   let fade=0;
   if(cine){
    let shot=cine.shots[cine.index],age=now-cine.start;
    if(age>=shot.duration){
     // 硬切：把超出的时间带进下一个镜头，保证切点处运动不断
     cine.start+=shot.duration;age=now-cine.start;
     cine.index=(cine.index+1)%cine.shots.length;
     shot=cine.shots[cine.index];cine.onShot?.(cine.index,shot);
     if(age>=shot.duration){cine.start=now;age=0;}
    }
    const {arc,lift}=cine.prepared[cine.index];
    const t=clamp(age/shot.duration,0,1);
    const s=ramp(t,shot.enter==='fade',shot.exit==='fade'),p=arc(s);
    eye=spline(shot.eye,p);aim=spline(shot.aim,s);
    eye[1]+=sampleCurve(lift,p);
    if(shot.top){
     // 顶视：画面上方朝向山谷深处，并随镜头缓慢旋转
     const a=shot.spin[0]+(shot.spin[1]-shot.spin[0])*s;
     camera.up.set(Math.sin(a),0,-Math.cos(a));
    }else camera.up.set(0,1,0);
    const fov=shot.fov||BASE_FOV;
    if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix();}
    // 转场：黑场只在开场与结尾；白光只在光柱进极光那一刻；其余硬切不压暗
    fade=0;tint='black';
    if(shot.enter==='fade')fade=Math.max(fade,1-ease(clamp(age/FADE_MS,0,1)));
    if(shot.exit==='fade')fade=Math.max(fade,ease(clamp((age-(shot.duration-FADE_MS))/FADE_MS,0,1)));
    if(shot.enter==='flash'&&age<FLASH_MS){fade=Math.pow(1-age/FLASH_MS,1.6)*.85;tint='white';}
    camera.position.set(...eye);camera.lookAt(...aim);camera.updateMatrixWorld();
    return fade;
   }
   // 离开运镜后焦距平滑回到默认值
   if(Math.abs(camera.fov-BASE_FOV)>.01){camera.fov+=(BASE_FOV-camera.fov)*(1-Math.exp(-dt*3));camera.updateProjectionMatrix();}
   if(move){
    const t=clamp((now-move.start)/move.duration,0,1), p=move.curve(t);
    eye=blend(move.fromEye,move.toEye,p);
    const arc=Math.sin(Math.PI*p);
    if(!move.finish){eye[0]+=arc*2.4;eye[1]+=arc*3.8;}
    eye=safeEye(eye,groundHeight);
    aim=blend(move.fromAim,move.toAim,move.curve(t**1.13));
    if(move.finish)fade=ease(clamp((t-.39)/.61,0,1));
    if(t===1){
     const {finish}=move;move=null;setOrbit(true);finish?.();
    }
   }else{
    const s=1-Math.exp(-dt*DAMPING);
    if(activeId==='stars'){
     for(const k of Object.keys(currentLook))currentLook[k]+=(desiredLook[k]-currentLook[k])*s;
     skyLift+=(desiredLift-skyLift)*s;
     const base=VIEWS.stars.eye;
     eye=safeEye([base[0]+skyLift*.16,base[1]+skyLift*.55,base[2]-skyLift*1.35],groundHeight);
     aim=aimAt(currentLook,eye);
    }else{
     for(const k of Object.keys(currentOrbit))currentOrbit[k]+=(desired[k]-currentOrbit[k])*s;
     eye=safeEye(eyeAt(currentOrbit,aim),groundHeight);
    }
   }
   const phase=now/1000*2*Math.PI/BREATH_SECONDS;
   const drift=Math.sin(phase)*.10;
   const pos=safeEye([eye[0]+drift,eye[1]+drift*.38,eye[2]],groundHeight);
   camera.position.set(pos[0],pos[1],pos[2]);camera.lookAt(...aim);camera.updateMatrixWorld();
   return fade;
  }
 };
}

