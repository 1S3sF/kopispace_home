// 水润层：一张固定在页面背后的全屏 WebGL 画布，接管所有 .media 图片 / 视频的绘制，
// 并在影像一屏画出蜿蜒的红杉色根带。
//   · 果冻弯曲：滚动越快，图片中部越向滚动反方向鼓起，停下后回弹；
//   · 液面波纹：鼠标悬停处有一圈圈水波，滚动时整张图有轻微水流扭动；
//   · 色散：快速滚动时 RGB 轻微错开；
//   · 视差与悬停放大、圆角变大都在着色器里完成。
// DOM 里的 .media 仍然负责布局、圆角裁切区域和标签；WebGL 只是按它们的位置逐帧绘制。

import {REEL_VERTEX,MEDIA_FRAGMENT} from './reel-shaders.js';
import {drawCrossSection} from './roots-crosscut.js';
const MEDIA_VERTEX=`
 uniform float uVel;
 varying vec2 vUv;varying float vDepth;
 void main(){
  vUv=uv;vDepth=0.;vec3 p=position;
  // 果冻：沿宽度方向的正弦弯曲，中间鼓、两端固定。
  p.y+=sin(uv.x*3.14159)*uVel*.09;
  p.x+=sin(uv.y*3.14159)*uVel*.012;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
 }`;
const RIBBON_VERTEX=`
 uniform float uTime,uHeight,uThick;
 varying vec3 vNormal;varying float vT,vGroove;
 void main(){
  vT=uv.x;vNormal=normalize(normalMatrix*normal);
  // 树皮沟：沿长度方向的纵向深沟，略微扭转，向外推开表面
  vGroove=sin(uv.y*6.2832*9.+sin(uv.x*70.)*1.3+uv.x*12.);
  vec3 p=position+normal*vGroove*uThick*.07;
  // 缓慢摆动：整条根带像在水里轻轻漂
  p.y+=sin(uv.x*7.+uTime*.7)*uHeight*.012;
  p.x+=cos(uv.x*5.+uTime*.5)*uHeight*.008;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
 }`;
const RIBBON_FRAGMENT=`
 uniform float uProgress;
 varying vec3 vNormal;varying float vT,vGroove;
 void main(){
  if(vT>uProgress)discard;
  vec3 n=normalize(vNormal),light=normalize(vec3(-.4,.7,.8));
  vec3 base=mix(vec3(.47,.16,.09),vec3(.80,.40,.27),smoothstep(0.,1.,vT));
  // 沟底更深、棱上更亮，像红杉纤维状的树皮
  base*=.68+.32*smoothstep(-.7,.8,vGroove);
  base+=vec3(.06,.03,.02)*smoothstep(.85,1.,vGroove);
  float diffuse=.42+.58*max(dot(n,light),0.);
  float spec=pow(max(dot(reflect(-light,n),vec3(0.,0.,1.)),0.),28.)*.55;
  float rim=pow(1.-max(n.z,0.),2.)*.18;
  // 生长端头柔和收尾
  float tip=smoothstep(uProgress,uProgress-.015,vT);
  gl_FragColor=vec4(base*diffuse+spec+rim,tip);
  #include <colorspace_fragment>
 }`;

// 根带走向（相对影像一屏的宽高，y 向下）：从上方垂下，绕过左侧影像卡，再向右下蜿蜒出画面。
const RIBBON_PATH=[[.31,-.18],[.33,.08],[.27,.24],[.13,.33],[.04,.47],[.05,.64],[.14,.76],[.29,.75],[.40,.58],[.49,.42],[.62,.37],[.74,.47],[.82,.66],[.90,.82],[1.1,.86]];

// 影像占位画面：雾中的红杉林。远近三层树干、斜射的光束、地面蕨丛；经双色调和镜头漂移后像一段电影画面。
function drawForest(ctx,width,height){
 let s=4049;const rnd=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};
 const sky=ctx.createLinearGradient(0,0,0,height);
 sky.addColorStop(0,'#f4efe4');sky.addColorStop(.55,'#cfc3b0');sky.addColorStop(1,'#5a4636');
 ctx.fillStyle=sky;ctx.fillRect(0,0,width,height);
 // 三层树干：越远越淡越细，越近越暗越粗，底部微微外张成板根
 for(const layer of [{n:14,w:[14,30],tone:'rgba(120,98,82,.45)'},{n:9,w:[30,60],tone:'rgba(78,52,38,.75)'},{n:5,w:[70,130],tone:'rgba(36,20,14,.95)'}]){
  for(let i=0;i<layer.n;i++){
   const x=rnd()*width,w=layer.w[0]+rnd()*(layer.w[1]-layer.w[0]),lean=(rnd()-.5)*w*.6;
   const g=ctx.createLinearGradient(x-w,0,x+w,0);g.addColorStop(0,layer.tone);g.addColorStop(.35,'rgba(255,230,200,.10)');g.addColorStop(1,layer.tone);
   ctx.fillStyle=layer.tone;ctx.beginPath();
   ctx.moveTo(x-w*.45+lean,-10);ctx.lineTo(x+w*.45+lean,-10);
   ctx.quadraticCurveTo(x+w*.5,height*.8,x+w*.9,height+10);ctx.lineTo(x-w*.9,height+10);ctx.quadraticCurveTo(x-w*.5,height*.8,x-w*.45+lean,-10);ctx.fill();
   // 纵向树皮条纹
   ctx.strokeStyle='rgba(255,220,190,.06)';ctx.lineWidth=2;
   for(let k=0;k<4;k++){const bx=x-w*.3+k*w*.2;ctx.beginPath();ctx.moveTo(bx+lean,0);ctx.lineTo(bx+lean*.2,height);ctx.stroke();}
  }
  // 每层之间一层雾
  const fog=ctx.createLinearGradient(0,height*.3,0,height);fog.addColorStop(0,'rgba(240,232,220,0)');fog.addColorStop(.6,'rgba(240,232,220,.28)');fog.addColorStop(1,'rgba(240,232,220,0)');
  ctx.fillStyle=fog;ctx.fillRect(0,0,width,height);
 }
 // 斜射光束
 ctx.globalCompositeOperation='lighter';
 for(let i=0;i<5;i++){
  const x=width*(.15+rnd()*.7),spread=60+rnd()*120;
  const beam=ctx.createLinearGradient(x,0,x+spread*.5,height);beam.addColorStop(0,'rgba(255,236,200,.22)');beam.addColorStop(1,'rgba(255,236,200,0)');
  ctx.fillStyle=beam;ctx.beginPath();ctx.moveTo(x-20,0);ctx.lineTo(x+20,0);ctx.lineTo(x+spread*1.4,height);ctx.lineTo(x+spread*.3,height);ctx.fill();
 }
 ctx.globalCompositeOperation='source-over';
 // 地面蕨丛剪影
 ctx.fillStyle='rgba(28,18,12,.9)';
 for(let i=0;i<60;i++){const x=rnd()*width,h=height*(.06+rnd()*.12),w=30+rnd()*60;ctx.beginPath();ctx.ellipse(x,height,w,h,0,Math.PI,0);ctx.fill();}
}

function placeholderTexture(THREE,media){
 if(media.classList.contains('reel-frame')){
  const canvas=document.createElement('canvas');canvas.width=1280;canvas.height=720;
  drawForest(canvas.getContext('2d'),1280,720);
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
  return {texture,size:[1280,720]};
 }
 const canvas=drawCrossSection(media),width=canvas.width,height=canvas.height;
 const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
 return {texture,size:[width,height]};
}

export async function createLiquid({reduced}){
 const vendor=location.pathname.includes('/hub_preview/')?'../../dist/experience/worlds/vendor/':'./vendor/';
 const THREE=await import(vendor+'three.module.js');
 const canvas=document.createElement('canvas');canvas.className='liquid-canvas';canvas.setAttribute('aria-hidden','true');
 document.body.prepend(canvas);
 const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true,premultipliedAlpha:false});
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
 const scene=new THREE.Scene();
 const camera=new THREE.OrthographicCamera(0,1,0,-1,-2000,2000);

 // ---------- 图片平面 ----------
 const planeGeometry=new THREE.PlaneGeometry(1,1,32,24);
 const reelGeometry=new THREE.PlaneGeometry(1,1,64,40);   // 卷曲需要更密的网格
 const items=[...document.querySelectorAll('.media')].map(media=>{
  const placeholder=placeholderTexture(THREE,media);
  const uniforms={uTex:{value:placeholder.texture},uSize:{value:new THREE.Vector2(1,1)},uTexSize:{value:new THREE.Vector2(...placeholder.size)},
   uMouse:{value:new THREE.Vector2(.5,.5)},uVel:{value:0},uTime:{value:0},uHover:{value:0},uRadius:{value:22},uZoom:{value:1.1},uShift:{value:0},uOpacity:{value:1},
   uDuotone:{value:0},uDrift:{value:0}};
  const reel=media.classList.contains('reel-frame');
  if(reel)Object.assign(uniforms,{uCurl:{value:0},uTiltX:{value:0},uTiltY:{value:0},uRotZ:{value:0},uPersp:{value:2000},uCenter:{value:new THREE.Vector2()}});
  const mesh=new THREE.Mesh(reel?reelGeometry:planeGeometry,new THREE.ShaderMaterial({uniforms,vertexShader:reel?REEL_VERTEX:MEDIA_VERTEX,fragmentShader:MEDIA_FRAGMENT,transparent:true,depthTest:false,depthWrite:false}));
  mesh.renderOrder=2;mesh.frustumCulled=false;scene.add(mesh);
  const item={media,mesh,uniforms,hover:0,reel,tilt:{x:0,y:0}};
  // 真实图片 / 视频：放进 .media 后自动替换占位纹理
  const source=media.querySelector('img,video');
  if(source?.tagName==='VIDEO'){const t=new THREE.VideoTexture(source);t.colorSpace=THREE.SRGBColorSpace;uniforms.uTex.value=t;
   const size=()=>uniforms.uTexSize.value.set(source.videoWidth||16,source.videoHeight||9);source.addEventListener('loadedmetadata',size);size();}
  else if(source){const use=()=>{const t=new THREE.Texture(source);t.colorSpace=THREE.SRGBColorSpace;t.needsUpdate=true;uniforms.uTex.value=t;uniforms.uTexSize.value.set(source.naturalWidth,source.naturalHeight);};
   source.complete&&source.naturalWidth?use():source.addEventListener('load',use,{once:true});}
  return item;
 });

 // ---------- 根带 ----------
 const sticky=document.querySelector('.reel-sticky'),pin=document.querySelector('.reel-pin');
 const ribbonUniforms={uTime:{value:0},uHeight:{value:800},uThick:{value:27},uProgress:{value:0}};
 const ribbon=new THREE.Mesh(new THREE.BufferGeometry(),new THREE.ShaderMaterial({uniforms:ribbonUniforms,vertexShader:RIBBON_VERTEX,fragmentShader:RIBBON_FRAGMENT,transparent:true,depthTest:false,depthWrite:false}));
 ribbon.renderOrder=1;ribbon.frustumCulled=false;scene.add(ribbon);
 let ribbonSize=[0,0];
 function buildRibbon(width,height){
  ribbon.geometry.dispose();
  const curve=new THREE.CatmullRomCurve3(RIBBON_PATH.map(([x,y])=>new THREE.Vector3(x*width,-y*height,0)),false,'centripetal');
  const thick=Math.max(18,height*.034);
  ribbon.geometry=new THREE.TubeGeometry(curve,320,thick,28,false);
  ribbonUniforms.uHeight.value=height;ribbonUniforms.uThick.value=thick;ribbonSize=[width,height];
 }

 // ---------- 输入 ----------
 const pointer={x:-1e4,y:-1e4};
 addEventListener('pointermove',event=>{pointer.x=event.clientX;pointer.y=event.clientY;},{passive:true});
 document.addEventListener('pointerleave',()=>{pointer.x=pointer.y=-1e4;});

 function resize(){
  renderer.setSize(innerWidth,innerHeight,false);
  camera.right=innerWidth;camera.bottom=-innerHeight;camera.updateProjectionMatrix();
 }
 addEventListener('resize',resize);resize();
 document.documentElement.classList.add('gl-media');

 return {
  render({time,dt,velocity}){
   const vel=reduced.matches?0:velocity;
   let anything=false;
   for(const item of items){
    const {media,mesh,uniforms}=item;
    const box=media.getBoundingClientRect();
    let width=box.width,height=box.height,rotation=0;
    if(item.reel){
     // 影像卡带旋转缩放：用未变换尺寸 × 缩放，旋转单独传入，避免外接矩形变形。
     const style=getComputedStyle(pin),scale=parseFloat(style.getPropertyValue('--rs'))||1;
     width=media.offsetWidth*scale;height=media.offsetHeight*scale;rotation=-(parseFloat(style.getPropertyValue('--rr'))||0)*Math.PI/180;
    }
    const visible=box.bottom>-50&&box.top<innerHeight+50&&box.width>1;
    mesh.visible=visible;if(!visible)continue;anything=true;
    uniforms.uSize.value.set(width,height);
    if(item.reel){
     // 卷纸：钉住一屏开始时卷得最厉害、向左后方倾斜；放大到满屏的过程中逐渐展平。
     // 鼠标让卡片朝光标方向轻微转动，滚动速度让它晃一下。
     const grow=parseFloat(getComputedStyle(pin).getPropertyValue('--grow'))||0,open=1-grow;
     const aimX=pointer.x>-1e3?(pointer.y/innerHeight-.5):0,aimY=pointer.x>-1e3?(pointer.x/innerWidth-.5):0;
     const follow=1-Math.exp(-dt*3);
     item.tilt.x+=(aimX-item.tilt.x)*follow;item.tilt.y+=(aimY-item.tilt.y)*follow;
     const still=reduced.matches?0:1;
     uniforms.uCenter.value.set(box.left+box.width/2,-(box.top+box.height/2));
     uniforms.uCurl.value=(.14+.62*open)*still+Math.abs(vel)*.45;
     uniforms.uTiltY.value=(-.55*open+item.tilt.y*.26)*still;
     uniforms.uTiltX.value=(.24*open+item.tilt.x*.18)*still;
     uniforms.uRotZ.value=rotation;
     uniforms.uPersp.value=Math.max(width,height)*1.05;
     uniforms.uDuotone.value=.92;uniforms.uDrift.value=still;
    }else{
     mesh.position.set(box.left+box.width/2,-(box.top+box.height/2),0);
     mesh.scale.set(width,height,1);mesh.rotation.z=rotation;
    }
    // 悬停：鼠标在卡片内时水波出现、图片微放大、圆角变大（影像卡不变圆角）
    const inside=pointer.x>=box.left&&pointer.x<=box.right&&pointer.y>=box.top&&pointer.y<=box.bottom;
    item.hover+=((inside?1:0)-item.hover)*(1-Math.exp(-dt*(inside?5:2.5)));
    if(inside)uniforms.uMouse.value.set((pointer.x-box.left)/box.width,1-(pointer.y-box.top)/box.height);
    uniforms.uHover.value=reduced.matches?0:item.hover;
    uniforms.uZoom.value=1.1+item.hover*.06;
    uniforms.uRadius.value=item.reel?22:22+item.hover*22;
    // 视差：卡片离屏幕中心越远，画面越向反方向错开
    uniforms.uShift.value=reduced.matches?0:((box.top+box.height/2)-innerHeight/2)/innerHeight*-.05;
    uniforms.uVel.value=vel;uniforms.uTime.value=time;
   }
   // 根带：影像一屏进入视口时开始“长出”，进入钉住阶段前长完
   const stickyBox=sticky.getBoundingClientRect(),pinBox=pin.getBoundingClientRect();
   const showRibbon=stickyBox.bottom>0&&stickyBox.top<innerHeight;
   ribbon.visible=showRibbon;
   if(showRibbon){
    anything=true;
    if(Math.abs(ribbonSize[0]-stickyBox.width)>1||Math.abs(ribbonSize[1]-stickyBox.height)>1)buildRibbon(stickyBox.width,stickyBox.height);
    ribbon.position.set(stickyBox.left,-stickyBox.top,0);
    const grow=Math.min(1,Math.max(0,(innerHeight-pinBox.top)/(innerHeight*1.15)));
    ribbonUniforms.uProgress.value=reduced.matches?1:grow*grow*(3-2*grow)*1.02;
    ribbonUniforms.uTime.value=reduced.matches?0:time;
   }
   // 没有可见的图片 / 根带时直接隐藏画布（不调用 clear：在部分驱动上清屏后会合成为不透明黑色）。
   if(anything)renderer.render(scene,camera);
   if(canvas.hidden===anything)canvas.hidden=!anything;
  }
 };
}
