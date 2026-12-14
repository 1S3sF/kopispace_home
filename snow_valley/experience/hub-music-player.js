// 全景中枢底栏旁的小播放器：显示当前曲名，七根跳动条跟着音乐频谱起伏，点一下开 / 关全站音乐。
// 只读写 siteMusic 的公开接口；跳动条只在音乐开着、中枢没暂停时逐帧更新。
import { siteMusic } from './site-music.js';

const BAR_BINS = [1, 2, 3, 5, 7, 10, 14];   // 每根跳动条取哪个频段（低 → 高）
const BAR_MIN = 0.14;                       // 静止时的高度比例
const BAR_GAIN = 1.25;                      // 频谱值到高度的放大

export function bindMusicPlayer(button) {
 const title = button.querySelector('[data-music-title]');
 const bars = [...button.querySelectorAll('.hub-music-bars i')];
 const spectrum = new Uint8Array(16);
 let frame = 0, paused = false;

 const draw = () => {
  frame = 0;
  if (!siteMusic.readSpectrum(spectrum)) { rest(); return; }
  bars.forEach((bar, i) => {
   const level = Math.min(1, BAR_MIN + (spectrum[BAR_BINS[i]] / 255) * BAR_GAIN);
   bar.style.transform = `scaleY(${level.toFixed(3)})`;
  });
  frame = requestAnimationFrame(draw);
 };
 const rest = () => bars.forEach(bar => { bar.style.transform = `scaleY(${BAR_MIN})`; });
 const sync = () => {
  const on = siteMusic.on;
  button.setAttribute('aria-pressed', String(on));
  button.setAttribute('aria-label', on ? '关闭背景音乐' : '播放背景音乐');
  cancelAnimationFrame(frame); frame = 0;
  if (on && !paused) frame = requestAnimationFrame(draw); else rest();
 };

 siteMusic.onChange(sync);
 siteMusic.onThemeChange(name => { if (name) title.textContent = name; });
 button.addEventListener('click', () => siteMusic.setOn(!siteMusic.on));
 sync();
 return {
  setPaused(next) { paused = Boolean(next); sync(); }
 };
}
