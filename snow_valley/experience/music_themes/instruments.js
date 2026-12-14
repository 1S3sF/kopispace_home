// 合成乐器库：各曲风共用的音色，全部由 Web Audio 振荡器与噪声现场合成，不使用音频文件。
// 每个乐器只把声音接到调用方给的 dest（曲风自己的混音节点），不碰播放器的其余部分。

export const midi=n=>440*Math.pow(2,(n-69)/12);

// 固定种子的随机数：同一段落序号永远生成同一句，换页后接得上
export function seeded(n){let a=(n*2654435761)>>>0;return()=>{a=a+0x6D2B79F5>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};}

// 泛音表：[频率倍数, 相对音量, 衰减时间倍数]
export const PARTIALS={
 bell:[[1,1,1],[2,.28,.6],[3.01,.08,.35],[4.2,.05,.25]],      // 八音盒铃
 marimba:[[1,1,1],[3.93,.18,.25],[9.2,.04,.1]],              // 木琴/马林巴
 glass:[[1,1,1],[2.76,.3,.4],[5.4,.1,.2]],                   // 玻璃、星光
 piano:[[1,1,1],[2,.45,.7],[3,.2,.45],[4,.1,.3],[5,.05,.2]]  // 柔和钢琴
};

const XFADE=3;               // 和声垫起落的秒数
const CURVE_POINTS=64;
const SWELL_IN=new Float32Array(CURVE_POINTS),SWELL_OUT=new Float32Array(CURVE_POINTS);
for(let i=0;i<CURVE_POINTS;i++){const t=i/(CURVE_POINTS-1);SWELL_IN[i]=Math.sin(t*Math.PI/2);SWELL_OUT[i]=Math.cos(t*Math.PI/2);}
const SILENT=.0001;
const NOISE_SEC=1;

export function createInstruments(ctx){
 let noise=null;
 const noiseBuffer=()=>{
  if(noise)return noise;
  noise=ctx.createBuffer(1,ctx.sampleRate*NOISE_SEC,ctx.sampleRate);
  const d=noise.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
  return noise;
 };

 // 等功率升起 / 落下：前后两段的 cos 与 sin 叠在一起，总能量恒定；曲线之间留 2 毫秒，避免自动化区间重叠
 function swell(param,{at,dur,peak}){
  const hold=Math.max(XFADE+.004,dur);
  param.setValueCurveAtTime(SWELL_IN.map(v=>v*peak),at,XFADE);
  param.setValueAtTime(peak,at+XFADE+.002);
  param.setValueCurveAtTime(SWELL_OUT.map(v=>v*peak),at+hold,XFADE);
  return at+hold+XFADE;
 }
 // 和声垫：每个音几只轻微去谐的振荡器，与下一段交叉淡化
 function pad({dest,notes,at,dur,type='sawtooth',detunes=[-7,6],level=.16}){
  const env=ctx.createGain();const end=swell(env.gain,{at,dur,peak:1});env.connect(dest);
  for(const n of notes)for(const det of detunes){
   const o=ctx.createOscillator();o.type=type;o.frequency.value=midi(n);o.detune.value=det;
   const g=ctx.createGain();g.gain.value=level/notes.length;o.connect(g).connect(env);
   o.start(at);o.stop(end+.1);
  }
 }
 // 持续低音：随和弦一起交叉淡化
 function drone({dest,note,at,dur,level=.2,type='sine'}){
  const o=ctx.createOscillator();o.type=type;o.frequency.value=midi(note);
  const g=ctx.createGain();const end=swell(g.gain,{at,dur,peak:level});
  o.connect(g).connect(dest);o.start(at);o.stop(end+.1);
 }
 // 敲击类（铃、木琴、玻璃、钢琴）：基音加泛音，各自指数衰减
 function strike({dest,note,at,vel=1,decay=2.8,partials=PARTIALS.bell,level=.2}){
  const f=midi(note),out=ctx.createGain();out.gain.value=level*vel;out.connect(dest);
  for(const [mult,amp,d] of partials){
   const o=ctx.createOscillator();o.frequency.value=f*mult;
   const g=ctx.createGain();g.gain.setValueAtTime(0,at);g.gain.linearRampToValueAtTime(amp,at+.008);g.gain.exponentialRampToValueAtTime(SILENT,at+decay*d);
   o.connect(g).connect(out);o.start(at);o.stop(at+decay*d+.05);
  }
 }
 // 短音：一个振荡器，快起、指数衰减（琶音、脉冲低音）
 function blip({dest,note,at,dur,type='square',level=.05}){
  const o=ctx.createOscillator();o.type=type;o.frequency.value=midi(note);
  const g=ctx.createGain();g.gain.setValueAtTime(0,at);g.gain.linearRampToValueAtTime(level,at+.005);g.gain.exponentialRampToValueAtTime(SILENT,at+dur);
  o.connect(g).connect(dest);o.start(at);o.stop(at+dur+.05);
 }
 // 拨弦：锯齿波经低通，截止频率迅速落下，像吉他或竖琴
 function pluck({dest,note,at,vel=1,decay=1.6,bright=3200,level=.09}){
  const o=ctx.createOscillator();o.type='sawtooth';o.frequency.value=midi(note);
  const f=ctx.createBiquadFilter();f.type='lowpass';f.Q.value=.8;
  f.frequency.setValueAtTime(bright,at);f.frequency.exponentialRampToValueAtTime(380,at+decay*.6);
  const g=ctx.createGain();g.gain.setValueAtTime(0,at);g.gain.linearRampToValueAtTime(level*vel,at+.004);g.gain.exponentialRampToValueAtTime(SILENT,at+decay);
  o.connect(f).connect(g).connect(dest);o.start(at);o.stop(at+decay+.05);
 }
 // 噪声颗粒：带通滤波的短促噪声（数据滴答、柴火噼啪）
 function grain({dest,at,freq,q=4,dur=.04,level=.05}){
  const src=ctx.createBufferSource();src.buffer=noiseBuffer();
  const f=ctx.createBiquadFilter();f.type='bandpass';f.frequency.value=freq;f.Q.value=q;
  const g=ctx.createGain();g.gain.setValueAtTime(level,at);g.gain.exponentialRampToValueAtTime(SILENT,at+dur);
  src.connect(f).connect(g).connect(dest);src.start(at,Math.random()*(NOISE_SEC-dur-.01),dur+.01);
 }
 // 声像：返回一个接到 dest 的 StereoPanner
 function panned(dest,pan){const p=ctx.createStereoPanner();p.pan.value=pan;p.connect(dest);return p;}
 // 慢速呼吸的低通滤波（LFO 调制截止频率），返回滤波器和停止函数
 function breathingFilter({dest,base,depth,rate,q=.4}){
  const f=ctx.createBiquadFilter();f.type='lowpass';f.frequency.value=base;f.Q.value=q;f.connect(dest);
  const lfo=ctx.createOscillator(),amt=ctx.createGain();lfo.frequency.value=rate;amt.gain.value=depth;
  lfo.connect(amt).connect(f.frequency);lfo.start();
  return {node:f,stop:()=>lfo.stop()};
 }
 return {pad,drone,strike,blip,pluck,grain,panned,breathingFilter};
}
