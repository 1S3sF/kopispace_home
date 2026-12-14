(() => {
 const scriptSrc=document.currentScript?.src||'';
 const trigger=document.querySelector('.badge-trigger');
 const panel=document.querySelector('.home-badge');
 const holder=panel.querySelector('.badge-holder');
 const button=holder.querySelector('.badge-card');
 const motion=matchMedia('(prefers-reduced-motion: reduce)');
 const CLOSE_MS=260;
 let mounted,loading,closing,ready,sequence=0,open=false;

 function placeFallback(){
  const {width,height}=panel.getBoundingClientRect();
  const x=width*(width<=800?.50:.75);
  const y=Math.max(108,Math.min(height*.43,height-holder.offsetHeight-65));
  holder.style.transform=`translate3d(${x-holder.offsetWidth/2}px,${y}px,0)`;
  panel.querySelectorAll('.badge-strap path').forEach(path=>path.setAttribute('d',`M ${x},-18 L ${x},${y}`));
 }

 function stopScene(){
  mounted?.dispose();
  mounted=null;
  panel.classList.remove('badge-live','badge-loading');
 }

 function loadScene(){
  const url=location.pathname.includes('/hub_preview/')
   ?'../dist/experience/home-badge-3d.js'
   :(scriptSrc?new URL('home-badge-3d.js',scriptSrc).href:'./home-badge-3d.js');
  loading??=import(url).then(module=>module.loadBadge3D());
  return loading;
 }

 async function startScene(){
  const attempt=++sequence;
  if(motion.matches)return;
  panel.classList.add('badge-loading');
  try{
   ready??=await loadScene();
   if(attempt!==sequence||!open||motion.matches)return;
   mounted=ready({panel,holder,button});
   panel.classList.replace('badge-loading','badge-live');
  }catch(error){
   if(attempt!==sequence)return;
   stopScene();
   placeFallback();
   console.warn('Using the HTML badge because 3D initialization failed.',error);
  }
 }

 // 对外只发明确的事件（音效等模块据此响应，不去猜属性变化）：badge:open / badge:close，翻面 badge:flip
 function setOpen(next){
  open=next;
  panel.dispatchEvent(new CustomEvent(open?'badge:open':'badge:close'));
  sequence++;
  clearTimeout(closing);
  panel.inert=!open;
  trigger.setAttribute('aria-expanded',String(open));
  panel.classList.toggle('badge-retracting',!open&&!motion.matches);
  if(open){
   stopScene();
   panel.hidden=false;
   placeFallback();
   startScene();
  }else{
   const finish=()=>{
    stopScene();
    panel.hidden=true;
    button.setAttribute('aria-pressed','false');
   };
   if(motion.matches)finish();
   else closing=setTimeout(finish,CLOSE_MS);
  }
 }

 panel.closest('.home').addEventListener('click',event=>{
  if(open||document.documentElement.dataset.hubActive==='1'||event.defaultPrevented||event.target.closest('a,button,input,select,textarea,.home-badge,.home-dock'))return;
  setOpen(true);
 });
 trigger.addEventListener('click',()=>setOpen(!open));
 button.addEventListener('click',()=>{
  const flipped=mounted?mounted.flip():button.getAttribute('aria-pressed')!=='true';
  if(flipped===null)return;
  button.setAttribute('aria-pressed',String(flipped));
  panel.dispatchEvent(new CustomEvent('badge:flip',{detail:{flipped}}));
 });
 document.addEventListener('keydown',event=>{
  if(open&&event.key==='Escape'){setOpen(false);trigger.focus();}
 });
 function refresh(){
  if(!open)return;
  stopScene();
  placeFallback();
  startScene();
 }
 // 切幕（序章 ↔ 山谷、滑进中枢）时名片自动收起，滚轮翻页不会被名片挡住
 const sceneWatch=new MutationObserver(()=>{if(open)setOpen(false);});
 sceneWatch.observe(panel.closest('.home'),{attributes:true,attributeFilter:['data-scene']});
 sceneWatch.observe(document.documentElement,{attributes:true,attributeFilter:['data-hub-active']});
 window.addEventListener('resize',refresh);
 motion.addEventListener('change',refresh);
 panel.addEventListener('webglcontextlost',event=>{
  if(!mounted)return;
  event.preventDefault();
  stopScene();
  placeFallback();
 },true);
})();
