import * as THREE from './vendor/three.module.js';
import {buildRockBank} from './archive-rock-bank.js';

const CAMERA_START=[-1.4,2.5,7.8];
const CAMERA_END=[.15,3.3,4.6];
const TARGET_START=[-1.10,.97,0];
const TARGET_END=[0,1.08,0];
const TRAVEL_MS=1500;
const OPENING_ASPECT=1440/900;
const OPENING_FOV=35;
const NARROW_FOV=43;
const NARROW_ASPECT=1.4;
const TOP=1.23;
const DESK_BEVEL=.018;

function surface(color,roughness=.82){
 return new THREE.MeshStandardMaterial({color,roughness});
}

function box({scene,size,position,material,angle=0}){
 const mesh=new THREE.Mesh(new THREE.BoxGeometry(...size),material);
 mesh.position.set(...position);
 mesh.rotation.y=angle;
 mesh.castShadow=true;
 mesh.receiveShadow=true;
 scene.add(mesh);
 return mesh;
}

function buildDesktop(scene,wood){
 const shape=new THREE.Shape();
 const halfWidth=1.625-DESK_BEVEL,halfDepth=.91-DESK_BEVEL;
 shape.moveTo(-halfWidth,-halfDepth);
 shape.lineTo(halfWidth,-halfDepth);
 shape.lineTo(halfWidth,halfDepth);
 shape.lineTo(-halfWidth,halfDepth);
 shape.closePath();
 const geometry=new THREE.ExtrudeGeometry(shape,{depth:.13-DESK_BEVEL*2,bevelSize:DESK_BEVEL,bevelThickness:DESK_BEVEL,bevelSegments:2,steps:1});
 const uv=geometry.attributes.uv;
 for(let index=0;index<uv.count;index++)uv.setXY(index,uv.getX(index)/3.25+.5,uv.getY(index)/1.82+.5);
 const desktop=new THREE.Mesh(geometry,wood);
 desktop.rotation.x=-Math.PI/2;
 desktop.position.y=TOP-.13+DESK_BEVEL;
 desktop.castShadow=desktop.receiveShadow=true;
 scene.add(desktop);
}

function buildDesk(scene,materials){
 const {wood,edge,paper,linen,foil}=materials;
 buildDesktop(scene,wood);
 for(const x of [-1.4,1.4])for(const z of [-.72,.72]){
  box({scene,size:[.14,TOP-.13,.16],position:[x,(TOP-.13)/2,z],material:edge});
 }
 box({scene,size:[2.82,.14,.09],position:[0,1.03,.73],material:edge});
 box({scene,size:[.65,.012,.85],position:[-.82,TOP+.007,.13],material:paper,angle:.15});
 box({scene,size:[.64,.006,.83],position:[-.825,TOP+.016,.13],material:paper,angle:.16});
 box({scene,size:[.73,.09,.89],position:[.64,TOP+.048,.21],material:paper,angle:-.13});
 box({scene,size:[.76,.024,.92],position:[.64,TOP+.105,.21],material:linen,angle:-.13});
 box({scene,size:[.045,.105,.91],position:[.287,TOP+.055,.164],material:linen,angle:-.13});
 box({scene,size:[.76,.012,.92],position:[.64,TOP+.007,.21],material:linen,angle:-.13});
 box({scene,size:[.43,.075,.48],position:[.23,TOP+.04,-.62],material:foil,angle:.18});
 for(const end of [-1,1]){
  box({scene,size:[.43,.012,.04],position:[.23+end*.039,TOP+.08,-.62+end*.213],material:edge,angle:.18});
 }
}

function woodSurface(){
 const canvas=document.createElement('canvas');
 canvas.width=512;canvas.height=256;
 const ctx=canvas.getContext('2d');
 const tone=ctx.createLinearGradient(0,0,0,256);
 tone.addColorStop(0,'#65503e');
 tone.addColorStop(.54,'#49352a');
 tone.addColorStop(1,'#604633');
 ctx.fillStyle=tone;ctx.fillRect(0,0,512,256);
 for(let i=0;i<190;i++){
  ctx.strokeStyle=i%4===0?'#ab80594d':'#21150f50';
  ctx.beginPath();
  for(let x=0;x<=512;x+=8){
   const y=i*1.36+1.8*Math.sin(x*.018+i*.47)+.8*Math.sin(x*.072+i);
   if(x===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
  }
  ctx.stroke();
 }
 const map=new THREE.CanvasTexture(canvas);
 map.colorSpace=THREE.SRGBColorSpace;
 return new THREE.MeshStandardMaterial({map,roughness:.77});
}

function lightDesk(scene){
 scene.add(new THREE.HemisphereLight(0xa1b7ce,0x6c5141,1.8));
 const key=new THREE.DirectionalLight(0xffca89,1.78);
 key.position.set(-3,5,3);
 key.castShadow=true;
 key.shadow.mapSize.set(1024,1024);
 Object.assign(key.shadow.camera,{left:-3,right:3,top:3,bottom:-3,far:15});
 key.shadow.normalBias=.018; key.shadow.radius=5;key.shadow.intensity=.65;
 scene.add(key);
}

function mount(stage){
 const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true});
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.25));
 renderer.shadowMap.enabled=true;
 renderer.shadowMap.type=THREE.PCFShadowMap;
 renderer.domElement.className='archive-table-canvas';
 renderer.domElement.setAttribute('aria-hidden','true');
 stage.prepend(renderer.domElement);
 const scene=new THREE.Scene();
 const camera=new THREE.PerspectiveCamera(35,1,.1,30);
 const gray=surface(0x808080);
 const materials=new URLSearchParams(location.search).has('graybox')
  ?Object.fromEntries(['wood','edge','paper','linen','foil'].map(key=>[key,gray]))
  :{wood:woodSurface(),edge:surface(0x473024),paper:surface(0xe1d2af),linen:surface(0x273a2d),foil:surface(0x783d2a,.52)};
 buildRockBank(scene);
 buildDesk(scene,materials);
 lightDesk(scene);
 const start=new THREE.Vector3(...CAMERA_START),end=new THREE.Vector3(...CAMERA_END);
 const targetStart=new THREE.Vector3(...TARGET_START),targetEnd=new THREE.Vector3(...TARGET_END);
 const target=new THREE.Vector3();
 let progress=0,frame=0;
 function paint(value){
  progress=value;
  // Match the opening still's centered cover crop before moving into the live lens.
  const coverScale=Math.max(1,camera.aspect/OPENING_ASPECT);
  const openingFov=2*THREE.MathUtils.radToDeg(Math.atan(Math.tan(THREE.MathUtils.degToRad(OPENING_FOV/2))/coverScale));
  const deskFov=camera.aspect<NARROW_ASPECT?NARROW_FOV:OPENING_FOV;
  camera.fov=THREE.MathUtils.lerp(openingFov,deskFov,value);
  camera.updateProjectionMatrix();
  camera.position.lerpVectors(start,end,value);
  camera.lookAt(target.lerpVectors(targetStart,targetEnd,value));
  stage.style.setProperty('--approach',value);
  renderer.render(scene,camera);
 }
 function resize(){
  const {clientWidth:width,clientHeight:height}=stage;
  camera.aspect=width/height;

  camera.updateProjectionMatrix();
  renderer.setSize(width,height);
  paint(progress);
 }
 new ResizeObserver(resize).observe(stage);
 resize();
 stage.dataset.table='live';
 renderer.domElement.addEventListener('webglcontextlost',event=>{
  event.preventDefault();
  cancelAnimationFrame(frame);
  delete stage.dataset.table;
  stage.style.removeProperty('--approach');
  stage.dispatchEvent(new Event('archive-table-lost'));
 });
 return function move(to,animate,done){
  cancelAnimationFrame(frame);
  if(!stage.dataset.table){done();return;}
  if(!animate){paint(to);done();return;}
  const from=progress,started=performance.now();
  function tick(now){
   const t=Math.min(1,(now-started)/TRAVEL_MS);
   paint(from+(to-from)*THREE.MathUtils.smootherstep(t,0,1));
   if(t<1)frame=requestAnimationFrame(tick);else done();
  }
  frame=requestAnimationFrame(tick);
 };
}

export function createArchiveTable({stage,enter,leave,showDesk,showOverview}){
 const motion=matchMedia('(prefers-reduced-motion: reduce)');
 let move;
 motion.addEventListener('change',()=>{stage.toggleAttribute('data-static-table',motion.matches); if(motion.matches&&stage.classList.contains('approaching'))move?.(1,false,finishApproach);});
 function activate(){
  if(motion.matches||innerWidth<=700||document.body.classList.contains('embedded'))return;
  try{move=mount(stage);}catch(error){console.warn('Archive table uses static view.',error);}
 }
 activate();
 const finishDesk=()=>{showDesk();leave.focus({preventScroll:true});};
 function finishApproach(){
  enter.disabled=false;
  stage.classList.remove('approaching');
  finishDesk();
 }
 enter.addEventListener('click',()=>{
  if(!move||motion.matches){finishDesk();return;}
  enter.disabled=true;
  stage.classList.add('approaching');
  move(1,true,finishApproach);
 });
 leave.addEventListener('click',()=>{
  showOverview();
  move?.(0,false,()=>{});
  enter.focus({preventScroll:true});
 });
 stage.addEventListener('archive-table-lost',()=>{
  if(stage.classList.contains('approaching'))finishApproach();
 });
 return to=>move?.(to,false,()=>{});
}
