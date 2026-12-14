// 画面随音乐律动：读低音能量，平滑后写到元素的 --pulse（0～1），CSS 用它让光与粒子跟着“呼吸”。
//   · createBassPulse(target)：调用方每帧调 sample()（首页飘雪自带动画循环时用）；
//   · runBassPulse(target)：自带循环，音乐在播时跑、停了归零（木屋这类没有现成循环的页面用）。
import { siteMusic } from './site-music.js';

const BASS_FLOOR = 195;                // 低音段读数低于它视为没有冲击（实测「序章」约 150～239、中位 209；「林间」约 140～250、中位 179）
const BASS_RANGE = 35;
const PULSE_ATTACK = 0.55;             // 冲击来时跟得快
const PULSE_RELEASE = 0.08;            // 退去时慢慢落

export function createBassPulse(target) {
 const bins = new Uint8Array(32);
 let pulse = 0;
 return {
  sample() {
   const bass = siteMusic.readSpectrum(bins) ? Math.max(0, Math.min(1, (bins[0] - BASS_FLOOR) / BASS_RANGE)) : 0;
   pulse += (bass - pulse) * (bass > pulse ? PULSE_ATTACK : PULSE_RELEASE);
   target.style.setProperty('--pulse', pulse.toFixed(3));
   return pulse;
  }
 };
}

export function runBassPulse(target) {
 const pulse = createBassPulse(target);
 let frame = 0;
 const tick = () => { pulse.sample(); frame = siteMusic.on ? requestAnimationFrame(tick) : 0; };
 const sync = () => {
  if (siteMusic.on && !frame) frame = requestAnimationFrame(tick);
  if (!siteMusic.on) target.style.setProperty('--pulse', '0');
 };
 siteMusic.onChange(sync);
 sync();
}
