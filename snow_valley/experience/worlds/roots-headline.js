// 开场大字幕：徽标放大成圆环时出现，交接到展板前退场。
// 文字首次出现时做一次“解码”：每个字先显示随机符号，再按顺序定格成原文。
const SHOW_IN=[5.0,5.6],SHOW_OUT=[7.2,7.9];
const GLYPHS='/\\|_-=+<>#01';
const DECODE_MS=760;
function ramp(value,[start,end]){const t=Math.min(1,Math.max(0,(value-start)/(end-start)));return t*t*(3-2*t);}

export function createHeadline({root,reduced}){
 const targets=[...root.querySelectorAll('[data-decode]')].map(node=>({node,text:node.textContent}));
 let shown=false,decodeStart=null,lastOpacity=-1,lastShift=null;
 function decode(time){
  const t=Math.min(1,(time-decodeStart)/DECODE_MS);
  for(const {node,text} of targets){
   const settled=Math.floor(text.length*t);
   node.textContent=[...text].map((char,index)=>index<settled||char===' '||char==='\n'?char:GLYPHS[(index*7+Math.floor(time/45))%GLYPHS.length]).join('');
  }
  if(t>=1)decodeStart=null;
 }
 return {
  // seconds: 开场时间轴秒数；不在开场阶段时传 null。
  update(seconds,time){
   const opacity=seconds===null?0:ramp(seconds,SHOW_IN)*(1-ramp(seconds,SHOW_OUT));
   const visible=opacity>.001;
   if(visible&&!shown&&!reduced.matches)decodeStart=time;
   shown=visible;
   if(decodeStart!==null)decode(time);
   if(Math.abs(opacity-lastOpacity)>.002){root.style.setProperty('--headline',opacity.toFixed(3));lastOpacity=opacity;document.body.dataset.headline=visible?'on':'off';}
   const shift=seconds===null||reduced.matches?0:Math.round((6.2-seconds)*28);
   if(shift!==lastShift){root.style.setProperty('--headline-shift',shift+'px');lastShift=shift;}
  }
 };
}
