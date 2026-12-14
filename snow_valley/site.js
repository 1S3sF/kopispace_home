(() => {
 const root=document.documentElement;
 const systemTheme=matchMedia('(prefers-color-scheme: dark)');
 let chosenTheme=null;
 try{chosenTheme=localStorage.getItem('theme');}
 catch(error){console.warn('主题偏好无法读取，将使用系统设置。',error.name);}
 function applyTheme(){
  root.dataset.theme=['light','dark'].includes(chosenTheme)?chosenTheme:systemTheme.matches?'dark':'light';
  const button=document.querySelector('#theme');
  if(!button)return;
  const isDark=root.dataset.theme==='dark';
  button.textContent=isDark?'浅色模式 ↗':'深色模式 ↗';
  button.setAttribute('aria-label',isDark?'切换至浅色模式':'切换至深色模式');
 }
 applyTheme();
 systemTheme.addEventListener('change',applyTheme);
 document.addEventListener('DOMContentLoaded',()=>{
  applyTheme();
  document.querySelector('#theme').addEventListener('click',()=>{
   chosenTheme=root.dataset.theme==='dark'?'light':'dark';
   try{localStorage.setItem('theme',chosenTheme);}
   catch(error){console.warn('主题偏好无法保存，本页仍可切换。',error.name);}
   applyTheme();
  });
 });
})();
