// 星门按钮与暗场转场（首页、初雪红树谷、星空树、终章共用）。
// 终章入口：一颗带轨道环的小星。
//  · 平时：星核缓慢闪烁，一粒小光点沿轨道环慢慢转；
//  · 悬停 / 键盘聚焦：环张开、星核拖出一小段彗尾、箭头滑入，一道光从按钮上扫过；
//  · 按下：整体轻轻下沉，星核收紧，像在蓄力；
//  · 点击：星核化作流星飞向画面上方，星夜暗场从流星落点处圆形铺开，浮现目的地的名字，然后跳转；
//    目的地页面再从同样的暗场和标题淡开（runArrival）。
// 同一套暗场也用于普通链接（bindVeilLink：没有流星，暗场从链接处铺开），例如从山谷回到首页。
// 按住 Ctrl/⌘/Shift 或中键点击时保持普通链接行为；偏好减少动态效果时直接跳转。
import {bindGateSound} from './finale-gate-sound.js';
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const FINALE_KEY='finale-transition';
const FINALE_VEIL={english:'WORLD FINALE · 终章',name:'航程未尽'};

function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;}

// 星点用地名做种子：出发页和到达页画出的是同一片星空，交接时不会跳
function seeded(text){let a=0;for(const c of text)a=Math.imul(a^c.charCodeAt(0),2654435761)>>>0;return()=>{a=a+0x6D2B79F5>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};}

// 暗场：深蓝夜空 + 一层星点 + 地平线处一点暖光
function makeVeil({english,name,progress=false}){
 const veil=el('div','fg-veil');veil.setAttribute('aria-hidden','true');
 const rnd=seeded(name),stars=el('span','fg-veil-stars'),shadows=[];
 for(let i=0;i<70;i++){
  const x=(rnd()*100).toFixed(2),y=(rnd()*78).toFixed(2),a=(.25+rnd()*.6).toFixed(2);
  shadows.push(`${x}vw ${y}vh 0 ${rnd()<.15?1:0}px rgba(255,244,224,${a})`);
 }
 stars.style.boxShadow=shadows.join(',');
 const title=el('div','fg-veil-title');
 title.append(el('span','fg-veil-english',english),el('p','fg-veil-name',name));
 if(progress)title.append(el('span','fg-veil-progress'));
 veil.append(stars,title);
 return veil;
}

function shouldFollow(e){return !(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey);}
function mark(key){try{sessionStorage.setItem(key,JSON.stringify({at:Date.now()}));}catch{}}

export function createGate({href,className='',small,title,label,key,veil,attrs={}}={}){
 const gate=el('a',`finale-gate ${className}`.trim());
 gate.href=href;
 gate.setAttribute('aria-label',label);
 for(const [k,v] of Object.entries(attrs))gate.setAttribute(k,v);
 const orb=el('span','fg-orb');orb.setAttribute('aria-hidden','true');
 orb.append(el('span','fg-ring'),el('span','fg-comet'),el('span','fg-tail'),el('span','fg-core'));
 const text=el('span','fg-text');text.setAttribute('aria-hidden','true');
 text.append(el('small','',small),el('strong','',title));
 const arrow=el('span','fg-arrow');arrow.setAttribute('aria-hidden','true');
 arrow.innerHTML='<svg viewBox="0 0 16 16" width="14" height="14"><path d="M2 8h11M9 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>';
 gate.append(orb,text,arrow);
 return bindGate(gate,{key,veil});
}

// 页面里已经写好的星门（例如首页的「进入山谷」）：只绑定点击行为
export function bindGate(gate,{key,veil}){
 const orb=gate.querySelector('.fg-orb');
 let launching=false;
 bindGateSound(gate,LAUNCH_TIMING);
 gate.addEventListener('click',e=>{
  if(!shouldFollow(e))return;
  mark(key);
  if(reduced())return;                       // 直接走链接
  e.preventDefault();
  if(launching)return;
  launching=true;
  gate.dispatchEvent(new CustomEvent('gate:launch',{bubbles:true}));
  launch(gate,orb,veil).then(()=>location.assign(gate.href));
 });
 // 从目的地按“后退”回来时（页面从缓存恢复），把暗场和按钮状态复原
 addEventListener('pageshow',e=>{if(!e.persisted)return;launching=false;gate.classList.remove('is-launched');document.querySelectorAll('.fg-launch').forEach(n=>n.remove());});
 return gate;
}

export function createFinaleGate({href,className=''}={}){
 return createGate({href,className,small:'FINALE · 终章',title:'航程未尽',label:'进入终章：航程未尽，期待同行',key:FINALE_KEY,veil:FINALE_VEIL});
}

// 普通链接也走暗场：没有流星，暗场从链接本身的位置铺开
export function bindVeilLink(link,{key,veil,before}={}){
 let leaving=false;
 link.addEventListener('click',e=>{
  if(!shouldFollow(e))return;
  mark(key);
  if(reduced())return;
  e.preventDefault();
  if(leaving)return;
  leaving=true;
  before?.();
  const r=link.getBoundingClientRect();
  const layer=openVeil(veil,r.left+r.width/2,r.top+r.height/2,0);
  setTimeout(()=>location.assign(link.href),1350);
  addEventListener('pageshow',ev=>{if(ev.persisted){leaving=false;layer.remove();}},{once:true});
 });
}

function openVeil(veilText,x,y,delay){
 const layer=el('div','fg-launch');layer.setAttribute('aria-hidden','true');
 const veil=makeVeil(veilText);
 veil.style.setProperty('--ox',x+'px');veil.style.setProperty('--oy',y+'px');
 veil.style.setProperty('--delay',delay+'ms');
 layer.append(veil);
 document.body.append(layer);
 veil.classList.add('is-opening');
 return layer;
}

// 启程时序（毫秒）：流星飞行、落点光团炸开、跳转；音效（finale-gate-sound.js）按同一份时序对齐
export const LAUNCH_TIMING={meteorMs:620,flashMs:560,navigateMs:1750};

function launch(gate,orb,veilText){
 const r=orb.getBoundingClientRect(),sx=r.left+r.width/2,sy=r.top+r.height/2;
 const tx=innerWidth*.5,ty=innerHeight*.36;           // 流星落点：画面中上方，暗场从这里铺开
 const dx=tx-sx,dy=ty-sy,dist=Math.hypot(dx,dy),angle=Math.atan2(dy,dx);
 const layer=openVeil(veilText,tx,ty,500);
 const meteor=el('span','fg-meteor');
 meteor.style.left=sx+'px';meteor.style.top=sy+'px';
 meteor.style.setProperty('--angle',angle+'rad');
 layer.append(meteor);
 gate.classList.add('is-launched');
 // 流星：先慢后快地飞向落点，尾巴随速度拉长，到点后炸成一团光
 meteor.animate([
  {transform:`translate(0,0) rotate(${angle}rad)`,'--len':'0px'},
  {transform:`translate(${dx*.35}px,${dy*.35}px) rotate(${angle}rad)`,'--len':'90px',offset:.45},
  {transform:`translate(${dx}px,${dy}px) rotate(${angle}rad)`,'--len':Math.min(260,dist*.5)+'px'}
 ],{duration:LAUNCH_TIMING.meteorMs,easing:'cubic-bezier(.55,0,.35,1)',fill:'forwards'});
 const flash=el('span','fg-flash');flash.style.left=tx+'px';flash.style.top=ty+'px';layer.append(flash);
 flash.animate([{opacity:0,transform:'translate(-50%,-50%) scale(.2)'},{opacity:1,transform:'translate(-50%,-50%) scale(1)',offset:.35},{opacity:0,transform:'translate(-50%,-50%) scale(2.4)'}],{duration:900,delay:LAUNCH_TIMING.flashMs,easing:'ease-out',fill:'forwards'});
 meteor.animate([{opacity:1},{opacity:0}],{duration:160,delay:600,fill:'forwards'});
 return new Promise(res=>setTimeout(res,LAUNCH_TIMING.navigateMs));
}

// 到达页：如果是从暗场转场进来的，先盖一层同样的暗场和标题，再慢慢散开。
// hold 为 true 时暗场先留着（标题下有一条进度细线），等页面调用 release() 再散开，用来盖住加载过程。
export function runArrival({key,veil,hold=false}){
 let data=null;
 try{data=JSON.parse(sessionStorage.getItem(key)||'null');sessionStorage.removeItem(key);}catch{}
 if(!data||Date.now()-data.at>10000||reduced()){delete document.documentElement.dataset.fgArrival;return null;}
 const node=makeVeil({...veil,progress:hold});node.classList.add('is-arrival');
 document.body.append(node);
 requestAnimationFrame(()=>delete document.documentElement.dataset.fgArrival);
 let released=false;
 const release=()=>{
  if(released)return;released=true;
  node.style.setProperty('--p','1');
  setTimeout(()=>{node.classList.add('is-leaving');setTimeout(()=>node.remove(),1700);},hold?260:0);
 };
 if(!hold)setTimeout(release,520);
 return {progress(v){node.style.setProperty('--p',String(Math.max(0,Math.min(1,v))));},release};
}

export function runFinaleArrival(){runArrival({key:FINALE_KEY,veil:FINALE_VEIL});}

// 首页 ⇄ 初雪红树谷：两个方向各一套暗场文字
export const VALLEY_ENTRY={key:'valley-entry',veil:{english:'FIRST SNOW VALLEY · 初雪红树谷',name:'初雪红树谷'}};
export const HOME_RETURN={key:'home-return',veil:{english:'PROLOGUE · FIRST SNOW VALLEY',name:'序章'}};
