import {VIEWS,STYLE_META,STYLE_IDS} from './valley-theme.js';
import {TIME_IDS,SNOW_IDS,TIME_META,SNOW_META} from './valley-atmosphere.js';
import {createCamera,CUT_MS,CINEMA_SHOTS} from './valley-camera.js';
import {createValley} from './valley-scene.js';
import {createValleySound} from './valley-sound.js';
import {createFinaleGate,runArrival,bindVeilLink,VALLEY_ENTRY,HOME_RETURN} from './worlds/finale-gate.js';

const IDS=Object.keys(VIEWS);
const CARD_REVEAL_MS=CUT_MS*.72;
const theater=document.querySelector('.valley');
const stage=document.querySelector('.valley-stage');
const fade=document.querySelector('.valley-fade');
const motion=matchMedia('(prefers-reduced-motion: reduce)');
const sound=createValleySound();

// 从首页「进入山谷」过来：首页铺开的暗场在这里接着盖住画面，加载进度画在地名下的细线上，场景就绪后再散开
const arrival=runArrival({...VALLEY_ENTRY,hold:true});
// 首屏加载：进度只往前走，数字平滑追上目标值；到 100 后整体淡出并移除
const loader=(()=>{
 const node=document.querySelector('.valley-loader');
 if(!node)return {set(){},done(){arrival?.release();},fail(){arrival?.release();}};
 if(arrival)node.style.visibility='hidden';
 const count=node.querySelector('.loader-count'),note=node.querySelector('.loader-note');
 let target=8,shown=0,frame=0,finished=false,lastTime=0;
 // 每秒追赶速率：按真实时间推进，任何帧率下都等同 60fps 时每帧追 6%（加载中）/ 20%（收尾）
 const CATCH_UP_LOADING=3.7,CATCH_UP_FINISHING=13.4;
 const notes=[[0,'雪正在落下'],[40,'山谷正在成形'],[75,'点亮木屋的窗灯']];
 function step(now){
  const seconds=lastTime?(now-lastTime)/1000:0;lastTime=now;
  shown+=(target-shown)*(1-Math.exp(-(finished?CATCH_UP_FINISHING:CATCH_UP_LOADING)*seconds));
  if(target-shown<.4)shown=target;
  count.textContent=String(Math.floor(shown)).padStart(2,'0');
  node.style.setProperty('--progress',(shown/100).toFixed(3));
  note.textContent=notes.filter(([at])=>shown>=at).pop()[1];
  arrival?.progress(shown/100);
  if(finished&&shown>=100){arrival?.release();node.dataset.done='';setTimeout(()=>node.remove(),1100);return;}
  frame=requestAnimationFrame(step);
 }
 frame=requestAnimationFrame(step);
 return {set(value){target=Math.max(target,value);},done(){finished=true;target=100;},fail(){cancelAnimationFrame(frame);node.remove();arrival?.release();}};
})();

let selected=readHash(),selectedStyle=readStyle(),selectedTime=readParam('t',TIME_IDS,'night'),selectedSnow=readParam('s',SNOW_IDS,'light');
let revealAt=0,entering=false,live=null,ui=null,toastTimer=0,immersive=false,idleTimer=0,cinema=false;

// 电影运镜：进入沉浸（隐藏界面）+ 上下电影黑边 + 镜头自动循环；拖动、滚轮或 Esc 结束并飞回全景
function setCinema(on){
 if(!ui||!live||on===cinema||entering||motion.matches)return;
 cinema=on;
 ui.cinemaToggle.setAttribute('aria-pressed',String(on));
 ui.exitLabel.textContent=on?'退出运镜':'退出沉浸';
 if(on){
  document.body.dataset.cinema='';
  if(selected!=='overview'){selected='overview';revealAt=0;writeHash();renderHud();}
  setImmersive(true);
  live.camera.cinema(CINEMA_SHOTS,(i,shot)=>{
   ui.cinemaIndex.textContent=`${String(i+1).padStart(2,'0')} / ${String(CINEMA_SHOTS.length).padStart(2,'0')}`;
   ui.cinemaName.textContent=shot.name;ui.cinemaMove.textContent=shot.move;
   ui.cinemaCaption.classList.remove('is-in');void ui.cinemaCaption.offsetWidth;ui.cinemaCaption.classList.add('is-in');
  });
 }else{
  delete document.body.dataset.cinema;
  live.camera.stopCinema();
  setImmersive(false);
  ui.cinemaToggle.focus({preventScroll:true});
 }
}

// 沉浸模式：隐藏所有界面，只看画面；鼠标静止 2.4 秒后连「退出沉浸」和光标一起隐去
function setImmersive(on){
 if(!ui)return;
 if(!on&&cinema){setCinema(false);return;}
 if(on===immersive)return;
 immersive=on;
 if(on){
  document.body.dataset.immersive='';setEnvPanel(false);
  if(ui.card.contains(document.activeElement)||ui.dock.contains(document.activeElement))document.activeElement.blur();
  wake();
 }else{
  delete document.body.dataset.immersive;delete document.body.dataset.idle;clearTimeout(idleTimer);
  ui.immersiveToggle.focus({preventScroll:true});
 }
 ui.immersiveToggle.setAttribute('aria-pressed',String(on));
 // 沉浸时隐藏的界面不再能被 Tab 选中或被读屏读到
 for(const node of ui.hudParts)node.inert=on;
}
function wake(){
 if(!immersive)return;
 delete document.body.dataset.idle;clearTimeout(idleTimer);
 idleTimer=setTimeout(()=>{if(immersive)document.body.dataset.idle='';},2400);
}

function showToast(message){
 if(!ui?.toast||!message)return;
 clearTimeout(toastTimer);
 ui.toast.textContent=message;
 ui.toast.hidden=false;
 requestAnimationFrame(()=>ui?.toast.classList.add('is-visible'));
 toastTimer=setTimeout(()=>{
  ui?.toast.classList.remove('is-visible');
  toastTimer=setTimeout(()=>{if(ui?.toast)ui.toast.hidden=true;},450);
 },2600);
}

function readHash(){
 const view=new URLSearchParams(location.hash.slice(1)).get('world');
 return IDS.includes(view)?view:'overview';
}
function readStyle(){
 const id=new URLSearchParams(location.hash.slice(1)).get('style');
 return STYLE_IDS.includes(id)?id:'snow';
}
function readParam(key,ids,fallback){
 const id=new URLSearchParams(location.hash.slice(1)).get(key);
 return ids.includes(id)?id:fallback;
}
function writeHash(){
 const params=new URLSearchParams();
 if(selected!=='overview')params.set('world',selected);
 if(selectedStyle!=='snow')params.set('style',selectedStyle);
 if(selectedTime!=='night')params.set('t',selectedTime);
 if(selectedSnow!=='light')params.set('s',selectedSnow);
 const hash=params.size?'#'+params:'';
 history.replaceState(history.state,'',location.pathname+location.search+hash);
}
function renderStyle(){
 document.body.dataset.style=selectedStyle;
 if(!ui)return;
 const time=TIME_META[selectedTime];
 for(const button of ui.styleButtons)button.setAttribute('aria-pressed',String(button.dataset.style===selectedStyle));
 for(const button of ui.timeButtons)button.setAttribute('aria-pressed',String(button.dataset.time===selectedTime));
 for(const button of ui.snowButtons)button.setAttribute('aria-pressed',String(button.dataset.snow===selectedSnow));
 // 左下大字：写实画风显示时刻名（晨曦 / 正午 / 暮色 / 雪夜），紫绘画风显示“紫绘”
 ui.statusTime.textContent=time.time;
 ui.statusTitle.textContent=selectedStyle==='snow'?time.name:STYLE_META[selectedStyle].name;
 // 「环境」按钮上直接写当前的时刻 · 降雪 · 画风
 ui.envTime.textContent=time.name;ui.envSnow.textContent=SNOW_META[selectedSnow].name;ui.envStyle.textContent=STYLE_META[selectedStyle].name;
 renderTelemetry();
}
function renderTelemetry(){
 if(!ui)return;
 const snow=SNOW_META[selectedSnow],temp=TIME_META[selectedTime].temp+(snow.chill||0);
 ui.telemetry.temp.textContent=`气温 ${temp<0?'−':''}${Math.abs(temp)} °C`;
 ui.telemetry.wind.textContent=`风速 ${snow.wind.toFixed(1)} m/s`;
 ui.telemetry.visibility.textContent=`能见度 ${snow.visibility}`;
}
function selectTime(id,{write=true,immediate=motion.matches}={}){
 if(entering||id===selectedTime)return;
 selectedTime=id;
 if(write)writeHash();
 renderStyle();renderHud();
 live?.scene.setTime(id,immediate);sound.setScene({time:id});
 if(!immediate)showToast(TIME_META[id].toast);
}
function selectSnow(id,{write=true,immediate=motion.matches}={}){
 if(entering||id===selectedSnow)return;
 selectedSnow=id;
 if(write)writeHash();
 renderStyle();
 live?.scene.setSnow(id,immediate);sound.setScene({snow:id});
 if(!immediate)showToast(SNOW_META[id].toast);
}
function renderHud(){
 document.body.dataset.view=selected;
 if(!ui)return;
 const view=VIEWS[selected];
 for(const button of ui.viewButtons)button.setAttribute('aria-pressed',String(button.dataset.view===selected));
 moveIndicator();
 ui.caption.textContent=selected==='overview'?(selectedStyle==='snow'?TIME_META[selectedTime].caption:STYLE_META[selectedStyle].caption):view.caption;
 ui.card.hidden=!view.href||Boolean(revealAt);
 if(!view.href)return;
 // 标题逐字拆开，每个字带序号，由 CSS 依次升起
 ui.cardTitle.replaceChildren(...[...view.name].map((char,i)=>{const span=document.createElement('span');span.className='char';span.style.setProperty('--i',i);span.textContent=char;return span;}));
 ui.cardTitle.setAttribute('aria-label',view.name);
 ui.cardIndex.textContent=`${String(IDS.indexOf(selected)).padStart(2,'0')} / ${String(IDS.length-1).padStart(2,'0')}`;
 ui.cardEnglish.textContent=view.english;
 ui.cardDesc.textContent=view.description;
 ui.entry.href=view.href;
}
// 机位标签下的细线滑到当前机位下面
function moveIndicator(){
 const active=ui?.viewButtons.find(button=>button.dataset.view===selected);
 if(!active||!active.offsetWidth)return;
 ui.viewNav.style.setProperty('--indicator-x',active.offsetLeft+'px');
 ui.viewNav.style.setProperty('--indicator-w',active.offsetWidth+'px');
}
function setEnvPanel(open,{focus=false}={}){
 if(!ui||open===!ui.envPanel.hidden)return;
 ui.envPanel.hidden=!open;
 ui.envToggle.setAttribute('aria-expanded',String(open));
 // 用键盘打开时，焦点移进面板里当前选中的时刻
 if(open&&focus)ui.envPanel.querySelector('[aria-pressed=true]')?.focus();
}
function selectStyle(id,{write=true,immediate=motion.matches}={}){
 if(entering||id===selectedStyle)return;
 selectedStyle=id;
 if(write)writeHash();
 renderStyle();renderHud();
 live?.scene.setStyle(id,immediate);
 if(!immediate)showToast(STYLE_META[id].toast);
}
function select(id,updateHash=true){
 if(entering||id===selected)return;
 const focusWasInCard=ui?.card.contains(document.activeElement);
 selected=id;
 delete stage.dataset.hover;
 if(ui)ui.live.textContent=id==='overview'?'已回到全景。':`已切换到${VIEWS[id].name}。${VIEWS[id].description}`;
 sound.setScene({view:id});
 if(updateHash)writeHash();
 if(motion.matches){
  revealAt=0;
  renderHud();
  live?.camera.snap(id);
 }else{
  revealAt=live&&id!=='overview'?live.time+CARD_REVEAL_MS:0;
  renderHud();
  live?.camera.go(id);
 }
 if(focusWasInCard&&ui?.card.hidden)ui.viewButtons.find(button=>button.dataset.view===id)?.focus();
}
function enterWorld(){
 if(entering||!VIEWS[selected].href)return;
 const href=VIEWS[selected].href;
 if(!live||motion.matches){location.assign(href);return;}
 entering=true;
 setEnvPanel(false);
 if(ui){ui.introTitle.textContent=VIEWS[selected].name;ui.introEnglish.textContent=VIEWS[selected].english;}
 // 告诉子页面：从中枢进来的，带上地名，让它从同样的暗场和标题淡开
 try{sessionStorage.setItem('valley-transition',JSON.stringify({at:Date.now(),name:VIEWS[selected].name,english:VIEWS[selected].english}));}catch{}
 document.body.dataset.entering='';
 live.camera.enter(selected,()=>location.assign(href));
}
function mountHud(){
 const fragment=document.querySelector('#valley-hud').content.cloneNode(true);
 const card=fragment.querySelector('.landmark-card');
 const fullscreen=fragment.querySelector('.fullscreen');
 ui={
  card,
  entry:card.querySelector('.enter-world'),
  cardTitle:card.querySelector('h1'),
  cardIndex:card.querySelector('.landmark-index'),
  cardEnglish:card.querySelector('.landmark-english'),
  cardDesc:card.querySelector('.landmark-desc'),
  viewNav:fragment.querySelector('.view-controls'),
  envToggle:fragment.querySelector('.env-toggle'),
  envPanel:fragment.querySelector('.env-panel'),
  envTime:fragment.querySelector('.env-time'),
  envSnow:fragment.querySelector('.env-snow'),
  envStyle:fragment.querySelector('.env-style'),
  introTitle:fragment.querySelector('.world-intro-title'),
  introEnglish:fragment.querySelector('.world-intro-english'),
  viewButtons:[...fragment.querySelectorAll('.view-controls button')],
  styleButtons:[...fragment.querySelectorAll('.style-controls button')],
  timeButtons:[...fragment.querySelectorAll('.time-controls button')],
  snowButtons:[...fragment.querySelectorAll('.snow-controls button')],
  telemetry:Object.fromEntries([...fragment.querySelectorAll('[data-tele]')].map(node=>[node.dataset.tele,node])),
  markers:[...fragment.querySelectorAll('[data-marker]')],
  statusTime:fragment.querySelector('.status-time'),
  statusTitle:fragment.querySelector('.status-title'),
  caption:fragment.querySelector('#scene-caption'),
  statusMessage:fragment.querySelector('.status-message'),
  toast:fragment.querySelector('.valley-toast'),
  dock:fragment.querySelector('.valley-dock'),
  live:fragment.querySelector('.sr-live'),
  hudParts:['.valley-header','.valley-status','.view-controls','.valley-dock','.scene-markers','.landmark-card'].map(sel=>fragment.querySelector(sel)),
  immersiveToggle:fragment.querySelector('.immersive-toggle'),
  cinemaToggle:fragment.querySelector('.cinema-toggle'),
  cinemaCaption:fragment.querySelector('.cinema-caption'),
  cinemaIndex:fragment.querySelector('.cinema-index'),
  cinemaName:fragment.querySelector('.cinema-name'),
  cinemaMove:fragment.querySelector('.cinema-move'),
  exitLabel:fragment.querySelector('.immersive-exit-label'),
  fullscreen
 };
 ui.immersiveToggle.addEventListener('click',()=>setImmersive(true));
 // 左上角品牌回首页：同一套暗场，从品牌处铺开
 bindVeilLink(fragment.querySelector('.brand'),{...HOME_RETURN,before:()=>{sound.tick();setEnvPanel(false);}});
 const menuToggle=fragment.querySelector('.menu-toggle'),mobileMenu=fragment.querySelector('.mobile-menu');
 ui.setMenu=open=>{
  mobileMenu.hidden=!open;menuToggle.setAttribute('aria-expanded',String(open));
  menuToggle.setAttribute('aria-label',open?'关闭菜单':'打开菜单');document.body.toggleAttribute('data-menu',open);
  if(open){setEnvPanel(false);mobileMenu.querySelector('a').focus({preventScroll:true});}
 };
 menuToggle.addEventListener('click',()=>ui.setMenu(mobileMenu.hidden));
 ui.envToggle.addEventListener('click',e=>setEnvPanel(ui.envPanel.hidden,{focus:e.detail===0}));   // detail 为 0 表示键盘触发
 // 声音：默认关闭；上次开着的话，第一次点击或按键时自动恢复（浏览器要求先有用户操作）
 const soundToggle=fragment.querySelector('.sound-toggle');
 sound.setScene({time:selectedTime,snow:selectedSnow,view:selected});
 sound.onChange(on=>{document.dispatchEvent(new CustomEvent('site-music:duck',{detail:{source:'valley-wind',level:on?.6:1}}));soundToggle.setAttribute('aria-pressed',String(on));soundToggle.dataset.tip=on?'关闭声音':'声音';});
 soundToggle.addEventListener('click',()=>sound.toggle());
 if(sound.wantsOn()){
  const resume=e=>{if(!e.target.closest?.('.sound-toggle'))sound.setOn(true);removeEventListener('pointerdown',resume,true);removeEventListener('keydown',resume,true);};
  addEventListener('pointerdown',resume,true);addEventListener('keydown',resume,true);
 }
 for(const button of [...fragment.querySelectorAll('.view-controls button,.env-panel button')])button.addEventListener('click',()=>sound.tick());
 // 点面板外面任何地方收起
 document.addEventListener('pointerdown',e=>{if(ui&&!ui.envPanel.hidden&&!e.target.closest('.env-panel,.env-toggle'))setEnvPanel(false);});
 addEventListener('resize',moveIndicator);
 ui.cinemaToggle.addEventListener('click',()=>setCinema(true));
 ui.cinemaToggle.hidden=motion.matches;
 fragment.querySelector('.immersive-exit').addEventListener('click',()=>setImmersive(false));
 for(const button of ui.styleButtons)button.addEventListener('click',()=>selectStyle(button.dataset.style));
 for(const button of ui.timeButtons)button.addEventListener('click',()=>selectTime(button.dataset.time));
 for(const button of ui.snowButtons)button.addEventListener('click',()=>selectSnow(button.dataset.snow));
 for(const button of ui.viewButtons)button.addEventListener('click',()=>select(button.dataset.view));
 for(const marker of ui.markers)marker.addEventListener('click',()=>{sound.tick();select(marker.dataset.marker);});
 // 光点盖在画布上面，鼠标停在光点上时画布收不到 pointermove：在标记上补一份悬停状态
 for(const marker of ui.markers){
  marker.addEventListener('pointerover',()=>{if(selected==='overview'&&!document.body.hasAttribute('data-immersive'))stage.dataset.hover=marker.dataset.marker;});
  marker.addEventListener('pointerout',e=>{if(!marker.contains(e.relatedTarget)&&stage.dataset.hover===marker.dataset.marker)delete stage.dataset.hover;});
 }
 fragment.querySelector('.return-overview').addEventListener('click',()=>select('overview'));
 ui.entry.addEventListener('click',e=>{
  if(!live||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  e.preventDefault();enterWorld();
 });
 // 终章入口：右下角「环境」上方一颗小星，点击后流星飞出、星夜暗场铺开，进入终章页
 const finaleGate=createFinaleGate({href:'worlds/finale.html',className:'valley-finale'});
 finaleGate.addEventListener('click',e=>{if(entering){e.preventDefault();return;}sound.tick();setEnvPanel(false);});
 ui.dock.after(finaleGate);ui.hudParts.push(finaleGate);
 fullscreen.hidden=!document.fullscreenEnabled;
 fullscreen.addEventListener('click',async()=>{
  try{
   if(document.fullscreenElement)await document.exitFullscreen();else await theater.requestFullscreen();
  }catch{
   ui.statusMessage.textContent='当前浏览器无法切换全屏。';
  }
 });
 renderStyle();
 renderHud();
 theater.insertBefore(fragment,fade);
 requestAnimationFrame(()=>{moveIndicator();ui.viewNav.classList.add('is-ready');});
 document.fonts?.ready.then(moveIndicator);
 if(!motion.matches&&selected==='overview')showToast(selectedStyle==='snow'?TIME_META[selectedTime].toast:STYLE_META[selectedStyle].toast);
}
function attachPointer({scene,camera,signal}){
 let press;
 const uv=e=>{const rect=stage.getBoundingClientRect();return [(e.clientX-rect.left)/rect.width,1-(e.clientY-rect.top)/rect.height];};
 const pick=e=>{
  const rect=stage.getBoundingClientRect();
  return scene.pick((e.clientX-rect.left)/rect.width*2-1,1-(e.clientY-rect.top)/rect.height*2);
 };
 stage.addEventListener('pointerleave',()=>{delete stage.dataset.hover;},{signal});
 stage.addEventListener('pointerdown',e=>{
  if(entering||!e.isPrimary||e.button!==0)return;
  press={id:e.pointerId,x:e.clientX,y:e.clientY,lastX:e.clientX,lastY:e.clientY,moved:false};
  stage.setPointerCapture(e.pointerId);
 },{signal});
 stage.addEventListener('pointermove',e=>{
  if(entering)return;
  wake();
  if(!press){stage.dataset.hover=selected==='overview'&&!immersive?pick(e)||'':'';return;}
  if(press.id!==e.pointerId)return;
  if(Math.hypot(e.clientX-press.x,e.clientY-press.y)>5)press.moved=true;
  if(press.moved){if(cinema)setCinema(false);camera.drag(e.clientX-press.lastX,e.clientY-press.lastY);}
  press.lastX=e.clientX;press.lastY=e.clientY;
 },{signal});
 stage.addEventListener('pointerup',e=>{
  if(!press||press.id!==e.pointerId)return;
  const click=!press.moved;press=null;
  if(!click||entering)return;
  // 轻点呼一口气：点在空白处（或沉浸模式里点任何地方），镜头前呵出一团白雾，边缘结一圈霜
  const id=immersive?null:pick(e);
  if(id)select(id);else{scene.breathe(...uv(e));sound.breathe();}
 },{signal});
 stage.addEventListener('lostpointercapture',()=>{press=null;},{signal});
 stage.addEventListener('wheel',e=>{e.preventDefault();if(entering)return;if(cinema)setCinema(false);camera.zoom(e.deltaY);},{signal,passive:false});
}
// 从子页面「回到红树」回来：页面一开始就是暗场，场景准备好后再慢慢亮起
const returning=(()=>{try{const d=JSON.parse(sessionStorage.getItem('valley-return')||'null');sessionStorage.removeItem('valley-return');return Boolean(d&&Date.now()-d.at<8000);}catch{return false;}})();
let fadeHold=returning&&!motion.matches;
if(fadeHold){fade.style.transition='none';fade.style.opacity='1';}
async function boot(){
 renderStyle();
 let scene;
 loader.set(25);
 try{
  scene=createValley(stage,undefined,{time:selectedTime,snow:selectedSnow});
  loader.set(60);
 }catch(error){
  loader.fail();
  console.error('初雪红树谷 WebGL 启动失败',error);
  stage.innerHTML='<p class="valley-error">当前浏览器无法启动 WebGL 3D 场景。</p>';
  return;
 }
 if(selectedStyle!=='snow')scene.setStyle(selectedStyle,true);
 const camera=createCamera({camera:scene.camera,initial:selected,groundHeight:scene.groundHeight});
 const controller=new AbortController(),signal=controller.signal;
 let frame=0,last=performance.now(),width=0,height=0,time=0;
 function updateMarkers(){
  if(!ui||selected!=='overview')return;
  for(const marker of ui.markers){
   const p=scene.project(VIEWS[marker.dataset.marker].marker);
   marker.hidden=p.z>1||p.z<-1||Math.abs(p.x)>.96||Math.abs(p.y)>.92;
   marker.classList.toggle('is-hovered',stage.dataset.hover===marker.dataset.marker);
   marker.style.left=(p.x+1)*50+'%';marker.style.top=(1-p.y)*50+'%';
  }
 }
 function paintFrame(dt){
  const w=Math.max(1,stage.clientWidth),h=Math.max(1,stage.clientHeight);
  if(w!==width||h!==height){width=w;height=h;scene.resize(w,h);}
  const exitOpacity=camera.update(time,dt);
  fade.dataset.tint=cinema?camera.tint:'black';
  if(entering||cinema)fade.style.opacity=exitOpacity;else if(fade.style.opacity&&!fadeHold)fade.style.opacity='';
  scene.render(time/1000);
  if(revealAt&&time>=revealAt){revealAt=0;renderHud();}
  updateMarkers();
 }
 function watchQuality(elapsed){
  const q=live?.quality;
  if(!q?.auto||document.hidden||elapsed>250)return;
  if(q.warmup>0){q.warmup-=elapsed;return;}
  q.frames++;q.elapsed+=elapsed;
  if(q.elapsed<3000)return;
  const fps=q.frames*1000/q.elapsed;q.frames=0;q.elapsed=0;
  if(fps<42&&scene.quality<2){
   const level=scene.setQuality(scene.quality+1);
   localStorage.setItem('valley-quality',String(level));q.warmup=1500;
  }
 }
 function tick(now){
  const elapsed=Math.max(0,now-last);last=now;time+=elapsed;
  watchQuality(elapsed);
  paintFrame(Math.min(.1,elapsed/1000));
  frame=requestAnimationFrame(tick);
 }
 function syncVisibility(){
  cancelAnimationFrame(frame);
  if(document.hidden)return;
  last=performance.now();
  frame=requestAnimationFrame(tick);
 }
 width=Math.max(1,stage.clientWidth);height=Math.max(1,stage.clientHeight);
 scene.resize(width,height);
 camera.update(0,0);
 let creepAt=60;const creep=setInterval(()=>loader.set(creepAt=Math.min(92,creepAt+3)),180);   // 编译着色器时进度缓慢前进
 await scene.compile();
 clearInterval(creep);
 live={
  scene,camera,signal,
  get time(){return time;},
  sync(){fade.style.opacity='';paintFrame(0);syncVisibility();},
  stop(){clearTimeout(toastTimer);controller.abort();cancelAnimationFrame(frame);scene.dispose();}
 };
 // 自动画质：先按设备给一个起始档位，再看实际帧率，连续偏低就降一档（只降不升，避免来回跳）
 const forced={high:0,medium:1,low:2}[new URLSearchParams(location.search).get('quality')];
 const saved=Number(localStorage.getItem('valley-quality'));
 const coarse=matchMedia('(pointer:coarse)').matches&&Math.min(innerWidth,innerHeight)<700;
 scene.setQuality(forced??Math.max(Number.isFinite(saved)?saved:0,coarse?1:0));
 live.quality={frames:0,elapsed:0,warmup:2500,auto:forced===undefined};
 document.addEventListener('visibilitychange',syncVisibility,{signal});
 attachPointer(live);
 mountHud();
 paintFrame(0);
 document.body.dataset.mode='live';
 syncVisibility();
 loader.done();
 if(returning&&!motion.matches){
  requestAnimationFrame(()=>{fadeHold=false;fade.style.transition='opacity 1400ms cubic-bezier(.4,0,.2,1)';fade.style.opacity='';
   setTimeout(()=>{fade.style.transition='';},1500);});
 }
}
document.addEventListener('keydown',e=>{
 if(!ui||e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||entering||e.target.closest('input,textarea,[contenteditable=true]'))return;
 if(e.key.toLowerCase()==='m'&&!e.repeat){e.preventDefault();selectStyle(selectedStyle==='snow'?'violet':'snow');return;}
 if(e.key.toLowerCase()==='t'&&!e.repeat){e.preventDefault();selectTime(TIME_IDS[(TIME_IDS.indexOf(selectedTime)+1)%TIME_IDS.length]);return;}
 if(e.key.toLowerCase()==='n'&&!e.repeat){e.preventDefault();selectSnow(SNOW_IDS[(SNOW_IDS.indexOf(selectedSnow)+1)%SNOW_IDS.length]);return;}
 if(e.key.toLowerCase()==='c'&&!e.repeat){e.preventDefault();setCinema(!cinema);return;}
 if(e.key.toLowerCase()==='i'&&!e.repeat){e.preventDefault();setImmersive(!immersive);return;}
 if(e.key==='Escape'&&document.body.hasAttribute('data-menu')){ui.setMenu(false);return;}
 if(e.key==='Escape'&&!ui.envPanel.hidden){setEnvPanel(false);ui.envToggle.focus();return;}
 if(e.key==='Escape'){if(immersive)setImmersive(false);else if(!document.fullscreenElement)select('overview');return;}
 if(immersive)return;
 if(e.key==='Enter'&&!ui.card.hidden&&!e.target.closest('button,a')&&selected!=='overview'){enterWorld();return;}
 const i=IDS.indexOf(selected);
 const keys={'1':0,'2':1,'3':2,'4':3,ArrowLeft:(i+3)%4,ArrowUp:(i+3)%4,ArrowRight:(i+1)%4,ArrowDown:(i+1)%4};
 if(Object.hasOwn(keys,e.key)){e.preventDefault();select(IDS[keys[e.key]]);}
});
document.addEventListener('pointermove',wake,{passive:true});
document.addEventListener('fullscreenchange',()=>{
 if(!ui)return;
 const active=Boolean(document.fullscreenElement);
 ui.fullscreen.setAttribute('aria-pressed',String(active));
 ui.fullscreen.textContent=active?'退出全屏':'全屏';
});
window.addEventListener('hashchange',()=>{
 selectStyle(readStyle(),{write:false});select(readHash(),false);
 selectTime(readParam('t',TIME_IDS,'night'),{write:false});selectSnow(readParam('s',SNOW_IDS,'light'),{write:false});
});
window.addEventListener('pageshow',e=>{
 if(!e.persisted||!live)return;
 entering=false;delete document.body.dataset.entering;
 selected=readHash();selectedStyle=readStyle();
 selectedTime=readParam('t',TIME_IDS,'night');selectedSnow=readParam('s',SNOW_IDS,'light');
 revealAt=0;renderStyle();renderHud();
 live.scene.setStyle(selectedStyle,true);
 live.scene.setTime(selectedTime,true);live.scene.setSnow(selectedSnow,true);
 live.camera.snap(selected);
 live.sync();
});
boot();
