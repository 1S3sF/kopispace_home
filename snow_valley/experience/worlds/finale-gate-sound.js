// 星门按钮的交互音效（首页「进入世界」、山谷、星空树、终章共用，由 finale-gate.js 的 bindGate 挂上）。
// 风格要梦幻、克制：没有冲击、没有低音轰鸣、没有清脆的“叮”，只用慢起慢落的气声与朦胧和弦。
//   · 鼠标悬停：一口很轻的气声，像星门在呼吸；
//   · 启程（gate:launch）：气声随流星一路升起，落点处铺开一层朦胧和弦，背景音乐同时被“闷住”，
//     像穿过暗场去往下一个世界。时间点由 finale-gate.js 传入的 LAUNCH_TIMING 决定，与画面同一份数据。
import { createSfxKit } from '../sfx-kit.js';
import { siteMusic } from '../site-music.js';

const LAUNCH_HAZE = [62, 69, 74, 78, 81];        // Dadd9 开放排列

const play = createSfxKit({ volume: 0.85 });
const sfx = {
 hover() {
  play(({ now, breath }) => breath({ at: now, attack: 0.14, release: 0.55, from: 600, to: 1300, q: 1, level: 0.03 }));
 },
 launch(timing) {
  const arrive = timing.flashMs / 1000;
  play(({ now, breath, haze }) => {
   breath({ at: now, attack: 0.6, release: 1.4, from: 300, to: 2000, level: 0.24 });
   haze({ notes: LAUNCH_HAZE, at: now + arrive, attack: 0.7, release: 2.4, level: 0.15, bright: 2000 });
  });
 }
};

// timing：finale-gate.js 的 LAUNCH_TIMING（meteorMs / flashMs / navigateMs）
export function bindGateSound(gate, timing) {
 gate.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse') sfx.hover(); });
 gate.addEventListener('gate:launch', () => {
  siteMusic.muffle({ closeSec: 0.5, holdSec: timing.navigateMs / 1000, openSec: 1 });   // 一直闷到跳转，到新页面自然换成那边的音乐
  sfx.launch(timing);
 });
}
