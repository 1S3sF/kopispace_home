// 全景中枢的交互音效。中枢是梦幻的雪谷与星光，音色一律柔和：
// 没有低音冲击、没有清脆的“叮”，只用慢起慢落的气声（breath）与低通的朦胧和弦（haze）。
// 声音要带出状态：开 / 关一升一降，三颗水晶三个音高，抽到的卡越稀有和弦越开阔。
import { createSfxKit } from './sfx-kit.js';
import { siteMusic } from './site-music.js';
import { CROSS_METEOR_FLIGHTS } from './hub-backdrop-fx.js';

const FOCUS_GAP_MS = 220;                                   // 同一个视窗反复进出时，悬停声最短间隔
const FOCUS_TONE = { stars: 1200, roots: 550, interests: 800, finale: 1400, home: 700 };    // 每个视窗一个气声“颜色”
const CRYSTAL_NOTES = [74, 78, 81];                         // 三颗水晶：D、F#、A
const VIOLET_ON = [69, 74, 77, 81], VIOLET_OFF = [62, 69, 74];
const SUNRISE = [66, 71, 74, 78], NIGHT = [57, 62, 69];
const SNOW_BREATH = {
 light: { from: 1600, to: 800, level: 0.05, release: 0.9 },
 heavy: { from: 1400, to: 500, level: 0.09, release: 1.6 },
 none: { from: 1900, to: 1500, level: 0.025, release: 0.6 }
};
const RANK_NOTES = { 1: [69], 2: [71], 3: [74], 4: [74, 81], 5: [74, 78, 81, 86] };
const OPEN_HAZE = [62, 69, 74];
const ENTER_HAZE = [62, 69, 74, 78];
// 跨屏流星的航迹取自 hub-backdrop-fx.js 的 CROSS_METEOR_FLIGHTS：每颗流星一段掠过声，主流星到达时落点炸开
const METEOR_INHALE_SEC = 0.25;              // 落地前倒吸一口气的长度
const METEOR_GLOW = [62, 69, 76];             // 余晖：D、A、E 空五度叠置，淡而开阔

export function createHubSfx() {
 const play = createSfxKit({ volume: 0.85 });
 let lastFocus = 0, lastSlot = null;
 // 一个柔和的音：本音加高八度，慢起，低通压住高频——像光点亮，而不是按钮响
 const glow = (haze, notes, at, level = 0.07) => haze({ notes: notes.flatMap(n => [n, n + 12]), at, attack: 0.14, release: 1.4, level, bright: 2000 });
 return {
  focus(slot) {
   const now = performance.now();
   if (slot === lastSlot && now - lastFocus < FOCUS_GAP_MS) return;
   lastFocus = now; lastSlot = slot;
   // 终章视窗悬停时天上会划过一颗小流星：配一声远处的轻“嗖”
   if (slot === 'finale') {
    play(({ now: at, whoosh }) => whoosh({ at, dur: 0.6, from: 2600, to: 1100, panFrom: 0.1, panTo: 0.6, peakAt: 0.2, q: 1.2, level: 0.035 }));
    return;
   }
   const tone = FOCUS_TONE[slot] ?? 1200;
   play(({ now: at, breath }) => breath({ at, attack: 0.12, release: 0.5, from: tone * 0.7, to: tone, q: 1.2, level: 0.025 }));
  },
  // 进入子页 / 放大回首页：音乐闷住，一口气升起，铺开朦胧和弦
  enter() {
   siteMusic.muffle({ closeSec: 0.35, holdSec: 2, openSec: 1 });
   play(({ now, breath, haze }) => {
    breath({ at: now, attack: 0.35, release: 1, from: 300, to: 1800, level: 0.16 });
    haze({ notes: ENTER_HAZE, at: now + 0.15, attack: 0.4, release: 1.8, level: 0.09, bright: 1900 });
   });
  },
  style(violet) {
   play(({ now, breath, haze }) => {
    breath({ at: now, attack: 0.25, release: 0.9, from: violet ? 500 : 1600, to: violet ? 1600 : 500, level: 0.06 });
    haze({ notes: violet ? VIOLET_ON : VIOLET_OFF, at: now + 0.05, attack: 0.3, release: 1.6, level: 0.08, bright: violet ? 2200 : 1300 });
   });
  },
  sun(sunrise) {
   play(({ now, breath, haze }) => {
    breath({ at: now, attack: 0.35, release: 1.1, from: sunrise ? 400 : 1800, to: sunrise ? 1800 : 400, level: 0.06 });
    haze({ notes: sunrise ? SUNRISE : NIGHT, at: now + 0.08, attack: 0.4, release: 1.8, level: 0.08, bright: sunrise ? 2200 : 1100 });
   });
  },
  snow(mode) {
   const s = SNOW_BREATH[mode] ?? SNOW_BREATH.light;
   play(({ now, breath }) => breath({ at: now, attack: 0.2, release: s.release, from: s.from, to: s.to, q: 0.6, level: s.level }));
  },
  crystal(index) {
   play(({ now, haze }) => glow(haze, [CRYSTAL_NOTES[index % CRYSTAL_NOTES.length]], now));
  },
  // 轻点太空舱：一圈光波推出去，换到下一颗水晶
  podPulse(index) {
   play(({ now, breath, haze }) => {
    breath({ at: now, attack: 0.1, release: 0.7, from: 500, to: 1500, level: 0.05 });
    glow(haze, [CRYSTAL_NOTES[index % CRYSTAL_NOTES.length]], now + 0.06, 0.06);
   });
  },
  podLift() {
   play(({ now, breath }) => breath({ at: now, attack: 0.15, release: 0.6, from: 400, to: 900, level: 0.035 }));
  },
  podSettle() {
   play(({ now, breath }) => breath({ at: now, attack: 0.1, release: 0.7, from: 900, to: 400, level: 0.03 }));
  },
  packTear() {
   play(({ now, breath }) => breath({ at: now, attack: 0.08, release: 0.3, from: 1400, to: 2600, q: 1.4, level: 0.04 }));
  },
  packOpen(bestRank) {
   play(({ now, breath, haze }) => {
    breath({ at: now, attack: 0.12, release: 0.9, from: 600, to: 2000, level: 0.07 });
    haze({ notes: bestRank >= 5 ? [...OPEN_HAZE, 81, 86] : OPEN_HAZE, at: now + 0.05, attack: 0.25, release: 1.8, level: 0.07, bright: 2000 });
   });
  },
  cardReveal(rank) {
   play(({ now, haze }) => glow(haze, RANK_NOTES[rank] ?? RANK_NOTES[1], now, rank >= 4 ? 0.07 : 0.05));
  },
  // 点红杉画面散叶：一阵柔软的叶声从中间散开
  leaves() {
   play(({ now, breath }) => {
    breath({ at: now, attack: 0.06, release: 0.8, from: 1700, to: 600, q: 0.9, level: 0.05, pan: -0.3 });
    breath({ at: now + 0.05, attack: 0.06, release: 0.8, from: 1500, to: 550, q: 0.9, level: 0.05, pan: 0.3 });
   });
  },
  // 点中央沙盒（抓住雪谷转动）：一阵低低的山风
  sandbox() {
   play(({ now, breath }) => breath({ at: now, attack: 0.18, release: 0.8, from: 380, to: 820, q: 0.8, level: 0.06 }));
  },
  // 点终章视窗：主流星“唰——”地从左上飞掠到终章视窗（镶边多普勒 + 低沉分量），两颗伴星轻轻擦过；
  // 落地前 0.25 秒一口倒吸的气把劲蓄满，然后“啪”地炸开、低低一声“噗”，火星前密后疏、越落越低地四散，
  // 最后留一层很淡的空五度余晖。航迹取自 CROSS_METEOR_FLIGHTS，与画面同一份数据
  meteor(targetX = 0.75) {
   const land = Math.max(-0.8, Math.min(0.8, targetX * 2 - 1));
   play(({ now, flyby, swell, burst, crackle, haze }) => {
    for (const flight of CROSS_METEOR_FLIGHTS) {
     const panFrom = Math.max(-0.9, Math.min(0.9, flight.fromX * 2 - 1));
     flyby(flight.hero
      ? { at: now, dur: flight.dur + 0.06, from: 3000, to: 650, panFrom, panTo: land, peakAt: 0.8, level: 0.15, rumble: 0.6 }
      : { at: now + flight.delay, dur: flight.dur, from: 2800, to: 1200, panFrom, panTo: land, peakAt: 0.35, level: 0.045, rumble: 0 });
    }
    const hero = CROSS_METEOR_FLIGHTS.find(flight => flight.hero);
    const hit = now + hero.delay + hero.dur;
    swell({ at: hit - METEOR_INHALE_SEC, dur: METEOR_INHALE_SEC, from: 700, to: 3600, level: 0.07 });
    burst({ at: hit, level: 0.34, bright: 2200, body: 1, pan: land });
    crackle({ at: hit + 0.02, dur: 1.3, count: 52, from: 3000, to: 850, pan: land, spread: 1, level: 0.22 });
    haze({ notes: METEOR_GLOW, at: hit + 0.08, attack: 0.35, release: 2.2, level: 0.04, bright: 1500 });
   });
  }
 };
}
