// 初雪红树谷的环境声：旷野、山雪、宁静。全部由 Web Audio 实时合成，不用任何外部音频。
//  · 风：两层低沉柔和的风（棕噪声 + 低通），风势按随机的“阵风”缓缓起落，没有任何高频嘶声；
//  · 风铃：每隔一阵，远处的风铃被吹响几下（五声音阶，金属感的非整数泛音，长混响），风大时更频繁；
//  · 交互：切换机位一声很轻的单音铃，呼一口气是一阵柔和的气流声。
// 去掉了旧版的白噪声“落雪声”、风哨和和弦垫——它们是“滋滋”声的来源。
// 噪声循环做了首尾交叉淡化，循环接缝处不会出现“咔哒”。
// 浏览器不允许自动播放：默认关闭，点右下的声音按钮开启；偏好记在本机，下次在第一次点击页面时自动恢复。

const STORAGE_KEY='valley-sound-on';
const midi=n=>440*Math.pow(2,(n-69)/12);
const CHIME_NOTES=[74,76,78,81,83,86,88,90];   // D 大调五声音阶，高音区
// 降雪档位 → 风的音量、风的明亮度（低通截止频率）、风铃间隔（秒）
const SNOW_MIX={
 none:{wind:.05,bright:320,chime:[14,26]},
 light:{wind:.09,bright:420,chime:[9,20]},
 heavy:{wind:.16,bright:520,chime:[6,14]},
 blizzard:{wind:.27,bright:680,chime:[4,9]}
};

export function createValleySound(){
 let ctx=null,master,dry,wet,windGain,windFilter,windHighGain,on=false,chimeTimer=0,gustTimer=0;
 let state={time:'night',snow:'light',view:'overview'};
 const listeners=new Set();
 const mix=()=>SNOW_MIX[state.snow]||SNOW_MIX.light;

 // 可无缝循环的棕噪声：末尾 1 秒与开头交叉淡化
 function brownLoop(seconds){
  const rate=ctx.sampleRate,length=Math.floor(rate*seconds),fade=rate,buffer=ctx.createBuffer(1,length+fade,rate),d=buffer.getChannelData(0);
  let last=0;
  for(let i=0;i<d.length;i++){last=(last+.02*(Math.random()*2-1))/1.02;d[i]=last*3.2;}
  const out=ctx.createBuffer(1,length,rate),o=out.getChannelData(0);
  for(let i=0;i<length;i++)o[i]=d[i];
  for(let i=0;i<fade;i++){const k=i/fade;o[i]=d[i]*k+d[length+i]*(1-k);}
  return out;
 }
 function build(){
  ctx=new (window.AudioContext||window.webkitAudioContext)();
  master=ctx.createGain();master.gain.value=0;
  // 最后一道温和的低通，保证整体没有刺耳高频
  const tame=ctx.createBiquadFilter();tame.type='lowpass';tame.frequency.value=7000;tame.Q.value=.5;
  master.connect(tame);tame.connect(ctx.destination);
  // 空旷山谷的混响：约 6 秒长尾，冲激响应先做一次低通，尾巴更暗更柔
  const length=ctx.sampleRate*6,impulse=ctx.createBuffer(2,length,ctx.sampleRate);
  for(let c=0;c<2;c++){const data=impulse.getChannelData(c);let lp=0;for(let i=0;i<length;i++){lp+=((Math.random()*2-1)-lp)*.35;data[i]=lp*Math.pow(1-i/length,3.2);}}
  const reverb=ctx.createConvolver();reverb.buffer=impulse;
  dry=ctx.createGain();dry.gain.value=.55;wet=ctx.createGain();wet.gain.value=.75;
  dry.connect(master);wet.connect(reverb);reverb.connect(master);
  // 风：主层（低沉）+ 上层（稍亮一点，随阵风起落），两层用不同长度的循环，避免听出重复
  windFilter=ctx.createBiquadFilter();windFilter.type='lowpass';windFilter.frequency.value=380;windFilter.Q.value=.6;
  windGain=ctx.createGain();windGain.gain.value=0;
  const low=ctx.createBufferSource();low.buffer=brownLoop(11);low.loop=true;
  low.connect(windFilter);windFilter.connect(windGain);windGain.connect(dry);windGain.connect(wet);low.start();
  const highFilter=ctx.createBiquadFilter();highFilter.type='bandpass';highFilter.frequency.value=620;highFilter.Q.value=.8;
  windHighGain=ctx.createGain();windHighGain.gain.value=0;
  const high=ctx.createBufferSource();high.buffer=brownLoop(7);high.loop=true;high.playbackRate.value=1.6;
  const pan=ctx.createStereoPanner();
  high.connect(highFilter);highFilter.connect(windHighGain);windHighGain.connect(pan);pan.connect(wet);pan.connect(dry);high.start();
  const panLfo=ctx.createOscillator(),panDepth=ctx.createGain();panLfo.frequency.value=.031;panDepth.gain.value=.55;
  panLfo.connect(panDepth);panDepth.connect(pan.pan);panLfo.start();
 }
 // 阵风：每隔几秒挑一个新的风势目标，慢慢过渡过去（起落都很缓，像远处整片山坡上的风）
 function gust(){
  if(!on)return;
  const m=mix(),now=ctx.currentTime,strength=.55+Math.random()*.9,glide=2.5+Math.random()*4;
  windGain.gain.setTargetAtTime(m.wind*strength,now,glide/2);
  windHighGain.gain.setTargetAtTime(m.wind*.35*Math.max(0,strength-.6),now,glide/2);
  windFilter.frequency.setTargetAtTime(m.bright*(.8+strength*.35),now,glide/2);
  gustTimer=setTimeout(gust,(glide+2+Math.random()*5)*1000);
 }
 // 风铃一下：基音 + 非整数泛音（金属管的音色），柔和起音，长衰减
 function strike(note,amp,pan){
  const now=ctx.currentTime,f=midi(note)*(1+(Math.random()-.5)*.004),decay=4.5+Math.random()*2.5;
  const env=ctx.createGain();env.gain.setValueAtTime(0,now);env.gain.linearRampToValueAtTime(amp,now+.006);env.gain.exponentialRampToValueAtTime(.0001,now+decay);
  for(const [ratio,a,d] of [[1,1,1],[2.76,.32,.55],[5.4,.1,.3],[8.93,.04,.18]]){
   const osc=ctx.createOscillator(),g=ctx.createGain();osc.frequency.value=f*ratio;
   g.gain.setValueAtTime(a,now);g.gain.exponentialRampToValueAtTime(.0001,now+decay*d);
   osc.connect(g);g.connect(env);osc.start(now);osc.stop(now+decay+.05);
  }
  const p=ctx.createStereoPanner();p.pan.value=pan;env.connect(p);p.connect(wet);
  const d=ctx.createGain();d.gain.value=.4;p.connect(d);d.connect(dry);
 }
 // 一阵风铃：2～5 下，间隔不均，挂在同一个方向
 function chimes(){
  if(!on)return;
  const count=2+Math.floor(Math.random()*4),pan=Math.random()*1.4-.7,soft=state.view==='stars'?1.2:1;
  let t=0;
  for(let i=0;i<count;i++){
   t+=i?120+Math.random()*520:0;
   const note=CHIME_NOTES[Math.floor(Math.random()*CHIME_NOTES.length)];
   setTimeout(()=>{if(on)strike(note,(.018+Math.random()*.02)*soft,pan+(Math.random()-.5)*.2);},t);
  }
  const [a,b]=mix().chime;
  chimeTimer=setTimeout(chimes,(a+Math.random()*(b-a))*1000);
 }
 async function setOn(value){
  if(value===on)return;on=value;
  if(on&&!ctx)build();
  if(on){
   await ctx.resume();
   master.gain.cancelScheduledValues(ctx.currentTime);master.gain.setTargetAtTime(1.25,ctx.currentTime,1.2);
   gust();chimeTimer=setTimeout(chimes,2500+Math.random()*3000);
  }else if(ctx){
   clearTimeout(chimeTimer);clearTimeout(gustTimer);
   master.gain.cancelScheduledValues(ctx.currentTime);master.gain.setTargetAtTime(0,ctx.currentTime,.4);
   setTimeout(()=>{if(!on)ctx.suspend();},1800);
  }
  try{localStorage.setItem(STORAGE_KEY,on?'1':'0');}catch{}
  listeners.forEach(fn=>fn(on));
 }
 document.addEventListener('visibilitychange',()=>{if(!ctx||!on)return;document.hidden?ctx.suspend():ctx.resume();});
 return {
  get on(){return on;},
  toggle(){return setOn(!on);},
  setOn,
  onChange(fn){listeners.add(fn);},
  wantsOn(){try{return localStorage.getItem(STORAGE_KEY)==='1';}catch{return false;}},
  // 时刻、降雪、机位变化时调用：降雪变了立刻换一次风势，机位变了响一声轻铃
  setScene(next){
   const prev=state;state={...state,...next};
   if(!on)return;
   if(next.snow&&next.snow!==prev.snow){clearTimeout(gustTimer);gust();}
   if(next.view&&next.view!==prev.view)strike(state.view==='overview'?81:86,.022,0);
  },
  breathe(){
   if(!on)return;
   const now=ctx.currentTime,src=ctx.createBufferSource();src.buffer=brownLoop(2);
   const f=ctx.createBiquadFilter();f.type='lowpass';f.frequency.setValueAtTime(900,now);f.frequency.exponentialRampToValueAtTime(260,now+1.4);
   const g=ctx.createGain();g.gain.setValueAtTime(0,now);g.gain.linearRampToValueAtTime(.22,now+.25);g.gain.exponentialRampToValueAtTime(.0001,now+1.6);
   src.connect(f);f.connect(g);g.connect(dry);g.connect(wet);src.start(now);src.stop(now+1.7);
  },
  // 按钮反馈：极轻的一声短铃（正弦，有起音，不会有爆音）
  tick(){if(on)strike(93,.006,0);}
 };
}
