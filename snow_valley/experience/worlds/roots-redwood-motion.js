// 红杉根系 · 动效层（参考 lusion.co 的节奏）：
// 加载幕计数 → 幕布收起 → 标题逐行升起；滚轮惯性平滑；图片视差；首屏随滚动缩小；
// 自定义光标；磁吸按钮；菜单链接依次滑入；页脚大字逐字母升起。
// 所有效果在“减少动态效果”或嵌入预览时自动关闭或退化为静态。

const embedded=document.body.classList.contains('embedded')||new URLSearchParams(location.search).get('embedded')==='1';
const finePointer=matchMedia('(pointer: fine)').matches;

// ---------- 文字拆分 ----------
// 标题按 <br> 拆成行，每行套一层遮罩；文字替换时保留 <br> 即可控制断行。
export function splitLines(element){
 const parts=element.innerHTML.split(/<br\s*\/?>/i);
 element.setAttribute('aria-label',element.textContent);
 element.innerHTML=parts.map((html,l)=>`<span class="line" aria-hidden="true"><span class="line-inner" style="--l:${l}">${html.trim()}</span></span>`).join('');
}
export function splitLetters(element){
 element.innerHTML=[...element.textContent].map((c,i)=>`<span class="letter" style="--i:${i}">${c}</span>`).join('');
}

// ---------- 加载幕 ----------
// 进度由真实加载阶段推动（页面脚本 → 三维库 → 场景完成），计数平滑追赶；最多等 4.5 秒。
export function createPreloader({reduced,onDone}){
 const root=document.querySelector('.preloader'),count=root.querySelector('.preloader-count');
 let target=12,shown=0,done=false;const started=performance.now();
 function finish(){
  if(done)return;done=true;
  document.body.classList.add('loaded');onDone();
  setTimeout(()=>document.body.classList.add('preloader-done'),1300);
 }
 if(reduced.matches||embedded){shown=100;finish();return {set(){}};}
 function tick(now){
  if(now-started>4500)target=100;
  shown+=(target-shown)*.08+.15;
  if(shown>target)shown=target;
  const value=Math.round(shown);
  count.textContent=String(value).padStart(3,'0');root.style.setProperty('--load',(shown/100).toFixed(3));
  if(value>=100&&now-started>900)setTimeout(finish,220);
  else requestAnimationFrame(tick);
 }
 requestAnimationFrame(tick);
 return {set(value){target=Math.max(target,value);}};
}

// ---------- 主循环：平滑滚动 + 视差 + 首屏缩放 + 光标 ----------
// onFrame：每帧回调 {time,dt,velocity}；velocity 为平滑后的滚动速度，约 -1..1（正值向下）。
export function createMotion({reduced,hero=()=>null,onFrame=()=>{}}){
 const html=document.documentElement;
 const smooth=!reduced.matches&&!embedded&&finePointer;
 let current=scrollY,target=scrollY,selfScroll=false,last=performance.now();
 let previousY=scrollY,velocity=0,lastVel='';

 if(smooth){
  html.classList.add('smooth');
  const max=()=>html.scrollHeight-innerHeight;
  addEventListener('wheel',event=>{
   if(event.ctrlKey||!document.body.classList.contains('loaded'))return;
   if(event.target.closest?.('.site-menu,.project-dialog'))return;
   event.preventDefault();
   const unit=event.deltaMode===1?40:event.deltaMode===2?innerHeight:1;
   target=Math.max(0,Math.min(max(),target+event.deltaY*unit));
  },{passive:false});
  // 键盘、拖滚动条、锚点跳转等非滚轮滚动：直接同步，不和它抢。
  addEventListener('scroll',()=>{if(!selfScroll){current=target=scrollY;}selfScroll=false;},{passive:true});
  // 页内锚点：用同一套惯性滚过去。
  document.addEventListener('click',event=>{
   const link=event.target.closest('a[href^="#"]');
   if(!link||event.defaultPrevented)return;
   const id=link.getAttribute('href').slice(1),node=id?document.getElementById(id):null;
   if(!node&&id)return;
   event.preventDefault();
   target=Math.max(0,Math.min(max(),node?node.getBoundingClientRect().top+scrollY:0));
   history.replaceState(null,'',id?'#'+id:location.pathname+location.search);
  });
 }

 // 视差：只处理可见的媒体块。
 const media=new Set();
 const watcher=new IntersectionObserver(entries=>{for(const e of entries)e.isIntersecting?media.add(e.target):media.delete(e.target);},{rootMargin:'10% 0px'});
 document.querySelectorAll('.work-card .media').forEach(node=>watcher.observe(node));
 const stage=document.querySelector('.hero-stage');

 function frame(now){
  const dt=Math.min(.05,(now-last)/1000);last=now;
  // 更“软”的惯性：追赶系数从 9 降到 5，一次滚轮约 0.8 秒才完全停稳。
  if(smooth&&Math.abs(target-current)>.5){
   current+=(target-current)*(1-Math.exp(-dt*5));
   selfScroll=true;scrollTo(0,current);
  }
  // 滚动速度：驱动图片果冻弯曲、文字滞后、色散。
  const raw=dt>0?(scrollY-previousY)/dt:0;previousY=scrollY;
  const goal=reduced.matches?0:Math.max(-1,Math.min(1,raw/2600));
  velocity+=(goal-velocity)*(1-Math.exp(-dt*7));
  if(Math.abs(velocity)<.0005)velocity=0;
  const vel=velocity.toFixed(3);
  if(vel!==lastVel){html.style.setProperty('--vel',vel);lastVel=vel;}
  onFrame({time:now/1000,dt,velocity});
  if(!reduced.matches){
   for(const node of media){
    const box=node.getBoundingClientRect();
    const offset=((box.top+box.height/2)-innerHeight/2)/innerHeight;
    node.style.setProperty('--py',(-offset*box.height*.08).toFixed(1)+'px');
   }
   const p=Math.min(1,Math.max(0,scrollY/(innerHeight*.85)));
   stage.style.setProperty('--stage-scale',(1-p*.07).toFixed(4));
   hero()?.setScroll?.(p);
  }
  requestAnimationFrame(frame);
 }
 requestAnimationFrame(frame);
}

// ---------- 自定义光标 ----------
export function createCursor({reduced}){
 if(!finePointer||reduced.matches||embedded)return;
 const cursor=document.querySelector('.cursor'),label=cursor.querySelector('.cursor-label');
 const pos={x:-100,y:-100},aim={x:-100,y:-100};let shown=false;
 function updateZone(node){
  const zone=node?.closest?.('[data-cursor]');
  cursor.classList.toggle('big',Boolean(zone));
  if(zone)label.textContent=zone.dataset.cursor;
 }
 addEventListener('pointermove',event=>{
  aim.x=event.clientX;aim.y=event.clientY;
  if(!shown){pos.x=aim.x;pos.y=aim.y;shown=true;document.body.classList.add('has-cursor');}
  updateZone(event.target);
 });
 // 鼠标不动、页面在滚动时，光标下的元素会变，需要重新判断标签。
 addEventListener('scroll',()=>{if(shown)updateZone(document.elementFromPoint(aim.x,aim.y));},{passive:true});
 document.addEventListener('pointerleave',()=>{document.body.classList.remove('has-cursor');shown=false;});
 (function follow(){
  pos.x+=(aim.x-pos.x)*.2;pos.y+=(aim.y-pos.y)*.2;
  cursor.style.setProperty('--x',pos.x.toFixed(1)+'px');cursor.style.setProperty('--y',pos.y.toFixed(1)+'px');
  requestAnimationFrame(follow);
 })();
}

// ---------- 磁吸按钮 ----------
export function createMagnetic({reduced}){
 if(!finePointer||reduced.matches)return;
 for(const node of document.querySelectorAll('.pill,.menu-toggle,.sound-toggle,.reel-play')){
  node.classList.add('magnetic');
  node.addEventListener('pointermove',event=>{
   const box=node.getBoundingClientRect();
   // 年轮纹圆心跟随光标
   node.style.setProperty('--hx',(event.clientX-box.left).toFixed(0)+'px');node.style.setProperty('--hy',(event.clientY-box.top).toFixed(0)+'px');
   const x=(event.clientX-box.left-box.width/2)*.3,y=(event.clientY-box.top-box.height/2)*.35;
   node.style.setProperty('--mx',Math.max(-14,Math.min(14,x)).toFixed(1)+'px');node.style.setProperty('--my',Math.max(-10,Math.min(10,y)).toFixed(1)+'px');
  });
  node.addEventListener('pointerleave',()=>{node.style.setProperty('--mx','0px');node.style.setProperty('--my','0px');});
 }
}
