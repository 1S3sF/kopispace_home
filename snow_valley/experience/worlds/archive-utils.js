export function escapeHtml(value){
 return String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
}
export function readStoredJson({storage,key,fallback}){
 try{const value=window[storage].getItem(key);return value===null?fallback:JSON.parse(value);}
 catch(error){console.warn(`无法读取 ${key}，使用当前页面状态。`,error.name);return fallback;}
}
export function writeStoredJson({storage,key,value}){
 try{window[storage].setItem(key,JSON.stringify(value));return true;}
 catch(error){console.warn(`无法保存 ${key}，当前页面仍可使用。`,error.name);return false;}
}
export function renderPhotos(photos){
 return photos.map(photo=>`<button class="pasted-photo" type="button" data-photo="${escapeHtml(photo.src)}" data-caption="${escapeHtml(photo.caption)}"><img src="${escapeHtml(photo.src)}" alt="${escapeHtml(photo.caption)}"><span>${escapeHtml(photo.caption)} ↗</span></button>`).join('');
}
export function bindPhotoViewer(dialog){
 document.addEventListener('click',event=>{
  const photo=event.target.closest('[data-photo]');
  if(!photo)return;
  dialog.querySelector('img').src=photo.dataset.photo;
  dialog.querySelector('img').alt=photo.dataset.caption;
  dialog.querySelector('figcaption').textContent=photo.dataset.caption;
  dialog.showModal();
 });
 dialog.querySelector('button').addEventListener('click',()=>dialog.close());
}
