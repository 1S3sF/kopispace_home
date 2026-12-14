// 木纹与年轮：全部程序生成，不依赖外部图片。
//   · grainTile：顺纹木板的流动纹理（纸面背景、页脚大字、根结树皮凹凸共用一套算法）；
//   · 滚动年轮：右下角小年轮，随页面滚动一圈圈“长”出来。

// 顺纹木纹：竖向纤维线受低频扭曲，偶尔绕过一个木节，形成真实板材的流纹。
export function grainTile({size=512,lines=70,color='rgba(110,62,36,.07)',background=null,knots=2,seed=3,width=1}={}){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=size;
 const ctx=canvas.getContext('2d');let s=seed;const rnd=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};
 if(background){ctx.fillStyle=background;ctx.fillRect(0,0,size,size);}
 const knotList=Array.from({length:knots},()=>({x:rnd()*size,y:rnd()*size,r:size*(.05+rnd()*.05)}));
 // 纤维线：每条线的横向偏移 = 低频正弦（可平铺）+ 木节附近绕行
 for(let i=0;i<lines;i++){
  const x0=(i+rnd()*.6)/lines*size,phase=rnd()*6.28,amp=size*(.006+rnd()*.012);
  ctx.beginPath();
  for(let k=0;k<=64;k++){
   const y=k/64*size;
   let x=x0+Math.sin(y/size*Math.PI*2*2+phase)*amp+Math.sin(y/size*Math.PI*2*5+phase*2)*amp*.35;
   for(const knot of knotList){const dy=y-knot.y,dx=x-knot.x,d=Math.hypot(dx,dy);if(d<knot.r*2.6)x+=Math.sign(dx||1)*(knot.r*2.6-d)*.55;}
   k?ctx.lineTo(x,y):ctx.moveTo(x,y);
  }
  ctx.strokeStyle=color;ctx.lineWidth=width*(i%7===0?1.8:1);ctx.stroke();
 }
 // 木节：几圈收紧的椭圆
 for(const knot of knotList)for(let r=1;r<=5;r++){
  ctx.beginPath();ctx.ellipse(knot.x,knot.y,knot.r*r/5*.7,knot.r*r/5,0,0,Math.PI*2);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
 }
 return canvas;
}

export function applyWoodSurfaces(){
 // 纸面：极淡的顺纹，像一块刨过的浅色木板
 const paper=grainTile({size:640,lines:90,color:'rgba(120,70,40,.045)',seed:11});
 document.body.style.setProperty('--grain',`url(${paper.toDataURL('image/png')})`);
 // 页脚 REDWOOD：深色红木纹理填充文字
 const dark=grainTile({size:520,lines:60,color:'rgba(185,96,58,.55)',background:'#3a2117',knots:3,seed:29,width:2.2});
 document.querySelector('.footer-word')?.style.setProperty('--wood',`url(${dark.toDataURL('image/png')})`);
}

// 右下角滚动年轮：12 圈，滚动进度每过 1/12 点亮一圈，最外圈是树皮色的进度弧。
export function createScrollRings({reduced}){
 const root=document.querySelector('.scroll-rings');if(!root)return;
 const rings=[...root.querySelectorAll('circle.ring')],arc=root.querySelector('circle.arc');
 const length=2*Math.PI*Number(arc.getAttribute('r'));
 arc.style.strokeDasharray=String(length);
 function update(){
  const max=document.documentElement.scrollHeight-innerHeight,p=max>0?Math.min(1,Math.max(0,scrollY/max)):0;
  rings.forEach((ring,i)=>ring.classList.toggle('on',p>=i/rings.length+.001||i===0));
  arc.style.strokeDashoffset=String(length*(1-p));
 }
 addEventListener('scroll',update,{passive:true});addEventListener('resize',update);update();
 root.addEventListener('click',()=>scrollTo({top:0,behavior:reduced.matches?'auto':'smooth'}));
}
