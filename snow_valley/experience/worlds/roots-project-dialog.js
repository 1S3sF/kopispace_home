// 项目详情弹窗：点「精选项目」的卡片，在当前页弹出该项目的详情，不跳页。
// 内容全部取自卡片本身——图片（.media 里的 img/video，没有就沿用占位底色）、标签、标题，
// 以及卡片里的 <template class="work-detail">（概述、角色/时间/工具、正文）。改内容只改 roots.html。
import { drawCrossSection } from './roots-crosscut.js';

const DEEP_LINK_DELAY_MS = 520;   // 带锚点进页时，等进场动画走完再弹出

// 把卡片的画面放进弹窗：有图片/视频就克隆；没有就画一张和卡片同款的红杉横切面占位画（带占位标签）
function fillMedia(target, source) {
 const real = source.querySelector('img,video');
 if (real) {
  target.replaceChildren(real.cloneNode(true));
  target.querySelector('video')?.play?.().catch(error => console.warn('[项目弹窗] 视频未能自动播放', error));
  return;
 }
 target.replaceChildren(drawCrossSection(source), ...[source.querySelector('.media-label')].filter(Boolean).map(node => node.cloneNode(true)));
}

export function bindProjectDialog({ onOpen = () => {} } = {}) {
 const dialog = document.querySelector('.project-dialog');
 const cards = [...document.querySelectorAll('.work-card')];
 if (!dialog || !cards.length) return;
 const media = dialog.querySelector('.pd-media');
 const count = dialog.querySelector('.pd-count');
 let index = 0, opener = null;

 function render(i) {
  index = (i + cards.length) % cards.length;
  const card = cards[index];
  fillMedia(media, card.querySelector('.media'));
  dialog.querySelector('.pd-tags').textContent = card.querySelector('.tags')?.textContent || '';
  dialog.querySelector('.pd-title').textContent = card.querySelector('h3')?.getAttribute('aria-label') || card.querySelector('h3')?.textContent || '';
  dialog.querySelector('.pd-detail').replaceChildren(card.querySelector('template.work-detail')?.content.cloneNode(true) || '');
  count.textContent = `${String(index + 1).padStart(2, '0')} / ${String(cards.length).padStart(2, '0')}`;
  dialog.querySelector('.pd-sheet').scrollTop = 0;
  history.replaceState(null, '', '#' + card.id);
 }

 function open(i, from) {
  opener = from;
  render(i);
  // 弹窗从被点的卡片位置“长”出来
  const rect = from?.getBoundingClientRect();
  if (rect) dialog.style.setProperty('--from', `${rect.left + rect.width / 2 - innerWidth / 2}px ${rect.top + rect.height / 2 - innerHeight / 2}px`);
  dialog.showModal();
  document.documentElement.classList.add('dialog-open');
  onOpen();
 }

 dialog.addEventListener('close', () => {
  document.documentElement.classList.remove('dialog-open');
  media.querySelector('video')?.pause();
  history.replaceState(null, '', location.pathname + location.search);
  opener?.focus({ preventScroll: true });
 });
 cards.forEach((card, i) => card.querySelector('[data-project]')?.addEventListener('click', event => {
  event.preventDefault();
  open(i, event.currentTarget);
 }));
 dialog.querySelector('.pd-close').addEventListener('click', () => dialog.close());
 dialog.querySelector('.pd-nav').addEventListener('click', event => {
  const step = Number(event.target.closest('[data-step]')?.dataset.step);
  if (step) { render(index + step); onOpen(); }
 });
 // 点遮罩（弹窗外）关闭；左右方向键切换项目
 dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
 dialog.addEventListener('keydown', event => {
  if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') { render(index + (event.key === 'ArrowRight' ? 1 : -1)); onOpen(); }
 });
 // 带着 #work-03 这样的地址进来：直接打开对应项目
 const linked = cards.findIndex(card => '#' + card.id === location.hash);
 if (linked >= 0) setTimeout(() => open(linked, cards[linked].querySelector('[data-project]')), DEEP_LINK_DELAY_MS);
}
