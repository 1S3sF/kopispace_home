// 首屏 3D：一堆红杉根结（分叉根、扭曲根、根瘤环），鼠标拨开后弹簧回位。
// 版式参考 lusion.co 首屏的可交互物理堆叠；这里用轻量弹簧 + 两两分离，不依赖物理引擎。
const COUNT=30;
const MATERIALS=[
 {color:0x5a2216,roughness:.74,clearcoat:.12,weight:.36},   // 红杉树皮
 {color:0x8c3a22,roughness:.6,clearcoat:.25,weight:.16},    // 新鲜切面红
 {color:0x22140e,roughness:.3,clearcoat:1,weight:.2},       // 深色心材（漆面）
 {color:0xc9ad8c,roughness:.66,clearcoat:.1,weight:.18},    // 浅色边材
 {color:0x45593b,roughness:.7,clearcoat:.1,weight:.1},      // 苔藓
];
const SPRING=9,DAMPING=4.2,PUSH_RADIUS=5,PUSH_FORCE=70;

function randomSource(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}

// 根须管：从根部到根尖逐渐变细，表面带纵向树皮棱纹和轻微的瘤状起伏。
function rootTube(THREE,points,{base,tip,ridges=7,seed=0}){
 const path=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
 const segments=40,radial=14;
 const geometry=new THREE.TubeGeometry(path,segments,1,radial,false);
 const position=geometry.attributes.position,center=new THREE.Vector3(),offset=new THREE.Vector3();
 for(let i=0;i<position.count;i++){
  const ring=Math.floor(i/(radial+1)),j=i%(radial+1),t=ring/segments,a=j/radial*Math.PI*2;
  path.getPointAt(t,center);offset.fromBufferAttribute(position,i).sub(center);
  const taper=base+(tip-base)*Math.pow(t,.8);
  const bark=1+.09*Math.sin(a*ridges+t*6+seed)+.05*Math.sin(a*3-t*17+seed*2)+.06*Math.sin(t*23+seed)*Math.sin(a*2);
  offset.multiplyScalar(taper*bark);position.setXYZ(i,center.x+offset.x,center.y+offset.y,center.z+offset.z);
 }
 geometry.computeVertexNormals();
 return geometry;
}
// 三种根结原型（每种合并成单一几何体，每个物体一次绘制）：
// 分叉根节、弯曲根段、根冠（粗壮根基向下张开的几条支根）。
function buildPrototypes(THREE,merge){
 const node=(radius,p=[0,0,0])=>new THREE.SphereGeometry(radius,20,14).translate(...p);
 const fork=[node(.6)];
 for(let i=0;i<3;i++){
  const a=i*Math.PI*2/3+.3,c=Math.cos(a),s=Math.sin(a);
  fork.push(rootTube(THREE,[[0,0,0],[c*.9-s*.4,s*.9+c*.4,.25],[c*1.7-s*.2,s*1.7+c*.3,(i-1)*.4],[c*2.4,s*2.4,(i-1)*.7]],{base:.5,tip:.12,seed:i}));
 }
 const bend=[rootTube(THREE,[[-2.4,-.5,0],[-1.2,.8,.5],[0,-.3,-.4],[1.2,.7,.3],[2.5,.1,0]],{base:.55,tip:.1,ridges:9,seed:4}),node(.55,[-2.4,-.5,0])];
 const crown=[node(.82,[0,.4,0]),rootTube(THREE,[[0,1.8,0],[0,.9,0],[0,.3,0]],{base:.42,tip:.8,seed:7})];
 for(let i=0;i<5;i++){
  const a=i*Math.PI*2/5,c=Math.cos(a),s=Math.sin(a);
  crown.push(rootTube(THREE,[[0,.3,0],[c*.9,-.3,s*.9],[c*1.7,-1.1,s*1.6],[c*2.2,-2,s*2.1]],{base:.42,tip:.07,seed:i*1.7}));
 }
 return [merge(fork),merge(bend),merge(crown)].map(geometry=>{geometry.computeBoundingSphere();return geometry;});
}

// 小型摄影棚环境：几条亮带给漆面和清漆层提供反射高光。
function studioEnvironment(THREE,renderer){
 const studio=new THREE.Scene();studio.background=new THREE.Color(0xe8e0d5);
 const box=new THREE.BoxGeometry(1,1,1);
 for(const [color,power,position,scale] of [[0xfff3e2,5,[-6,6,6],[6,1,6]],[0xffffff,3,[7,2,4],[.6,8,4]],[0xc9644a,1.4,[0,-6,2],[12,.4,8]],[0x9fb7a0,1.2,[-8,-1,-5],[.5,8,5]]]){
  const mesh=new THREE.Mesh(box,new THREE.MeshBasicMaterial({color:new THREE.Color(color).multiplyScalar(power)}));
  mesh.position.set(...position);mesh.scale.set(...scale);studio.add(mesh);
 }
 const generator=new THREE.PMREMGenerator(renderer);
 const target=generator.fromScene(studio,.04);
 generator.dispose();box.dispose();
 return target.texture;
}

export async function createRedwoodHero({canvas,reduced,idleSleep=false,ambientIntervalMs=0}){
 const vendor=location.pathname.includes('/hub_preview/')?'../../dist/experience/worlds/vendor/':'./vendor/';
 const THREE=await import(vendor+'three.module.js');
 const {mergeGeometries}=await import(vendor+'utils/BufferGeometryUtils.js');
 const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true});
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
 renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
 const scene=new THREE.Scene();
 scene.environment=studioEnvironment(THREE,renderer);
 const camera=new THREE.PerspectiveCamera(32,1,.1,100);camera.position.set(0,0,26);
 scene.add(new THREE.HemisphereLight(0xfff4e6,0x5b3a2c,1.1));
 const key=new THREE.DirectionalLight(0xfff0dc,2.6);key.position.set(-6,9,8);scene.add(key);
 const rim=new THREE.DirectionalLight(0xbfd4ff,1.1);rim.position.set(8,-3,-6);scene.add(rim);

 const prototypes=buildPrototypes(THREE,parts=>mergeGeometries(parts,false));
 // 树皮凹凸：用顺纹木纹贴图做 bumpMap，纤维沿根须长度方向（管道 uv.x）
 const {grainTile}=await import('./roots-redwood-wood.js');
 const bark=new THREE.CanvasTexture(grainTile({size:256,lines:36,color:'rgba(0,0,0,.9)',background:'#fff',knots:1,seed:5,width:2.4}));
 bark.wrapS=bark.wrapT=THREE.RepeatWrapping;bark.center.set(.5,.5);bark.rotation=Math.PI/2;bark.repeat.set(1,3);
 const materials=MATERIALS.map(m=>new THREE.MeshPhysicalMaterial({color:m.color,roughness:m.roughness,clearcoat:m.clearcoat,clearcoatRoughness:.2,metalness:0,
  bumpMap:bark,bumpScale:m.clearcoat>.9?.8:3}));
 const random=randomSource(9127);
 const pickMaterial=()=>{let r=random();for(const [i,m] of MATERIALS.entries()){if((r-=m.weight)<=0)return materials[i];}return materials[0];};

 // 摆放：在画面范围内随机撒点，保持最小间距，形成一堆而不是一排。
 const bodies=[];
 for(let attempt=0;bodies.length<COUNT&&attempt<4000;attempt++){
  const scale=.75+random()*.7,radius=2.1*scale;
  const rest=new THREE.Vector3((random()*2-1)*15,(random()*2-1)*5.8,(random()*2-1)*3.5-1);
  if(bodies.some(b=>b.rest.distanceTo(rest)<(b.radius+radius)*.72))continue;
  const mesh=new THREE.Mesh(prototypes[Math.floor(random()*prototypes.length)],pickMaterial());
  mesh.scale.setScalar(scale);mesh.position.copy(rest);
  mesh.rotation.set(random()*Math.PI*2,random()*Math.PI*2,random()*Math.PI*2);
  scene.add(mesh);
  bodies.push({mesh,rest,radius,velocity:new THREE.Vector3(),spin:new THREE.Vector3((random()-.5)*.3,(random()-.5)*.3,(random()-.5)*.3),phase:random()*Math.PI*2});
 }

 // 鼠标：投射到 z=0 平面，记录位置和速度；离开画布后力逐渐消失。
 const pointer={active:0,target:0,world:new THREE.Vector3(),last:new THREE.Vector3(),velocity:new THREE.Vector3()};
 const ray=new THREE.Raycaster(),ndc=new THREE.Vector2(),plane=new THREE.Plane(new THREE.Vector3(0,0,1),0);
 canvas.addEventListener('pointermove',event=>{
  const box=canvas.getBoundingClientRect();
  ndc.set((event.clientX-box.left)/box.width*2-1,-(event.clientY-box.top)/box.height*2+1);
  ray.setFromCamera(ndc,camera);ray.ray.intersectPlane(plane,pointer.world);
  // 刚进入画布时把上一帧位置对齐，避免第一帧算出巨大的鼠标速度。
  if(pointer.active<.01)pointer.last.copy(pointer.world);
  pointer.target=1;
 });
 canvas.addEventListener('pointerleave',()=>{pointer.target=0;});

 function resize(){
  const width=canvas.clientWidth,height=canvas.clientHeight;
  if(width<1||height<1)return;
  renderer.setSize(width,height,false);camera.aspect=width/Math.max(1,height);
  // 窄屏把镜头拉远，保证一堆根结在竖屏里也能完整看到。
  camera.position.z=camera.aspect<1?34:26;camera.updateProjectionMatrix();
  renderer.render(scene,camera);
 }
 new ResizeObserver(resize).observe(canvas);resize();

 const delta=new THREE.Vector3(),axis=new THREE.Vector3(),quat=new THREE.Quaternion();
 let scroll=0;
 function step(dt,time){
  pointer.active+=(pointer.target-pointer.active)*Math.min(1,dt*6);
  pointer.velocity.subVectors(pointer.world,pointer.last).divideScalar(Math.max(dt,1/240));pointer.last.copy(pointer.world);
  for(const body of bodies){
   const {mesh,rest,velocity,spin}=body;
   // 回位弹簧 + 阻尼，静止时绕原位轻微漂浮。
   const bob=Math.sin(time*.6+body.phase)*.25;
   // 滚动离开首屏时，根结按各自“深度”以不同速度向上漂散（近大远小的视差）。
   const lift=scroll*(2.6+body.radius*1.5+(body.rest.z+4)*.45);
   delta.set(rest.x,rest.y+bob+lift,rest.z).sub(mesh.position);
   velocity.addScaledVector(delta,SPRING*dt).multiplyScalar(Math.exp(-DAMPING*dt));
   // 鼠标推力：距离越近越强，同时带一点鼠标移动方向的拖拽和旋转。
   if(pointer.active>.01){
    delta.subVectors(mesh.position,pointer.world);delta.z*=.4;
    const distance=delta.length();
    if(distance<PUSH_RADIUS){
     const strength=(1-distance/PUSH_RADIUS)**2*pointer.active;
     velocity.addScaledVector(delta.normalize(),PUSH_FORCE*strength*dt);
     velocity.addScaledVector(pointer.velocity,Math.min(.9,strength*.9)*dt*3);
     axis.set(delta.y,-delta.x,0);spin.addScaledVector(axis,strength*dt*2.5);
    }
   }
   spin.multiplyScalar(Math.exp(-1.6*dt));
   mesh.position.addScaledVector(velocity,dt);
   const speed=spin.length();
   if(speed>1e-4){quat.setFromAxisAngle(axis.copy(spin).normalize(),speed*dt+.08*dt);mesh.quaternion.premultiply(quat);}
  }
  // 两两分离：避免被推开的根结互相穿插（30 个物体，约 435 对，开销很小）。
  for(let i=0;i<bodies.length;i++)for(let j=i+1;j<bodies.length;j++){
   const a=bodies[i],b=bodies[j];
   delta.subVectors(a.mesh.position,b.mesh.position);
   const min=(a.radius+b.radius)*.62,distance=delta.length();
   if(distance>1e-4&&distance<min){
    const push=(min-distance)*.5;delta.multiplyScalar(push/distance);
    a.mesh.position.add(delta);b.mesh.position.sub(delta);
   }
  }
 }

 // 只在首屏可见且页面在前台时渲染；支持 ambientIntervalMs 轻量常驻漂浮（默认 ~18fps 呼吸漂移，悬停/点击唤醒 60fps，转场冻结零消耗）。
 let visible=true,active=!idleSleep,paused=false,contextLost=false,sleepTimer=0,frame=0,previous=0,lastDraw=0;
 function loop(now){
  frame=0;
  if(!visible||paused||contextLost||document.hidden||reduced.matches)return;
  if(!active&&!ambientIntervalMs)return;
  const interval=active?0:ambientIntervalMs;
  if(!interval||now-lastDraw>=interval){
   const dt=Math.min(.06,(now-(previous||now))/1000);previous=now;lastDraw=now;
   step(dt,now/1000);renderer.render(scene,camera);
  }
  frame=requestAnimationFrame(loop);
 }
 function wake(){
  if(!frame&&visible&&!paused&&!contextLost&&!document.hidden&&!reduced.matches&&(active||ambientIntervalMs)){
   previous=0;frame=requestAnimationFrame(loop);
  }
 }
 function setActive(next){
  clearTimeout(sleepTimer);
  active=Boolean(next);
  if(active||ambientIntervalMs)wake();
  else{cancelAnimationFrame(frame);frame=0;}
 }
 function setPaused(next){
  paused=Boolean(next);
  if(paused){cancelAnimationFrame(frame);frame=0;}
  else wake();
 }
 function pulse(ms=2400){
  setActive(true);
  if(idleSleep)sleepTimer=setTimeout(()=>setActive(false),ms);
 }
 const io=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;wake();});
 io.observe(canvas);
 const onCtxLost=e=>{e.preventDefault();contextLost=true;cancelAnimationFrame(frame);frame=0;};
 const onCtxRestored=()=>{contextLost=false;resize();wake();};
 canvas.addEventListener('webglcontextlost',onCtxLost);
 canvas.addEventListener('webglcontextrestored',onCtxRestored);
 document.addEventListener('visibilitychange',wake);
 canvas.addEventListener('pointermove',()=>{if(idleSleep&&!active)pulse(1800);else wake();});
 renderer.render(scene,camera);wake();
 return {renderer,scene,camera,bodies,resize,setActive,setPaused,pulse,
  setScroll(value){if(Math.abs(value-scroll)>1e-4){scroll=value;wake();}},
  dispose(){
   clearTimeout(sleepTimer);cancelAnimationFrame(frame);frame=0;
   io.disconnect();
   document.removeEventListener('visibilitychange',wake);
   canvas.removeEventListener('webglcontextlost',onCtxLost);
   canvas.removeEventListener('webglcontextrestored',onCtxRestored);
   renderer.dispose();
   renderer.getContext()?.getExtension('WEBGL_lose_context')?.loseContext();
  }};
}
