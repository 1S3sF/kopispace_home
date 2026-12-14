import {createPageTurn} from './archive-page-turn.js';
import {bindArchiveRoom} from './archive-room.js';
import {bindCabinAmbience} from './archive-ambience.js';
import {bindCabinCinema} from './archive-cinema.js';
import {archiveContent} from './archive-data.js';
import {createCabinSfx} from './archive-sfx.js';
import {siteMusic} from '../site-music.js';
import {escapeHtml as esc,readStoredJson,writeStoredJson,renderPhotos,bindPhotoViewer} from './archive-utils.js';
const RESUME_POSITION_KEY='personal-archive-resume-v1';
const INTEREST_COLLECTION_KEY='personal-interest-collection-v1';
function syncInterestPackProgress(scene){
 const pack=scene.querySelector('.pack-object');
 if(!pack)return;
 const knownIds=new Set(archiveContent.interests.map(item=>item.id));
 const stored=readStoredJson({storage:'localStorage',key:INTEREST_COLLECTION_KEY,fallback:[]});
 const count=Array.isArray(stored)?new Set(stored.filter(id=>knownIds.has(id))).size:0;
 const total=archiveContent.interests.length;
 const complete=total>0&&count===total;
 pack.dataset.complete=String(complete);
 pack.setAttribute('aria-label',complete?`✦ 兴趣卡包 · 全图鉴 ${total} / ${total}`:count>0?`探索兴趣卡包 · 已收藏 ${count} / ${total}`:`探索兴趣卡包 · 0 / ${total}`);
 pack.innerHTML=count>0?`<span class="pack-progress-pill" aria-hidden="true">${complete?'✦ ':''}${count}/${total}</span>`:'';
}
// 单一职责为装配此页面控制器；闭包共享视图状态，具体渲染与操作分别由下方小函数处理。
function createArchiveScene(){
 const scene=document.querySelector('.archive-world');
 const resume=document.querySelector('.resume-reader');
 const ledger=document.querySelector('.ledger-reader');
 const pageTurn=createPageTurn(ledger.querySelector('.book-shell'));
 const transition=document.querySelector('.project-transition');
 const resumeScroll=document.querySelector('.resume-scroll');
 const sfx=createCabinSfx();
 let chapterIndex=0;
 let lastTrigger=null;
 function closeReaders(){
  pageTurn.cancel();
  const wasOpen=!resume.hidden||!ledger.hidden||!transition.hidden;
  if(!resume.hidden)writeStoredJson({storage:'sessionStorage',key:RESUME_POSITION_KEY,value:{scrollTop:resumeScroll.scrollTop}});
  document.querySelector('.reader-backdrop').hidden=true;
  scene.inert=false;
  document.querySelector('.archive-header').inert=false;
  resume.hidden=true;ledger.hidden=true;transition.hidden=true;
  document.body.classList.remove('reader-open');
  lastTrigger?.focus({preventScroll:true});
  return wasOpen;
 }
 function openReader(kind,trigger){
  closeReaders();sfx.paper(true);lastTrigger=trigger||document.querySelector(`[data-open="${kind}"]`);
  document.body.classList.add('reader-open');
  document.querySelector('.reader-backdrop').hidden=false;
  scene.inert=true;
  document.querySelector('.archive-header').inert=true;
  const reader=kind==='resume'?resume:ledger;
  reader.hidden=false;
  if(kind==='ledger'){
   ledger.querySelector('.notebook').scrollTop=0;
   renderChapter();
  }
  if(kind==='resume'){
   const position=readStoredJson({storage:'sessionStorage',key:RESUME_POSITION_KEY,fallback:{scrollTop:0}});
   resumeScroll.scrollTop=Number(position?.scrollTop)||0;
  }
  reader.querySelector('[data-close]').focus({preventScroll:true});
 }
 function renderResume(){
  const profile=archiveContent.profile;
  document.querySelector('.profile-name').textContent=profile.name;
  document.querySelector('.profile-role').textContent=`${profile.role} / ${profile.direction}`;
  document.querySelector('.profile-intro').textContent=profile.intro;
  document.querySelector('.resume-sections').innerHTML=archiveContent.resumeSections.map(item=>`<section><h3>${esc(item.title)}</h3><p>${esc(item.text)}</p></section>`).join('');
  document.querySelector('.resume-projects').innerHTML=archiveContent.projects.map(project=>`<button class="resume-project" type="button" data-project="${esc(project.id)}"><span>${esc(project.title)}</span><small>${esc(project.summary)}</small><b>在树根空间查看 ↗</b></button>`).join('');
  if(/^https:\/\//.test(profile.resumeUrl))document.querySelector('.resume-file').innerHTML=`<h3>完整简历</h3><a href="${esc(profile.resumeUrl)}">查看正式简历 ↗</a>`;
 }
 function renderChapter(){
  const chapter=archiveContent.chapters[chapterIndex];
  document.querySelector('#ledger-title').textContent=chapter.title;
  document.querySelector('.chapter-number').textContent=`0${chapterIndex+1} / ${chapter.label}`;
  document.querySelector('.chapter-intro').textContent=chapter.intro;
  document.querySelector('.chapter-entries').innerHTML=chapter.entries.map(item=>`<article><h3>${esc(item.title)}</h3><p>${esc(item.text)}</p></article>`).join('');
  document.querySelector('.chapter-photos').innerHTML=renderPhotos(chapter.photos);
  document.querySelectorAll('[data-chapter]').forEach(button=>button.setAttribute('aria-pressed',String(Number(button.dataset.chapter)===chapterIndex)));
  document.querySelector('.page-count').textContent=`${chapterIndex+1} / ${archiveContent.chapters.length}`;
  document.querySelector('.previous-page').disabled=chapterIndex===0;
  document.querySelector('.next-page').disabled=chapterIndex===archiveContent.chapters.length-1;
  ledger.querySelector('.page-left').dataset.folio=String(chapterIndex*2+1);
  ledger.querySelector('.page-right').dataset.folio=String(chapterIndex*2+2);
 }
 function turnToChapter(index){
  if(index===chapterIndex||index<0||index>=archiveContent.chapters.length)return;
  const direction=index-chapterIndex;
  sfx.pageFlip(direction);
  pageTurn.turn(direction,()=>{
   const focused=document.activeElement;
   chapterIndex=index;
   renderChapter();
   if(focused.disabled)ledger.querySelector(focused.matches('.next-page')?'.previous-page':'.next-page').focus({preventScroll:true});
  });
 }
 // 简历里点项目：过渡页通往红杉项目区（roots.html#work）；树根螺旋只作红杉页首屏彩蛋，这里不再直达
 function selectProject(){
  writeStoredJson({storage:'sessionStorage',key:RESUME_POSITION_KEY,value:{scrollTop:resumeScroll.scrollTop}});
  resume.hidden=true;transition.hidden=false;
  siteMusic.muffle({holdSec:.6});sfx.toProject();
  document.querySelector('.enter-roots').focus({preventScroll:true});
 }
 function closeAndSound(){if(closeReaders())sfx.paper(false);}
 function handleReaderKeyboard(event){
  if(document.querySelector('dialog[open]'))return;
  const active=[resume,ledger,transition].find(panel=>!panel.hidden);
  if(!active)return;
  if(event.key==='Escape'){event.preventDefault();closeAndSound();return;}
  if(active===ledger&&(event.key==='ArrowLeft'||event.key==='ArrowRight')){
   event.preventDefault();
   turnToChapter(chapterIndex+(event.key==='ArrowRight'?1:-1));
   return;
  }
  if(event.key!=='Tab')return;
  const controls=[...active.querySelectorAll('button:not([disabled]),a[href],[tabindex="0"]')].filter(control=>control.getClientRects().length);
  const first=controls[0],last=controls.at(-1);
  if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
  else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
 }
 function bindInteractions(){
  document.querySelector('.reader-backdrop').addEventListener('click',closeAndSound);
  document.querySelectorAll('[data-open]').forEach(button=>button.addEventListener('click',()=>openReader(button.dataset.open,button)));
  document.querySelectorAll('[data-close]').forEach(button=>button.addEventListener('click',closeAndSound));
  document.querySelectorAll('[data-project]').forEach(button=>button.addEventListener('click',selectProject));
  document.querySelector('.back-resume').addEventListener('click',()=>openReader('resume'));
  document.querySelector('.chapter-tabs').addEventListener('click',event=>{
   const button=event.target.closest('[data-chapter]');if(!button)return;
   turnToChapter(Number(button.dataset.chapter));
  });
  document.querySelector('.previous-page').addEventListener('click',()=>turnToChapter(chapterIndex-1));
  document.querySelector('.next-page').addEventListener('click',()=>turnToChapter(chapterIndex+1));
  document.addEventListener('keydown',handleReaderKeyboard);
 }
 renderResume();
 document.querySelector('.chapter-tabs').innerHTML=archiveContent.chapters.map((chapter,index)=>`<button type="button" data-chapter="${index}" aria-pressed="${index===0}">${esc(chapter.label)}</button>`).join('');
 bindInteractions();bindPhotoViewer(document.querySelector('.photo-viewer'));
 bindCabinAmbience(scene,sfx);
 bindCabinCinema();
 syncInterestPackProgress(scene);
 window.addEventListener('storage',()=>syncInterestPackProgress(scene));
 window.addEventListener('pageshow',()=>syncInterestPackProgress(scene));
 const room=bindArchiveRoom(scene,{
  onLens:on=>sfx.lens(on),
  onDiscover:({count,total})=>{
   if(count<total){sfx.discover(count);return;}
   sfx.allFound();
   scene.querySelector('.archive-room').dataset.allFound='true';
   scene.querySelector('.explore-hint').textContent='三处都找到了 ✦ 点它们打开看看';
  }
 });
 const params=new URLSearchParams(location.search);
 if(params.get('view')==='resume'){
  room.reveal(scene.querySelector('.resume-object'));
  openReader('resume');
 }
 if(params.get('view')==='desk'&&params.get('focus')==='interests'){
  const pack=scene.querySelector('.pack-object');
  room.reveal(pack);
  pack.focus({preventScroll:true});
 }
}
createArchiveScene();
