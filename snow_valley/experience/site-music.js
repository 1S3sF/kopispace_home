// 全站背景音乐播放器：每个世界一首自己的曲子，全部由 Web Audio 实时合成，不使用任何音频文件或外部资源。
// 曲子在 music_themes/ 下，一个文件一首（和弦、音色、节奏），播放器只负责：
//   · 开关与偏好、第一次点击或按键时自动开始、切到后台淡出；
//   · 让路（duck）：其它页面自己的声音打开时压低或静音；
//   · 换曲：交叉淡化——旧曲淡出、新曲淡入。
// 页面用哪一首：<html data-music="主题名">，不写就是「初雪」（first-snow）。
//   同一页里换场景时（如首页滑进全景中枢）调用 siteMusic.setTheme('hub')，传 null 回到页面默认曲。
// 跨页面接续：所有曲子共用一个“起点时刻”（记在本机），任何页面都按当前时刻算出正在第几段，
//   段落内容用固定种子生成——同一首曲子换页后接着放，不会每次从头开始。
// 让路接口：document.dispatchEvent(new CustomEvent('site-music:duck',{detail:{source,level}}))，level 为 0～1。

import {createInstruments} from './music_themes/instruments.js';

const PREF_KEY='site-music';            // 'off' 表示访客关掉了；其它情况都算开
const EPOCH_KEY='site-music-epoch';
const DEFAULT_THEME='first-snow';
const START_FADE_SEC=3;                 // 开始播放时的淡入
const THEME_FADE_SEC=2.5;               // 换曲时的交叉淡化
const STOP_FADE_SEC=1.2;
const HIDDEN_FADE_SEC=.4;
const DUCK_RAMP_SEC=1.2;
const SCHEDULE_AHEAD_SEC=1.6;           // 提前排好多少秒内的音
const SCHEDULE_TICK_MS=250;
const RELEASE_TAIL_MS=400;              // 淡出结束后再等一会儿才拆节点，让混响尾巴收完
const RESUME_WAIT_MS=400;              // 自动开播时等浏览器放行声音的最长时间
const SPECTRUM_FFT=64;
const OPEN_HZ=20000;                    // 音色低通平时的截止频率（等于不滤）
const MUFFLED_HZ=360;                   // 转场“闷住”时的截止频率                  // 频谱分析的 FFT 点数（给播放器界面画跳动条用）
const inFrame=window.top!==window;      // 被嵌在别的页面里（例如项目预览）时不出声

function epoch(){
 let e=Number(localStorage.getItem(EPOCH_KEY));
 if(!Number.isFinite(e)||e<=0){e=Date.now();try{localStorage.setItem(EPOCH_KEY,String(e));}catch{}}
 return e;
}
const songNow=()=>(Date.now()-epoch())/1000;

// ---- 音频底座：让路增益 → 音色低通（平时全开，转场时“闷住再打开”）→ 压缩 → 输出（旁路一个频谱分析器） ----
let core=null;
function createCore(){
 const ctx=new (window.AudioContext||window.webkitAudioContext)();
 const duckGain=ctx.createGain();duckGain.gain.value=1;
 const comp=ctx.createDynamicsCompressor();comp.threshold.value=-20;comp.ratio.value=3;
 const tone=ctx.createBiquadFilter();tone.type='lowpass';tone.frequency.value=OPEN_HZ;tone.Q.value=.8;
 duckGain.connect(tone).connect(comp).connect(ctx.destination);
 const analyser=ctx.createAnalyser();analyser.fftSize=SPECTRUM_FFT;analyser.smoothingTimeConstant=.78;comp.connect(analyser);
 return {ctx,duckGain,tone,analyser,inst:createInstruments(ctx),impulses:new Map()};
}
// 混响冲激响应：衰减的立体声噪声；按 (长度, 衰减曲线) 缓存
function impulse({seconds,curve}){
 const key=seconds+'/'+curve;
 if(core.impulses.has(key))return core.impulses.get(key);
 const {ctx}=core,len=ctx.sampleRate*seconds,ir=ctx.createBuffer(2,len,ctx.sampleRate);
 for(let c=0;c<2;c++){const d=ir.getChannelData(c);for(let i=0;i<len;i++){const t=i/len;d[i]=(Math.random()*2-1)*Math.pow(1-t,curve)*(t<.01?t/.01:1);}}
 core.impulses.set(key,ir);
 return ir;
}
function rampTo(param,value,sec){
 const t=core.ctx.currentTime;
 param.cancelScheduledValues(t);param.setValueAtTime(param.value,t);param.linearRampToValueAtTime(value,t+sec);
}

// ---- 一首正在放的曲子：自己的总线、混响和排程 ----
function createDeck(theme,fadeIn){
 const {ctx,duckGain,inst}=core,{reverb}=theme;
 const bus=ctx.createGain();bus.gain.value=0;bus.connect(duckGain);
 const dry=ctx.createGain();dry.gain.value=reverb.dry;dry.connect(bus);
 const verb=ctx.createConvolver();verb.buffer=impulse(reverb);
 const tone=ctx.createBiquadFilter();tone.type='lowpass';tone.frequency.value=reverb.tone;
 const wet=ctx.createGain();wet.gain.value=reverb.wet;
 verb.connect(tone).connect(wet).connect(bus);
 const voice=theme.create({ctx,inst,dry,send:node=>{node.connect(dry);node.connect(verb);},live:t=>t>=ctx.currentTime+.02});
 // 乐曲时间 → ctx 时间：offset = 乐曲时间 - ctx 时间
 const offset=songNow()-ctx.currentTime;
 let next=Math.floor(songNow()/theme.sectionSec);
 const tick=()=>{
  const horizon=ctx.currentTime+SCHEDULE_AHEAD_SEC;
  for(let nominal=next*theme.sectionSec-offset;nominal<=horizon;nominal=next*theme.sectionSec-offset){
   voice.play(next,Math.max(nominal,ctx.currentTime+.05),nominal);
   next++;
  }
 };
 tick();
 const timer=setInterval(tick,SCHEDULE_TICK_MS);
 rampTo(bus.gain,theme.volume,fadeIn);
 return {release(fade){
  clearInterval(timer);rampTo(bus.gain,0,fade);
  setTimeout(()=>{voice.dispose?.();bus.disconnect();},fade*1000+RELEASE_TAIL_MS);
 }};
}

let on=false,starting=false,deck=null,deckTheme=null,deckTitle='',themeOverride=null,switchToken=0;
const ducks=new Map();
const listeners=new Set();
const themeListeners=new Set();
const wanted=()=>{try{return localStorage.getItem(PREF_KEY)!=='off';}catch{return true;}};
const currentTheme=()=>themeOverride||document.documentElement.dataset.music||DEFAULT_THEME;

// 放当前该放的曲子；正在放的就是它则不动。曲子文件按需加载，加载期间又换了曲就作废这次
async function playTheme(fade){
 const id=currentTheme();
 if(deck&&deckTheme===id)return;
 const token=++switchToken;
 const theme=(await import(`./music_themes/${id}.js`)).default;
 if(token!==switchToken||!on||core.ctx.state!=='running')return;
 deck?.release(fade);
 deck=createDeck(theme,fade);deckTheme=id;deckTitle=theme.title;
 themeListeners.forEach(fn=>fn(deckTitle));
}

function applyDuck(){
 if(!core)return;
 rampTo(core.duckGain.gain,Math.min(1,...ducks.values()),DUCK_RAMP_SEC);
}

async function start(){
 if(inFrame)return false;
 core??=createCore();
 // 没有点击过页面时，浏览器会让 resume() 一直挂起：最多等一小会儿，等不到就算这次没开成，留给第一次点击
 if(core.ctx.state!=='running'){try{await Promise.race([core.ctx.resume(),new Promise(r=>setTimeout(r,RESUME_WAIT_MS))]);}catch{}}
 if(core.ctx.state!=='running')return false;
 await playTheme(START_FADE_SEC);
 applyDuck();
 return true;
}
function stop(fade=STOP_FADE_SEC){
 switchToken++;
 deck?.release(fade);deck=null;deckTheme=null;
 // 稍后挂起，省电
 if(core)setTimeout(()=>{if(!on&&core.ctx.state==='running')core.ctx.suspend();},fade*1000+RELEASE_TAIL_MS);
}

async function setOn(value,{remember=true}={}){
 if(remember){try{localStorage.setItem(PREF_KEY,value?'on':'off');}catch{}}
 const was=on;
 on=value;
 // 开播要等浏览器放行，期间对外仍报“没在放”，免得界面先亮起来又熄掉
 if(value){starting=true;const ok=await start();starting=false;if(!ok)on=false;}else stop();
 if(on!==was)listeners.forEach(fn=>fn(on));
}
function setTheme(id){
 const next=id||null;
 if(next===themeOverride)return;
 themeOverride=next;
 if(on&&!document.hidden)playTheme(THEME_FADE_SEC);
}

// ---- 按钮 ----
// 页面自带音乐开关（带 data-music-toggle 的按钮，如首页的 SOUND、木屋的小音箱）时不生成右侧胶囊：
// 一个页面只有一个音乐开关，由页面自己负责显示与状态
function mountButton(){
 if(document.querySelector('[data-music-toggle]'))return;
 const css=document.createElement('link');css.rel='stylesheet';css.href=new URL('./site-music.css',import.meta.url).href;
 document.head.append(css);
 const button=document.createElement('button');
 button.type='button';button.className='site-music';
 button.innerHTML='<span class="sm-bars" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span class="sm-label" aria-hidden="true">音乐</span>';
 const sync=state=>{
  button.setAttribute('aria-pressed',String(state));
  button.setAttribute('aria-label',state?'关闭背景音乐':'播放背景音乐');
  button.dataset.tip=state?'关闭音乐':'背景音乐';
 };
 document.body.append(button);
 // 有动效音效的页面：胶囊点开是声音面板（背景音乐 + 动效音效两个开关），见 sound-panel.js
 if(document.documentElement.hasAttribute('data-sfx')){
  import('./sound-panel.js').then(m=>m.mountSoundPanel(button,siteMusic));
  return;
 }
 sync(false);
 listeners.add(sync);
 button.addEventListener('click',()=>setOn(!on));
}

function init(){
 if(inFrame)return;
 mountButton();
 // 第一次点击或按键时开始（访客关过就不自动开）
 if(wanted()){
  const kick=e=>{
   // 点的就是音乐按钮（右侧胶囊、声音面板，或页面里带 data-music-toggle 的音乐键）：交给按钮自己处理
   if(e.target?.closest?.('.site-music,.sound-panel,[data-music-toggle]'))return;
   disarm();
   // 有些操作浏览器不算“访客互动”（例如只按 Shift），这次开不成就继续等下一次
   if(!on&&wanted())setOn(true,{remember:false}).then(()=>{if(!on&&wanted())arm();});
  };
  const arm=()=>{addEventListener('pointerdown',kick,true);addEventListener('keydown',kick,true);};
  const disarm=()=>{removeEventListener('pointerdown',kick,true);removeEventListener('keydown',kick,true);};
  arm();
  // <html data-music-autostart>：进页就试着开播；浏览器拦下（访客还没点过页面）时，仍等第一次点击或按键
  if(document.documentElement.hasAttribute('data-music-autostart'))setOn(true,{remember:false});
 }
 // 页面切到后台：淡出并挂起；回来时（之前开着）按当前时刻重新接上
 document.addEventListener('visibilitychange',()=>{
  if(!on)return;
  if(document.hidden)stop(HIDDEN_FADE_SEC);else start();
 });
 document.addEventListener('site-music:duck',e=>{
  const {source,level}=e.detail||{};if(!source)return;
  if(level>=1)ducks.delete(source);else ducks.set(source,Math.max(0,level));
  applyDuck();
 });
}

if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();

// 转场：音乐先像隔了一堵墙（低通压下去），停一下再豁然打开
function muffle({closeSec=.22,holdSec=.3,openSec=1.6}={}){
 if(!core||!on)return;
 const f=core.tone.frequency,t=core.ctx.currentTime;
 f.cancelScheduledValues(t);f.setValueAtTime(f.value,t);
 f.exponentialRampToValueAtTime(MUFFLED_HZ,t+closeSec);
 f.setValueAtTime(MUFFLED_HZ,t+closeSec+holdSec);
 f.exponentialRampToValueAtTime(OPEN_HZ,t+closeSec+holdSec+openSec);
}

// 把当前频谱（0～255）写进 out（Uint8Array，长度取 SPECTRUM_FFT/2 以内）；没在放时返回 false
function readSpectrum(out){
 if(!core||!on)return false;
 core.analyser.getByteFrequencyData(out);
 return true;
}

export const siteMusic={setOn,setTheme,readSpectrum,muffle,get on(){return on&&!starting;},get wanted(){return wanted();},get title(){return deckTitle;},onChange(fn){listeners.add(fn);},onThemeChange(fn){themeListeners.add(fn);}};
