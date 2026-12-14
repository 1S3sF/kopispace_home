// 首页三幕主控：
// 01 暗红厅堂 ↔ 02 初雪山谷（胶囊圆点 + 滚轮 + 方向键）
// 02 初雪山谷 ↔ 03 全景中枢（连续滚轮驱动真实首页大→小 3D 透视落入右上槽位，反向滚轮平滑展开回全屏）
import {bindGate,runArrival,VALLEY_ENTRY,HOME_RETURN} from './worlds/finale-gate.js';
import {siteMusic} from './site-music.js';
import {bindHomeSound,playSceneShift} from './home-music-fx.js';
import {createBassPulse} from './music-pulse.js';

const BASE_SCENES=['float','valley'];
const DEFAULT_SCENE='float';
const SCENE_META={
 float:{theme:'#080a09',title:'AI TRAINER · 世界入口',gateLabel:'进入世界',gateSmall:'ENTER · EXPLORE',gateStrong:'进入世界'},
 valley:{theme:'#080e18',title:'序章 · 初雪红树谷 · AI TRAINER',gateLabel:'进入山谷：初雪红树谷',gateSmall:'ENTER · 初雪红树谷',gateStrong:'进入山谷'},
 hub:{theme:'#050b18',title:'全景中枢 · AI TRAINER'}
};
const WHEEL_THRESHOLD=48;
const WHEEL_COOLDOWN_MS=950;
const WHEEL_BURST_TAIL_MS=260;
const WHEEL_RESET_MS=220;
// 桌面端滚过这么多像素，初雪山谷正好完整落位到全景中枢（普通鼠标约 8 格）
const HUB_SCRUB_DISTANCE_PX=800;
const WHEEL_LINE_PX=16;
// 与 home-hub.css、hub-sandbox-layout.js 的窄屏断点一致：窄屏中枢是纵向卡片流，不做跟手落位
const COMPACT_MAX_WIDTH=900;
// 桌面端进度到这里视为落位：切回 DOM 首页并交给 CSS 的 is-docked 过渡收尾
const HUB_DOCK_PROGRESS=0.88;
// 与 home-hub.css「桌面端跟手渐显」里 .hub-sandbox-wrap 的 --reveal-from 一致
const SANDBOX_REVEAL_PROGRESS=0.5;
const HUB_MUSIC_PROGRESS=0.5;   // 滑过一半就换成中枢的「沙盘」曲（交叉淡化），退回去再换回首页的「序章」
const SNOW_PULSE_GROW=.9;     // 低音冲击时雪花最多放大 / 变亮的比例
const SNOW_PULSE_SPEED=.7;    // 低音冲击时下落最多加快的比例
// 停在初雪山谷这么久后才在空闲时预载中枢，避免刚切过来就和山谷入场动画抢资源
const HUB_PRELOAD_DELAY_MS=1200;

const motion=matchMedia('(prefers-reduced-motion: reduce)');
const dockWrap=document.getElementById('home-stage-dock');
const home=document.querySelector('.home');
const hubRoot=document.getElementById('home-hub');
const themeMeta=document.querySelector('meta[name="theme-color"]');

runArrival(HOME_RETURN);

const gate=document.querySelector('[data-enter]');
if(gate)bindGate(gate,VALLEY_ENTRY);
gate?.addEventListener('gate:launch',()=>home?.classList.add('is-leaving'));
addEventListener('pageshow',e=>{if(e.persisted)home?.classList.remove('is-leaving');});

function readHashScene(){
 const scene=new URLSearchParams(location.hash.slice(1)).get('scene');
 return scene==='valley'||scene==='hub'?scene:DEFAULT_SCENE;
}

// 离场转场中或手机菜单打开：任何切幕都不响应
function isSceneLocked(){
 return Boolean(home?.classList.contains('is-leaving')||document.body.hasAttribute('data-menu'));
}
// 另外名片展开时，触摸和方向键留给名片；滚轮不受名片影响（切幕后名片自己收起，见 home-badge.js）
function isSceneBlocked(){
 const badge=document.querySelector('.home-badge');
 return isSceneLocked()||Boolean(badge&&!badge.hidden);
}

function createSceneController(root,onChange){
 const buttons=[...root.querySelectorAll('[data-scene-btn]')];
 const copies=[...root.querySelectorAll('[data-copy]')];
 const brands=[...root.querySelectorAll('.brand-scene')];
 let current=DEFAULT_SCENE;

 function syncDots(activeKey){
  for(const btn of buttons)btn.setAttribute('aria-pressed',String(btn.dataset.sceneBtn===activeKey));
 }

 function apply(next,{syncHash=true}={}){
  if(!BASE_SCENES.includes(next))return false;
  const changed=next!==current||root.dataset.scene!==next;
  current=next;
  root.dataset.scene=next;
  if(document.documentElement.dataset.homeScene!=='hub')delete document.documentElement.dataset.homeScene;
  if(document.documentElement.dataset.hubActive!=='1')syncDots(next);
  for(const copy of copies)copy.setAttribute('aria-hidden',String(copy.dataset.copy!==next));
  for(const brand of brands)brand.setAttribute('aria-hidden',String(!brand.classList.contains(`brand-${next}`)));
  const meta=SCENE_META[next];
  if(document.documentElement.dataset.hubActive!=='1'){
   document.title=meta.title;
   if(themeMeta)themeMeta.content=meta.theme;
  }
  if(gate){
   gate.setAttribute('aria-label',meta.gateLabel);
   const small=gate.querySelector('.fg-text small'),strong=gate.querySelector('.fg-text strong');
   if(small)small.textContent=meta.gateSmall;
   if(strong)strong.textContent=meta.gateStrong;
  }
  if(syncHash&&document.documentElement.dataset.hubActive!=='1'){
   const url=next===DEFAULT_SCENE?`${location.pathname}${location.search}`:`#scene=${next}`;
   if(location.hash!==(next===DEFAULT_SCENE?'':`#scene=${next}`))history.replaceState(null,'',url);
  }
  onChange(next);
  return changed;
 }

 return {getCurrent:()=>current,apply,syncDots};
}

// ===== 三幕滚轮与 3D 落位调度：01 暗红厅堂 ↔ 02 初雪山谷 ↔ 03 全景中枢（大→小 3D 透视落入右上槽位） =====
function createHubMorphController(scenes){
 let hubP=0,hubTarget=0,morphFrame=0,morphLast=0,hubApi=null,hubLoading=null,reelCard=null,createReelCard=null;
 let wheelAccum=0,wheelReset=0,wheelLockUntil=0;

 // 切幕后在首帧真正绘制完成再起算冷却，避免慢帧/首刷把冷却耗光导致连跳两幕
 function lockWheel(ms=WHEEL_COOLDOWN_MS){
  const now=performance.now();
  wheelLockUntil=Math.max(wheelLockUntil,now+ms);
  requestAnimationFrame(()=>{
   wheelLockUntil=Math.max(wheelLockUntil,performance.now()+ms);
  });
 }

 async function ensureHub(){
  if(hubApi)return hubApi;
  if(!hubLoading&&hubRoot){
   // 挂载前必须确保容器非 hidden，避免 Three.js / WebGL2 读到 0×0 尺寸而锁死在默认 300×150
   hubRoot.hidden=false;
   hubLoading=Promise.all([import('./home-hub.js'),import('./home-reel-card.js')]).then(([mod,cardMod])=>{
    hubRoot.hidden=false;
    createReelCard=()=>cardMod.createReelCard({
     host:dockWrap,
     image:home.querySelector('.home-bg img'),
     snow:home.querySelector('.home-snow')
    });
    reelCard=createReelCard();
    hubApi=mod.mountHomeHub({
     root:hubRoot,
     assets:hubRoot.dataset.assets||'',
     onSceneSelect:next=>scenes.apply(next,{syncHash:false}),
     onExpandHome:()=>animateTo(0)
    });
    hubApi.syncHomeScene(scenes.getCurrent());
    hubApi.applyLayout();
    if(hubP>0.002||hubTarget>0.002)renderMorph(hubP);
    else renderMorph(0);
    return hubApi;
   }).catch(err=>{
    hubLoading=null;
    delete document.documentElement.dataset.homeScene;
    console.error('全景中枢加载失败',err);
    return null;
   });
  }
  return hubLoading;
 }

 function syncHashForHub(active){
  if(active){
   document.title=SCENE_META.hub.title;
   if(themeMeta)themeMeta.content=SCENE_META.hub.theme;
   if(location.hash!=='#scene=hub')history.replaceState(null,'','#scene=hub');
   scenes.syncDots('hub');
  }else{
   const cur=scenes.getCurrent();
   const meta=SCENE_META[cur];
   document.title=meta.title;
   if(themeMeta)themeMeta.content=meta.theme;
   const url=cur===DEFAULT_SCENE?`${location.pathname}${location.search}`:`#scene=${cur}`;
   if(location.hash!==(cur===DEFAULT_SCENE?'':`#scene=${cur}`))history.replaceState(null,'',url);
   scenes.syncDots(cur);
  }
 }

 // 桌面端跟手落位：真实首页按进度做 3D 透视缩小；山谷幕期间画面交给卷纸卡片（home-reel-card.js），
 // DOM 首页只剩逐渐淡出的文字叠在卡片上。落位（p≥0.88）后切回 DOM 首页，交由 CSS 的 is-docked 收尾。
 function renderDesktopDock(p,layout){
  const ease=0.5-0.5*Math.cos(p*Math.PI);
  const arc=Math.sin(ease*Math.PI);
  const slot=layout?.slots.home;
  const box=slot?.box||{x:innerWidth*0.66,y:innerHeight*0.094,w:innerWidth*0.312,h:innerHeight*0.432};
  const pose=slot?.pose||{ry:-15,rx:-4,tz:8};
  const targetSx=box.w/Math.max(1,innerWidth);
  const targetSy=box.h/Math.max(1,innerHeight);
  const targetTx=(box.x+box.w*0.5)-innerWidth*0.5;
  const targetTy=(box.y+box.h*0.5)-innerHeight*0.5;
  const isDocked=p>=HUB_DOCK_PROGRESS;
  home.style.setProperty('--hm-tx',`${targetTx.toFixed(1)}px`);
  home.style.setProperty('--hm-ty',`${targetTy.toFixed(1)}px`);
  home.style.setProperty('--hm-sx',targetSx.toFixed(4));
  home.style.setProperty('--hm-sy',targetSy.toFixed(4));
  home.style.setProperty('--hm-ry',`${pose.ry}deg`);
  home.style.setProperty('--hm-rx',`${pose.rx}deg`);
  home.style.setProperty('--hm-tz',`${pose.tz}px`);
  dockWrap.classList.toggle('is-docked',isDocked);
  const useCard=Boolean(reelCard)&&!isDocked&&!motion.matches&&scenes.getCurrent()==='valley';
  if(useCard)document.documentElement.dataset.hubCard='1';
  else delete document.documentElement.dataset.hubCard;
  if(isDocked){
   home.style.transform='';
   reelCard?.setActive(false);
   // 完全落位后卷纸卡片用不到了：交还它的 WebGL 上下文，给核显减负；往回滚时再重建
   if(p>=1&&reelCard){reelCard.dispose();reelCard=null;}
   return;
  }
  const sx=1+(targetSx-1)*ease;
  const sy=1+(targetSy-1)*ease;
  const tx=targetTx*ease,ty=targetTy*ease;
  const rotY=pose.ry*ease+arc*-6;
  const rotX=pose.rx*ease+arc*3.5;
  const tz=pose.tz*ease;
  home.style.transform=`translate3d(${tx.toFixed(1)}px,${ty.toFixed(1)}px,0) perspective(1100px) rotateY(${rotY.toFixed(2)}deg) rotateX(${rotX.toFixed(2)}deg) translateZ(${tz.toFixed(1)}px) scale(${sx.toFixed(4)},${sy.toFixed(4)})`;
  if(!useCard){reelCard?.setActive(false);return;}
  // 卷曲包络：出发与落位两端为 0（与 DOM 首页交接时是平的），中段卷得最厉害
  const curlEnvelope=Math.sin(Math.PI*Math.min(1,p/HUB_DOCK_PROGRESS));
  reelCard.update({
   progress:p,ease,arc:curlEnvelope,
   width:innerWidth*sx,height:innerHeight*sy,
   centerX:innerWidth*0.5+tx,centerY:innerHeight*0.5+ty,
   rotateY:rotY,rotateX:rotX
  });
  reelCard.setActive(true);
 }

 function renderMorph(p){
  if(!home||!dockWrap||!hubRoot)return;
  siteMusic.setTheme(p>=HUB_MUSIC_PROGRESS?'hub':null);
  if(p<=0.002){
   const wasActive=document.documentElement.dataset.hubActive==='1';
   dockWrap.classList.remove('is-morphing','is-docked');
   home.style.transform='';
   hubRoot.classList.remove('is-entering','is-visible','is-home-docked','is-home-hovered');
   hubRoot.hidden=true;
   delete document.documentElement.dataset.hubActive;
   delete document.documentElement.dataset.hubMorphing;
   delete document.documentElement.dataset.hubCard;
   reelCard?.setActive(false);
   document.documentElement.style.removeProperty('--hub-p');
   delete document.documentElement.dataset.hubHomeHover;
   delete document.documentElement.dataset.homeScene;
   hubApi?.setPaused(true);
   snowCtrl?.sync();
   syncHashForHub(false);
   if(wasActive)lockWheel();
   return;
  }

  const wasHidden=hubRoot.hidden;
  const wasActive=document.documentElement.dataset.hubActive==='1';
  hubRoot.hidden=false;
  document.documentElement.dataset.hubActive='1';
  document.documentElement.style.setProperty('--hub-p',p.toFixed(4));
  // 切换过程中山谷飘雪与中枢 3D 一直在动，画面不冻结；hubMorphing 只用来暂停此时看不见的暗红厅堂 WebGL
  if(p<0.94)document.documentElement.dataset.hubMorphing='1';
  else delete document.documentElement.dataset.hubMorphing;
  const compact=innerWidth<=COMPACT_MAX_WIDTH;
  // 桌面端沙盒在 SANDBOX_REVEAL_PROGRESS 前完全透明，先暂扣不渲染（须在恢复中枢之前设置）
  hubApi?.setSandboxHeld(!compact&&p<SANDBOX_REVEAL_PROGRESS);
  // 恢复运行会重新测量画布尺寸，只在中枢刚出现时调用一次
  if(!wasActive)hubApi?.setPaused(false);
  dockWrap.classList.add('is-morphing');

  let layout=hubApi?.getLayout();
  if(hubApi&&(wasHidden||!layout||layout.width!==innerWidth||layout.height!==innerHeight)){
   layout=hubApi.applyLayout();
  }

  if(compact){
   dockWrap.classList.toggle('is-docked',p>=0.85);
   home.style.transform='';
   reelCard?.setActive(false);
   delete document.documentElement.dataset.hubCard;
  }else{
   // 刚从完全落位往回滚（卡片在 HUB_DOCK_PROGRESS 以下才用到），提前重建落位时释放掉的卷纸卡片
   if(p<1&&!reelCard&&createReelCard)reelCard=createReelCard();
   renderDesktopDock(p,layout);
  }

  const docked=p>=HUB_DOCK_PROGRESS;
  hubRoot.classList.toggle('is-entering',p>=0.08);
  hubRoot.classList.toggle('is-visible',p>=0.35);
  hubRoot.classList.toggle('is-home-docked',docked);
  if(docked){
   delete document.documentElement.dataset.homeScene;
   syncHashForHub(true);
   hubApi?.triggerShowcaseMeteor();
   hubApi?.probeQuality();
  }
 }

 function stepMorph(now){
  morphFrame=0;
  const dt=Math.min(0.18,Math.max(0.012,(now-(morphLast||now))/1000));
  morphLast=now;
  const diff=hubTarget-hubP;
  if(Math.abs(diff)<0.015){
   hubP=hubTarget;
   morphLast=0;
   renderMorph(hubP);
   return;
  }
  const alpha=motion.matches?1:1-Math.exp(-9.2*dt);
  hubP+=diff*alpha;
  renderMorph(hubP);
  morphFrame=requestAnimationFrame(stepMorph);
 }

 function startMorphLoop(){
  if(morphFrame)return;
  morphLast=0;
  morphFrame=requestAnimationFrame(stepMorph);
 }

 function animateTo(target){
  hubTarget=Math.max(0,Math.min(1,target));
  if(hubTarget>0){
   hubRoot.hidden=false;
   ensureHub().then(api=>{
    if(!api){hubP=0;hubTarget=0;renderMorph(0);return;}
    if(motion.matches){hubP=hubTarget;renderMorph(hubP);}
    else startMorphLoop();
   });
  }else if(motion.matches){
   hubP=0;renderMorph(0);
  }else{
   startMorphLoop();
  }
 }

 function readWheelPixels(e){
  if(e.deltaMode===WheelEvent.DOM_DELTA_LINE)return e.deltaY*WHEEL_LINE_PX;
  if(e.deltaMode===WheelEvent.DOM_DELTA_PAGE)return e.deltaY*innerHeight;
  return e.deltaY;
 }

 // 桌面端 02 ↔ 03：滚轮位移直接换算成落位进度，停手即停在当前进度
 function scrubHubBy(pixels){
  const next=Math.max(0,Math.min(1,hubTarget+pixels/HUB_SCRUB_DISTANCE_PX));
  if(next===hubTarget)return;
  animateTo(next);
  // 刚好滚回山谷：吸收这阵滚轮的惯性尾波，避免接着连跳到暗红厅堂
  if(next===0)lockWheel(WHEEL_BURST_TAIL_MS);
 }

 // 滚轮节奏：01 ↔ 02 逐幕切换（首帧后冷却 + 连续滚轮尾波吸收）；桌面端 02 ↔ 03 跟手推进
 addEventListener('wheel',e=>{
  if(isSceneLocked()||Math.abs(e.deltaY)<Math.abs(e.deltaX))return;
  const inHub=hubTarget>0.5||hubP>0.02;
  const compact=innerWidth<=COMPACT_MAX_WIDTH;
  if(inHub&&compact&&hubRoot&&hubRoot.scrollTop>4)return;
  const now=performance.now();
  if(now<wheelLockUntil){
   if(inHub)e.preventDefault();
   wheelAccum=0;
   // 同一阵连续滚轮/触控板惯性尾波期间短暂延后解锁，停手 260ms 后即可响应下一次切幕
   wheelLockUntil=Math.max(wheelLockUntil,now+WHEEL_BURST_TAIL_MS);
   return;
  }
  if(!compact&&(hubTarget>0||(scenes.getCurrent()==='valley'&&e.deltaY>0))){
   e.preventDefault();
   scrubHubBy(readWheelPixels(e));
   return;
  }
  wheelAccum+=e.deltaY;
  clearTimeout(wheelReset);
  wheelReset=setTimeout(()=>{wheelAccum=0;},WHEEL_RESET_MS);
  if(Math.abs(wheelAccum)<WHEEL_THRESHOLD){
   if(inHub&&e.deltaY<0)e.preventDefault();
   return;
  }
  const dir=wheelAccum>0?1:-1;
  wheelAccum=0;
  if(inHub){
   if(dir<0){
    e.preventDefault();
    lockWheel();
    animateTo(0);
   }
   return;
  }
  if(scenes.getCurrent()==='float'&&dir>0){
   scenes.apply('valley');
   lockWheel();
  }else if(scenes.getCurrent()==='valley'&&dir<0){
   scenes.apply('float');
   lockWheel();
  }else if(scenes.getCurrent()==='valley'&&dir>0){
   e.preventDefault();
   lockWheel();
   animateTo(1);
  }
 },{passive:false});

 // 手机端触摸上下滑动支持
 let touchY=0;
 addEventListener('touchstart',e=>{if(e.touches.length===1)touchY=e.touches[0].clientY;},{passive:true});
 addEventListener('touchend',e=>{
  if(isSceneBlocked()||!e.changedTouches.length)return;
  const dy=touchY-e.changedTouches[0].clientY;
  if(Math.abs(dy)<48)return;
  if(hubTarget>0.5){
   if(dy<0&&(!hubRoot||hubRoot.scrollTop<=2))animateTo(0);
  }else if(scenes.getCurrent()==='float'&&dy>0){
   scenes.apply('valley');
  }else if(scenes.getCurrent()==='valley'&&dy<0){
   scenes.apply('float');
  }else if(scenes.getCurrent()==='valley'&&dy>0){
   animateTo(1);
  }
 },{passive:true});

 // 右下 3 状态胶囊圆点点击
 home?.querySelectorAll('[data-scene-btn]').forEach(btn=>{
  btn.addEventListener('click',()=>{
   const target=btn.dataset.sceneBtn;
   if(target==='hub'){animateTo(1);}
   else{animateTo(0);scenes.apply(target);}
  });
 });

 // 键盘方向键切换三幕
 document.addEventListener('keydown',e=>{
  if(isSceneBlocked()||e.altKey||e.ctrlKey||e.metaKey)return;
  if(e.target?.closest?.('input,textarea,select'))return;
  if(e.key==='ArrowDown'||e.key==='ArrowRight'){
   if(hubTarget>0.5)return;
   if(scenes.getCurrent()==='float')scenes.apply('valley');
   else animateTo(1);
  }else if(e.key==='ArrowUp'||e.key==='ArrowLeft'||e.key==='Escape'){
   if(hubTarget>0.5)animateTo(0);
   else if(e.key!=='Escape'&&scenes.getCurrent()==='valley')scenes.apply('float');
  }
 });

 // 落位右上角时悬停真实首页，同步三层 #M01 立体浮起、外圈全息框与展开按钮
 home?.addEventListener('pointerenter',()=>{
  if(hubP>=0.85){
   hubRoot?.classList.add('is-home-hovered');
   document.documentElement.dataset.hubHomeHover='1';
  }
 });
 home?.addEventListener('pointerleave',()=>{
  hubRoot?.classList.remove('is-home-hovered');
  delete document.documentElement.dataset.hubHomeHover;
 });
 addEventListener('resize',()=>{if(hubP>0.01){hubApi?.applyLayout();renderMorph(hubP);}});

 // hashchange / 初始 URL 直达或刷新 #scene=hub / #scene=valley
 function syncFromHash(){
  const target=readHashScene();
  if(target==='hub'){
   // 底层场景对齐初雪山谷并先取消 hidden，确保刷新直达中枢时所有 3D 画布按真实尺寸初始化，且向上滚按 3→2→1 展开
   scenes.apply('valley',{syncHash:false});
   hubRoot.hidden=false;
   hubP=1;hubTarget=1;
   ensureHub().then(api=>{
    if(api)renderMorph(1);
    else{hubP=0;hubTarget=0;renderMorph(0);}
   });
  }else{
   delete document.documentElement.dataset.homeScene;
   animateTo(0);
   scenes.apply(target,{syncHash:false});
  }
 }
 // 桌面端停在初雪山谷时，空闲时预先挂载中枢（挂载后立即暂停隐藏），首次往下滚不再卡住等加载与着色器编译
 let preloadTimer=0;
 function scheduleHubPreload(){
  clearTimeout(preloadTimer);
  if(hubApi||hubLoading||innerWidth<=COMPACT_MAX_WIDTH)return;
  preloadTimer=setTimeout(()=>{
   const idle=window.requestIdleCallback||(callback=>setTimeout(callback,0));
   idle(()=>{
    if(scenes.getCurrent()==='valley'&&hubTarget===0&&!isSceneBlocked())ensureHub();
   });
  },HUB_PRELOAD_DELAY_MS);
 }

 addEventListener('hashchange',syncFromHash);
 syncFromHash();
 if(scenes.getCurrent()==='valley')scheduleHubPreload();

 return {
  syncScene:name=>{
   hubApi?.syncHomeScene(name);
   if(name==='valley')scheduleHubPreload();
  },
  isDocked:()=>hubP>0.5
 };
}

// 背景视差：双幕共用 --px/--py（仅全屏且精细指针时生效）
if(home&&matchMedia('(pointer: fine)').matches){
 home.addEventListener('pointermove',e=>{
  if(motion.matches||document.documentElement.dataset.hubActive==='1')return;
  home.style.setProperty('--px',(e.clientX/innerWidth*2-1).toFixed(3));
  home.style.setProperty('--py',(e.clientY/innerHeight*2-1).toFixed(3));
 },{passive:true});
 home.addEventListener('pointerleave',()=>{home.style.setProperty('--px','0');home.style.setProperty('--py','0');});
}

// 手机菜单：右上两道横线，全屏深色玻璃
const toggle=document.querySelector('.menu-toggle'),menu=document.querySelector('.mobile-menu');
function setMenu(open){
 if(!toggle||!menu)return;
 menu.hidden=!open;
 toggle.setAttribute('aria-expanded',String(open));
 toggle.setAttribute('aria-label',open?'关闭菜单':'打开菜单');
 document.body.toggleAttribute('data-menu',open);
 if(open)menu.querySelector('a')?.focus({preventScroll:true});
}
toggle?.addEventListener('click',()=>setMenu(menu.hidden));
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&document.body.hasAttribute('data-menu')){setMenu(false);toggle.focus();}});
menu?.querySelector('[data-badge]')?.addEventListener('click',e=>{
 if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
 e.preventDefault();setMenu(false);
 document.querySelector('.badge-trigger')?.click();
});
document.addEventListener('keyup',e=>{if(e.key==='Escape'&&toggle&&getComputedStyle(toggle).display!=='none'&&document.activeElement===document.body)toggle.focus();});
matchMedia('(max-width: 640px)').addEventListener('change',e=>{if(!e.matches)setMenu(false);});

// 轻雪画布：仅在「初雪山谷」激活时渲染，暗红厅堂幕自动暂停以节省 GPU/CPU
// pulse：每帧给出 0～1 的低音能量（山谷随音乐律动），雪花随之变亮、变大、下落加快
function createSnow(canvas,isActive,pulse){
 const ctx=canvas.getContext('2d');
 let w=0,h=0,dpr=1,flakes=[],frame=0,last=0;
 function spawn(anywhere){
  const depth=Math.random();
  return {x:Math.random()*w,y:anywhere?Math.random()*h:-6,r:.5+depth*1.6,a:.18+depth*.5,v:10+depth*34,sway:6+Math.random()*14,phase:Math.random()*6.28,freq:.3+Math.random()*.6};
 }
 function resize(){
  dpr=Math.min(1.5,devicePixelRatio||1);
  w=canvas.clientWidth||innerWidth;h=canvas.clientHeight||innerHeight;
  canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
  ctx.setTransform(dpr,0,0,dpr,0,0);
  flakes=Array.from({length:Math.round(Math.min(160,w*h/9000))},()=>spawn(true));
 }
 function draw(now){
  const dt=Math.min(.05,(now-(last||now))/1000);last=now;
  ctx.clearRect(0,0,w,h);
  const t=now/1000,beat=pulse.sample(),grow=1+beat*SNOW_PULSE_GROW;
  for(const f of flakes){
   f.y+=f.v*dt*(1+beat*SNOW_PULSE_SPEED);
   if(f.y>h+6)Object.assign(f,spawn(false));
   const x=f.x+Math.sin(t*f.freq+f.phase)*f.sway;
   ctx.globalAlpha=Math.min(1,f.a*grow);
   ctx.beginPath();ctx.arc(x,f.y,f.r*grow,0,6.283);ctx.fillStyle='#eef4fb';ctx.fill();
  }
  frame=requestAnimationFrame(draw);
 }
 function sync(){
  cancelAnimationFrame(frame);last=0;
  if(motion.matches){ctx.clearRect(0,0,w,h);canvas.hidden=true;return;}
  canvas.hidden=false;
  if(!document.hidden&&isActive())frame=requestAnimationFrame(draw);
 }
 addEventListener('resize',resize);
 document.addEventListener('visibilitychange',sync);
 motion.addEventListener('change',sync);
 resize();
 return {sync};
}

let snowCtrl=null,hubCtrl=null,lastBaseScene=null;
const scenes=home?createSceneController(home,next=>{
 // 暗红厅堂 ↔ 初雪山谷：音乐闷住再打开 + 分方向的冷风转场音（首次落位不算）
 if(lastBaseScene&&lastBaseScene!==next)playSceneShift(next);
 lastBaseScene=next;
 snowCtrl?.sync();
 hubCtrl?.syncScene(next);
}):null;
if(home&&scenes)hubCtrl=createHubMorphController(scenes);
const snowCanvas=document.querySelector('.home-snow');
if(snowCanvas){
 snowCtrl=createSnow(snowCanvas,()=>!scenes||scenes.getCurrent()==='valley',createBassPulse(snowCanvas.closest('.scene-valley')));
 snowCtrl.sync();
}
bindHomeSound();
