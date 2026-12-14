// 声音：原创的红杉林氛围音乐，全部由 Web Audio 实时合成（不使用任何外部音频，也不搬用参考站的音乐）。
//   · 和声垫：温暖的去谐和弦，四个和弦缓慢循环（Dmaj9 → Bm11 → Gmaj7 → Asus2），低通滤波缓慢呼吸；
//   · 水滴：偶尔落下的高音钟声，五声音阶，带长混响；
//   · 林风：滤波噪声，随滚动速度变大（与前景红杉叶的“滚动带风”呼应）；
//   · 交互音：按钮悬停的木质轻敲、叶子抖落的沙沙声、年轮脉冲的低频共鸣。
// 默认开启；浏览器不允许自动播放，所以在访客第一次点击或按键时出声。顶栏按钮可关，偏好记在本机（localStorage，'0' 为关）。
// 以后若有授权音乐文件，把 MUSIC_SRC 设为文件路径（相对 roots.html），会改为播放该文件，交互音照旧。

const MUSIC_SRC='';
const STORAGE_KEY='redwood-sound-on';
const CHORDS=[[38,45,54,61,64],[35,42,50,57,64],[31,38,47,54,62],[33,40,47,52,59]];   // MIDI 音高
const DROPS=[74,76,78,81,83,86,88,90];                                                // D 大调五声音阶高音
const midi=n=>440*Math.pow(2,(n-69)/12);

export function createSound(){
 let ctx=null,master,dry,wet,windGain,windFilter,musicEl=null,on=false,chordTimer=0,dropTimer=0,chordIndex=0;
 const listeners=new Set();

 function build(){
  ctx=new (window.AudioContext||window.webkitAudioContext)();
  master=ctx.createGain();master.gain.value=0;master.connect(ctx.destination);
  // 混响：生成一段衰减的立体声噪声作为冲激响应（约 3.5 秒，像林间的空旷感）
  const reverb=ctx.createConvolver(),length=ctx.sampleRate*3.5,impulse=ctx.createBuffer(2,length,ctx.sampleRate);
  for(let c=0;c<2;c++){const data=impulse.getChannelData(c);for(let i=0;i<length;i++)data[i]=(Math.random()*2-1)*Math.pow(1-i/length,2.6);}
  reverb.buffer=impulse;
  dry=ctx.createGain();dry.gain.value=.55;wet=ctx.createGain();wet.gain.value=.7;
  dry.connect(master);wet.connect(reverb);reverb.connect(master);
  // 林风：循环噪声 → 带通滤波（中心频率缓慢漂移）→ 很小的音量
  const noise=ctx.createBuffer(1,ctx.sampleRate*4,ctx.sampleRate),nd=noise.getChannelData(0);
  let last=0;for(let i=0;i<nd.length;i++){last=(last+.02*(Math.random()*2-1))/1.02;nd[i]=last*3.5;}   // 偏低频的“棕噪声”
  const source=ctx.createBufferSource();source.buffer=noise;source.loop=true;
  windFilter=ctx.createBiquadFilter();windFilter.type='bandpass';windFilter.frequency.value=520;windFilter.Q.value=.7;
  windGain=ctx.createGain();windGain.gain.value=.05;
  source.connect(windFilter);windFilter.connect(windGain);windGain.connect(dry);windGain.connect(wet);source.start();
  const lfo=ctx.createOscillator(),lfoDepth=ctx.createGain();lfo.frequency.value=.07;lfoDepth.gain.value=220;
  lfo.connect(lfoDepth);lfoDepth.connect(windFilter.frequency);lfo.start();
  if(MUSIC_SRC){
   musicEl=new Audio(MUSIC_SRC);musicEl.loop=true;musicEl.crossOrigin='anonymous';
   const track=ctx.createMediaElementSource(musicEl);track.connect(master);
  }
 }

 // 一个和弦：每个音两只略微去谐的振荡器 → 低通 → 慢起慢收的包络
 function playChord(){
  const now=ctx.currentTime,notes=CHORDS[chordIndex++%CHORDS.length],duration=9.5;
  const filter=ctx.createBiquadFilter();filter.type='lowpass';filter.Q.value=.4;
  filter.frequency.setValueAtTime(500,now);filter.frequency.linearRampToValueAtTime(1500,now+4.5);filter.frequency.linearRampToValueAtTime(650,now+duration);
  const env=ctx.createGain();env.gain.setValueAtTime(0,now);env.gain.linearRampToValueAtTime(.085,now+3.2);env.gain.setValueAtTime(.085,now+duration-4);env.gain.linearRampToValueAtTime(0,now+duration);
  filter.connect(env);env.connect(dry);env.connect(wet);
  for(const [i,n] of notes.entries()){
   for(const detune of [-7,6]){
    const osc=ctx.createOscillator();osc.type=i===0?'sine':'triangle';osc.frequency.value=midi(n);osc.detune.value=detune;
    const g=ctx.createGain();g.gain.value=i===0?.55:.32/(1+i*.25);
    osc.connect(g);g.connect(filter);osc.start(now);osc.stop(now+duration+.1);
   }
  }
 }
 // 水滴：正弦 + 2.76 倍泛音，短促衰减，大部分送进混响
 function playDrop(){
  const now=ctx.currentTime,f=midi(DROPS[Math.floor(Math.random()*DROPS.length)]);
  const env=ctx.createGain();env.gain.setValueAtTime(0,now);env.gain.linearRampToValueAtTime(.05,now+.01);env.gain.exponentialRampToValueAtTime(.0001,now+2.4);
  for(const [mult,amp] of [[1,1],[2.76,.25]]){const osc=ctx.createOscillator();osc.frequency.value=f*mult;const g=ctx.createGain();g.gain.value=amp;osc.connect(g);g.connect(env);osc.start(now);osc.stop(now+2.5);}
  const pan=ctx.createStereoPanner();pan.pan.value=Math.random()*1.4-.7;env.connect(pan);pan.connect(wet);
  const d=ctx.createGain();d.gain.value=.3;pan.connect(d);d.connect(dry);
 }
 function schedule(){
  if(!on||MUSIC_SRC)return;
  playChord();chordTimer=setTimeout(schedule,8000);
 }
 function scheduleDrops(){
  if(!on)return;
  playDrop();dropTimer=setTimeout(scheduleDrops,1800+Math.random()*4200);
 }

 // 交互音（只在声音开启时发声）
 function burst({type='bandpass',freq=2600,q=1.2,length=.5,gain=.12}){
  const now=ctx.currentTime,buffer=ctx.createBuffer(1,ctx.sampleRate*length,ctx.sampleRate),d=buffer.getChannelData(0);
  for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/d.length,2);
  const src=ctx.createBufferSource();src.buffer=buffer;const f=ctx.createBiquadFilter();f.type=type;f.frequency.value=freq;f.Q.value=q;
  const g=ctx.createGain();g.gain.value=gain;src.connect(f);f.connect(g);g.connect(dry);g.connect(wet);src.start(now);
 }
 const sfx={
  // 木质轻敲：短促的低频正弦 + 一点点噪声
  tick(){if(!on)return;const now=ctx.currentTime,osc=ctx.createOscillator(),g=ctx.createGain();osc.frequency.setValueAtTime(720,now);osc.frequency.exponentialRampToValueAtTime(380,now+.08);
   g.gain.setValueAtTime(.05,now);g.gain.exponentialRampToValueAtTime(.0001,now+.12);osc.connect(g);g.connect(dry);osc.start(now);osc.stop(now+.13);burst({freq:1800,q:3,length:.05,gain:.04});},
  rustle(){if(on)burst({freq:3200,q:.8,length:.7,gain:.1});},
  // 年轮脉冲：低沉的木琴般共鸣
  resonate(){if(!on)return;const now=ctx.currentTime;for(const [f,a] of [[110,.12],[165,.06],[247,.03]]){const osc=ctx.createOscillator(),g=ctx.createGain();osc.frequency.value=f;
   g.gain.setValueAtTime(0,now);g.gain.linearRampToValueAtTime(a,now+.02);g.gain.exponentialRampToValueAtTime(.0001,now+2.6);osc.connect(g);g.connect(dry);g.connect(wet);osc.start(now);osc.stop(now+2.7);}}
 };

 async function setOn(value){
  try{localStorage.setItem(STORAGE_KEY,value?'1':'0');}catch{}
  if(value===on)return;on=value;
  if(on&&!ctx)build();
  if(on){
   await ctx.resume();
   master.gain.cancelScheduledValues(ctx.currentTime);master.gain.setTargetAtTime(1.45,ctx.currentTime,.8);
   if(musicEl)musicEl.play().catch(()=>{});else schedule();
   scheduleDrops();
  }else if(ctx){
   clearTimeout(chordTimer);clearTimeout(dropTimer);
   master.gain.cancelScheduledValues(ctx.currentTime);master.gain.setTargetAtTime(0,ctx.currentTime,.35);
   musicEl?.pause();
   setTimeout(()=>{if(!on)ctx.suspend();},1500);
  }
  listeners.forEach(fn=>fn(on));
 }
 // 页面切到后台时暂停，回来后按原状态恢复
 document.addEventListener('visibilitychange',()=>{if(!ctx||!on)return;document.hidden?ctx.suspend():ctx.resume();});

 return {
  ...sfx,
  get on(){return on;},
  toggle(){return setOn(!on);},
  setOn,
  onChange(fn){listeners.add(fn);},
  // 滚动越快风越大；停下后回到微风
  setWind(speed){if(!ctx||!on)return;windGain.gain.setTargetAtTime(.05+Math.min(1,Math.abs(speed))*.32,ctx.currentTime,.25);},
  wantsOn(){try{return localStorage.getItem(STORAGE_KEY)!=='0';}catch{return true;}}
 };
}
