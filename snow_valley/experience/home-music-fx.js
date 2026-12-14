// 首页的音乐联动：
//   · bindHomeSound：底部控制区的「SOUND」控件——九根细条读真实频谱跳动，点击开关音乐；
//     没出声之前（浏览器在等访客第一次点击）细条照样轻轻起伏、显示 ON，表示音乐已经就位；
//   · playSceneShift：两幕切换时，音乐先“闷住”再打开，配一阵分方向的冷风与暗低音。
import { siteMusic } from './site-music.js';
import { createSfxKit } from './sfx-kit.js';

const BAR_BINS = [0, 1, 1, 2, 3, 4, 6, 8, 11];   // 九根条各取一个频段（64 点 FFT，每段约 750Hz），低频在左
const BAR_MIN = 0.16;

const bins = new Uint8Array(32);

export function bindHomeSound() {
 const button = document.querySelector('.home-sound');
 if (!button) return;
 const bars = [...button.querySelectorAll('.hs-wave i')];
 const state = button.querySelector('.hs-state');
 let frame = 0;
 const sync = () => {
  const armed = !siteMusic.on && siteMusic.wanted;
  button.setAttribute('aria-pressed', String(siteMusic.on));
  button.toggleAttribute('data-armed', armed);
  state.textContent = siteMusic.on || armed ? 'ON' : 'OFF';
  const title = siteMusic.title || '序章';
  button.setAttribute('aria-label', siteMusic.on ? `关闭背景音乐「${title}」` : `播放背景音乐「${title}」`);
  button.title = siteMusic.on ? `正在播放「${title}」` : armed ? `点任意处开启「${title}」` : `播放「${title}」`;
  if (siteMusic.on && !frame) frame = requestAnimationFrame(draw);
 };
 function draw() {
  frame = 0;
  if (!siteMusic.readSpectrum(bins)) { bars.forEach(bar => { bar.style.transform = ''; }); return; }
  bars.forEach((bar, i) => { bar.style.transform = `scaleY(${Math.max(BAR_MIN, bins[BAR_BINS[i]] / 255).toFixed(3)})`; });
  frame = requestAnimationFrame(draw);
 }
 // 等待出声时点它 = 不要音乐（记住关闭）；其余时候正常开关
 button.addEventListener('click', () => siteMusic.setOn(!siteMusic.on && !button.hasAttribute('data-armed')));
 siteMusic.onChange(sync);
 siteMusic.onThemeChange(sync);
 sync();
}

// 两幕切换：首页是冷峻风，不用明亮和弦，用“冷风穿堂”——一阵风从画面一侧掠到另一侧，
// 底下压一层很暗的低音嗡鸣；去山谷时风向右、尾巴带一点细雪的沙沙，回暗红厅堂时风向左、沉下去
const COLD_DRONE = { valley: [38, 45], float: [36, 43] };   // D2+A2 / C2+G2：空五度，冷而不甜
const playSfx = createSfxKit({ volume: 0.8 });
export function playSceneShift(next) {
 siteMusic.muffle();
 const toValley = next === 'valley';
 playSfx(({ now, whoosh, haze, breath }) => {
  whoosh({ at: now, dur: 1.5, from: toValley ? 320 : 1100, to: toValley ? 1100 : 300, panFrom: toValley ? -0.7 : 0.7, panTo: toValley ? 0.7 : -0.7, peakAt: 0.4, q: 0.8, level: 0.2 });
  haze({ notes: COLD_DRONE[toValley ? 'valley' : 'float'], at: now + 0.1, attack: 0.5, release: 1.8, level: 0.14, bright: 420 });
  if (toValley) breath({ at: now + 0.6, attack: 0.5, release: 1.2, from: 1800, to: 2400, q: 0.7, level: 0.025 });
 });
}
