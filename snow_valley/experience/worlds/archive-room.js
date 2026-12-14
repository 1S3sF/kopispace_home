const SNOWFLAKES=116;
const SVG_NS='http://www.w3.org/2000/svg';
const ART_WIDTH=1920;
const ART_HEIGHT=1080;
const MAGNIFICATION=1.7;
const TAP_SLOP=12;

function fillSnowField(field){
 const flakes=document.createDocumentFragment();
 for(let index=0;index<SNOWFLAKES;index++){
  const flake=document.createElementNS(SVG_NS,'circle');
  flake.setAttribute('cx',(index*197)%2080-160);
  flake.setAttribute('cy',200+(index*101)%460);
  flake.setAttribute('r',.8+(index%7)*.19);
  flake.setAttribute('opacity',.35+(index%6)*.08);
  flake.style.setProperty('--fall-time',`${12+index%11}s`);
  flake.style.setProperty('--fall-delay',`-${(index*1.73)%23}s`);
  flakes.append(flake);
 }
 field.append(flakes);
}

function getCenter(element){
 const rect=element.getBoundingClientRect();
 return {x:rect.left+rect.width/2,y:rect.top+rect.height/2};
}

function createLens(room){
 const clip=room.querySelector('.lens-clip');
 const ring=room.querySelector('.lens-ring');
 const glass=room.querySelector('.room-lens');
 const magnification=room.querySelector('.lens-magnification');
 const label=room.querySelector('.room-object-name');
 return function paint(point,object){
  const rect=room.getBoundingClientRect();
  const x=point?(point.x-rect.left)/rect.width:0;
  const y=point?(point.y-rect.top)/rect.height:0;
  const visible=Boolean(point&&x>=0&&x<=1&&y>=0&&y<=1);
  ring.toggleAttribute('hidden',!visible);
  glass.toggleAttribute('hidden',!visible);
  label.hidden=!visible||!object;
  if(!visible)return;
  const artX=x*ART_WIDTH,artY=y*ART_HEIGHT;
  const radius=Math.min(106,Math.max(48,rect.width*.055))*ART_WIDTH/rect.width;
  for(const circle of [clip,ring]){
   circle.setAttribute('cx',artX);
   circle.setAttribute('cy',artY);
   circle.setAttribute('r',radius);
  }
  magnification.setAttribute('transform',`translate(${artX*(1-MAGNIFICATION)} ${artY*(1-MAGNIFICATION)}) scale(${MAGNIFICATION})`);
  ring.toggleAttribute('data-found',Boolean(object));
  if(object){
   label.textContent=object.getAttribute('aria-label');
   label.toggleAttribute('data-complete',object.dataset.complete==='true');
   label.style.setProperty('--label-x',`${x*100}%`);
   label.style.setProperty('--label-y',`${Math.max(18,Math.min(rect.height-4,y*rect.height-26))}px`);
  }
 };
}

function bindLensPointer({room,enabled,show}){
 let touchOrigin=null;
 let confirmed=null;
 room.addEventListener('pointerdown',event=>{
  touchOrigin=event.pointerType==='touch'?{x:event.clientX,y:event.clientY}:null;
 });
 room.addEventListener('pointermove',event=>{
  if(enabled())show({x:event.clientX,y:event.clientY});
 });
 room.addEventListener('pointerleave',event=>{
  if(event.pointerType!=='touch'&&!room.contains(document.activeElement))show(null);
 });
 room.addEventListener('click',event=>{
  if(!enabled()||event.detail===0)return;
  const point={x:event.clientX,y:event.clientY};
  const object=show(point);
  if(!touchOrigin)return;
  const dragged=Math.hypot(point.x-touchOrigin.x,point.y-touchOrigin.y)>TAP_SLOP;
  touchOrigin=null;
  if(dragged||!object||confirmed!==object){
   event.preventDefault();
   event.stopImmediatePropagation();
   confirmed=dragged?null:object;
   return;
  }
  confirmed=null;
 },true);
 return ()=>{touchOrigin=null;confirmed=null;};
}

// onLens(on)：拿起/放下放大镜；onDiscover({count,total})：镜头第一次扫到某处线索（本次访问内）
export function bindArchiveRoom(stage,{onLens,onDiscover}={}){
 const room=stage.querySelector('.archive-room');
 const toggle=stage.querySelector('.magnifier-toggle');
 const hotspots=room.querySelector('#archive-hotspots');
 const objects=[...hotspots.querySelectorAll('.room-object')];
 const paint=createLens(room);
 const enabled=()=>!hotspots.hidden&&!stage.inert;
 const discovered=new Set();
 fillSnowField(room.querySelector('.snow-field'));
 function show(point){
  const object=point&&objects.find(candidate=>{
   const bounds=candidate.getBoundingClientRect();
   return point.x>=bounds.left&&point.x<=bounds.right&&point.y>=bounds.top&&point.y<=bounds.bottom;
  });
  objects.forEach(candidate=>candidate.toggleAttribute('data-found',candidate===object));
  if(object&&!discovered.has(object)){
   discovered.add(object);
   object.toggleAttribute('data-discovered',true);
   onDiscover?.({count:discovered.size,total:objects.length});
  }
  paint(point,object);
  return object;
 }
 const resetPointer=bindLensPointer({room,enabled,show});
 function setExploring(active){
  resetPointer();
  toggle.dataset.used='true';   // 用过一次放大镜后，按钮不再呼吸发光邀请
  hotspots.hidden=!active;
  room.dataset.exploring=String(active);
  toggle.setAttribute('aria-pressed',String(active));
  toggle.textContent=active?'放下放大镜 ⌕':'拿起放大镜 ⌕';
  if(!active)show(null);
 }
 function reveal(object){
  setExploring(true);
  show(getCenter(object));
 }
 toggle.addEventListener('click',()=>{
  if(enabled()){setExploring(false);onLens?.(false);return;}
  setExploring(true);onLens?.(true);
  const rect=room.getBoundingClientRect();
  show({x:rect.left+rect.width*.09,y:rect.top+rect.height*.87});
 });
 objects.forEach(object=>object.addEventListener('focus',()=>show(getCenter(object))));
 document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&!event.defaultPrevented&&enabled()){
   setExploring(false);
   toggle.focus({preventScroll:true});
  }
 });
 new ResizeObserver(()=>{if(enabled())show(objects.includes(document.activeElement)?getCenter(document.activeElement):null);}).observe(room);
 return {reveal};
}
