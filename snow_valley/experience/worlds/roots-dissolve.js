// 徽标粒子转场：在大圆环 + LY 的表面按面积均匀撒点，转场时实体淡出、粒子向外飞散并上浮；
// 进度完全由开场时间轴驱动，所以往回滚动时粒子会重新聚回成徽标。
const COUNT=5200;
const PALETTE=[0x86e6e2,0xb9a4ff,0xf2c47c,0xe6f4ff,0x7fd3d6,0xd98fc0];
const VERTEX=`
 attribute vec3 aDir,aColor;attribute float aSeed,aSize;
 uniform float uDissolve,uTime,uPixelRatio;
 varying vec3 vColor;varying float vAlpha;
 void main(){
  // 每颗粒子错开起飞：种子小的先散，形成从边缘开始碎裂的感觉。
  float local=clamp((uDissolve-aSeed*.38)/.62,0.,1.);
  float ease=local*local*(3.-2.*local);
  vec3 outward=normalize(position+vec3(.0001))*.55+aDir;
  vec3 swirl=vec3(sin(uTime*1.3+aSeed*40.),cos(uTime*1.1+aSeed*23.),sin(uTime*.9+aSeed*31.))*.05;
  vec3 p=position+outward*ease*(.9+aSeed*2.2)+vec3(0.,ease*ease*.9,0.)+swirl*ease;
  vec4 view=modelViewMatrix*vec4(p,1.);
  gl_Position=projectionMatrix*view;
  gl_PointSize=aSize*uPixelRatio*(1.+ease*.8)*clamp(16./max(1.,-view.z),.6,1.4);
  // 出现：实体开始淡出的同时在表面亮起；消失：飞出后半段逐渐熄灭。
  float appear=smoothstep(0.,.10,uDissolve-aSeed*.38+.06);
  float twinkle=.78+.22*sin(uTime*6.+aSeed*90.);
  vAlpha=appear*(1.-smoothstep(.45,1.,ease))*twinkle;
  vColor=aColor;
 }`;
const FRAGMENT=`
 varying vec3 vColor;varying float vAlpha;
 void main(){
  vec2 p=gl_PointCoord-.5;float r=dot(p,p)*4.;
  float alpha=exp(-r*3.2)*(1.-smoothstep(.7,1.,r));
  if(alpha*vAlpha<.004)discard;
  gl_FragColor=vec4(vColor*(1.+exp(-r*14.)*.8),alpha*vAlpha);
 }`;

function randomSource(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}

// 收集 mark 下所有网格的三角形（已换算到 mark 的本地坐标），按面积加权采样。
function sampleSurface({THREE,mark,count,random}){
 mark.updateMatrixWorld(true);
 const toMark=new THREE.Matrix4().copy(mark.matrixWorld).invert();
 const triangles=[],areas=[];let total=0;
 const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3(),ab=new THREE.Vector3(),ac=new THREE.Vector3();
 mark.traverse(object=>{
  if(!object.isMesh||!object.geometry?.attributes?.position)return;
  const matrix=new THREE.Matrix4().multiplyMatrices(toMark,object.matrixWorld);
  const position=object.geometry.attributes.position,index=object.geometry.index;
  const triangleCount=index?index.count/3:position.count/3;
  const vertex=i=>index?index.getX(i):i;
  for(let t=0;t<triangleCount;t++){
   a.fromBufferAttribute(position,vertex(t*3)).applyMatrix4(matrix);
   b.fromBufferAttribute(position,vertex(t*3+1)).applyMatrix4(matrix);
   c.fromBufferAttribute(position,vertex(t*3+2)).applyMatrix4(matrix);
   const area=ab.subVectors(b,a).cross(ac.subVectors(c,a)).length()*.5;
   if(area<=0)continue;
   total+=area;triangles.push(a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z);areas.push(total);
  }
 });
 const points=new Float32Array(count*3);
 if(!areas.length)return points;
 for(let i=0;i<count;i++){
  const target=random()*total;let lo=0,hi=areas.length-1;
  while(lo<hi){const mid=(lo+hi)>>1;if(areas[mid]<target)lo=mid+1;else hi=mid;}
  let u=random(),v=random();if(u+v>1){u=1-u;v=1-v;}
  const o=lo*9;
  for(let k=0;k<3;k++)points[i*3+k]=triangles[o+k]+(triangles[o+3+k]-triangles[o+k])*u+(triangles[o+6+k]-triangles[o+k])*v;
 }
 return points;
}

export function createMarkDissolve({THREE,mark}){
 const random=randomSource(2741);
 const positions=sampleSurface({THREE,mark,count:COUNT,random});
 const dirs=new Float32Array(COUNT*3),colors=new Float32Array(COUNT*3),seeds=new Float32Array(COUNT),sizes=new Float32Array(COUNT);
 const color=new THREE.Color();
 for(let i=0;i<COUNT;i++){
  const theta=random()*Math.PI*2,phi=Math.acos(1-2*random()),speed=.25+random()*.75;
  dirs[i*3]=Math.sin(phi)*Math.cos(theta)*speed;dirs[i*3+1]=Math.cos(phi)*speed;dirs[i*3+2]=Math.sin(phi)*Math.sin(theta)*speed;
  color.setHex(PALETTE[Math.floor(random()*PALETTE.length)]).multiplyScalar(.7+random()*.5);
  colors.set([color.r,color.g,color.b],i*3);
  seeds[i]=random();sizes[i]=1.6+Math.pow(random(),2.2)*4.2;
 }
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));
 geometry.setAttribute('aDir',new THREE.BufferAttribute(dirs,3));
 geometry.setAttribute('aColor',new THREE.BufferAttribute(colors,3));
 geometry.setAttribute('aSeed',new THREE.BufferAttribute(seeds,1));
 geometry.setAttribute('aSize',new THREE.BufferAttribute(sizes,1));
 const uniforms={uDissolve:{value:0},uTime:{value:0},uPixelRatio:{value:1}};
 const material=new THREE.ShaderMaterial({uniforms,vertexShader:VERTEX,fragmentShader:FRAGMENT,
  transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
 const points=new THREE.Points(geometry,material);
 points.frustumCulled=false;points.visible=false;points.name='mark-dissolve';
 mark.add(points);
 // 实体材质：转场时淡出。只收集 mark 下的网格材质（与开场小 LY 共享同一材质对象）。
 const solids=new Set();
 mark.traverse(object=>{if(object.isMesh)for(const m of [object.material].flat())solids.add(m);});
 for(const m of solids){m.userData.baseOpacity??=m.opacity;m.transparent=true;}
 let last=-1;
 return {
  setPixelRatio(value){uniforms.uPixelRatio.value=value;},
  update(dissolve,time){
   uniforms.uTime.value=time;
   points.visible=dissolve>.001&&dissolve<.999;
   if(Math.abs(dissolve-last)<.0005)return;
   last=dissolve;uniforms.uDissolve.value=dissolve;
   const solid=1-Math.min(1,Math.max(0,(dissolve-.04)/.36));
   const fade=solid*solid*(3-2*solid);
   for(const m of solids){m.opacity=m.userData.baseOpacity*fade;m.depthWrite=fade>.98;}
  },
  inspect(){return {count:COUNT,dissolve:uniforms.uDissolve.value,visible:points.visible};}
 };
}
