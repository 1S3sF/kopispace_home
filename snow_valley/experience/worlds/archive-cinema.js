// 木屋子页的电影感：
//  · 进场：画面先是暗的，暖光从吊灯处向四周铺开，同时镜头从稍近处缓缓退到常规位置；
//  · 镜头：一直有极慢的“呼吸式”推拉，鼠标移动带一点视差（只平移和缩放，不旋转，放大镜的定位不受影响）；
//  · 空气：吊灯往下有一道柔和的光束，灯光里飘着细小的浮尘；
//  · 窗外：多一层缓慢飘动的极光光幕；调暗吊灯后，极光的青色光会洒进屋里；
//  · 胶片：暗角 + 细颗粒。
// 只用 CSS / SVG / 一个小画布生成的纹理，不依赖外部资源。偏好减少动态效果时只保留静态的暗角和极光光斑。
const SVG_NS='http://www.w3.org/2000/svg';
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;

function svgEl(tag,attrs={}){const el=document.createElementNS(SVG_NS,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));return el;}

function decorateWindows(room){
 const svg=room.querySelector('.room-art'),defs=svg.querySelector('defs'),exterior=room.querySelector('.window-exterior-fx');
 if(!svg||!defs||!exterior)return;
 // 第三层极光：一整幅横贯几扇窗的光幕，比原有两层更宽、更慢
 const curtain=svgEl('linearGradient',{id:'aurora-grad-c',x1:0,y1:1,x2:.15,y2:0});
 [['0%','#5df2c8',.26],['45%','#3fc7d8',.16],['80%','#8a6cf0',.08],['100%','#b56ff0',0]].forEach(([o,c,a])=>curtain.append(svgEl('stop',{offset:o,'stop-color':c,'stop-opacity':a})));
 const spill=svgEl('radialGradient',{id:'aurora-spill-grad',cx:'50%',cy:'40%',r:'60%'});
 [['0%','#56f0cf',.5],['55%','#3cc1d6',.18],['100%','#3cc1d6',0]].forEach(([o,c,a])=>spill.append(svgEl('stop',{offset:o,'stop-color':c,'stop-opacity':a})));
 defs.append(curtain,spill);

 const layer=exterior.querySelector('.window-aurora-layer');
 layer?.prepend(svgEl('path',{class:'aurora-wave-c',d:'M-260 470 Q260 230 760 300 Q1260 360 1980 150 L1980 -40 Q1240 120 720 70 Q200 30 -260 230 Z',fill:'url(#aurora-grad-c)'}));
 // 调暗吊灯后，极光的青色光洒在窗边的地板和家具上
 const veil=room.querySelector('.room-dim-veil');
 const glowSpill=svgEl('g',{class:'aurora-spill'});
 glowSpill.append(svgEl('ellipse',{cx:960,cy:640,rx:1150,ry:230,fill:'url(#aurora-spill-grad)'}));
 glowSpill.append(svgEl('ellipse',{cx:1320,cy:520,rx:520,ry:260,fill:'url(#aurora-spill-grad)',opacity:.6}));
 veil?.after(glowSpill);
 // 吊灯往下的光束：一道上窄下宽、越往下越淡的暖光，浮尘就飘在里面
 const beamGrad=svgEl('linearGradient',{id:'pendant-beam-grad',x1:0,y1:0,x2:0,y2:1});
 [['0%','#ffdca6',.9],['35%','#ffc77e',.38],['100%','#ffb86a',0]].forEach(([o,c,a])=>beamGrad.append(svgEl('stop',{offset:o,'stop-color':c,'stop-opacity':a})));
 const beamBlur=svgEl('filter',{id:'pendant-beam-blur',x:'-20%',y:'-10%',width:'140%',height:'120%'});
 beamBlur.append(svgEl('feGaussianBlur',{stdDeviation:14}));
 defs.append(beamGrad,beamBlur);
 const beams=svgEl('g',{class:'pendant-beam',filter:'url(#pendant-beam-blur)'});
 beams.append(svgEl('path',{d:'M596 214 L656 214 L860 700 L392 700 Z',fill:'url(#pendant-beam-grad)'}));
 beams.append(svgEl('path',{d:'M862 80 L914 80 L1080 560 L700 560 Z',fill:'url(#pendant-beam-grad)',opacity:.6}));
 room.querySelector('.pendant-glow')?.after(beams);
}

// 灯光里的浮尘：放在房间层里，跟着镜头一起动
function addDust(room){
 const box=document.createElement('div');box.className='cabin-dust';box.setAttribute('aria-hidden','true');
 let seed=11;const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};
 const zones=[[33,15,16,22],[46,5,14,14],[4,52,9,12],[70,40,10,16]];   // 吊灯、上方吊灯、台灯、熔岩灯附近（% 坐标：中心 x, y, 半宽, 半高）
 for(let i=0;i<34;i++){
  const [cx,cy,w,h]=zones[i%zones.length],mote=document.createElement('i');
  mote.style.left=`${cx+(rnd()*2-1)*w}%`;mote.style.top=`${cy+(rnd()*2-1)*h}%`;
  mote.style.setProperty('--d',`${9+rnd()*10}s`);mote.style.setProperty('--delay',`-${rnd()*18}s`);
  mote.style.setProperty('--dx',`${(rnd()*2-1)*26}px`);mote.style.setProperty('--dy',`${-12-rnd()*30}px`);
  mote.style.setProperty('--s',(.5+rnd()*1.1).toFixed(2));
  box.append(mote);
 }
 room.querySelector('.cabin-props')?.before(box);
}

// 胶片颗粒：几帧噪声纹理轮流显示（每秒约 12 次），比逐帧画全屏噪声省得多
function addFilm(world){
 const film=document.createElement('div');film.className='cabin-film';film.setAttribute('aria-hidden','true');
 const frames=[];
 for(let f=0;f<4;f++){
  const c=document.createElement('canvas');c.width=c.height=180;const g=c.getContext('2d'),img=g.createImageData(180,180);
  for(let i=0;i<img.data.length;i+=4){const v=Math.random()*255;img.data[i]=img.data[i+1]=img.data[i+2]=v;img.data[i+3]=255;}
  g.putImageData(img,0,0);frames.push(`url(${c.toDataURL('image/png')})`);
 }
 const grain=document.createElement('span');grain.className='cabin-grain';grain.style.backgroundImage=frames[0];
 film.append(grain);
 world.querySelector('.scene-controls')?.before(film);
 if(!reduced){let k=0;setInterval(()=>{if(!document.hidden)grain.style.backgroundImage=frames[k=(k+1)%frames.length];},84);}
}

// 镜头：进场从 1.12 倍缓缓退到 1.04；之后在 1.035～1.06 之间极慢地呼吸，叠加鼠标视差
function runCamera(world,room){
 if(reduced)return;
 let px=0,py=0,cx=0,cy=0,start=performance.now(),frozen=null;
 world.addEventListener('pointermove',e=>{const r=world.getBoundingClientRect();px=(e.clientX-r.left)/r.width*2-1;py=(e.clientY-r.top)/r.height*2-1;},{passive:true});
 world.addEventListener('pointerleave',()=>{px=py=0;});
 const easeOut=t=>1-Math.pow(1-t,3);
 function frame(now){
  const exploring=room.dataset.exploring==='true';
  if(exploring){
   // 拿着放大镜时镜头停住，免得被观察的物件在镜下漂移
   frozen??=room.style.transform;
  }else{
   frozen=null;
   const t=(now-start)/1000,intro=easeOut(Math.min(1,t/3.4));
   const breathe=1.047+.013*Math.sin(t*2*Math.PI/38);
   const scale=1.12+(breathe-1.12)*intro;
   cx+=(px-cx)*.035;cy+=(py-cy)*.035;
   room.style.transform=`translate3d(${(-cx*12).toFixed(2)}px,${(-cy*7).toFixed(2)}px,0) scale(${scale.toFixed(4)})`;
  }
  requestAnimationFrame(frame);
 }
 requestAnimationFrame(frame);
}

// 进场的“亮灯”：一层暗幕，从吊灯处开一个越来越大的柔边光圈；中枢转场的地名暗场散去后才开始
function runDawn(world){
 if(reduced)return;
 const dawn=document.createElement('div');dawn.className='cabin-dawn';dawn.setAttribute('aria-hidden','true');
 world.append(dawn);
 const veilUp=()=>[...document.body.children].some(n=>n.style?.zIndex==='2147483000');
 const begin=()=>{dawn.classList.add('is-lit');setTimeout(()=>dawn.remove(),3600);};
 if(!veilUp()){requestAnimationFrame(()=>requestAnimationFrame(begin));return;}
 const watch=new MutationObserver(()=>{if(!veilUp()){watch.disconnect();begin();}});
 watch.observe(document.body,{childList:true});
}

export function bindCabinCinema(){
 const world=document.querySelector('.archive-world'),room=world?.querySelector('.archive-room');
 if(!room)return;
 decorateWindows(room);
 addDust(room);
 addFilm(world);
 runDawn(world);
 runCamera(world,room);
}
