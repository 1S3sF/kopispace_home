// 首页 CONTACT 名片的交互音效：只旁听名片的状态与指针，不碰物理和渲染。
// 这一页是冷峻风：只用低沉、干燥、没有音高的质感声（织带、卡纸、扣件），不用铃声、玻璃声这类“按钮叮”。
//   · 展开：织带低低地滑下；挂绳绷直落定时一声闷闷的扣件轻响（落得越猛越响）；收起：反向滑上去；
//   · 翻面：卡纸翻过的短促“嚓”；
//   · 拖拽：按住时几乎听不见的一声；甩动越快，低沉的“呼”越大、跟着左右走；甩开松手时扣件闷闷地碰两下。
// 只响应名片模块发出的明确事件：home-badge.js 的 badge:open / badge:close / badge:flip，
// home-badge-3d.js 的 badge:land（物理上挂绳绷直的那一刻，3D 未启用时不会发）；拖拽直接听指针事件。
import { createSfxKit } from './sfx-kit.js';

const SWING_MIN_SPEED = 0.9;       // 指针速度（px/ms）超过它才算“甩”
const SWING_FULL_SPEED = 3.2;      // 达到它时甩动声最大
const SWING_GAP_MS = 150;          // 两次甩动声的最短间隔，避免连成一片
const FLING_MIN_SPEED = 1.4;       // 松手时速度超过它，扣件轻碰

const play = createSfxKit({ volume: 0.85 });
// 扣件轻碰：低沉、短促、带一点硬度的闷响（窄带噪声 + 极短低音），没有铃音
function knock({ inst, out, thump }, at, level) {
 inst.grain({ dest: out, at, freq: 900, q: 5, dur: 0.018, level });
 thump({ at, from: 220, to: 120, dur: 0.05, level: level * 0.8 });
}
const LAND_FULL_SPEED = 6;          // 下落速度达到它时落定声最大（米/秒）
const sfx = {
 drop() {
  play(({ now, sweep }) => sweep({ at: now, dur: 0.4, from: 1100, to: 380, q: 0.9, level: 0.06, type: 'lowpass' }));
 },
 land(speed) {
  play(kit => knock(kit, kit.now, 0.03 + 0.04 * Math.min(1, speed / LAND_FULL_SPEED)));
 },
 retract() {
  play(({ now, sweep }) => sweep({ at: now, dur: 0.28, from: 380, to: 1000, q: 0.9, level: 0.045, type: 'lowpass' }));
 },
 flip() {
  play(({ now, sweep, thump }) => {
   sweep({ at: now, dur: 0.08, from: 1500, to: 700, q: 1.2, level: 0.08 });
   thump({ at: now + 0.01, from: 180, to: 100, dur: 0.05, level: 0.07 });
  });
 },
 grab() {
  play(({ inst, out, now }) => inst.grain({ dest: out, at: now, freq: 700, q: 2, dur: 0.02, level: 0.04 }));
 },
 swing(intensity, pan) {
  play(({ now, sweep }) => {
   sweep({ at: now, dur: 0.24, from: 260, to: 700 + intensity * 500, q: 0.8, level: 0.03 + intensity * 0.06, type: 'lowpass', pan });
  });
 },
 jingle(intensity) {
  play(kit => [0, 0.09].forEach((delay, i) => knock(kit, kit.now + 0.05 + delay, (0.035 + intensity * 0.03) * (i ? 0.6 : 1))));
 }
};

function bindDrag(card) {
 let drag = null, lastSwing = 0;
 card.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0) return;
  drag = { id: event.pointerId, x: event.clientX, y: event.clientY, t: event.timeStamp, speed: 0 };
  sfx.grab();
 });
 card.addEventListener('pointermove', event => {
  if (drag?.id !== event.pointerId) return;
  const dt = Math.max(1, event.timeStamp - drag.t);
  const dx = event.clientX - drag.x;
  drag.speed = Math.hypot(dx, event.clientY - drag.y) / dt;
  Object.assign(drag, { x: event.clientX, y: event.clientY, t: event.timeStamp });
  if (drag.speed < SWING_MIN_SPEED || event.timeStamp - lastSwing < SWING_GAP_MS) return;
  lastSwing = event.timeStamp;
  const intensity = Math.min(1, (drag.speed - SWING_MIN_SPEED) / (SWING_FULL_SPEED - SWING_MIN_SPEED));
  sfx.swing(intensity, Math.max(-0.6, Math.min(0.6, dx / 40)));
 });
 const release = event => {
  if (drag?.id !== event.pointerId) return;
  if (event.type === 'pointerup' && drag.speed > FLING_MIN_SPEED) sfx.jingle(Math.min(1, drag.speed / SWING_FULL_SPEED));
  drag = null;
 };
 for (const name of ['pointerup', 'pointercancel']) card.addEventListener(name, release);
}

const panel = document.querySelector('.home-badge');
const card = panel?.querySelector('.badge-card');
if (panel && card) {
 panel.addEventListener('badge:open', sfx.drop);
 panel.addEventListener('badge:close', sfx.retract);
 panel.addEventListener('badge:flip', sfx.flip);
 panel.addEventListener('badge:land', event => sfx.land(event.detail.speed));
 bindDrag(card);
}
