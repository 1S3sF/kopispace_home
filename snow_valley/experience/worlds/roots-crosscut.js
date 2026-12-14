// 红杉横切面占位画：项目卡片还没放图片时的画面（水润层的 WebGL 纹理与项目详情弹窗共用）。
// 底色与圆心取自 .media 的 CSS 变量 --m1/--m2/--cx/--cy，随机种子取自 data-slot，同一张卡每次画出来都一样。
// 单一职责为绘制这张横切面；步骤（底色、年轮、树皮、裂纹、木射线、光斑）连贯，拆开反而难读。
const CARD_RATIO=4/3;   // 项目卡片画面比例

export function drawCrossSection(media){
 const style=getComputedStyle(media);
 const get=(name,fallback)=>style.getPropertyValue(name).trim()||fallback;
 const ratio=CARD_RATIO;
 const width=1024,height=Math.round(width/ratio);
 const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
 const ctx=canvas.getContext('2d');
 const ground=ctx.createLinearGradient(0,0,width,height);
 ground.addColorStop(0,get('--m1','#d9cbbb'));ground.addColorStop(1,get('--m2','#b98a73'));
 ctx.fillStyle=ground;ctx.fillRect(0,0,width,height);
 // 红杉横切面（端面纹理）：圆心取 CSS 的 --cx/--cy。
 // 早材（浅、宽）与晚材（深、窄）交替，越往外年轮越密；放射状干裂纹和细木射线；外缘是一圈树皮。
 const cx=parseFloat(get('--cx','62%'))/100*width,cy=parseFloat(get('--cy','58%'))/100*height;
 const seed=[...(media.dataset.slot||'x')].reduce((a,c)=>a*31+c.charCodeAt(0),7);let s=seed>>>0;
 const rnd=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};
 const outer=Math.hypot(width,height)*(.62+rnd()*.25);
 const wobble=a=>1+.035*Math.sin(a*3+seed)+.02*Math.sin(a*7-seed*.3)+.01*Math.sin(a*17+seed*.7);
 const ringPath=r=>{ctx.beginPath();for(let k=0;k<=160;k++){const a=k/160*Math.PI*2,w=r*wobble(a);const x=cx+Math.cos(a)*w,y=cy+Math.sin(a)*w;k?ctx.lineTo(x,y):ctx.moveTo(x,y);}};
 let r=6;
 while(r<outer){
  const step=Math.max(5,26*(1-r/outer)+4+rnd()*8);
  ringPath(r+step*.78);ctx.strokeStyle=`rgba(255,240,220,${.07+rnd()*.05})`;ctx.lineWidth=step*.55;ctx.stroke();      // 早材浅带
  ringPath(r+step);ctx.strokeStyle=`rgba(110,40,22,${.22+rnd()*.12})`;ctx.lineWidth=1.2+step*.08;ctx.stroke();          // 晚材深线
  r+=step;
 }
 // 树皮：横切面外缘落在画面内时可见
 ringPath(outer);ctx.strokeStyle='rgba(58,26,16,.85)';ctx.lineWidth=outer*.06;ctx.stroke();
 // 放射干裂与细木射线
 ctx.lineCap='round';
 for(let k=0;k<3;k++){const a=rnd()*Math.PI*2,len=outer*(.25+rnd()*.35);ctx.beginPath();ctx.moveTo(cx,cy);
  for(let j=1;j<=8;j++){const t=j/8,aa=a+Math.sin(t*9+k)*.03;ctx.lineTo(cx+Math.cos(aa)*len*t,cy+Math.sin(aa)*len*t);}
  ctx.strokeStyle='rgba(50,20,12,.45)';ctx.lineWidth=2.4;ctx.stroke();}
 for(let k=0;k<70;k++){const a=rnd()*Math.PI*2,r0=outer*rnd()*.8,len=20+rnd()*60;ctx.beginPath();ctx.moveTo(cx+Math.cos(a)*r0,cy+Math.sin(a)*r0);ctx.lineTo(cx+Math.cos(a)*(r0+len),cy+Math.sin(a)*(r0+len));
  ctx.strokeStyle='rgba(255,235,210,.06)';ctx.lineWidth=1;ctx.stroke();}
 // 柔光斑，让占位画面更“湿润”
 for(let i=0;i<3;i++){
  const x=width*(.2+.3*i),y=height*(.25+.25*((i*7)%3)),g=ctx.createRadialGradient(x,y,0,x,y,width*.28);
  g.addColorStop(0,'rgba(255,248,238,.22)');g.addColorStop(1,'rgba(255,248,238,0)');ctx.fillStyle=g;ctx.fillRect(0,0,width,height);
 }
 return canvas;
}
