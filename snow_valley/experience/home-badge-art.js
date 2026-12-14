// 名片正面的人像：首页改成山谷海报后不再显示整张人物图，这里单独预载，从中裁出头像
const PORTRAIT_IMAGE=new Image();PORTRAIT_IMAGE.src=new URL('./home-v18.webp',import.meta.url).href;
export const portraitReady=PORTRAIT_IMAGE.decode().catch(()=>{});
const IDLE_RENDER_SCALE=1;
const MOTION_RENDER_SCALE=.75;
const FACE_WIDTH=448;
const FACE_HEIGHT=640;
const PORTRAIT=[900,208,210,238];
const STRAP_SAMPLES=48;
const PRINT_PERIOD=1.06;
const STRAP_NODES=9;

function drawCardFace({THREE,panel,back}){
 const surface=document.createElement('canvas');
 surface.width=FACE_WIDTH;surface.height=FACE_HEIGHT;
 const ctx=surface.getContext('2d');
 const gradient=ctx.createLinearGradient(0,0,448,640);
 gradient.addColorStop(0,'#151515');gradient.addColorStop(.6,'#070707');gradient.addColorStop(1,'#181818');
 ctx.fillStyle=gradient;ctx.fillRect(0,0,448,640);
 ctx.strokeStyle='#ffffff0d';
 for(let x=0;x<448;x+=15){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,640);ctx.stroke();}
 for(let y=0;y<640;y+=15){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(448,y);ctx.stroke();}
 const face=panel.querySelector(back?'.badge-back':'.badge-front');
 const write=(text,x,y,font='18px Consolas, Microsoft YaHei')=>{
  ctx.font=font;ctx.fillStyle='#fafafa';ctx.fillText(text,x,y);
 };
 ctx.strokeStyle='#ffffff32';
 ctx.strokeRect(5,5,438,630);
 drawPrintField(ctx);
 write(face.querySelector('.badge-kicker').firstChild.textContent.trim(),32,80);
 write('01',389,80,'bold 18px Consolas');
 write(face.querySelector('strong').textContent,29,154,'bold 65px Arial, Microsoft YaHei');
 if(back){
  [...face.querySelectorAll('small')].forEach((line,index)=>write(line.textContent,32,252+index*38));
 }else{
  const poster=PORTRAIT_IMAGE;
  if(poster.complete&&poster.naturalWidth){ctx.filter='grayscale(1) brightness(1.45)';ctx.drawImage(poster,...PORTRAIT,190,177,223,254);ctx.filter='none';}
  write('AI 训练师',32,212,'bold 21px Microsoft YaHei');
  write('WORK NOTES',32,270);write('视频标注',32,308);write('质量复核',32,337);
  write('FOCUS',32,397);write('多模态',32,435);write('世界模型',32,464);
  write('OBSERVING WORLDS',190,467,'bold 18px Consolas');
  write('从细节理解场景，',190,501);write('用记录检验判断。',190,529);
 }
 ctx.strokeStyle='#ffffff46';
 for(const y of [169,554]){ctx.beginPath();ctx.moveTo(30,y);ctx.lineTo(416,y);ctx.stroke();}
 ctx.fillStyle='#f4f4f4';
 for(let x=30;x<199;x+=5)ctx.fillRect(x,577,x%3===0?3:1,20);
 write('FIELD NOTES / 01',259,591,'bold 16px Consolas');
 const texture=new THREE.CanvasTexture(surface);
 texture.colorSpace=THREE.SRGBColorSpace;
 return texture;
}

function drawPrintField(ctx){
 // A printed halftone concentrated in the lower-right corner, behind the lettering.
 for(let row=0;row<17;row++){
  for(let col=0;col<22;col++){
   const x=178+col*11,y=448+row*11;
   const ring=Math.hypot((x-369)/146,(y-633)/155);
   const pattern=((row*17+col*13)%11)/11;
   const strength=Math.max(0,1-Math.abs(ring-.79)*2.8);
   if(pattern>strength)continue;
   ctx.fillStyle=`rgba(255,255,255,${.04+strength*.26})`;
   ctx.fillRect(x,y,4+strength*5,4+strength*5);
  }
 }
}

function drawStrapPrint(THREE){
 const surface=document.createElement('canvas');
 surface.width=512;surface.height=64;
 const ctx=surface.getContext('2d');
 ctx.fillStyle='#0c0c0c';ctx.fillRect(0,0,512,64);
 ctx.fillStyle='#242424';
 for(let x=0;x<512;x+=4)ctx.fillRect(x,0,1,64);
 ctx.fillStyle='#454545';ctx.fillRect(0,2,512,2);ctx.fillRect(0,60,512,2);
 ctx.fillStyle='#fff';ctx.font='bold 38px Arial';
 ctx.textAlign='center';ctx.textBaseline='middle';
 ctx.fillText('AI TRAINER  /  01',256,32);
 const texture=new THREE.CanvasTexture(surface);
 texture.colorSpace=THREE.SRGBColorSpace;
 texture.wrapS=THREE.RepeatWrapping;
 return texture;
}

function makeStrap(THREE,scene,restLength){
 const geometry=new THREE.BufferGeometry();
 const vertices=new Float32Array((STRAP_SAMPLES+1)*6);
 const uvs=new Float32Array((STRAP_SAMPLES+1)*4);
 const indices=[];
 for(let i=0;i<=STRAP_SAMPLES;i++){
  if(i<STRAP_SAMPLES){const a=i*2;indices.push(a,a+1,a+2,a+1,a+3,a+2);}
 }
 const positions=new THREE.BufferAttribute(vertices,3).setUsage(THREE.DynamicDrawUsage);
 geometry.setAttribute('position',positions);
 const uv=new THREE.BufferAttribute(uvs,2).setUsage(THREE.DynamicDrawUsage);
 geometry.setAttribute('uv',uv);
 geometry.setIndex(indices);
 const ribbon=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({map:drawStrapPrint(THREE),side:THREE.DoubleSide}));
 ribbon.frustumCulled=false;
 scene.add(ribbon);
 const samples=Array.from({length:STRAP_SAMPLES+1},()=>new THREE.Vector3());
 const curve=new THREE.CatmullRomCurve3(Array.from({length:STRAP_NODES},()=>new THREE.Vector3()),false,'centripetal');
 const tangent=new THREE.Vector3(),side=new THREE.Vector3(),average=new THREE.Vector3();
 return points=>{
  const last=points.length-1;
  const slack=1-points[0].distanceTo(points[last])/restLength;
  const smoothing=THREE.MathUtils.lerp(.34,.13,THREE.MathUtils.smoothstep(slack,.02,.28));
  curve.points[0].copy(points[0]);
  curve.points[last].copy(points[last]);
  for(let i=1;i<last;i++){
   average.copy(points[i-1]).lerp(points[i+1],.5);
   curve.points[i].copy(points[i]).lerp(average,smoothing);
  }
  for(let i=0;i<=STRAP_SAMPLES;i++)curve.getPoint(i/STRAP_SAMPLES,samples[i]);
  let distance=0;
  for(let i=0;i<=STRAP_SAMPLES;i++){
   const point=samples[i];
   if(i)distance+=point.distanceTo(samples[i-1]);
   tangent.subVectors(samples[Math.min(STRAP_SAMPLES,i+1)],samples[Math.max(0,i-1)]);
   side.set(-tangent.y,tangent.x,0).normalize().multiplyScalar(.073);
   uv.setXY(i*2,distance/PRINT_PERIOD,0);uv.setXY(i*2+1,distance/PRINT_PERIOD,1);
   positions.setXYZ(i*2,point.x-side.x,point.y-side.y,point.z);
   positions.setXYZ(i*2+1,point.x+side.x,point.y+side.y,point.z);
  }
  positions.needsUpdate=true;uv.needsUpdate=true;
 };
}

function getRenderRegion(layout){
 // Reach of every corner from the fixed anchor, including an allowance for joint compliance.
 const reach=100*(layout.length+Math.hypot(layout.width/2,layout.height,.035))+32;
 const left=Math.max(0,Math.floor(layout.x*100-reach));
 const right=Math.min(Math.ceil(layout.w),Math.ceil(layout.x*100+reach));
 const bottom=Math.min(Math.ceil(layout.h),Math.ceil(reach));
 return {left,width:right-left,height:bottom};
}

export function createBadgeArt({THREE,layout,panel}){
 const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
 renderer.setPixelRatio(IDLE_RENDER_SCALE);
 const region=getRenderRegion(layout);
 renderer.setSize(region.width,region.height);
 const scene=new THREE.Scene();
 const camera=new THREE.OrthographicCamera(region.left/100,(region.left+region.width)/100,0,-region.height/100,.1,50);
 camera.position.z=12;camera.updateMatrixWorld();
 const face=back=>new THREE.MeshPhysicalMaterial({
  map:drawCardFace({THREE,panel,back}),roughness:.78,clearcoat:.23,clearcoatRoughness:.48,
 });
 const edge=new THREE.MeshStandardMaterial({color:0x444444,roughness:.48,metalness:.45});
 const card=new THREE.Mesh(new THREE.BoxGeometry(layout.width,layout.height,.035),[edge,edge,edge,edge,face(false),face(true)]);
 const clip=new THREE.Mesh(new THREE.TorusGeometry(.067,.018,8,25),edge);
 clip.position.set(0,layout.height/2-.045,.015);
 card.add(clip);scene.add(card);
 const outline=new THREE.LineSegments(new THREE.EdgesGeometry(card.geometry),new THREE.LineBasicMaterial({color:0xe7d3a4}));
 outline.visible=false;
 card.add(outline);
 scene.add(new THREE.AmbientLight(0xffffff,1.95));
 const key=new THREE.DirectionalLight(0xffffff,1.35);
 key.position.set(-3,1,5);scene.add(key);
 const strap=makeStrap(THREE,scene,layout.length);
 renderer.domElement.className='badge-viewport';
 renderer.domElement.style.left=`${region.left}px`;
 renderer.domElement.setAttribute('aria-hidden','true');
 panel.prepend(renderer.domElement);
 function setMotionQuality(moving){
  const scale=moving?MOTION_RENDER_SCALE:IDLE_RENDER_SCALE;
  if(renderer.getPixelRatio()!==scale)renderer.setPixelRatio(scale);
 }
 return {renderer,scene,camera,card,strap,outline,setMotionQuality,dispose(){
  const materials=new Set();
  scene.traverse(object=>{
   object.geometry?.dispose();
   if(object.material)for(const material of [object.material].flat())materials.add(material);
  });
  for(const material of materials){material.map?.dispose();material.dispose();}
  // dispose() 不会交还上下文；每次开名片都新建渲染器，不 forceContextLoss 会越积越多
  renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();
 }};
}
