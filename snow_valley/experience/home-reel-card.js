// 首页「初雪山谷 → 全景中枢」落位卡：落位过程中用 WebGL 把山谷画成一张卷起的纸，
// 与红杉根系 PLAY REEL 同一套着色器（worlds/reel-shaders.js）。
// 两端展平：刚离开全屏和快要落位时都是平的，才能与真实 DOM 首页无缝交接。
// home.js 每帧通过 update() 传入位置与姿态（CSS 像素 / 角度），这里只负责绘制。
// 性能：山谷底图只上传一次；每帧只上传一张半分辨率的「压暗 + 飘雪」叠加小贴图。
import * as THREE from './worlds/vendor/three.module.js';
import {REEL_VERTEX,MEDIA_FRAGMENT} from './worlds/reel-shaders.js';

const PEAK_CURL=.5;
const VELOCITY_GAIN=.35;
const MAX_VELOCITY=.6;
const VELOCITY_FOLLOW_PER_S=6;
const VELOCITY_CURL=.45;
const CORNER_RADIUS_PX=22;
const PERSPECTIVE_PX=1100;
// 卡片只占屏幕一部分且一直在动，1 倍像素足够；叠加层是柔和压暗与雪点，半分辨率看不出差别
const PIXEL_RATIO=1;
const OVERLAY_SCALE=.5;
const DEG=Math.PI/180;
// 与 home.css 的 .home-bg 保持一致：底图放大 1.05
const BG_SCALE=1.05;
// 与 home.css 的 .home-grade 一致：#050b17 三层线性压暗（起点 x,y → 终点 x,y，[位置, 不透明度]）
const GRADE_RGB='5,11,23';
const GRADE_LAYERS=[
 [0,0,1,0,[[0,.95],[.22,.72],[.4,.25],[.54,0]]],
 [0,0,0,1,[[0,.65],[.16,0]]],
 [0,1,0,0,[[0,.6],[.22,0]]]
];
const DOCKED_GRADE_OPACITY=.28;

// 图片一就绪就提前上传到显卡，第一次滚动时不再临时上传大图
function createImageTexture(image,renderer){
 const texture=new THREE.Texture(image);
 texture.colorSpace=THREE.SRGBColorSpace;
 const upload=()=>{texture.needsUpdate=true;renderer.initTexture(texture);};
 image.complete&&image.naturalWidth?upload():image.addEventListener('load',upload,{once:true});
 return texture;
}

function createCardUniforms(baseTexture,overlayTexture){
 return {
  uTex:{value:baseTexture},uSize:{value:new THREE.Vector2(1,1)},uTexSize:{value:new THREE.Vector2(1,1)},
  uMouse:{value:new THREE.Vector2(.5,.5)},uVel:{value:0},uTime:{value:0},uHover:{value:0},uRadius:{value:0},
  uZoom:{value:BG_SCALE},uShift:{value:0},uOpacity:{value:1},uDuotone:{value:0},uDrift:{value:0},
  uOverlay:{value:overlayTexture},uOverlayMix:{value:1},
  uCurl:{value:0},uTiltX:{value:0},uTiltY:{value:0},uRotZ:{value:0},uPersp:{value:PERSPECTIVE_PX},uCenter:{value:new THREE.Vector2()}
 };
}

export function createReelCard({host,image,snow}){
 const canvas=document.createElement('canvas');
 canvas.className='home-reel-card';
 canvas.setAttribute('aria-hidden','true');
 canvas.hidden=true;
 host.prepend(canvas);
 const renderer=new THREE.WebGLRenderer({canvas,antialias:false,alpha:true,premultipliedAlpha:false});
 renderer.setPixelRatio(PIXEL_RATIO);
 const scene=new THREE.Scene();
 const camera=new THREE.OrthographicCamera(0,1,0,-1,-2000,2000);
 const overlay=document.createElement('canvas');
 const overlayCtx=overlay.getContext('2d');
 const overlayTexture=new THREE.CanvasTexture(overlay);
 overlayTexture.colorSpace=THREE.SRGBColorSpace;
 const uniforms=createCardUniforms(createImageTexture(image,renderer),overlayTexture);
 const material=new THREE.ShaderMaterial({uniforms,vertexShader:REEL_VERTEX,fragmentShader:MEDIA_FRAGMENT,transparent:true,depthTest:false,depthWrite:false});
 const mesh=new THREE.Mesh(new THREE.PlaneGeometry(1,1,64,40),material);
 mesh.frustumCulled=false;
 scene.add(mesh);
 // 随中枢一起预载时就编译好着色器，第一次滚动不再因编译卡顿
 renderer.compile(scene,camera);

 let pose=null,active=false,loop=0,lastTime=0,lastProgress=0,velocity=0;

 function resizeCard(){
  renderer.setSize(innerWidth,innerHeight,false);
  camera.right=innerWidth;camera.bottom=-innerHeight;camera.updateProjectionMatrix();
  overlay.width=Math.round(innerWidth*OVERLAY_SCALE);
  overlay.height=Math.round(innerHeight*OVERLAY_SCALE);
 }

 // 与 home.css 的 .home-grade 三层压暗一致；越接近落位越淡（落位后 CSS 里 grade 只剩 .28）
 function paintOverlay(){
  const width=overlay.width,height=overlay.height;
  overlayCtx.clearRect(0,0,width,height);
  overlayCtx.globalAlpha=1-(1-DOCKED_GRADE_OPACITY)*pose.ease;
  for(const [x0,y0,x1,y1,stops] of GRADE_LAYERS){
   const gradient=overlayCtx.createLinearGradient(x0*width,y0*height,x1*width,y1*height);
   for(const [offset,alpha] of stops)gradient.addColorStop(offset,`rgba(${GRADE_RGB},${alpha})`);
   overlayCtx.fillStyle=gradient;
   overlayCtx.fillRect(0,0,width,height);
  }
  overlayCtx.globalAlpha=1;
  overlayCtx.drawImage(snow,0,0,width,height);
  overlayTexture.needsUpdate=true;
 }

 function trackVelocity(now){
  const seconds=lastTime?(now-lastTime)/1000:0;
  lastTime=now;
  const raw=seconds>0?(pose.progress-lastProgress)/seconds*VELOCITY_GAIN:0;
  lastProgress=pose.progress;
  const target=Math.max(-MAX_VELOCITY,Math.min(MAX_VELOCITY,raw));
  velocity+=(target-velocity)*(1-Math.exp(-VELOCITY_FOLLOW_PER_S*seconds));
 }

 // 底图先按整屏比例铺满、再随卡片拉伸（与真实首页 scale(sx,sy) 一致）：
 // 着色器按卡片比例铺图，所以把贴图宽度按「卡片比例 / 屏幕比例」折算后再传入
 function syncTextureSize(){
  const cardAspect=pose.width/Math.max(1,pose.height);
  const viewAspect=innerWidth/Math.max(1,innerHeight);
  uniforms.uTexSize.value.set((image.naturalWidth||1)*cardAspect/viewAspect,image.naturalHeight||1);
 }

 function renderCard(now){
  loop=requestAnimationFrame(renderCard);
  trackVelocity(now);
  paintOverlay();
  syncTextureSize();
  uniforms.uSize.value.set(pose.width,pose.height);
  uniforms.uCenter.value.set(pose.centerX,-pose.centerY);
  uniforms.uCurl.value=PEAK_CURL*pose.arc+Math.abs(velocity)*VELOCITY_CURL;
  // CSS 的 rotateY 与着色器同向；CSS 的 y 轴向下，rotateX 需取反
  uniforms.uTiltY.value=pose.rotateY*DEG;
  uniforms.uTiltX.value=-pose.rotateX*DEG;
  uniforms.uRadius.value=CORNER_RADIUS_PX*pose.ease;
  uniforms.uDrift.value=pose.arc;
  uniforms.uVel.value=velocity;
  uniforms.uTime.value=now/1000;
  renderer.render(scene,camera);
 }

 function setActive(next){
  if(next===active)return;
  active=next;
  canvas.hidden=!next;
  cancelAnimationFrame(loop);
  if(!next)return;
  resizeCard();
  lastTime=0;velocity=0;lastProgress=pose.progress;
  loop=requestAnimationFrame(renderCard);
 }

 const listeners=new AbortController();
 addEventListener('resize',()=>{if(active)resizeCard();},{signal:listeners.signal});
 addEventListener('pagehide',event=>{if(!event.persisted)dispose();},{signal:listeners.signal});

 // renderer.dispose() 只释放显存资源，上下文本身要 forceContextLoss() 才会交还浏览器
 function dispose(){
  cancelAnimationFrame(loop);
  listeners.abort();
  mesh.geometry.dispose();material.dispose();
  uniforms.uTex.value.dispose();overlayTexture.dispose();
  renderer.dispose();renderer.forceContextLoss();
  canvas.remove();
 }

 return {
  update(nextPose){pose=nextPose;},
  setActive,
  dispose
 };
}
