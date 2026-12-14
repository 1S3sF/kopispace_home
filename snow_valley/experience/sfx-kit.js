// 交互音效底座：点击、拆包这类短音效共用的发声入口，用 Web Audio 现场合成，不用音频文件。
// 音效有自己的开关（默认开，和背景音乐互不影响），偏好记在 localStorage['site-sfx']，'off' 表示关掉。
// 声音链：各音效 → 干声 + 长混响（营造空间感与余韵）→ 柔性限幅 → 输出。
import { createInstruments } from './music_themes/instruments.js';

const PREF_KEY = 'site-sfx';
const NOISE_SEC = 1;
const REVERB_SEC = 3.2;
const REVERB_CURVE = 2.6;
const REVERB_WET = 0.42;

const listeners = new Set();
let sfxOn = (() => { try { return localStorage.getItem(PREF_KEY) !== 'off'; } catch { return true; } })();

export const sfxPref = {
 get on() { return sfxOn; },
 setOn(value) {
  sfxOn = value;
  try { localStorage.setItem(PREF_KEY, value ? 'on' : 'off'); } catch (error) { console.warn('[sfx] 偏好未能保存', error); }
  listeners.forEach(fn => fn(sfxOn));
 },
 onChange(fn) { listeners.add(fn); }
};

function buildImpulse(ctx) {
 const len = ctx.sampleRate * REVERB_SEC, ir = ctx.createBuffer(2, len, ctx.sampleRate);
 for (let c = 0; c < 2; c++) {
  const d = ir.getChannelData(c);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, REVERB_CURVE);
 }
 return ir;
}

// 返回 play(compose)：compose({ctx, inst, out, now, sweep, swell, thump, shimmer, bloom}) 里排好要发的音；音效关着时什么也不做
const BREATH_CEILING = 1.5;
const FLANGE_START_SEC = 0.006;   // 飞掠镶边：延迟从 6ms 扫到 0.5ms
const FLANGE_END_SEC = 0.0005;
const FLANGE_FEEDBACK = 0.55;
const CRACKLE_TAIL = 0.05;        // 火星时间分布：最后时刻的密度约为开头的 5%   // 气声低通封顶 = 滤波最高频率的 1.5 倍
export function createSfxKit({ volume = 0.9 } = {}) {
 let ctx = null, out = null, wet = null, inst = null, noiseBuffer = null;
 function ensure() {
  if (ctx) return;
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -10; limiter.ratio.value = 6; limiter.attack.value = 0.003;
  limiter.connect(ctx.destination);
  out = ctx.createGain(); out.gain.value = volume; out.connect(limiter);
  const verb = ctx.createConvolver(); verb.buffer = buildImpulse(ctx);
  const verbGain = ctx.createGain(); verbGain.gain.value = REVERB_WET;
  wet = ctx.createGain(); wet.connect(verb).connect(verbGain).connect(limiter);
  out.connect(wet);
  inst = createInstruments(ctx);
  noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * NOISE_SEC, ctx.sampleRate);
  const d = noiseBuffer.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
 }
 const panTo = (dest, pan) => inst.panned(dest, pan);
 // 一段滤波噪声，中心频率从 from 滑到 to：撕纸、呼啸、翻卡的“唰”声都用它
 function sweep({ dest = out, at, dur, from, to, q = 1.2, level = 0.2, type = 'bandpass', pan = 0 }) {
  const src = ctx.createBufferSource(); src.buffer = noiseBuffer; src.loop = true;
  const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(from, at); f.frequency.exponentialRampToValueAtTime(to, at + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(level, at + Math.min(0.04, dur * 0.3)); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(f).connect(g).connect(pan ? panTo(dest, pan) : dest);
  src.start(at, Math.random() * (NOISE_SEC - 0.1)); src.stop(at + dur + 0.05);
 }
 // 渐强的噪声：从无到有、越来越亮，最后一刻戛然而止——揭晓前的“吸气”
 function swell({ dest = out, at, dur, from = 400, to = 6000, level = 0.16 }) {
  const src = ctx.createBufferSource(); src.buffer = noiseBuffer; src.loop = true;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.6;
  f.frequency.setValueAtTime(from, at); f.frequency.exponentialRampToValueAtTime(to, at + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(level, at + dur); g.gain.linearRampToValueAtTime(0, at + dur + 0.02);
  src.connect(f).connect(g).connect(dest);
  src.start(at); src.stop(at + dur + 0.05);
 }
 // 下沉的低频“咚”：正弦从 from 滑到 to
 function thump({ dest = out, at, from = 120, to = 48, dur = 0.28, level = 0.4 }) {
  const o = ctx.createOscillator(); o.frequency.setValueAtTime(from, at); o.frequency.exponentialRampToValueAtTime(to, at + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(level, at); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(dest); o.start(at); o.stop(at + dur + 0.05);
 }
 // 一串散落在左右声场的玻璃高音：星光、闪粉
 function shimmer({ notes, at, spread = 0.06, level = 0.07, decay = 2.4, partials }) {
  notes.forEach((note, i) => {
   const pan = Math.sin(i * 2.4) * 0.8;
   inst.strike({ dest: panTo(out, pan), note, at: at + i * spread + Math.random() * spread * 0.4, vel: 0.5 + Math.random() * 0.3, decay, partials, level });
  });
 }
 // 绽放和弦：每个音三只去谐锯齿波，低通从暗到亮迅速打开再慢慢合上，像光一下子铺满画面
 function bloom({ notes, at, dur = 2.6, level = 0.12, bright = 5200 }) {
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 2;
  f.frequency.setValueAtTime(500, at); f.frequency.exponentialRampToValueAtTime(bright, at + 0.18); f.frequency.exponentialRampToValueAtTime(900, at + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(level, at + 0.06); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  f.connect(g).connect(out);
  notes.forEach((note, i) => [-11, 0, 9].forEach(det => {
   const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 440 * Math.pow(2, (note - 69) / 12); o.detune.value = det;
   const p = inst.panned(f, (det / 11) * 0.7 + (i % 2 ? 0.1 : -0.1));
   const v = ctx.createGain(); v.gain.value = 1 / notes.length / 3;
   o.connect(v).connect(p); o.start(at); o.stop(at + dur + 0.05);
  }));
 }
 // 一口“气”：滤波噪声慢慢升起、慢慢散去（没有起头的冲击，也不会戛然而止），梦幻转场用
 function breath({ dest = out, at, attack = 0.4, release = 1.2, from = 300, to = 1800, q = 0.7, level = 0.08, pan = 0 }) {
  const src = ctx.createBufferSource(); src.buffer = noiseBuffer; src.loop = true;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q;
  f.frequency.setValueAtTime(from, at); f.frequency.exponentialRampToValueAtTime(to, at + attack + release);
  // 宽带通挡不住白噪声的高频“嘶”，再加一道低通封顶，让气声始终是暖的
  const soft = ctx.createBiquadFilter(); soft.type = 'lowpass'; soft.Q.value = 0.5; soft.frequency.value = Math.max(from, to) * BREATH_CEILING;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(level, at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + attack + release);
  src.connect(f).connect(soft).connect(g).connect(pan ? panTo(dest, pan) : dest);
  src.start(at, Math.random() * (NOISE_SEC - 0.1)); src.stop(at + attack + release + 0.05);
 }
 // 掠过的“嗖”：滤波噪声的中心频率从 from 滑到 to（多普勒感），声像从 panFrom 移到 panTo，
 // 音量在 peakAt（占时长的比例）处最大——流星、冷风从画面一侧掠到另一侧都用它
 function whoosh({ at, dur, from, to, panFrom = 0, panTo = 0, peakAt = 0.3, q = 1, level = 0.1 }) {
  const src = ctx.createBufferSource(); src.buffer = noiseBuffer; src.loop = true;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q;
  f.frequency.setValueAtTime(from, at); f.frequency.exponentialRampToValueAtTime(to, at + dur);
  const soft = ctx.createBiquadFilter(); soft.type = 'lowpass'; soft.Q.value = 0.5; soft.frequency.value = Math.max(from, to) * BREATH_CEILING;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(level, at + dur * peakAt); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  const p = ctx.createStereoPanner(); p.pan.setValueAtTime(panFrom, at); p.pan.linearRampToValueAtTime(panTo, at + dur);
  src.connect(f).connect(soft).connect(g).connect(p).connect(out);
  src.start(at, Math.random() * (NOISE_SEC - 0.1)); src.stop(at + dur + 0.05);
 }
 // 飞掠：在 whoosh 的基础上加一道镶边（flanger：一条延迟从 6ms 扫到 0.5ms 再与原声相加），
 // 梳状滤波随之滑动，听起来像东西真的从身边掠过（喷气式的“唰——”），而不是一阵静电；
 // 底下再垫一层低通噪声当“分量”，随主体一起起落
 function flyby({ at, dur, from, to, panFrom = 0, panTo = 0, peakAt = 0.6, level = 0.12, rumble = 0.5 }) {
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, at); env.gain.exponentialRampToValueAtTime(level, at + dur * peakAt); env.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  const p = ctx.createStereoPanner(); p.pan.setValueAtTime(panFrom, at); p.pan.linearRampToValueAtTime(panTo, at + dur);
  env.connect(p).connect(out);
  const src = ctx.createBufferSource(); src.buffer = noiseBuffer; src.loop = true;
  const band = ctx.createBiquadFilter(); band.type = 'bandpass'; band.Q.value = 0.9;
  band.frequency.setValueAtTime(from, at); band.frequency.exponentialRampToValueAtTime(to, at + dur);
  const delay = ctx.createDelay(0.02);
  delay.delayTime.setValueAtTime(FLANGE_START_SEC, at); delay.delayTime.exponentialRampToValueAtTime(FLANGE_END_SEC, at + dur);
  const feedback = ctx.createGain(); feedback.gain.value = FLANGE_FEEDBACK;
  src.connect(band); band.connect(env); band.connect(delay); delay.connect(feedback).connect(delay); delay.connect(env);
  const low = ctx.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 170; low.Q.value = 0.7;
  const lowGain = ctx.createGain(); lowGain.gain.value = rumble;
  src.connect(low).connect(lowGain).connect(env);
  src.start(at, Math.random() * (NOISE_SEC - 0.1)); src.stop(at + dur + 0.05);
 }
 // 炸开：极短的一声“啪”（低通噪声，3ms 起、约 0.14 秒落）+ 一团自然的低沉“噗”（低通 160Hz 的噪声，不用正弦滑音，避免像廉价底鼓）
 function burst({ at, level = 0.2, bright = 2200, body = 0.7, pan = 0 }) {
  const dest = pan ? panTo(out, pan) : out;
  const layer = (cutoff, attack, decay, gain) => {
   const src = ctx.createBufferSource(); src.buffer = noiseBuffer;
   const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff; f.Q.value = 0.6;
   const g = ctx.createGain();
   g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(gain, at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
   src.connect(f).connect(g).connect(dest);
   src.start(at, Math.random() * (NOISE_SEC - 0.6)); src.stop(at + attack + decay + 0.05);
  };
  layer(bright, 0.003, 0.14, level);
  layer(160, 0.006, 0.45, level * body);
 }
 // 火星：count 粒极短的噪声颗粒，前密后疏（指数分布），音高随时间从 from 降到 to（像火星在冷却），
 // 声像以 pan 为中心逐渐向两侧散开
 function crackle({ at, dur = 1.2, count = 36, from = 3200, to = 900, pan = 0, spread = 0.9, level = 0.05 }) {
  for (let i = 0; i < count; i++) {
   const t = -Math.log(1 - Math.random() * (1 - CRACKLE_TAIL)) / -Math.log(CRACKLE_TAIL);   // 0～1，越早越密
   const freq = from * Math.pow(to / from, t) * (0.85 + Math.random() * 0.3);
   const side = pan + (Math.random() - 0.5) * spread * (0.3 + t);
   inst.grain({ dest: panTo(out, Math.max(-1, Math.min(1, side))), at: at + t * dur, freq, q: 3, dur: 0.003 + Math.random() * 0.005, level: level * (1 - t * 0.7) });
  }
 }
 // 朦胧和弦：正弦与三角波轻微去谐，低通压住高频，慢起慢落，像一层雾气铺开
 function haze({ notes, at, attack = 0.5, release = 2.2, level = 0.06, bright = 1600 }) {
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.5; f.frequency.value = bright;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(level, at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + attack + release);
  f.connect(g).connect(out);
  notes.forEach((note, i) => [['sine', -6], ['triangle', 5]].forEach(([type, det]) => {
   const o = ctx.createOscillator(); o.type = type; o.frequency.value = 440 * Math.pow(2, (note - 69) / 12); o.detune.value = det;
   const v = ctx.createGain(); v.gain.value = 1 / notes.length / 2;
   o.connect(v).connect(inst.panned(f, (i / Math.max(1, notes.length - 1) - 0.5) * 0.8));
   o.start(at); o.stop(at + attack + release + 0.05);
  }));
 }
 return function play(compose) {
  if (!sfxOn) return;
  ensure();
  if (ctx.state !== 'running') ctx.resume();
  compose({ ctx, inst, out, now: ctx.currentTime + 0.01, sweep, swell, thump, shimmer, bloom, breath, haze, whoosh, flyby, burst, crackle });
 };
}
