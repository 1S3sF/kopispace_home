const COLORS=[0x75d6e3,0xd57ba8,0xaa9ad8,0xd5b88a,0xcdd9e5,0x354b66,0x45415f];
// 开场散景以暖金为主，少量青色点缀，对应参考站徽标下方的金色浮尘。
const INTRO_COLORS=[0xe9c27a,0xd6a45a,0xf4dca2,0xb98a4b,0xe9c27a,0x7fd3d6];
// 大散景：暖金 + 青绿，像镜头前失焦的光斑。
const BOKEH_COLORS=[0xe9c27a,0x9fe0d8,0xd6a45a,0x7fd3d6,0xf4dca2,0xb7e6c9];
const LAYERS=[{count:580,kind:0,size:[1,2.6],opacity:.23},{count:1120,kind:1,size:[2.4,7],opacity:.80},
 {count:400,kind:2,size:[.8,2],opacity:.30},{count:64,kind:3,size:[14,28],opacity:.13},
 {count:160,kind:4,size:[7,20],opacity:.32},{count:9600,kind:5,size:[3,11],opacity:.95}];
// 彩色粒子团：贴着主根和悬浮在空中的一簇簇品红 / 紫 / 青绿 / 白色颗粒（参考站中轴周围的“珊瑚”团）。
const CLUSTER_COLORS=[0xe46aa8,0x9a7cf2,0x77e0a0,0x6fd6e2,0xf0e4ff,0xc77be0];
const CLUSTER_COUNT=130;
const VERTEX=`
 attribute vec3 aColor;attribute float aSize,aPhase,aSpeed,aKind;
 uniform float uTime,uViewport,uIntro,uVelocity,uFrontLimit,uAspect,uPointerActive;
 uniform vec2 uPointer;
 varying vec3 vColor;varying float vAlpha,vKind,vAngle,vGlint,vSeed;
 void main(){
  float age=fract(aPhase+uTime*aSpeed),turn=uTime*(.06+aSpeed)+aPhase*6.283;
  vec3 p=position;
  if(uIntro>.5){
   float radial=length(p);float theta=turn*.32;
   p.xz=mat2(cos(theta),-sin(theta),sin(theta),cos(theta))*p.xz;
   p+=vec3(sin(turn*1.1),cos(turn*.7),sin(turn*.8))*.18;
   vAlpha=(1.-smoothstep(4.,8.5,radial))*smoothstep(.8,1.7,radial);
   if(aKind>3.5)vAlpha=(1.-smoothstep(5.5,9.,radial))*smoothstep(1.4,2.4,radial);
  }else if(aKind>4.5){
   // 粒子团整体保持形状，只做轻微呼吸和漂浮。
   p+=vec3(sin(turn*1.3),cos(turn*1.1),sin(turn*.9))*.07;
   p.y+=sin(uTime*.35+aSpeed*120.)*.12+uVelocity*.9*(.4+aPhase);
   vAlpha=.75+.25*sin(uTime*1.7+aPhase*40.);
  }else{
   float spread=aKind<1.5?age*.75:.08;
   vec2 tangent=normalize(vec2(-p.z,p.x)+vec2(.01));
   p.xz+=tangent*(age*1.5+sin(turn)*.13)+normalize(p.xz+vec2(.01))*spread;
   p.y+=sin(turn*.5+aPhase*9.)*.22+age*.65;
   // 滚动惯性：快速滚动时粒子按各自的“质量”落后一段，停手后再漂回。
   p.y+=uVelocity*(aKind>3.5?1.4:.55)*(.4+aPhase);
   vAlpha=1.;
  }
  vec4 view=modelViewMatrix*vec4(p,1.);float distance=length(view.xyz);
  vAlpha*=smoothstep(1.2,3.5,distance)*(1.-smoothstep(35.,70.,distance));
  if(uIntro<.5&&aKind>2.5&&aKind<3.5)vAlpha*=1.-smoothstep(uFrontLimit*.85,uFrontLimit*1.15,-view.z);
  float scale=clamp(sqrt(12./max(1.,-view.z)),.45,1.35);
  if(aKind>2.5)scale=clamp(scale,.75,1.);
  gl_PointSize=aSize*uViewport*scale;
  if(aKind>3.5){
   // 景深：离当前对焦展板越远，光斑越大越淡。
   float focus=uIntro>.5?15.5:uFrontLimit;
   float blur=clamp(abs(-view.z-focus)/9.,0.,1.);
   gl_PointSize*=1.+blur*.8;vAlpha*=1.-blur*.55;
  }
  vec3 facet=normalize(vec3(sin(aPhase*31.),cos(aPhase*17.),sin(aPhase*13.+1.)));
  vGlint=pow(clamp(dot(facet,normalize(-view.xyz))+sin(uTime*.35+aPhase*50.)*.12,0.,1.),12.);
  vColor=aColor;vKind=aKind;vAngle=turn*.28+aPhase*19.;vSeed=aPhase;
  gl_Position=projectionMatrix*view;
  // 鼠标排开：在屏幕空间把光标附近的粒子推开并提亮，越大的粒子被推得越远。
  if(uPointerActive>.01&&gl_Position.w>0.){
   vec2 d=gl_Position.xy/gl_Position.w-uPointer;d.x*=uAspect;
   float near=exp(-dot(d,d)*22.)*uPointerActive;
   vec2 away=d/max(length(d),.0001);away.x/=uAspect;
   gl_Position.xy+=away*near*(aKind>3.5?.07:.045)*gl_Position.w;
   vAlpha*=1.+near*1.6;vGlint+=near*.5;
  }
 }`;
const FRAGMENT=`
 uniform float uOpacity;varying vec3 vColor;varying float vAlpha,vKind,vAngle,vGlint,vSeed;
 void main(){
  vec2 p=(gl_PointCoord-.5)*2.;float radius=length(p),alpha;
  if(vKind>.5&&vKind<1.5){
   float c=cos(vAngle),s=sin(vAngle);vec2 q=mat2(c,-s,s,c)*p;
   float facet=max(abs(q.x)*(.65+vSeed*.35)+abs(q.y),max(q.x*.7-q.y*.35,-q.x*.4+q.y*.8));
   alpha=1.-smoothstep(.65,1.,facet);
  }else if(vKind>4.5){
   alpha=(1.-smoothstep(.55,1.,radius))*(.7+.3*exp(-radius*radius*5.));
  }else if(vKind>3.5){
   // 镜头光斑：实心圆盘 + 稍亮的外圈，边缘柔化。
   float disc=1.-smoothstep(.80,1.,radius);
   alpha=disc*(.55+.45*smoothstep(.55,.92,radius));
  }else alpha=exp(-radius*radius*(vKind>2.5?4.3:3.1))*(1.-smoothstep(.65,1.,radius));
  if(alpha<.005)discard;
  vec3 color=vColor+vec3(.46,.62,.72)*vGlint*(vKind> .5&&vKind<1.5?.65:.12);
  gl_FragColor=vec4(color,alpha*vAlpha*uOpacity);
 }`;
function randomSource(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
function pickPosition({THREE,random,root,rootHeight,intro,kind,index}){
 const theta=random()*Math.PI*2;
 if(intro){
  const azimuth=Math.acos(1-2*random()),radius=(kind===4?2:1.2)+Math.pow(random(),.7)*(kind===4?7:6.5);
  return new THREE.Vector3(Math.sin(azimuth)*Math.cos(theta)*radius,Math.cos(azimuth)*radius-1.2,Math.sin(azimuth)*Math.sin(theta)*radius);
 }
 if(kind===3){const radius=10.2+random()*3.2;return new THREE.Vector3(Math.cos(theta)*radius,4-random()*rootHeight,Math.sin(theta)*radius);}
 if(kind===4){const radius=1.6+Math.pow(random(),.8)*8;return new THREE.Vector3(Math.cos(theta)*radius,3-random()*rootHeight,Math.sin(theta)*radius);}
 const vertices=root.children[0].geometry.attributes.position;
 const anchor=Math.floor(((index%36)/36+.012*random())*vertices.count)%vertices.count;
 const point=new THREE.Vector3().fromBufferAttribute(vertices,anchor).multiply(root.scale);
 const spread=kind===0?.12+random()*.35:kind===1?(.4+Math.pow(random(),1.6)*3.2):3+random()*6;
 point.x+=Math.cos(theta)*spread;point.z+=Math.sin(theta)*spread;point.y+=(random()-.5)*1.4;
 return point;
}
// 粒子团中心：约 85% 直接长在主根表面上（纵向拉长，像珊瑚一样包住中轴），其余悬浮在主根周围的空中。
function clusterCenters({THREE,root,rootHeight,random}){
 const vertices=root.children[0].geometry.attributes.position,v=new THREE.Vector3();
 // 主根外轮廓半径：取顶点到中轴水平距离的 92% 分位，避免个别外甩的细根把半径拉大。
 const radii=[];for(let k=0;k<vertices.count;k+=7){v.fromBufferAttribute(vertices,k).multiply(root.scale);radii.push(Math.hypot(v.x,v.z));}
 radii.sort((a,b)=>a-b);const outer=radii[Math.floor(radii.length*.92)];
 return Array.from({length:CLUSTER_COUNT},(_,i)=>{
  const theta=random()*Math.PI*2;
  if(i%7!==0){
   // 贴在主根外表面：高度取自真实顶点，水平位置放在外轮廓上，粒子团不会被内部根须挡住。
   v.fromBufferAttribute(vertices,Math.floor(random()*vertices.count)).multiply(root.scale);
   const r=outer*(.9+random()*.3);
   return {point:new THREE.Vector3(Math.cos(theta)*r,v.y,Math.sin(theta)*r),radius:.45+random()*.55,stretch:1.8+random()*1.2,color:CLUSTER_COLORS[Math.floor(random()*CLUSTER_COLORS.length)]};
  }
  const r=2.2+random()*6.5;
  return {point:new THREE.Vector3(Math.cos(theta)*r,3-random()*rootHeight,Math.sin(theta)*r),radius:.4+random()*.6,stretch:1.3,color:CLUSTER_COLORS[Math.floor(random()*CLUSTER_COLORS.length)]};
 });
}
function buildLayer(options,layer,index){
 const {THREE,intro}=options,random=randomSource(817+index*193),values={position:[],aColor:[],aSize:[],aPhase:[],aSpeed:[],aKind:[]};
 if(layer.kind===5){
  const centers=clusterCenters({...options,random}),color=new THREE.Color(),tint=new THREE.Color();
  for(let i=0;i<layer.count;i++){
   const cluster=centers[i%centers.length];
   // 近似高斯分布：中心密、外圈稀，形成一团而不是一个球壳。
   const g=()=>(random()+random()+random()-1.5)/1.5;
   const p=cluster.point.clone().add(new THREE.Vector3(g(),g()*cluster.stretch,g()).multiplyScalar(cluster.radius));
   color.setHex(cluster.color).lerp(tint.setHex(CLUSTER_COLORS[Math.floor(random()*CLUSTER_COLORS.length)]),random()*.35).multiplyScalar(.7+random()*.6);
   values.position.push(p.x,p.y,p.z);values.aColor.push(color.r,color.g,color.b);
   values.aSize.push(layer.size[0]+Math.pow(random(),2.4)*(layer.size[1]-layer.size[0]));
   values.aPhase.push(random());values.aSpeed.push(random()*.03);values.aKind.push(5);
  }
 }else for(let i=0;i<layer.count;i++){
  const palette=layer.kind===4?BOKEH_COLORS:intro?INTRO_COLORS:COLORS;
  const point=pickPosition({...options,random,kind:layer.kind,index:i}),color=new THREE.Color(palette[Math.floor(random()*palette.length)]);
  const core=layer.kind===1&&random()<.19;
  const base=layer.kind===4?.45+random()*.45:core?1.05:layer.kind===0?.35:.14+random()*.34;
  color.multiplyScalar(base*(intro&&layer.kind!==4?1.45:1));
  values.position.push(point.x,point.y,point.z);values.aColor.push(color.r,color.g,color.b);
  values.aSize.push(layer.size[0]+Math.pow(random(),1.9)*(layer.size[1]-layer.size[0]));
  values.aPhase.push(random());values.aSpeed.push(.012+random()*.023);values.aKind.push(layer.kind);
 }
 const geometry=new THREE.BufferGeometry();
 for(const [name,array] of Object.entries(values))geometry.setAttribute(name,new THREE.Float32BufferAttribute(array,['position','aColor'].includes(name)?3:1));
 const material=new THREE.ShaderMaterial({uniforms:{uTime:{value:0},uViewport:{value:1},uIntro:{value:Number(intro)},uVelocity:{value:0},uOpacity:{value:layer.opacity},uFrontLimit:{value:10},
  uAspect:{value:1},uPointer:{value:new THREE.Vector2()},uPointerActive:{value:0}},
  vertexShader:VERTEX,fragmentShader:FRAGMENT,transparent:true,depthWrite:false,blending:THREE.NormalBlending});
 const points=new THREE.Points(geometry,material);points.frustumCulled=false;points.name='root-mineral-stream-'+layer.kind;
 if(layer.kind===3){points.layers.set(2);points.renderOrder=4;}
 return points;
}
export function createRootDust({THREE,rootHeight,root,intro=false}){
 // 开场没有主根，不生成粒子团。
 const group=new THREE.Group();group.add(...LAYERS.map((layer,index)=>[layer,index]).filter(([layer])=>!(intro&&layer.kind===5)).map(([layer,index])=>buildLayer({THREE,rootHeight,root,intro},layer,index)));
 group.userData.setForegroundDepth=depth=>{for(const layer of group.children)layer.material.uniforms.uFrontLimit.value=depth;};
 group.userData.update=(time,pixelRatio=1,velocity=0)=>{for(const layer of group.children){const u=layer.material.uniforms;u.uTime.value=time;u.uViewport.value=pixelRatio;u.uVelocity.value=velocity;}};
 // 光标位置为 NDC（-1..1），strength 0..1 用于淡入淡出。uniform 对象在克隆的点云间共享。
 group.userData.setPointer=(x,y,strength,aspect)=>{for(const layer of group.children){const u=layer.material.uniforms;u.uPointer.value.set(x,y);u.uPointerActive.value=strength;u.uAspect.value=aspect;}};
 return group;
}
