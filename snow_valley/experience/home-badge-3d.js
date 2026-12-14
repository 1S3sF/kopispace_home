import * as THREE from './worlds/vendor/three.module.js';
import RAPIER from './worlds/vendor/rapier.mjs';
import {createBadgeArt,portraitReady} from './home-badge-art.js';

const UNIT=100;
const SEGMENTS=8;
const STEP=1/120;
const ZERO={x:0,y:0,z:0};
const THICKNESS=.035;
const CARD_MASS=.48;
const GRAB_APPROACH_TIME=.045;
const GRAB_VELOCITY_RESPONSE=.033;
const MAX_GRAB_SPEED=12;
const MAX_GRAB_ACCELERATION=185;
const DRAG_THRESHOLD=.025;
const POINTER_MEMORY_MS=55;
const MAX_TARGET_SPEED=4.5;
const POINTER_SPEED_WEIGHT=.42;
const FAST_SWING_WINDOW_MS=720;
const FAST_SWING_SPEED=1.20;
const LAND_FALL_SPEED=1.0;   // 下落速度超过它之后又停住，就算挂绳绷直、名片“落定”（单位：米/秒，1 米 = UNIT 像素）

function createChain({world,layout,card}){
 const {x,length,width,height}=layout;
 const anchor=world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x,0,0));
 const nodes=[anchor];
 const span=length/SEGMENTS;
 for(let index=1;index<=SEGMENTS;index++){
  const offset=Math.sin(index/SEGMENTS*Math.PI)*length*.21;
  const desc=RAPIER.RigidBodyDesc.dynamic().setTranslation(x+offset,-length*.14*index/SEGMENTS,index*.016)
   .setAdditionalMass(.025).setLinearDamping(1.1).setAdditionalSolverIterations(12);
  const node=world.createRigidBody(desc);
  world.createImpulseJoint(RAPIER.JointData.rope(span,ZERO,ZERO),nodes.at(-1),node,true);
  nodes.push(node);
 }
 const end=nodes.at(-1).translation();
 const desc=RAPIER.RigidBodyDesc.dynamic().setTranslation(end.x,end.y-height/2,end.z)
  .setLinearDamping(.82).setAngularDamping(1.65).setAdditionalSolverIterations(12);
 const body=world.createRigidBody(desc);
 world.createCollider(RAPIER.ColliderDesc.cuboid(width/2,height/2,THICKNESS/2).setMass(CARD_MASS),body);
 world.createImpulseJoint(RAPIER.JointData.spherical(ZERO,{x:0,y:height/2,z:0}),nodes.at(-1),body,true);
 body.setAngvel({x:.45,y:1.4,z:-.28},true);
 card.position.copy(body.translation());
 return {body,nodes};
}

function createLayout(panel){
 const {width:w,height:h}=panel.getBoundingClientRect();
 const width=panel.querySelector('.badge-holder').offsetWidth/UNIT;
 const height=width*10/7;
 const length=Math.max(1.05,Math.min(h/UNIT*.43,h/UNIT-height-.75));
 const x=w*(w<=800?.50:.75)/UNIT;
 return {w,h,x,width,height,length};
}

function createForces({body,layout,readState}){
 const rotation=new THREE.Quaternion();
 const grab=new THREE.Vector3(),force=new THREE.Vector3(),forward=new THREE.Vector3();
 return function applyForces(){
  const state=readState();
  const {drag,flipped}=state;
  const position=body.translation();
  body.resetForces(false);
  body.resetTorques(false);
  if(drag?.moved){
   rotation.copy(body.rotation());
   grab.copy(drag.local).applyQuaternion(rotation).add(position);
   const velocity=body.velocityAtPoint(grab);
   const recent=Math.max(0,1-(performance.now()-drag.time)/POINTER_MEMORY_MS);
   force.copy(drag.target).sub(grab).multiplyScalar(1/GRAB_APPROACH_TIME)
    .addScaledVector(drag.speed,POINTER_SPEED_WEIGHT*recent).clampLength(0,MAX_GRAB_SPEED)
    .sub(velocity).multiplyScalar(1/GRAB_VELOCITY_RESPONSE)
    .clampLength(0,MAX_GRAB_ACCELERATION).multiplyScalar(CARD_MASS);
   body.addForceAtPoint(force,grab,true);
  }
  const limit=Math.min(layout.w/UNIT*.23,layout.w/UNIT-layout.x-layout.width*.68);
  const dx=position.x-layout.x;
  const edge=Math.max(0,Math.abs(dx)-limit*.70);
  if(edge>0)body.addForce({x:-Math.sign(dx)*edge*19,y:0,z:0},true);
  if(!drag?.moved){
   const normal=forward.set(0,0,1).applyQuaternion(rotation.copy(body.rotation()));
   const angularSpeed=body.angvel().y;
   const yaw=Math.atan2(normal.x,normal.z);
   const torque=state.turn
     ? getTurnTorque({state,yaw,angularSpeed})
     : Math.abs(angularSpeed)<.40?Math.sin((flipped?Math.PI:0)-yaw)*.22:0;
   if(Math.abs(torque)>.001)body.addTorque({x:0,y:torque,z:0},true);
  }
 }
}

function getTurnTorque({state,yaw,angularSpeed}){
 const turn=state.turn;
 let error=THREE.MathUtils.euclideanModulo(turn.target-yaw+Math.PI,2*Math.PI)-Math.PI;
 if(Math.abs(error)>Math.PI-.05)error=Math.abs(error)*turn.direction;
 if(Math.abs(error)<.035&&Math.abs(angularSpeed)<.12){state.turn=null;return 0;}
 return THREE.MathUtils.clamp(error*4.4-angularSpeed*.90,-3.1,3.1);
}

function createPose(){
 return {
  position:new THREE.Vector3(),
  rotation:new THREE.Quaternion(),
  points:Array.from({length:SEGMENTS+1},()=>new THREE.Vector3()),
 };
}

function capturePose({body,nodes},pose){
 pose.position.copy(body.translation());
 pose.rotation.copy(body.rotation());
 nodes.forEach((node,index)=>pose.points[index].copy(node.translation()));
}

function createPainter({view,layout,holder}){
 const {renderer,scene,camera,card,strap,outline}=view;
 const button=holder.querySelector('.badge-card');
 const positions=Array.from({length:SEGMENTS+1},()=>new THREE.Vector3());
 return function paint(previous,current,blend){
  card.position.lerpVectors(previous.position,current.position,blend);
  card.quaternion.slerpQuaternions(previous.rotation,current.rotation,blend);
  positions.forEach((point,index)=>point.lerpVectors(previous.points[index],current.points[index],blend));
  strap(positions);
  const x=card.position.x*UNIT;
  const y=-card.position.y*UNIT;
  holder.style.transform=`translate3d(${x-layout.width*UNIT/2}px,${y-layout.height*UNIT/2}px,0)`;
  outline.visible=button.matches(':focus-visible');
  renderer.render(scene,camera);
 };
}

function createPointer({view,layout,cardButton}){
 const ray=new THREE.Raycaster(),ndc=new THREE.Vector2();
 const plane=new THREE.Plane(new THREE.Vector3(0,0,1));
 const previousTarget=new THREE.Vector3();
 function pointRay(event){
  const bounds=view.renderer.domElement.getBoundingClientRect();
  ndc.set(2*(event.clientX-bounds.left)/bounds.width-1,1-2*(event.clientY-bounds.top)/bounds.height);
  ray.setFromCamera(ndc,view.camera);
 }
 return {
  grab(event){
   pointRay(event);
   const hit=ray.intersectObject(view.card,false)[0];
   if(!hit)return null;
   plane.constant=-hit.point.z;
   return {id:event.pointerId,local:view.card.worldToLocal(hit.point.clone()),target:hit.point,origin:hit.point.clone(),speed:new THREE.Vector3(),time:event.timeStamp,moved:false};
  },
  move(event,drag){
   pointRay(event);
   previousTarget.copy(drag.target);
   if(!ray.ray.intersectPlane(plane,drag.target))return;
   drag.target.x=THREE.MathUtils.clamp(drag.target.x,layout.width/2,layout.w/UNIT-layout.width/2);
   drag.target.y=Math.min(-.55,drag.target.y);
   const dt=Math.max(.008,(event.timeStamp-drag.time)/1000);
   drag.speed.subVectors(drag.target,previousTarget).multiplyScalar(1/dt).clampLength(0,MAX_TARGET_SPEED);
   drag.time=event.timeStamp;
   if(drag.target.distanceTo(drag.origin)>DRAG_THRESHOLD)drag.moved=true;
  },
  capture(event){cardButton.setPointerCapture(event.pointerId);},
 };
}

function bindPointer({button,pointer,state,prioritize}){
 const events=new AbortController();
 const options={signal:events.signal};
 button.addEventListener('pointerdown',event=>{
  if(!event.isPrimary||event.button!==0)return;
  state.skipClick=false;
  state.drag=pointer.grab(event);
  if(state.drag){state.turn=null;pointer.capture(event);}
 },options);
 button.addEventListener('pointermove',event=>{
  if(state.drag?.id!==event.pointerId)return;
  const samples=event.getCoalescedEvents?.();
  pointer.move(samples?.at(-1)??event,state.drag);
  if(state.drag.moved)prioritize(true);
 },options);
 function release(event){
  if(state.drag?.id!==event.pointerId)return;
  state.skipClick=state.drag.moved&&event.type==='pointerup';
  if(state.drag.moved)state.releasedAt=performance.now();
  state.drag=null;
 }
 for(const name of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(name,release,options);
 return ()=>events.abort();
}

export async function loadBadge3D(){
 await Promise.all([RAPIER.init(),portraitReady]);
 return mountBadge3D;
}

function mountBadge3D({panel,holder,button}){
 const layout=createLayout(panel);
 const view=createBadgeArt({THREE,layout,panel});
 const world=new RAPIER.World({x:0,y:-10.5,z:0});
 world.timestep=STEP;
 const chain=createChain({world,layout,card:view.card});
 const state={drag:null,flipped:false,skipClick:false,turn:null,releasedAt:-Infinity};
 const readState=()=>state;
 const applyForces=createForces({body:chain.body,layout,readState});
 const paint=createPainter({view,layout,holder});
 const prioritize=active=>panel.toggleAttribute('data-drag-priority',active);
 const unbind=bindPointer({button,pointer:createPointer({view,layout,cardButton:button}),state,prioritize});
 let previous=createPose(),current=createPose(),frame=0,then=0,remaining=0;
 // 名片展开时从顶部落下，挂绳绷直那一刻向 panel 发 badge:land（detail.speed：落定前的最大下落速度）
 let fallPeak=0,landed=false;
 function detectLanding(){
  if(landed)return;
  const vy=chain.body.linvel().y;
  fallPeak=Math.max(fallPeak,-vy);
  if(fallPeak<LAND_FALL_SPEED||vy<-LAND_FALL_SPEED*.2)return;
  landed=true;
  panel.dispatchEvent(new CustomEvent('badge:land',{detail:{speed:fallPeak}}));
 }
 capturePose(chain,previous);capturePose(chain,current);
 function tick(now){
  remaining+=Math.min(.05,then?(now-then)/1000:STEP);
  then=now;
  while(remaining>=STEP){
   [previous,current]=[current,previous];
   applyForces();
   world.step();
   capturePose(chain,current);
   detectLanding();
   remaining-=STEP;
  }
  if(!state.drag?.moved){
   const velocity=chain.body.linvel();
   const spin=chain.body.angvel();
   const speed=Math.hypot(velocity.x,velocity.y,velocity.z)+.35*Math.hypot(spin.x,spin.y,spin.z);
   prioritize(now-state.releasedAt<FAST_SWING_WINDOW_MS&&speed>FAST_SWING_SPEED);
  }
  view.setMotionQuality(panel.hasAttribute('data-drag-priority'));
  paint(previous,current,remaining/STEP);
  frame=requestAnimationFrame(tick);
 }
 paint(previous,current,1);
 frame=requestAnimationFrame(tick);
 return {
  flip(){
   if(state.skipClick){state.skipClick=false;return null;}
   state.flipped=!state.flipped;
   state.turn={target:state.flipped?Math.PI:0,direction:state.flipped?1:-1};
   return state.flipped;
  },
  dispose(){cancelAnimationFrame(frame);prioritize(false);unbind();view.dispose();world.free();},
 };
}
