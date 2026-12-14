// 隐藏彩蛋：树根螺旋（roots-at.html，未完成的 3D 项目空间）不再有公开入口。
// 在首屏的红杉根结上连续“拨动”（按下再松开）SECRET_TAPS 次，间隔不超过 SECRET_WINDOW_MS，
// 根结窗口里才会浮出一枚通往树根螺旋的小标签。
const SECRET_TAPS = 5;
const SECRET_WINDOW_MS = 1400;

export function bindRootSecret({ onReveal = () => {} } = {}) {
 const stage = document.querySelector('.hero-stage');
 const door = stage?.querySelector('.root-secret');
 if (!door) return;
 let taps = 0, last = 0;
 stage.addEventListener('pointerup', () => {
  if (!door.hidden) return;
  const now = performance.now();
  taps = now - last <= SECRET_WINDOW_MS ? taps + 1 : 1;
  last = now;
  if (taps < SECRET_TAPS) return;
  door.hidden = false;
  onReveal();
 });
}
