import {createPanelNoise} from './roots-panel-noise.js';
import {createRootPanelMaterial} from './roots-panel-shader.js';
import {PANEL_SHAPE,createRoundedPanelGeometry} from './roots-panel-shape.js';
export const PANEL_SCALE=.9;
const PANEL_WIDTH=5.8*PANEL_SCALE;
const PANEL_HEIGHT=3.65*PANEL_SCALE;
// 单条螺旋队列：相邻展板转 38° 并下降 3.0，上一张在左上、下一张在右下，
// 只在角上轻微交叠，前后展板都能看到又不拥挤（参考站的纵向卡片队列）。
export const ROOT_ORBIT={angleStep:38*Math.PI/180,heightStep:3.0,radius:8};
export function getRootPath(progress){
 const angle=progress*ROOT_ORBIT.angleStep;
 return {x:Math.sin(angle)*ROOT_ORBIT.radius,y:-progress*ROOT_ORBIT.heightStep,z:Math.cos(angle)*ROOT_ORBIT.radius,angle,radius:ROOT_ORBIT.radius,width:PANEL_WIDTH,height:PANEL_HEIGHT};
}
export function getPanelLayout(panel,index){
 return {id:panel.id,...getRootPath(index)};
}
const PALETTES=[
 {base:'#081d29',mid:'#18525d',light:'#3b7880',accent:0x65cbd6,tint:0x16505b},
 {base:'#240b1b',mid:'#64162c',light:'#a33a45',accent:0xbe3e55,tint:0x591429},
 {base:'#0a1d26',mid:'#16483e',light:'#4a537f',accent:0x6e929b,tint:0x153b3c}
];
// 卡面纹理只承载文字（黑底白字）：着色器把它当作文字遮罩，叠在流动画面或封面之上。
function drawPanelTexture({panel,index,count}){
 const canvas=document.createElement('canvas');
 canvas.width=1024;canvas.height=644;
 const ctx=canvas.getContext('2d');
 ctx.scale(1024/1536,644/968);
 ctx.fillStyle='#000';ctx.fillRect(0,0,1536,968);
 ctx.textAlign='center';ctx.fillStyle='#d4e5edcc';ctx.font='26px Consolas,monospace';
 if('letterSpacing' in ctx)ctx.letterSpacing='8px';
 ctx.fillText(`${String(index+1).padStart(2,'0')} / ${String(count).padStart(2,'0')}`,768,300);
 ctx.shadowColor='#000b';ctx.shadowBlur=8;ctx.fillStyle='#f5f8fc';
 if('letterSpacing' in ctx)ctx.letterSpacing='14px';
 ctx.font='300 100px "Microsoft YaHei",sans-serif';
 ctx.fillText(panel.title,768,497);
 if('letterSpacing' in ctx)ctx.letterSpacing='4px';
 ctx.shadowBlur=0;ctx.fillStyle='#e2ebf4';ctx.font='500 34px "Microsoft YaHei",sans-serif';
 ctx.fillText(panel.status,768,662);
 if('letterSpacing' in ctx)ctx.letterSpacing='0px';
 if(index===0){
  ctx.strokeStyle='#76c6d738';ctx.lineWidth=1;
  for(const [x,y,sx,sy] of [[112,110,1,1],[1424,110,-1,1],[112,850,1,-1],[1424,850,-1,-1]]){
   ctx.beginPath();ctx.moveTo(x+sx*45,y);ctx.lineTo(x,y);ctx.lineTo(x,y+sy*24);ctx.stroke();
  }
 }
 return canvas;
}
function createGlassPanel({THREE,panel,index,geometry,texture,noiseTexture,aspect}){
 const palette=PALETTES[panel.groupIndex],holder=new THREE.Group();
 const front=new THREE.Mesh(geometry.face,createRootPanelMaterial({THREE,texture,noiseTexture,palette,seed:index*.713,aspect,group:panel.groupIndex}));
 front.position.z=.031;front.userData.panelIndex=index;holder.add(front);
 const backMaterial=new THREE.MeshBasicMaterial({color:palette.base,side:THREE.BackSide,transparent:true,opacity:.82,depthWrite:false});
 const back=new THREE.Mesh(geometry.face,backMaterial);
 back.visible=false;back.position.z=-.031;back.userData.panelIndex=index;holder.add(back);
 const edgeMaterial=new THREE.MeshBasicMaterial({color:palette.base,transparent:true,opacity:.9});
 const rim=new THREE.Mesh(geometry.body,[new THREE.MeshBasicMaterial({visible:false}),edgeMaterial]);
 rim.position.z=-PANEL_SHAPE.thickness/2;rim.userData.panelIndex=index;holder.add(rim);
 return {holder,front,back,rim,outlines:[],glow:0,visibility:1};
}
export function createPanelMeshes({THREE,panels,scene,anisotropy=1}){
 const noiseTexture=createPanelNoise(THREE);
 return panels.map((panel,index)=>{
  const layout=getPanelLayout(panel,index),geometry=createRoundedPanelGeometry({THREE,layout});
  const texture=new THREE.CanvasTexture(drawPanelTexture({panel,index,count:panels.length}));
  texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=Math.min(4,anisotropy);
  const entry=createGlassPanel({THREE,panel,index,geometry,texture,noiseTexture,aspect:layout.width/layout.height});
  // 项目封面（content.json 的 cover 字段，路径相对于 roots.html）：加载成功后替换生成画面。
  if(panel.cover){
   new THREE.TextureLoader().load(panel.cover,cover=>{
    cover.colorSpace=THREE.SRGBColorSpace;
    const u=entry.front.material.uniforms;
    u.uCover.value=cover;u.uCoverAspect.value=cover.image.width/cover.image.height;u.uHasCover.value=1;
   },undefined,()=>console.warn('项目封面加载失败',panel.cover));
  }
  entry.holder.position.set(layout.x,layout.y,layout.z);
  entry.holder.rotation.set(PANEL_SHAPE.pitch,layout.angle+PANEL_SHAPE.yaw,PANEL_SHAPE.roll,'YXZ');
  scene.add(entry.holder);
  return {...entry,origin:entry.holder.position.clone(),rotation:entry.holder.quaternion.clone(),layout};
 });
}
