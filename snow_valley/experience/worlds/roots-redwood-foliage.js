// 红杉叶：前景飘落的扁平羽状针叶小枝（海岸红杉的叶子是两列排开的扁平针叶）。
//   · 自然飘落：左右摆动、翻面（宽度随翻转余弦变化）、缓慢旋转；
//   · 鼠标即风：光标划过时附近的叶子被吹开，移动越快风越大；
//   · 滚动带风：快速滚动时叶子被带着上下漂，停下后继续飘落；
//   · 点击抖落：点击页面空白处，从光标位置抖落一小簇叶子。
// 用一张前景 2D 画布绘制预渲染的叶片贴图，开销很小；减少动态效果 / 嵌入预览时不启用。

const BASE_COUNT=20,MAX_COUNT=70;
const PALETTES=[
 {stem:'#3c5232',leaf:['#4f6d3f','#5d7c47','#466238']},   // 新鲜深绿
 {stem:'#34482c',leaf:['#3f5a34','#4c6a3c','#57754a']},   // 背阴暗绿
 {stem:'#6e3a22',leaf:['#9a5430','#b0663a','#8a4728']},   // 落地后的锈红
];

// 预渲染一枝红杉叶：微弯的叶轴，两侧交错排列的扁平针叶，向枝梢逐渐变短。
function drawSprig(palette,seed){
 const canvas=document.createElement('canvas');canvas.width=220;canvas.height=110;
 const ctx=canvas.getContext('2d');let s=seed;const rnd=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};
 const len=180,bend=(rnd()-.5)*16,count=15+Math.floor(rnd()*5);
 const axis=t=>({x:20+t*len,y:55+Math.sin(t*Math.PI)*bend});
 ctx.lineCap='round';
 for(let i=0;i<count;i++){
  const t=.06+i/(count-1)*.88,p=axis(t),taper=1-Math.pow(t,1.6)*.75,needle=30*taper*(.85+rnd()*.3);
  for(const side of [-1,1]){
   const angle=side*(1.05+rnd()*.25)-.28,tipX=p.x+Math.cos(angle)*needle*.42,tipY=p.y+Math.sin(angle)*needle;
   ctx.strokeStyle=palette.leaf[Math.floor(rnd()*palette.leaf.length)];ctx.lineWidth=5.2*taper+1.2;
   ctx.beginPath();ctx.moveTo(p.x+side*.5,p.y);ctx.quadraticCurveTo(p.x+(tipX-p.x)*.4,p.y+(tipY-p.y)*.6,tipX,tipY);ctx.stroke();
   // 针叶中脉高光
   ctx.strokeStyle='rgba(255,250,230,.16)';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(p.x+(tipX-p.x)*.8,p.y+(tipY-p.y)*.8);ctx.stroke();
  }
 }
 ctx.strokeStyle=palette.stem;ctx.lineWidth=3.4;ctx.beginPath();
 for(let k=0;k<=24;k++){const p=axis(k/24);k?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y);}ctx.stroke();
 return canvas;
}

export function createFoliage({reduced,onBurst=()=>{}}){
 if(reduced.matches||document.body.classList.contains('embedded'))return {update(){}};
 const canvas=document.createElement('canvas');canvas.className='foliage-canvas';canvas.setAttribute('aria-hidden','true');
 document.body.append(canvas);
 const ctx=canvas.getContext('2d');
 // 贴图：每种配色 3 个变体；锈红叶占比较低
 const sprites=PALETTES.flatMap((palette,pi)=>[0,1,2].map(v=>({image:drawSprig(palette,pi*97+v*13+5),rust:pi===2})));
 let width=0,height=0,ratio=1;
 function resize(){ratio=Math.min(devicePixelRatio,1.5);width=innerWidth;height=innerHeight;canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);}
 addEventListener('resize',resize);resize();

 const leaves=[];
 function spawn({x=Math.random()*width,y=-60-Math.random()*height*.6,vx=0,vy=0,life=Infinity}={}){
  const depth=.45+Math.random()*.7;
  const sprite=sprites[Math.random()<.18?6+Math.floor(Math.random()*3):Math.floor(Math.random()*6)];
  leaves.push({x,y,vx,vy,depth,sprite,rot:Math.random()*Math.PI*2,spin:(Math.random()-.5)*.8,flip:Math.random()*6.28,flipSpeed:1.2+Math.random()*1.6,
   sway:Math.random()*6.28,fall:16+Math.random()*22,life,age:0});
 }
 for(let i=0;i<BASE_COUNT;i++)spawn({y:Math.random()*height});

 // 鼠标风：记录光标位置与速度
 const wind={x:-1e4,y:-1e4,vx:0,vy:0,t:performance.now()};
 addEventListener('pointermove',event=>{
  const now=performance.now(),dt=Math.max(8,now-wind.t)/1000;
  wind.vx=(event.clientX-wind.x)/dt;wind.vy=(event.clientY-wind.y)/dt;
  if(wind.x<-1e3){wind.vx=wind.vy=0;}
  wind.x=event.clientX;wind.y=event.clientY;wind.t=now;
 },{passive:true});
 // 点击抖落：避开链接、按钮、3D 窗口（那里有自己的交互）
 addEventListener('click',event=>{
  if(event.target.closest('a,button,.hero-stage,.site-menu'))return;
  const n=Math.min(12,MAX_COUNT-leaves.length);
  if(n>0)onBurst();
  for(let i=0;i<n;i++){const a=Math.random()*Math.PI*2,v=120+Math.random()*260;
   spawn({x:event.clientX,y:event.clientY,vx:Math.cos(a)*v,vy:Math.sin(a)*v-140,life:5+Math.random()*3});}
 });

 return {
  update({dt,time,velocity}){
   ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,width,height);
   const calm=Math.exp(-dt*1.6);
   wind.vx*=Math.exp(-dt*6);wind.vy*=Math.exp(-dt*6);
   for(let i=leaves.length-1;i>=0;i--){
    const leaf=leaves[i];leaf.age+=dt;
    // 鼠标风：半径 170px 内按距离衰减施力，同时让叶子加速翻转
    const dx=leaf.x-wind.x,dy=leaf.y-wind.y,d2=dx*dx+dy*dy;
    if(d2<170*170){
     const f=1-Math.sqrt(d2)/170;
     leaf.vx+=(wind.vx*.9+dx*3)*f*dt*2.2;leaf.vy+=(wind.vy*.9+dy*3)*f*dt*2.2;
     leaf.spin+=(Math.random()-.5)*f*dt*20;leaf.flipSpeed=Math.min(9,leaf.flipSpeed+f*dt*14);
    }
    // 滚动带风：页面向下滚时叶子相对屏幕向上漂（近处的叶子漂得多）
    leaf.vy-=velocity*1400*leaf.depth*dt;
    leaf.vx*=calm;leaf.vy*=calm;leaf.spin*=Math.exp(-dt*.8);leaf.flipSpeed+= (1.6-leaf.flipSpeed)*dt*.5;
    leaf.sway+=dt*(.8+leaf.depth*.4);leaf.flip+=dt*leaf.flipSpeed;leaf.rot+=leaf.spin*dt;
    leaf.x+=(leaf.vx+Math.sin(leaf.sway)*22*leaf.depth)*dt;
    leaf.y+=(leaf.vy+leaf.fall*leaf.depth)*dt;
    const out=leaf.y>height+80||leaf.y<-height*.9||leaf.x<-120||leaf.x>width+120;
    if(leaf.age>leaf.life||(out&&leaf.life!==Infinity)){leaves.splice(i,1);continue;}
    if(out){leaf.x=Math.random()*width;leaf.y=leaf.y>height?-60:height+40;leaf.vx=leaf.vy=0;}
    // 绘制：翻面用横向缩放模拟，近处的叶子更大更实
    const scale=.26+leaf.depth*.32,flip=Math.cos(leaf.flip);
    const fade=leaf.life===Infinity?1:Math.min(1,(leaf.life-leaf.age)/1.2);
    ctx.globalAlpha=(.55+leaf.depth*.35)*fade;
    ctx.setTransform(ratio,0,0,ratio,leaf.x*ratio,leaf.y*ratio);
    ctx.rotate(leaf.rot);ctx.scale(scale,scale*(.35+.65*Math.abs(flip)));
    ctx.drawImage(leaf.sprite.image,-110,-55);
   }
   ctx.globalAlpha=1;
   while(leaves.filter(l=>l.life===Infinity).length<BASE_COUNT)spawn();
  }
 };
}
