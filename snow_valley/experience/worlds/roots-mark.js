import {offsetRootCameraPose} from './roots-camera.js';
import {createRootOpticalMaterial} from './roots-materials.js';
import {createIntroPointerTrail,createIntroGuides} from './roots-guides.js';
import {createMarkDissolve} from './roots-dissolve.js';
export const ROOT_MARK={introSteps:1651/720,duration:8600};
// Centerlines traced from the approved opening mark, in reference-image coordinates.
const LY_STROKES=[
 'M 330,441 C 376,422 402,313 455,251 C 481,220 513,210 539,226 C 583,251 609,320 631,374 C 675,300 727,233 779,210',
 'M 270,549 C 211,541 210,491 253,464 C 304,430 358,435 407,456 C 484,488 558,532 615,524 C 638,521 654,513 667,503',
 'M 631,374 C 612,439 585,501 540,511',
];
const LY_WIDTH_RATIO=.82;
const RING_RADIUS=1.88;
const SAMPLES=192;
const SMALL_SCALE=.75;
const LARGE_SCALE=2.5;
const DIAGONAL=.11;
const FEATURE_REVEAL_START=3.85;
const FEATURE_REVEAL_END=5.35;
const HANDOFF_CUE=6.85;
// 徽标碎成粒子的时间段（秒）：在交接展板之前开始，斜切擦除开始后不久飞散完毕。
const DISSOLVE_START=6.0;
const DISSOLVE_END=7.7;
const ROOT_WIPE_CUE=7.45;
const INTRO_SECONDS=ROOT_MARK.duration/1000;
const TURN_RATE=2*Math.PI/INTRO_SECONDS;
const INITIAL_ANGLE=-65*Math.PI/180;
const EDGE_COLORS=[0x74c7c4,0xb15b99,0x39687f,0xc67251,0xf0cb68,0x74c7c4];

function colorEdge({THREE,geometry,length}){
 const colors=[];
 const count=geometry.attributes.position.count;
 const color=new THREE.Color();
 for(let i=0;i<count;i++){
  const phase=(Math.floor(i/length)/((count/length)-1))*(EDGE_COLORS.length-1);
  const index=Math.min(EDGE_COLORS.length-2,Math.floor(phase));
  color.setHex(EDGE_COLORS[index]).lerp(new THREE.Color(EDGE_COLORS[index+1]),phase-index);
  colors.push(color.r,color.g,color.b);
 }
 geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
}

function buildOutlines({THREE,strokes,closed,widthRatio}){
 const paths=strokes.map(stroke=>{
  const path=document.createElementNS('http://www.w3.org/2000/svg','path');
  path.setAttribute('d',stroke);
  const length=path.getTotalLength();
  return Array.from({length:SAMPLES},(_,i)=>{
   const point=path.getPointAtLength(i*length/(closed?SAMPLES:SAMPLES-1));
   return new THREE.Vector3(point.x,-point.y,0);
  });
 });
 const bounds=new THREE.Box3().setFromPoints(paths.flat());
 const center=bounds.getCenter(new THREE.Vector3());
 const scale=RING_RADIUS*2*widthRatio/(bounds.max.x-bounds.min.x);
 return paths.map(points=>{
  for(const point of points)point.sub(center).multiplyScalar(scale);
  const geometry=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points,closed),SAMPLES,.016,6,closed);
  colorEdge({THREE,geometry,length:7});
  return geometry;
 });
}

function markGeometry(THREE){
 const outlines=buildOutlines({THREE,strokes:LY_STROKES,closed:false,widthRatio:LY_WIDTH_RATIO});
 const ring=new THREE.TorusGeometry(RING_RADIUS,.018,8,SAMPLES);
 // TorusGeometry orders vertices by section around its tube; color follows the major ring angle.
 const colors=[];
 for(let i=0;i<ring.attributes.position.count;i++){
  const phase=(i%(SAMPLES+1))/SAMPLES*(EDGE_COLORS.length-1);
  const index=Math.min(EDGE_COLORS.length-2,Math.floor(phase));
  const c=new THREE.Color(EDGE_COLORS[index]).lerp(new THREE.Color(EDGE_COLORS[index+1]),phase-index);
  colors.push(c.r,c.g,c.b);
 }
 ring.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
 return {outlines,ring};
}

function createMarkView({THREE,size,geometry,environment,dust}){
 const scene=new THREE.Scene();
 scene.environment=environment;
 scene.add(new THREE.HemisphereLight(0xb6c8ea,0x15101c,.85));
 // 左上青色主光对应背景里的青色体积光；右下暖金补光与金色散景呼应。
 const key=new THREE.DirectionalLight(0x86e6e2,2.4);key.position.set(-7,8,6);
 const warm=new THREE.DirectionalLight(0xf2c47c,1.1);warm.position.set(6,-5,4);
 scene.add(key,warm);
 scene.add(dust.clone());
 const camera=new THREE.PerspectiveCamera(43,1,.1,120);camera.layers.enable(2);
 const mark=new THREE.Group();
 const edge=createRootOpticalMaterial({THREE,strength:1.3});
 const rim=new THREE.Mesh(geometry.ring,edge);
 const backing=new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.47});
 mark.add(rim);
 for(const outline of geometry.outlines){
  const glyph=new THREE.Mesh(outline,edge);
  const rear=new THREE.Mesh(outline,backing);
  rear.position.z=-.105;
  mark.add(glyph,rear);
 }
 mark.scale.setScalar(size);
 scene.add(mark);
 return {scene,camera,mark,rotationRoot:mark};
}

function ramp(value,start,end){
 const t=Math.min(1,Math.max(0,(value-start)/(end-start)));
 return t*t*(3-2*t);
}

export function createRootIntro({THREE,smallLy,background,environment,dust}){
 const geometry=markGeometry(THREE);
 const opening=createMarkView({THREE,size:SMALL_SCALE,geometry,environment,dust});
 const feature=createMarkView({THREE,size:LARGE_SCALE,geometry,environment,dust});
 opening.scene.background=feature.scene.background=background;
 if(smallLy){
  opening.mark.visible=false;
  opening.rotationRoot=new THREE.Group();
  opening.rotationRoot.add(smallLy.model);opening.scene.add(opening.rotationRoot);
  feature.mark.clear();
  feature.mark.add(smallLy.feature);
 }
 const dissolve=createMarkDissolve({THREE,mark:feature.mark});
 const trail=createIntroPointerTrail(THREE);opening.scene.add(trail.mesh);feature.scene.add(trail.mesh.clone());
 let interactionRotation=0,viewOffset={yaw:0,pitch:0};
 const updateGuides=createIntroGuides({THREE,view:opening,radius:RING_RADIUS,dustOnly:Boolean(smallLy)});
 return {
  pointer(x,y,time){trail.move(x,y,time);},
  setRotation(angle){interactionRotation=angle;},
  setViewOffset(offset){viewOffset=offset;},
  inspect(){return {rotation:opening.rotationRoot.rotation.y,offset:interactionRotation,dissolve:dissolve.inspect()};},
  setPixelRatio(value){dissolve.setPixelRatio(value);},
  resize(aspect){
   for(const {camera} of [opening,feature]){
    camera.aspect=aspect;
    camera.position.z=Math.max(15.5,13/aspect);
    camera.updateProjectionMatrix();
   }
  },
  frame(progress,guideTargets,time=0){
   trail.update(time);
   for(const view of [opening,feature]){
    const depth=Math.max(15.5,13/view.camera.aspect);
    const pose=offsetRootCameraPose({position:{x:0,y:0,z:depth},target:{x:0,y:0,z:0}},viewOffset);
    view.camera.position.set(pose.position.x,pose.position.y,pose.position.z);view.camera.lookAt(0,0,0);
   }
   const seconds=(1+progress/ROOT_MARK.introSteps)*INTRO_SECONDS;
   const angle=INITIAL_ANGLE+seconds*TURN_RATE;
   opening.mark.rotation.y=feature.mark.rotation.y=angle+interactionRotation;
   if(smallLy)opening.rotationRoot.rotation.y=interactionRotation;
   dissolve.update(ramp(seconds,DISSOLVE_START,DISSOLVE_END),time);
   if(seconds<FEATURE_REVEAL_END){
    smallLy?.seek(seconds);
    updateGuides(guideTargets,seconds);
   }
   if(seconds<=FEATURE_REVEAL_START)return {view:opening};
   if(seconds<FEATURE_REVEAL_END)return {view:feature,cover:opening,wipe:ramp(seconds,FEATURE_REVEAL_START,FEATURE_REVEAL_END),slope:DIAGONAL};
   if(seconds<=HANDOFF_CUE)return {view:feature};
   const arrival=ramp(seconds,HANDOFF_CUE,INTRO_SECONDS);
   const wipe=ramp(seconds,ROOT_WIPE_CUE,INTRO_SECONDS);
   return {cover:feature,wipe,slope:DIAGONAL*(1-wipe),entry:arrival};
  }
 };
}

export function createIntroWipe({layer,renderer,canvas}){
 const context=layer.getContext('2d');
 function paint(frame){
  layer.hidden=!frame?.cover;
  if(!frame?.cover)return;
  if(layer.width!==canvas.width||layer.height!==canvas.height){
   layer.width=canvas.width;layer.height=canvas.height;
  }
  const {width,height}=layer;
  const edge=(1+frame.slope)*(1-frame.wipe);
  context.clearRect(0,0,width,height);
  if(frame.wipe>=1)return;
  renderer.render(frame.cover.scene,frame.cover.camera);
  context.save();
  context.beginPath();
  context.moveTo(0,0);context.lineTo(width,0);
  context.lineTo(width,(edge-frame.slope)*height);context.lineTo(0,edge*height);
  context.closePath();context.clip();
  context.drawImage(canvas,0,0);
  context.restore();
  // A diagonal smoke-light crest follows the existing wipe, without another render pass.
  const crest=context.createLinearGradient(0,(edge-.18)*height,width,(edge-frame.slope+.18)*height);
  crest.addColorStop(0,'rgba(9,48,53,0)');crest.addColorStop(.40,'rgba(15,66,69,.08)');
  crest.addColorStop(.55,'rgba(67,12,36,.12)');crest.addColorStop(1,'rgba(37,8,24,0)');
  context.globalAlpha=Math.sin(Math.PI*frame.wipe);context.fillStyle=crest;
  context.fillRect(0,0,width,height);context.globalAlpha=1;
 }
 return {paint,compositeForeground:()=>context.drawImage(canvas,0,0)};
}
