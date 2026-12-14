// 声音面板：页面有动效音效时（<html data-sfx>），右侧音乐胶囊点开后弹出两个开关——
// 「背景音乐」接 site-music 播放器，「动效音效」接 sfx-kit 的音效偏好。两者互不影响。
import { sfxPref } from './sfx-kit.js';

const ROWS = [
 { key: 'music', title: '背景音乐', note: '页面配乐' },
 { key: 'sfx', title: '动效音效', note: '拆包、翻卡等动画声' }
];

// music: {get on, setOn, onChange}；返回面板元素（已挂到 body）
export function mountSoundPanel(button, music) {
 const panel = document.createElement('div');
 panel.className = 'sound-panel';
 panel.hidden = true;
 panel.setAttribute('role', 'group');
 panel.setAttribute('aria-label', '声音设置');
 panel.innerHTML = ROWS.map(row => `
  <button type="button" class="sp-row" data-sound="${row.key}" role="switch" aria-checked="false">
   <span class="sp-text"><strong>${row.title}</strong><small>${row.note}</small></span>
   <span class="sp-switch" aria-hidden="true"><i></i></span>
  </button>`).join('');
 document.body.append(panel);

 const sources = { music, sfx: sfxPref };
 const sync = () => {
  for (const [key, source] of Object.entries(sources)) panel.querySelector(`[data-sound="${key}"]`).setAttribute('aria-checked', String(source.on));
  // 胶囊在任一声音开着时都显示“在响”
  button.setAttribute('aria-pressed', String(music.on || sfxPref.on));
 };
 music.onChange(sync);
 sfxPref.onChange(sync);
 sync();

 const setOpen = open => {
  panel.hidden = !open;
  button.setAttribute('aria-expanded', String(open));
  button.dataset.tip = open ? '收起声音设置' : '声音设置';
 };
 setOpen(false);
 button.setAttribute('aria-label', '声音设置：背景音乐与动效音效');
 button.querySelector('.sm-label').textContent = '声音';
 button.addEventListener('click', () => setOpen(panel.hidden));
 panel.addEventListener('click', event => {
  const row = event.target.closest('[data-sound]');
  if (!row) return;
  const source = sources[row.dataset.sound];
  source.setOn(!source.on);
 });
 document.addEventListener('pointerdown', event => {
  if (!panel.hidden && !panel.contains(event.target) && !button.contains(event.target)) setOpen(false);
 });
 document.addEventListener('keydown', event => { if (event.key === 'Escape' && !panel.hidden) { setOpen(false); button.focus(); } });
 return panel;
}
