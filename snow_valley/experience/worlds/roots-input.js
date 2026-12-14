const DRAG_THRESHOLD=6;
const INTRO_TURN_PER_WIDTH=Math.PI*2;
const MOMENTUM_DECAY=4.5;
const MAX_RELEASE_SPEED=5;
const ORBIT_LIMIT=.24,ORBIT_RETURN=8;
const clamp=(value,limit)=>Math.max(-limit,Math.min(limit,value));

// One lifecycle factory keeps event handlers and shared gesture state together; the renderer owns transforms.
export function createRootInput({canvas,getState,pick}){
 let gesture=null,rotation=0,velocity=0,suppressClick=false;
 let pointerX=0,pointerY=0,viewX=0,viewY=0,orbit=0,orbitSpeed=0;
 function finish(event){
  if(!gesture||gesture.id!==event.pointerId)return;
  suppressClick=gesture.dragged;
  if(getState().reduced||performance.now()-gesture.time>90)velocity=0;
  if(canvas.hasPointerCapture(event.pointerId))canvas.releasePointerCapture(event.pointerId);
  gesture=null;
 }
 canvas.style.touchAction='pan-y';
 canvas.addEventListener('pointerdown',event=>{
  const state=getState();
  suppressClick=false;
  if(event.button!==0||!state.enabled)return;
  velocity=0;orbitSpeed=0;
  const mode=state.intro?'intro':pick({x:event.clientX,y:event.clientY})===null?'orbit':'card';
  gesture={mode,id:event.pointerId,startX:event.clientX,startY:event.clientY,lastX:event.clientX,time:performance.now(),dragged:false};
  canvas.setPointerCapture(event.pointerId);
 });
 canvas.addEventListener('pointermove',event=>{
  if(event.pointerType!=='touch'){pointerX=event.clientX/innerWidth*2-1;pointerY=1-event.clientY/innerHeight*2;}
  if(!gesture||gesture.id!==event.pointerId)return;
  const now=performance.now(),dx=event.clientX-gesture.lastX;
  const scale=INTRO_TURN_PER_WIDTH/canvas.clientWidth;
  if(Math.hypot(event.clientX-gesture.startX,event.clientY-gesture.startY)>DRAG_THRESHOLD)gesture.dragged=true;
  if(gesture.dragged){
   if(gesture.mode==='intro'){
    rotation+=dx*scale;
    velocity=clamp(dx*scale/Math.max(.008,(now-gesture.time)/1000),MAX_RELEASE_SPEED);
   }else if(gesture.mode==='orbit')orbit=clamp(orbit+dx*scale*.5,ORBIT_LIMIT);
   event.preventDefault();
  }
  gesture.lastX=event.clientX;gesture.time=now;
 });
 canvas.addEventListener('pointerleave',()=>{pointerX=0;pointerY=0;});
 canvas.addEventListener('pointerup',finish);
 canvas.addEventListener('pointercancel',event=>{velocity=0;finish(event);});
 canvas.addEventListener('lostpointercapture',()=>{gesture=null;});
 return {
  consumeClick(){const blocked=suppressClick;suppressClick=false;return blocked;},
  frame(elapsed){
   const state=getState(),dt=Math.min(.1,Math.max(0,elapsed/1000));
   if(state.reduced||!state.enabled||!state.intro)velocity=0;
   if(!gesture&&Math.abs(velocity)>.002){
    const decay=Math.exp(-MOMENTUM_DECAY*dt);
    rotation+=velocity*(1-decay)/MOMENTUM_DECAY;velocity*=decay;
   }
   if(state.reduced){orbit=0;orbitSpeed=0;}
   else if(!gesture||!state.enabled){
    const decay=Math.exp(-ORBIT_RETURN*dt),drive=orbitSpeed+ORBIT_RETURN*orbit;
    orbit=(orbit+drive*dt)*decay;orbitSpeed=(orbitSpeed-ORBIT_RETURN*drive*dt)*decay;
    if(Math.abs(orbit)+Math.abs(orbitSpeed)<.0001){orbit=0;orbitSpeed=0;}
   }
   const active=state.enabled&&!gesture;
   const blend=1-Math.exp(-6*dt);
   viewX=state.reduced?0:viewX+((active?pointerX:0)-viewX)*blend;
   viewY=state.reduced?0:viewY+((active?pointerY:0)-viewY)*blend;
   const cursor=gesture?.dragged?'grabbing':state.intro?'grab':state.hovered!==null?'pointer':'grab';
   if(canvas.style.cursor!==cursor)canvas.style.cursor=cursor;
   return {introRotation:rotation,introVelocity:velocity,dragging:Boolean(gesture?.dragged),view:{yaw:viewX*.038,pitch:viewY*.024,orbit:state.intro?0:orbit}};
  }
 };
}
