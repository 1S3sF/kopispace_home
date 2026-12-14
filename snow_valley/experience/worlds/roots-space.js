import {escapeHtml as esc} from './archive-utils.js';
import {rootGroups,createRootPanels,readRootRoute} from './roots-data.js';
import {createRootRenderer} from './roots-renderer.js';
import {advanceManualTravel,advanceNavigationProgress,advanceSnap,createSnap,applyManualCameraOffset,followManualCamera,getRootScroll,getScrollProgress} from './roots-scroll.js';
import {createRootInput} from './roots-input.js';
import {ROOT_MARK} from './roots-mark.js';
import {createHeadline} from './roots-headline.js';
const PULL_DURATION=650;
// 停手后多久开始吸附到最近展板（毫秒），以及视为“已对齐”的进度误差。
const SNAP_IDLE=300,SNAP_EPSILON=.004;

async function loadRootSpace(){
 const status=document.querySelector('.scene-status');
 try{
  const response=await fetch('../../content.json');
  if(!response.ok)throw Error(`Project content HTTP ${response.status}`);
  const content=await response.json();
  const panels=createRootPanels(content.projects);
  let renderer=null;
  try{renderer=await createRootRenderer(document.querySelector('.root-canvas'),panels);}
  catch(error){console.error('根系三维渲染不可用',error);document.body.classList.add('scene-fallback');}
  createRootSpace({panels,renderer});
  if(renderer)status.hidden=true;
  else status.textContent='三维场景暂不可用，仍可滚动、选择展板或使用项目目录。';
 }catch(error){
  console.error('项目空间加载失败',error);
  status.innerHTML='项目空间暂未加载，<a href="../../dist/projects.html" target="_top">直接查看项目目录 ↗</a>';
  if(!location.pathname.includes('/hub_preview/'))status.querySelector('a').href='../../projects.html';
 }
}
function renderProjectReader(panel){
 document.querySelector('.project-status').textContent=panel.status;
 document.querySelector('.project-kicker').textContent=panel.group.title;
 document.querySelector('#project-title').textContent=panel.title;
 document.querySelector('.project-summary').textContent=panel.summary;
 document.querySelector('.project-sections').innerHTML=panel.sections.map(([title,text])=>`<section><h3>${esc(title)}</h3><p>${esc(text)}</p></section>`).join('');
 const link=document.querySelector('.open-project');
 link.hidden=!panel.slug;
 link.href=(location.pathname.includes('/hub_preview/')?'../../dist/':'../../')+`projects-${panel.slug}.html`;
 const materials=document.querySelector('.project-materials');
 materials.hidden=!panel.materialsUrl;
 if(panel.materialsUrl)materials.href=panel.materialsUrl;
 document.querySelector('.project-scroll').scrollTop=0;
}
function renderRootPanels(panels){
 document.querySelector('.project-panels').innerHTML=panels.map((panel,index)=>`<button type="button" class="project-panel" data-panel="${panel.id}" data-placeholder="${!panel.slug}" style="--panel-accent:${panel.group.accent}" aria-label="打开${esc(panel.title)}，展板 ${index+1}"><span class="panel-number">${String(index+1).padStart(2,'0')} / ${String(panels.length).padStart(2,'0')}</span><span class="panel-title">${esc(panel.title)}</span><span class="panel-status">${esc(panel.status)}</span></button>`).join('');
 document.querySelector('.index-groups').innerHTML=rootGroups.map(group=>`<section><h3>${esc(group.title)}</h3>${panels.filter(panel=>panel.group.id===group.id).map(panel=>`<button type="button" data-panel="${panel.id}">${esc(panel.title)}<small>${esc(panel.status)}</small></button>`).join('')}</section>`).join('');
 document.querySelector('.ordinary-projects').href=location.pathname.includes('/hub_preview/')?'../../dist/projects.html':'../../projects.html';
}
// 控制器集中管理滚动、URL 和弹窗生命周期；三维实现隔离在渲染适配器中。
function createRootSpace({panels,renderer}){
 // Uncached page exits release the GPU context immediately; BFCache keeps its live scene.
 addEventListener('pagehide',event=>{if(!event.persisted){renderer?.dispose();renderer=null;}},{once:true});
 const reader=document.querySelector('.project-reader');
 const directory=document.querySelector('.project-index');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const canvas=document.querySelector('.root-canvas');
 let returnScroll=0;
 let returnProgress=0;
 let previousPaint;
 let previousVisualProgress,scrollVelocity=0;
 let navigation;
 let manualTarget;
 let cameraMotion;
 let cameraTravel;
 let cameraProgress;
 let progress=0;
 let selected=0;
 let pulling=false;
 let pullId=0;
 let zoom=0;
 let lastHash=null;
 let hoverPoint=null,hovered=null;
 let lastScrollAt=0,touching=false;
 const headline=createHeadline({root:document.querySelector('.intro-headline'),reduced});
 // 导航胶囊中间的细线：静止时近乎水平，滚动越快波浪越高、流动越快；只在路径变化时写 DOM。
 const wavePath=document.querySelector('.hud-wave path');
 let waveEnergy=0,lastWave='';
 function updateWave(time,velocity){
  waveEnergy+=(Math.min(1,Math.abs(velocity))-waveEnergy)*.12;
  const amplitude=(.08+waveEnergy*.92)*6,moving=waveEnergy>.01;
  let d='';
  for(let x=0;x<=56;x+=4){
   const y=7+Math.sin(x/56*Math.PI*3+(moving?time/1000*7:0))*amplitude*Math.sin(Math.PI*x/56);
   d+=(x?'L':'M')+x+' '+y.toFixed(2);
  }
  if(d!==lastWave){wavePath.setAttribute('d',d);lastWave=d;}
 }
 const input=createRootInput({canvas,pick:point=>renderer?.pick(point)??null,getState:()=>({intro:progress<0,enabled:!reader.open&&!pulling&&!directory.open&&!navigation&&!cameraTravel&&zoom<.02,reduced:reduced.matches,hovered})});
 renderRootPanels(panels);
 document.querySelector('.project-panels').hidden=Boolean(renderer);
 document.body.style.height=`${getRootScroll(panels.length-1)+innerHeight}px`;
 function currentHash(open=false){return progress<-.05&&!open?'#intro':`#panel=${panels[selected].id}${open?'&open=1':''}`;}
 function syncRoute(open=false){
  const hash=currentHash(open);
  if(location.hash!==hash)history.replaceState(null,'',location.pathname+location.search+hash);
  lastHash=hash;
  updateControls();
  document.querySelector('.open-full').href='roots-at.html'+hash;
  if(parent!==window)parent.postMessage({type:'preview-selection',hash},location.origin);
 }
 function updateControls(){
  const panel=panels[selected];
  document.body.dataset.phase=progress<-.05?'intro':'projects';
  document.documentElement.style.setProperty('--accent',panel.group.accent);
  document.body.dataset.rootGroup=panel.group.id;
  document.querySelector('.group-label').textContent=panel.group.title;
  document.querySelector('.position-label').textContent=`${String(selected+1).padStart(2,'0')} / ${String(panels.length).padStart(2,'0')}`;
  document.querySelector('.previous-group').disabled=panel.groupIndex===0;
  document.querySelector('.next-group').disabled=panel.groupIndex===rootGroups.length-1;
  document.querySelector('.explore-hint').style.opacity=selected===0?'1':'0';
  const ticker=document.querySelector('.ticker-track'),label=`${String(selected+1).padStart(2,'0')}. ${panel.title}`;
  if(ticker.dataset.label!==label){ticker.dataset.label=label;const text=`${label} — ${panel.group.title} · `;ticker.textContent=text+text;ticker.setAttribute('aria-label',label);}
  document.querySelector('.ticker-prev').disabled=selected===0;
  document.querySelector('.ticker-next').disabled=selected===panels.length-1;
  canvas.setAttribute('aria-label',`打开当前项目：${panel.title}，或使用项目目录`);
 }
 function moveTo(index){
  if(reduced.matches){
   navigation=undefined;
   scrollTo({top:getRootScroll(index),behavior:'instant'});
   return;
  }
  navigation={target:index,progress,scroll:scrollY};
 }
 function readScrollProgress(elapsed){
  if(navigation&&(scrollY!==navigation.scroll||reduced.matches))navigation=undefined;
  const navigating=Boolean(navigation);
  if(navigation){
   navigation.progress=navigation.snap?advanceSnap(navigation,elapsed)
    :advanceNavigationProgress({progress:navigation.progress,target:navigation.target,elapsed});
   scrollTo({top:getRootScroll(navigation.progress),behavior:'instant'});
   navigation.scroll=scrollY;
   if(navigation.progress===navigation.target)navigation=undefined;
  }
  const target=getScrollProgress({scroll:scrollY,count:panels.length});
  const manualTargetBefore=manualTarget??target;
  const inputSpeed=elapsed?(target-manualTargetBefore)*1000/elapsed:0;
  manualTarget=target;
  const manual=!navigating&&!reduced.matches&&target>=0&&manualTargetBefore>=0;
  const wasTraveling=Boolean(cameraTravel);
  cameraTravel=manual?advanceManualTravel({travel:cameraTravel,previous:manualTargetBefore,target,
   cameraProgress:cameraProgress??manualTargetBefore,elapsed}):undefined;
  cameraMotion=manual&&!wasTraveling&&!cameraTravel
   ?followManualCamera({motion:cameraMotion,speed:inputSpeed,elapsed}):undefined;
  return target;
 }
 function openPanel(index,animate=true){
  navigation=undefined;
  returnScroll=scrollY;returnProgress=progress;
  selected=index;renderProjectReader(panels[index]);
  const hash=`#panel=${panels[index].id}&open=1`;
  if(location.hash!==hash)history.pushState(null,'',location.pathname+location.search+hash);
  pulling=true;
  document.body.style.overflow='hidden';
  document.querySelector('.scene-shell').inert=true;
  document.querySelector('.space-header').inert=true;
  document.querySelector('.space-controls').inert=true;
  document.querySelector('.open-full').inert=true;
  document.querySelector('.project-ticker').inert=true;
  syncRoute(true);
  clearTimeout(pullId);
  pullId=setTimeout(()=>{pulling=false;reader.showModal();document.querySelector('.close-project').focus();},animate&&!reduced.matches?PULL_DURATION:0);
 }
 function closePanel(){
  clearTimeout(pullId);pulling=false;if(reader.open)reader.close();
  document.body.style.overflow='';
  for(const selector of ['.scene-shell','.space-header','.space-controls','.open-full','.project-ticker'])document.querySelector(selector).inert=false;
  progress=returnProgress;
  scrollTo({top:returnScroll,behavior:'instant'});
  syncRoute();canvas.focus({preventScroll:true});
 }
 function restoreRoute(){
  if(location.hash===lastHash)return;
  navigation=undefined;
  cameraMotion=undefined;
  cameraTravel=undefined;
  cameraProgress=undefined;
  manualTarget=undefined;
  const route=readRootRoute(panels);
  selected=route.index;
  if(!route.open){returnProgress=route.intro?-ROOT_MARK.introSteps:selected;returnScroll=getRootScroll(returnProgress);}
  if(route.open&&!reader.open){progress=selected;scrollTo({top:getRootScroll(selected),behavior:'instant'});}
  if(route.open)openPanel(selected,false);else closePanel();
 }
 document.addEventListener('click',event=>{
  const panel=event.target.closest('[data-panel]');
  if(!panel)return;
  if(directory.open)directory.close();
  openPanel(panels.findIndex(item=>item.id===panel.dataset.panel));
 });
 canvas.addEventListener('click',event=>{
  if(input.consumeClick())return;
  if(!renderer||reader.open||pulling)return;
  const index=renderer.pick({x:event.clientX,y:event.clientY});
  if(index===-1)moveTo(0);else if(index!==null)openPanel(index);
 });
 canvas.addEventListener('pointermove',event=>{
  if(!renderer||reader.open||pulling)return;
  if(progress<-.05&&!reduced.matches){
   const bounds=canvas.getBoundingClientRect();
   renderer.setIntroPointer((event.clientX-bounds.left)/bounds.width*2-1,1-(event.clientY-bounds.top)/bounds.height*2);
  }
  hoverPoint={x:event.clientX,y:event.clientY};
  if(!reduced.matches){
   const bounds=canvas.getBoundingClientRect();
   renderer.setCursor({x:(event.clientX-bounds.left)/bounds.width*2-1,y:1-(event.clientY-bounds.top)/bounds.height*2});
  }
 });
 canvas.addEventListener('pointerleave',()=>{hoverPoint=null;hovered=null;renderer?.setHover(null);renderer?.setCursor(null);});
 canvas.addEventListener('keydown',event=>{
  if(event.key==='Enter'||event.key===' '){event.preventDefault();if(progress<0)moveTo(0);else openPanel(selected);}
 });
 document.querySelector('.intro-entry').addEventListener('click',()=>moveTo(0));
 document.querySelector('.back-intro').addEventListener('click',()=>moveTo(-ROOT_MARK.introSteps));
 document.querySelector('.ticker-prev').addEventListener('click',()=>moveTo(Math.max(0,selected-1)));
 document.querySelector('.ticker-next').addEventListener('click',()=>moveTo(Math.min(panels.length-1,selected+1)));
 document.querySelector('.close-project').addEventListener('click',closePanel);
 reader.addEventListener('cancel',event=>{event.preventDefault();closePanel();});
 document.querySelector('.open-index').addEventListener('click',()=>directory.showModal());
 document.querySelector('.close-index').addEventListener('click',()=>directory.close());
 for(const [selector,direction] of [['.previous-group',-1],['.next-group',1]])document.querySelector(selector).addEventListener('click',()=>{
  const group=rootGroups[panels[selected].groupIndex+direction];
  if(group)moveTo(panels.findIndex(panel=>panel.group.id===group.id));
 });
 // 吸附只看用户自己的滚动：程序导航中的滚动不刷新计时；手指按住时不吸附，避免和触屏拖动抢夺。
 addEventListener('scroll',()=>{if(!navigation)lastScrollAt=performance.now();},{passive:true});
 addEventListener('touchstart',()=>{touching=true;},{passive:true});
 for(const type of ['touchend','touchcancel'])addEventListener(type,()=>{touching=false;lastScrollAt=performance.now();},{passive:true});
 function snapToNearest(time,interaction){
  if(navigation||touching||interaction.dragging||reader.open||pulling||directory.open)return;
  if(progress<0||time-lastScrollAt<SNAP_IDLE)return;
  const nearest=Math.max(0,Math.min(panels.length-1,Math.round(progress)));
  if(Math.abs(progress-nearest)<=SNAP_EPSILON)return;
  if(reduced.matches){moveTo(nearest);return;}
  navigation={...createSnap({from:progress,to:nearest}),scroll:scrollY};
 }
 addEventListener('hashchange',restoreRoute);addEventListener('popstate',restoreRoute);
 addEventListener('resize',()=>{document.body.style.height=`${getRootScroll(panels.length-1)+innerHeight}px`;renderer?.resize();});
 document.querySelectorAll('.desk-return').forEach(link=>link.hidden=new URLSearchParams(location.search).get('from')!=='profile');
 function paint(time){
  const opening=reader.open||pulling;
  const elapsed=time-(previousPaint??time);
  previousPaint=time;
  progress=opening?returnProgress:readScrollProgress(elapsed);
  const instantaneous=elapsed>0?(progress-(previousVisualProgress??progress))*1000/elapsed:0;
  previousVisualProgress=progress;
  const targetVelocity=reduced.matches||opening?0:Math.max(-1,Math.min(1,instantaneous/.85));
  scrollVelocity=reduced.matches?0:scrollVelocity+(targetVelocity-scrollVelocity)*(1-Math.exp(-elapsed/45));
  updateWave(time,scrollVelocity);
  zoom=reduced.matches?(opening?1:0):zoom+((opening?1:0)-zoom)*.09;
  if(!opening){selected=Math.max(0,Math.round(progress));if(currentHash()!==lastHash)syncRoute();}
  cameraProgress=cameraTravel?.progress??applyManualCameraOffset({progress,offset:cameraMotion?.offset??0,last:panels.length-1});
  const interaction=input.frame(elapsed);
  if(!opening)snapToNearest(time,interaction);
  headline.update(progress<0&&renderer&&!opening?(1+progress/ROOT_MARK.introSteps)*ROOT_MARK.duration/1000:null,time);
  if(!document.hidden)renderer?.render({progress,cameraProgress,focusIndex:selected,pull:zoom,color:panels[selected].group.light,time:reduced.matches?0:time/1000,focused:document.activeElement===canvas,scrollVelocity,interaction});
  if(hoverPoint&&!opening&&!directory.open&&!interaction.dragging){hovered=renderer?.pick(hoverPoint)??null;renderer?.setHover(hovered);}
  requestAnimationFrame(paint);
 }
 const route=readRootRoute(panels);selected=route.index;progress=route.intro?-ROOT_MARK.introSteps:selected;
 scrollTo({top:getRootScroll(progress),behavior:'instant'});
 updateControls();syncRoute(route.open);
 if(route.open)openPanel(selected,false);
 document.body.dataset.ready='true';
 requestAnimationFrame(paint);
}
loadRootSpace();
