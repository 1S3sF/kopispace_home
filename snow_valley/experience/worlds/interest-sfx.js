// 兴趣卡包的拆包音效：撕封口的“嘶啦”、卡包炸开的低音冲击与星光、发牌的左右“唰唰”、翻卡的“啪”，
// 以及按稀有度递进的揭晓音——普通卡清亮一声，金卡铃声琶音加光晕，传说卡先吸气蓄力，再低音轰鸣、和弦绽放、星光倾泻；
// 还有轻量的界面音：悬停卡包的锡箔轻响，收藏册开合、筛选、打开卡片、连续翻阅与木屋寄语。
import { createSfxKit } from '../sfx-kit.js';
import { PARTIALS } from '../music_themes/instruments.js';

const STAR_CASCADE = [84, 86, 88, 91, 93, 96, 98, 100, 103, 105, 108];   // C 大调五声，自下而上倾泻
const BURST_SPARKLE = [88, 91, 96, 100, 103];
const GOLD_ARP = [72, 76, 79, 84, 88, 91];
const GOLD_BLOOM = [60, 67, 72, 76];
const COSMIC_BLOOM = [48, 55, 62, 64, 71, 74];                        // Cmaj9 开放排列
const COSMIC_BELLS = [72, 76, 79, 83, 86];
const DEAL_DELAY_SEC = 0.085;                                          // 与 interest-motion.js 的发牌节奏对齐
const DEAL_STAGGER_SEC = 0.052;
const COSMIC_CHARGE_SEC = 0.44;                                        // = COSMIC_DEVOUR_MS
const TIER_NOTE = { withered: 74, sapling: 76, redwood: 79 };
const CHIP_NOTE = { all: 72, withered: 74, sapling: 76, redwood: 79, golden: 81, cosmic: 84 };   // 筛选标签按稀有度一级级升高
const ALBUM_OPEN_NOTES = [79, 83, 86];
const KEEPSAKE_NOTES = [74, 78, 81, 86, 90];

export function createPackSfx() {
 const play = createSfxKit({ volume: 0.9 });
 return {
  // 撕封口：随进度越撕越尖的一小段纸声，左右跟着撕口移动
  rip(progress) {
   play(({ now, sweep }) => {
    const f = 1500 + progress * 2800;
    sweep({ at: now, dur: 0.08, from: f, to: f * 1.5, q: 2.4, level: 0.15, pan: progress * 1.2 - 0.6 });
    sweep({ at: now, dur: 0.05, from: 6000, to: 7500, q: 3, level: 0.05, pan: progress * 1.2 - 0.6 });
   });
  },
  // 点了卡包却没划：塑封“沙沙”两下，提示去划开
  crinkle() {
   play(({ now, sweep }) => {
    for (let i = 0; i < 3; i++) sweep({ at: now + i * 0.06, dur: 0.05, from: 4200 + i * 600, to: 3000, q: 1.5, level: 0.08, pan: i - 1 });
   });
  },
  // 卡包炸开：低音冲击 + 上扬呼啸 + 星光，随后五张卡从左到右“唰”地飞出
  burst(cardCount) {
   play(({ now, sweep, thump, shimmer }) => {
    thump({ at: now, from: 150, to: 38, dur: 0.5, level: 0.6 });
    sweep({ at: now, dur: 0.5, from: 380, to: 5200, q: 0.8, level: 0.22 });
    sweep({ at: now, dur: 0.9, from: 9000, to: 4000, q: 0.6, level: 0.06, type: 'highpass' });
    shimmer({ notes: BURST_SPARKLE, at: now + 0.06, spread: 0.045, level: 0.08, decay: 2, partials: PARTIALS.glass });
    for (let i = 0; i < cardCount; i++) {
     const pan = cardCount > 1 ? (i / (cardCount - 1)) * 1.4 - 0.7 : 0;
     sweep({ at: now + DEAL_DELAY_SEC + i * DEAL_STAGGER_SEC, dur: 0.2, from: 3200, to: 900, q: 0.9, level: 0.11, pan });
    }
   });
  },
  // 翻卡起手：短促的“啪”；金卡带一小段上扬，传说卡吸气蓄力，越来越亮，揭晓那一刻戛然而止
  flip(tier) {
   play(({ now, sweep, thump, swell }) => {
    sweep({ at: now, dur: 0.09, from: 3600, to: 1800, q: 1.8, level: 0.14 });
    thump({ at: now, from: 280, to: 140, dur: 0.06, level: 0.12 });
    if (tier === 'golden') swell({ at: now, dur: 0.18, from: 1200, to: 5000, level: 0.07 });
    if (tier === 'cosmic') {
     swell({ at: now, dur: COSMIC_CHARGE_SEC, from: 250, to: 7000, level: 0.2 });
     thump({ at: now, from: 55, to: 45, dur: COSMIC_CHARGE_SEC, level: 0.25 });
    }
   });
  },
  // 揭晓：按稀有度递进
  reveal(tier) {
   play(({ inst, out, now, thump, sweep, shimmer, bloom }) => {
    if (tier === 'cosmic') {
     thump({ at: now, from: 110, to: 32, dur: 1.1, level: 0.75 });
     sweep({ at: now, dur: 1.6, from: 7000, to: 1200, q: 0.5, level: 0.1 });
     bloom({ notes: COSMIC_BLOOM, at: now, dur: 3.6, level: 0.16, bright: 6500 });
     COSMIC_BELLS.forEach((note, i) => inst.strike({ dest: out, note, at: now + 0.02 + i * 0.025, vel: 0.8, decay: 4, partials: PARTIALS.bell, level: 0.1 }));
     shimmer({ notes: STAR_CASCADE, at: now + 0.22, spread: 0.075, level: 0.075, decay: 3, partials: PARTIALS.glass });
    } else if (tier === 'golden') {
     thump({ at: now, from: 130, to: 55, dur: 0.45, level: 0.35 });
     bloom({ notes: GOLD_BLOOM, at: now, dur: 2.2, level: 0.08, bright: 4200 });
     GOLD_ARP.forEach((note, i) => inst.strike({ dest: out, note, at: now + i * 0.055, vel: 0.8, decay: 2.6, partials: PARTIALS.bell, level: 0.11 }));
     shimmer({ notes: STAR_CASCADE.slice(2, 8), at: now + 0.3, spread: 0.06, level: 0.05, decay: 2, partials: PARTIALS.glass });
    } else {
     const base = TIER_NOTE[tier] ?? 76;
     [base, base + 7, base + 12].forEach((note, i) => inst.strike({ dest: out, note, at: now + i * 0.035, vel: 0.65, decay: 1.6, partials: PARTIALS.marimba, level: 0.12 }));
     shimmer({ notes: [base + 19, base + 24], at: now + 0.08, spread: 0.05, level: 0.04, decay: 1.4, partials: PARTIALS.glass });
    }
   });
  },
  // 鼠标移到卡包上：锡箔“沙”一下 + 一声很轻的玻璃音，告诉访客“你正看着它”
  hoverPack() {
   play(({ inst, out, now, sweep }) => {
    sweep({ at: now, dur: 0.16, from: 5200, to: 7600, q: 2, level: 0.035 });
    inst.strike({ dest: out, note: 91, at: now + 0.03, vel: 0.4, decay: 0.9, partials: PARTIALS.glass, level: 0.03 });
   });
  },
  // 收藏册打开：书页“唰”开 + 三声上行铃音；收起：反向下滑
  album(open) {
   play(({ now, sweep, thump, shimmer }) => {
    sweep({ at: now, dur: 0.32, from: open ? 900 : 3800, to: open ? 4200 : 800, q: 1, level: 0.1 });
    thump({ at: now + 0.04, from: 180, to: 90, dur: 0.16, level: 0.1 });
    if (open) shimmer({ notes: ALBUM_OPEN_NOTES, at: now + 0.08, spread: 0.06, level: 0.05, decay: 1.4, partials: PARTIALS.bell });
   });
  },
  // 点筛选标签：一声木琴，音高随稀有度
  chip(tier) {
   play(({ inst, out, now }) => {
    inst.strike({ dest: out, note: CHIP_NOTE[tier] ?? 72, at: now, vel: 0.6, decay: 0.8, partials: PARTIALS.marimba, level: 0.09 });
   });
  },
  // 在收藏册里打开一张卡：卡片被拿起的“唰”+ 该稀有度的一个音
  openCard(tier) {
   play(({ inst, out, now, sweep }) => {
    sweep({ at: now, dur: 0.22, from: 1400, to: 5200, q: 1.3, level: 0.09 });
    inst.strike({ dest: out, note: (CHIP_NOTE[tier] ?? 76) + 12, at: now + 0.06, vel: 0.55, decay: 1.4, partials: PARTIALS.glass, level: 0.06 });
   });
  },
  // 连续翻阅：按方向在左右声场“唰”一下
  stepCard(direction) {
   play(({ now, sweep }) => {
    sweep({ at: now, dur: 0.18, from: 2200, to: 5600, q: 1.6, level: 0.09, pan: direction > 0 ? 0.5 : -0.5 });
   });
  },
  // 关掉卡片详情或寄语：轻轻放下
  putDown() {
   play(({ now, sweep, thump }) => {
    sweep({ at: now, dur: 0.2, from: 3600, to: 900, q: 1.2, level: 0.06 });
    thump({ at: now + 0.1, from: 160, to: 80, dur: 0.12, level: 0.07 });
   });
  },
  keepsake() {
   play(({ now, shimmer, swell }) => {
    swell({ at: now, dur: 0.35, from: 600, to: 4800, level: 0.06 });
    shimmer({ notes: KEEPSAKE_NOTES, at: now + 0.35, spread: 0.08, level: 0.06, decay: 2.4, partials: PARTIALS.bell });
   });
  }
 };
}
