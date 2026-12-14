// 红杉根系 · 项目页交互：进场、逐字滚动、菜单、影像随滚动变宽、深色年轮、首屏 3D。
// 动效层（加载幕、平滑滚动、视差、光标、磁吸）在 roots-redwood-motion.js。
import {splitLines,splitLetters,createPreloader,createMotion,createCursor,createMagnetic} from './roots-redwood-motion.js';
import {createFoliage} from './roots-redwood-foliage.js';
import {applyWoodSurfaces,createScrollRings} from './roots-redwood-wood.js';
import {createSound} from './roots-redwood-sound.js';
import {bindProjectDialog} from './roots-project-dialog.js';
import {bindRootSecret} from './roots-secret.js';

// ---------- 声音：顶栏按钮开关；按钮里的线条在开启时变成流动波形 ----------
const sound=createSound();
const soundButton=document.querySelector('.sound-toggle'),soundPath=soundButton.querySelector('path');
let waveAmp=0,waveFrame=0;
// armed：声音默认是开的，只是浏览器要等访客第一次点击或按键才肯出声；这期间按钮照样亮着、波形流动
let armed=sound.wantsOn();
function drawWave(now){
 waveFrame=0;
 waveAmp+=((sound.on||armed?1:0)-waveAmp)*.12;
 let d='';
 for(let x=3;x<=41;x+=2){
  const env=Math.sin(Math.PI*(x-3)/38);
  const y=9+Math.sin(x*.42-now/180)*4.2*waveAmp*env+Math.sin(x*.9+now/260)*1.4*waveAmp*env;
  d+=(x===3?'M':'L')+x+' '+y.toFixed(2);
 }
 soundPath.setAttribute('d',d);
 if(sound.on||armed||waveAmp>.01)waveFrame=requestAnimationFrame(drawWave);
}
function paintSound(){
 const lit=sound.on||armed;
 // 红杉林有自己的配乐：开着（或即将出声）时让全站背景音乐静音，关掉后再恢复
 document.dispatchEvent(new CustomEvent('site-music:duck',{detail:{source:'redwood',level:lit?0:1}}));
 soundButton.setAttribute('aria-pressed',String(lit));
 soundButton.setAttribute('aria-label',lit?'关闭背景音乐':'打开背景音乐');
 if(!waveFrame)waveFrame=requestAnimationFrame(drawWave);
}
sound.onChange(()=>{armed=false;paintSound();});
// 按钮亮着就是“开”：等待出声时点它即关掉
soundButton.addEventListener('click',()=>{if(armed){armed=false;sound.setOn(false);paintSound();}else sound.toggle();});
paintSound();
if(armed){
 const resume=event=>{if(armed&&!event.target.closest?.('.sound-toggle'))sound.setOn(true);removeEventListener('pointerdown',resume);removeEventListener('keydown',resume);};
 addEventListener('pointerdown',resume);addEventListener('keydown',resume);
}
// 木质轻敲：悬停在按钮和项目卡上时
document.querySelectorAll('.pill,.menu-toggle,.sound-toggle,.work-card a,.scroll-rings').forEach(node=>node.addEventListener('pointerenter',()=>sound.tick()));
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let heroApi=null;

// ---------- 逐字滚动：把文字拆成字符，每个字符下方叠一个相同的字，悬停时整列上移 ----------
function splitRoll(element){
 const text=element.textContent;
 element.setAttribute('aria-label',text);
 const wrap=document.createElement('span');wrap.className='roll';wrap.setAttribute('aria-hidden','true');
 [...text].forEach((char,i)=>{
  const span=document.createElement('span');span.className='roll-char';span.textContent=char;span.dataset.c=char;span.style.setProperty('--i',i);
  wrap.append(span);
 });
 element.replaceChildren(wrap);
}
document.querySelectorAll('[data-roll]').forEach(splitRoll);
// 项目卡片点开是详情弹窗（标题取自 splitRoll 留下的 aria-label，所以放在它之后）；树根螺旋只留首屏彩蛋入口
bindProjectDialog({onOpen:()=>sound.tick()});
bindRootSecret({onReveal:()=>sound.resonate()});

document.querySelectorAll('[data-lines]').forEach(splitLines);
document.querySelectorAll('[data-letters]').forEach(splitLetters);
document.querySelectorAll('.site-menu nav a').forEach((link,n)=>link.style.setProperty('--n',n));

// ---------- 进场：元素进入视口时上浮淡入 / 逐行升起（加载幕收起后才开始观察） ----------
const revealer=new IntersectionObserver(entries=>{
 for(const entry of entries)if(entry.isIntersecting){entry.target.classList.add('in');revealer.unobserve(entry.target);}
},{rootMargin:'0px 0px -8% 0px'});
const preloader=createPreloader({reduced,onDone(){
 document.querySelectorAll('.reveal,[data-lines],[data-letters]').forEach(node=>revealer.observe(node));
}});
preloader.set(35);
// 每帧回调：水润层（图片果冻 / 水波 / 根带）在加载完成后挂进来。
let liquid=null;
// 风格化：纸面木纹、页脚木纹字、右下角滚动年轮、前景红杉叶
applyWoodSurfaces();document.querySelector('.footer-word').classList.add('wood');
createScrollRings({reduced});
const foliage=createFoliage({reduced,onBurst:()=>sound.rustle()});
createMotion({reduced,hero:()=>heroApi,onFrame:state=>{liquid?.render(state);foliage.update(state);sound.setWind(state.velocity);}});
import('./roots-redwood-liquid.js')
 .then(({createLiquid})=>createLiquid({reduced}))
 .then(api=>{liquid=api;})
 .catch(error=>console.warn('水润图片层不可用，保留 CSS 占位画面',error));
createCursor({reduced});
createMagnetic({reduced});

// ---------- 菜单 ----------
const menu=document.querySelector('.site-menu'),toggle=document.querySelector('.menu-toggle');
function setMenu(open){
 menu.hidden=!open;toggle.setAttribute('aria-expanded',String(open));
 toggle.setAttribute('aria-label',open?'关闭菜单':'打开菜单');document.body.classList.toggle('menu-open',open);
 if(open)menu.querySelector('a').focus();
}
toggle.addEventListener('click',()=>setMenu(menu.hidden));
menu.addEventListener('click',event=>{if(event.target.closest('a'))setMenu(false);});
addEventListener('keydown',event=>{if(event.key==='Escape'&&!menu.hidden){setMenu(false);toggle.focus();}});
document.addEventListener('click',event=>{if(!menu.hidden&&!menu.contains(event.target)&&!toggle.contains(event.target))setMenu(false);});

// ---------- 顶栏换色：顶栏下方是深色区域（影像块 / 年轮 / 页脚）时，文字切成浅色 ----------
const darkZones=[...document.querySelectorAll('.reel-frame,.rings,.site-footer')];
function updateHeaderTone(){
 const band=40;
 const dark=darkZones.some(zone=>{const box=zone.getBoundingClientRect();return box.top<=band&&box.bottom>=band;});
 document.body.classList.toggle('header-on-dark',dark);
}
addEventListener('scroll',updateHeaderTone,{passive:true});addEventListener('resize',updateHeaderTone);

// ---------- 影像：钉住的一屏里，卡片从左侧小卡滑到中央并放大，PLAY / REEL 向两侧分开 ----------
const reel=document.querySelector('.reel-frame'),reelPin=document.querySelector('.reel-pin');
const ramp=(v,a,b)=>{const t=Math.min(1,Math.max(0,(v-a)/(b-a)));return t*t*(3-2*t);};
function updateReel(){
 if(reduced.matches)return;
 const box=reelPin.getBoundingClientRect();
 const p=Math.min(1,Math.max(0,-box.top/Math.max(1,box.height-innerHeight)));
 const grow=ramp(p,.04,.6),narrow=innerWidth<=820;
 const start=narrow?{x:0,y:15,s:.84,r:0}:{x:-23,y:-2,s:.48,r:-2};
 const set=(k,v)=>reelPin.style.setProperty(k,v);
 set('--rx',(start.x*(1-grow)).toFixed(3)+'vw');set('--ry',(start.y*(1-grow)).toFixed(3)+'vh');
 set('--rs',(start.s+(1-start.s)*grow).toFixed(4));set('--rr',(start.r*(1-grow)).toFixed(3)+'deg');
 set('--copy',(1-ramp(p,0,.28)).toFixed(3));set('--grow',grow.toFixed(4));
 // PLAY / REEL：从屏幕底部分开的两个词，升到影像卡中央并合拢
 const join=ramp(p,.12,.62),words=reelPin.querySelector('.reel-words');
 set('--join',join.toFixed(3));set('--wy',(-join*(innerHeight/2-words.offsetHeight/2+innerHeight*.03)).toFixed(1)+'px');
}
addEventListener('scroll',updateReel,{passive:true});addEventListener('resize',updateReel);updateReel();updateHeaderTone();
// 点击整张影像卡（或其中的播放按钮）：播放 / 暂停
reel.addEventListener('click',()=>{
 const video=reel.querySelector('video');
 if(video.paused)video.play().catch(error=>console.warn('[影像] 未能播放',error));
 else video.pause();
});

// ---------- 深色年轮：约 46 圈带噪声起伏的同心年轮，圆心缓慢跟随鼠标 ----------
function createRings(canvas){
 const ctx=canvas.getContext('2d');
 let width=0,height=0,ratio=1,visible=false,frame=0;
 const center={x:.5,y:.55},target={x:.5,y:.55};
 function resize(){
  ratio=Math.min(devicePixelRatio,1.75);
  width=canvas.clientWidth;height=canvas.clientHeight;
  canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);
 }
 function draw(time){
  frame=0;
  center.x+=(target.x-center.x)*.06;center.y+=(target.y-center.y)*.06;
  ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,width,height);
  const cx=center.x*width,cy=center.y*height,max=Math.hypot(width,height)*.62,t=reduced.matches?0:time/1000;
  // 点击脉冲：每个脉冲是一道从圆心向外扩散的“生长波”，经过的年轮被点亮并轻微外鼓
  const now=time/1000;
  for(let i=pulses.length-1;i>=0;i--)if(now-pulses[i]>3.2)pulses.splice(i,1);
  const fronts=pulses.map(start=>({r:(now-start)*max*.42,fade:1-(now-start)/3.2}));
  for(let ring=1;ring<=46;ring++){
   const base=max*ring/46,wobble=6+ring*.35;
   let glow=0,swell=0;
   for(const front of fronts){const d=Math.abs(base-front.r);if(d<70){const k=(1-d/70)*front.fade;glow+=k;swell+=k*10;}}
   // 光标所在的那几圈也微微亮起
   if(pointerRing>0){const d=Math.abs(base-pointerRing);if(d<50)glow+=(1-d/50)*.45;}
   ctx.beginPath();
   for(let step=0;step<=96;step++){
    const a=step/96*Math.PI*2;
    const r=base+swell+Math.sin(a*3+ring*.7+t*.25)*wobble*.5+Math.sin(a*7-ring*.31-t*.18)*wobble*.25+Math.sin(a*13+ring)*wobble*.12;
    const x=cx+Math.cos(a)*r,y=cy+Math.sin(a)*r*.92;
    step?ctx.lineTo(x,y):ctx.moveTo(x,y);
   }
   const heart=ring<9;
   const alpha=heart?.55-ring*.04:.05+(ring%5===0?.07:0);
   ctx.strokeStyle=glow>.02?`rgba(214,118,84,${Math.min(.85,alpha+glow*.6)})`:heart?`rgba(201,100,74,${alpha})`:`rgba(239,231,220,${alpha})`;
   ctx.lineWidth=(ring%5===0?1.4:.8)+glow*1.6;ctx.stroke();
  }
  if(visible&&!reduced.matches)frame=requestAnimationFrame(draw);
 }
 const pulses=[];let pointerRing=0;
 canvas.parentElement.addEventListener('pointermove',event=>{
  const box=canvas.getBoundingClientRect();
  target.x=.5+((event.clientX-box.left)/box.width-.5)*.35;target.y=.55+((event.clientY-box.top)/box.height-.5)*.35;
  pointerRing=Math.hypot(event.clientX-box.left-center.x*width,(event.clientY-box.top-center.y*height)/.92);
 });
 canvas.parentElement.addEventListener('pointerleave',()=>{pointerRing=0;});
 // 点击深色区域（非按钮）：从圆心发出一道生长波
 canvas.parentElement.addEventListener('click',event=>{
  if(event.target.closest('a,button')||reduced.matches)return;
  pulses.push(performance.now()/1000);if(pulses.length>4)pulses.shift();
  sound.resonate();
  if(!frame)frame=requestAnimationFrame(draw);
 });
 new IntersectionObserver(([entry])=>{
  visible=entry.isIntersecting;
  if(visible&&!frame)frame=requestAnimationFrame(draw);
 }).observe(canvas);
 addEventListener('resize',()=>{resize();if(!frame)draw(performance.now());});
 resize();draw(0);
}
createRings(document.querySelector('.rings-canvas'));

// ---------- 首屏 3D：动态加载，失败时显示文字说明，不影响页面其余部分 ----------
const stage=document.querySelector('.hero-stage');
import('./roots-redwood-hero.js')
 .then(({createRedwoodHero})=>{preloader.set(70);return createRedwoodHero({canvas:stage.querySelector('.hero-canvas'),reduced});})
 .then(api=>{heroApi=api;preloader.set(100);})
 .catch(error=>{console.error('红杉根结三维场景不可用',error);stage.querySelector('.hero-fallback').hidden=false;preloader.set(100);});
