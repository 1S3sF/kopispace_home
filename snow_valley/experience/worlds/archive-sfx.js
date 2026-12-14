// 木屋互动音效：小猫的呼噜与一声“喵”、壁炉添柴的呼啦声与噼啪、开关灯的“咔哒”；
// 放大镜：拿起/放下的玻璃声，每找到一处线索响一串逐次升高的星光，三处找齐时铺开一个和弦；
// 纸面：简历/档案册展开与收回、翻页（按方向在左右声场），以及走进项目空间的转场。
import { createSfxKit } from '../sfx-kit.js';

const PURR_SEC = 1.1;
const PURR_RATE = 24;              // 呼噜的颤动频率（Hz）
const MEOW_SEC = 0.5;
const DISCOVER_NOTES = [[74, 78, 81], [76, 81, 83], [78, 83, 86]];   // D 大调五声音阶，每多找到一处就高一级
const FOUND_CHORD = [62, 66, 69, 74, 78];                            // 找齐：Dmaj9 铺开
const FOUND_SPARKLE = [86, 88, 90, 93, 95, 98];

export function createCabinSfx() {
 const play = createSfxKit({ volume: 0.8 });
 return {
  cat() {
   play(({ ctx, out, now, sweep }) => {
    // 呼噜：低频噪声被 24Hz 的颤动调制
    const tremolo = ctx.createGain(); tremolo.gain.value = 0.5;   // 0.5 ± 0.5：音量在 0～1 之间颤动
    const lfo = ctx.createOscillator(), depth = ctx.createGain();
    lfo.frequency.value = PURR_RATE; depth.gain.value = 0.5;
    lfo.connect(depth).connect(tremolo.gain); lfo.start(now); lfo.stop(now + PURR_SEC + 0.1);
    tremolo.connect(out);
    sweep({ dest: tremolo, at: now, dur: PURR_SEC, from: 180, to: 140, q: 1.4, level: 0.5, type: 'lowpass' });
    // 喵：锯齿波经共振滤波，音高先扬后落
    const at = now + 0.25;
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(520, at); o.frequency.linearRampToValueAtTime(760, at + MEOW_SEC * 0.35); o.frequency.exponentialRampToValueAtTime(480, at + MEOW_SEC);
    const formant = ctx.createBiquadFilter(); formant.type = 'bandpass'; formant.Q.value = 5;
    formant.frequency.setValueAtTime(900, at); formant.frequency.linearRampToValueAtTime(1500, at + MEOW_SEC * 0.4); formant.frequency.linearRampToValueAtTime(1000, at + MEOW_SEC);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.12, at + 0.06); g.gain.exponentialRampToValueAtTime(0.0001, at + MEOW_SEC);
    o.connect(formant).connect(g).connect(out); o.start(at); o.stop(at + MEOW_SEC + 0.05);
   });
  },
  fire() {
   play(({ inst, out, now, sweep, thump }) => {
    thump({ dest: out, at: now, from: 90, to: 50, dur: 0.3, level: 0.25 });
    sweep({ dest: out, at: now, dur: 0.7, from: 300, to: 1400, q: 0.7, level: 0.18 });
    for (let i = 0; i < 9; i++) inst.grain({ dest: out, at: now + 0.12 + Math.random() * 1.4, freq: 1500 + Math.random() * 2500, q: 1.2, dur: 0.015 + Math.random() * 0.03, level: 0.08 + Math.random() * 0.08 });
   });
  },
  // 开关灯：开是清脆的“咔哒”，关略低沉
  toggle(on) {
   play(({ inst, out, now, thump }) => {
    inst.grain({ dest: out, at: now, freq: on ? 3800 : 2400, q: 6, dur: 0.02, level: 0.22 });
    thump({ dest: out, at: now + 0.012, from: on ? 420 : 300, to: on ? 260 : 180, dur: 0.05, level: 0.12 });
   });
  },
  // 拿起放大镜：一声上扬的玻璃“叮”；放下：轻轻下沉
  lens(on) {
   play(({ inst, out, now, sweep }) => {
    sweep({ at: now, dur: 0.35, from: on ? 900 : 3600, to: on ? 4200 : 700, q: 2.2, level: 0.06 });
    inst.strike({ dest: out, note: on ? 93 : 86, at: now + 0.05, vel: 0.5, decay: 1.4, level: 0.05 });
   });
  },
  // 找到第 count 处线索（从 1 起）
  discover(count) {
   play(({ now, shimmer, thump }) => {
    thump({ at: now, from: 150, to: 70, dur: 0.35, level: 0.14 });
    shimmer({ notes: DISCOVER_NOTES[(count - 1) % DISCOVER_NOTES.length], at: now + 0.02, spread: 0.07, level: 0.09, decay: 2.2 });
   });
  },
  allFound() {
   play(({ now, swell, bloom, shimmer }) => {
    swell({ at: now, dur: 0.5, from: 500, to: 5000, level: 0.08 });
    bloom({ notes: FOUND_CHORD, at: now + 0.5, dur: 3.4, level: 0.1, bright: 4200 });
    shimmer({ notes: FOUND_SPARKLE, at: now + 0.55, spread: 0.09, level: 0.06, decay: 2.8 });
   });
  },
  // 纸面展开（open=true）或收回：一阵纸张摩擦的“唰”，落定时一声闷响
  paper(open) {
   play(({ now, sweep, thump }) => {
    sweep({ at: now, dur: 0.42, from: open ? 700 : 3400, to: open ? 3600 : 600, q: 0.9, level: 0.13 });
    thump({ at: now + (open ? 0.32 : 0.28), from: 140, to: 60, dur: 0.22, level: 0.12 });
   });
  },
  // 翻页：direction>0 往右翻，声音从右扫到左
  pageFlip(direction) {
   play(({ inst, out, now, sweep }) => {
    sweep({ at: now, dur: 0.3, from: 1100, to: 4600, q: 1.1, level: 0.11, pan: direction > 0 ? 0.45 : -0.45 });
    sweep({ at: now + 0.16, dur: 0.24, from: 3800, to: 900, q: 1, level: 0.08, pan: direction > 0 ? -0.45 : 0.45 });
    inst.grain({ dest: out, at: now + 0.36, freq: 2200, q: 3, dur: 0.02, level: 0.08 });
   });
  },
  // 从简历走进项目空间：低沉下沉 + 慢慢升起的风
  toProject() {
   play(({ now, thump, swell }) => {
    thump({ at: now, from: 90, to: 32, dur: 1, level: 0.4 });
    swell({ at: now + 0.1, dur: 0.9, from: 260, to: 3200, level: 0.09 });
   });
  }
 };
}
