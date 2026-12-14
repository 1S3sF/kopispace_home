import * as T from './worlds/vendor/three.module.js';
import {THEME, VIEWS, STYLES} from './valley-theme.js';

import {createStyleMorph} from './valley-style-morph.js';
import {buildRedwood} from './valley-redwood.js';
import {createValleyPost} from './valley-post.js';
import {createAtmosphere} from './valley-atmosphere.js';

const STYLE_GLSL=`
 uniform float uStyleMix,uMorphRadius,uMorphActive,uMorphFrom,uMorphTo;
 uniform vec3 uMorphOrigin;
 float styleLocalMix(vec3 worldPoint){
  if(uMorphActive<.5)return uStyleMix;
  float distanceFromTree=length(worldPoint.xz-uMorphOrigin.xz);
  float swept=smoothstep(distanceFromTree-12.,distanceFromTree+12.,uMorphRadius);
  return mix(uMorphFrom,uMorphTo,swept);
 }
`;
function createStyleUniforms(){
 const violet=STYLES.violet;
 return {
  uStyleMix:{value:0},uMorphRadius:{value:-24},uMorphActive:{value:0},
  uMorphFrom:{value:0},uMorphTo:{value:0},uMorphOrigin:{value:new T.Vector3(...VIEWS.roots.anchor)},
  violetShade:{value:new T.Color(violet.terrainShade)},violetRock:{value:new T.Color(violet.rock)},
  violetSnow:{value:new T.Color(violet.snow)},violetRidge:{value:new T.Color(violet.ridgeHighlight)},
  violetInk:{value:new T.Color(violet.inkLine)},violetWarm:{value:new T.Color(violet.snowGlow)}
 };
}
function styleColorPairs(){
 const pairs=new Map();
 for(const key of Object.keys(STYLES.snow)){
  if(typeof STYLES.snow[key]==='number'&&key!=='fog'&&typeof STYLES.violet[key]==='number')
   pairs.set(STYLES.snow[key],STYLES.violet[key]);
 }
 STYLES.snow.maple.forEach((color,i)=>pairs.set(color,STYLES.violet.maple[i]));
 pairs.set(STYLES.snow.redwood.warmth,STYLES.violet.redwood.warmth);
 return pairs;
}
function attachMaterialStyle(material,{uniforms,target}){
 const compile=material.onBeforeCompile,forest=material.userData.isForest;
 const forestPalette=forest?{
  pineA:{value:new T.Color(STYLES.snow.pine)},pineB:{value:new T.Color(STYLES.snow.pineVariation)},
  violetPineA:{value:new T.Color(STYLES.violet.pine)},violetPineB:{value:new T.Color(STYLES.violet.pineVariation)}
 }:{};
 material.customProgramCacheKey=()=>forest?'valley-style-forest':'valley-style-color';
 material.onBeforeCompile=function(shader,renderer){
  compile.call(this,shader,renderer);
  Object.assign(shader.uniforms,uniforms,forestPalette,{styleColor:{value:new T.Color(target)}});
  shader.vertexShader='varying vec3 vStylePoint;\n'+shader.vertexShader.replace('#include <project_vertex>',`
   #include <project_vertex>
   vec4 styleWorld=vec4(transformed,1.);
   #ifdef USE_INSTANCING
    styleWorld=instanceMatrix*styleWorld;
   #endif
   vStylePoint=(modelMatrix*styleWorld).xyz;
  `);
  const paint=forest?`
   vec3 delta=pineB-pineA;
   float variation=clamp(dot(vColor.rgb-pineA,delta)/dot(delta,delta),0.,1.);
   vec3 painted=mix(violetPineA,violetPineB,variation);
  `:material.userData.preserveLeafMap?'vec3 painted=styleColor*diffuseColor.rgb/max(diffuse,vec3(.0001));'
   // 其余材质：换成紫绘色，但按原来的明暗比例保留顶点色和纹理的细节（原木缝、石纹），不是整块平涂
   :'vec3 painted=styleColor*clamp(dot(diffuseColor.rgb,vec3(.3333))/max(dot(diffuse,vec3(.3333)),.0001),.35,1.8);';
  shader.fragmentShader='varying vec3 vStylePoint; uniform vec3 styleColor,pineA,pineB,violetPineA,violetPineB;\n'+STYLE_GLSL+shader.fragmentShader;
  // Apply after the original color chunk, including its existing foreground haze.
  shader.fragmentShader=shader.fragmentShader.replace('#include <alphatest_fragment>',`
   #include <alphatest_fragment>
   float localStyle=styleLocalMix(vStylePoint);
   if(localStyle>.001){${paint} diffuseColor.rgb=mix(diffuseColor.rgb,painted,localStyle);}
  `);
 };
}
function bindSceneStyles({scene,styleUniforms,aurora,altar}){
 const pairs=styleColorPairs(),materials=new Set(),colorUpdates=[];
 function bindColor(color,target){
  const source=color.clone(),destination=new T.Color(target);
  colorUpdates.push(weight=>color.copy(source).lerp(destination,weight));
 }
 scene.traverse(node=>{
  if(node.material)materials.add(node.material);
  if(node.isLight){
   const target=pairs.get(node.color.getHex());
   if(target!==undefined)bindColor(node.color,target);
   if(node.isHemisphereLight)bindColor(node.groundColor,STYLES.violet.groundLight);
  }
 });
 for(const material of materials){
  if(material.userData.isGround||material.userData.manualStyle||material.isShaderMaterial)continue;
  const target=material.color?pairs.get(material.color.getHex()):undefined;
  if(target===undefined&&!material.userData.isForest)continue;
  attachMaterialStyle(material,{uniforms:styleUniforms,target:target??0xffffff});
  if(material.emissive&&material.emissive.getHex()!==0)bindColor(material.emissive,target);
 }
 bindColor(scene.background,STYLES.violet.sky);bindColor(scene.fog.color,STYLES.violet.haze);
 for(const material of aurora)STYLES.violet.auroraSky.colors.forEach((color,i)=>bindColor(material.uniforms['tone'+i].value,color));
 if(altar){
  for(const material of altar.materials){
   bindColor(material.uniforms.toneA.value,STYLES.violet.auroraSky.colors[0]);
   bindColor(material.uniforms.toneB.value,STYLES.violet.auroraSky.colors[2]);
  }
  bindColor(altar.crystalMat.color,STYLES.violet.beacon);
  bindColor(altar.haloMat.color,STYLES.violet.beacon);
  bindColor(altar.light.color,STYLES.violet.auroraSky.colors[0]);
  bindColor(altar.moteMat.color,STYLES.violet.beacon);
 }
 return createStyleMorph(state=>{
  styleUniforms.uStyleMix.value=state.mix;styleUniforms.uMorphRadius.value=state.radius;
  styleUniforms.uMorphActive.value=Number(state.active);
  styleUniforms.uMorphFrom.value=state.from;styleUniforms.uMorphTo.value=state.to;
  for(const update of colorUpdates)update(state.mix);
  scene.fog.density=STYLES.snow.fog+(STYLES.violet.fog-STYLES.snow.fog)*state.mix;
 });
}
const DOWN = new T.Vector3(0,1,0);
const mix = T.MathUtils.lerp;
const clamp = T.MathUtils.clamp;
function randomSource(seed){
 return () => {seed = (Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296;};
}
function noise(x,z){
 return Math.sin(x*.065+z*.029)*.51+Math.sin(z*.081-x*.21)*.26+
  Math.sin(x*.49+z*.36)*.13+Math.cos(x*.94-z*.71)*.10;
}
const ANCHORS=Object.values(VIEWS).filter(v=>v.anchor).map(v=>[v.anchor[0],v.anchor[1],v.anchor[2],v===VIEWS.roots?0:6]);
// 值噪声（哈希插值）：给山体加不规则的岩石细节，避免纯正弦叠加出来的规则条纹。
function hash2(x,z){let h=Math.imul(x,374761393)^Math.imul(z,668265263);h=Math.imul(h^(h>>>13),1274126177);return ((h^(h>>>16))>>>0)/4294967296;}
function vnoise(x,z){
 const ix=Math.floor(x),iz=Math.floor(z),fx=x-ix,fz=z-iz,ux=fx*fx*(3-2*fx),uz=fz*fz*(3-2*fz);
 return mix(mix(hash2(ix,iz),hash2(ix+1,iz),ux),mix(hash2(ix,iz+1),hash2(ix+1,iz+1),ux),uz);
}
// 脊状噪声：取 1-|n| 的平方叠加，得到尖锐的锯齿山脊
function ridged(x,z){
 let sum=0,amp=1,freq=1;
 for(let o=0;o<4;o++){const n=1-Math.abs(vnoise(x*freq,z*freq)*2-1);sum+=n*n*amp;amp*=.5;freq*=2.03;}
 return sum/1.875;
}
// 地形布局：近处是高耸的 U 形峡谷（取景框），往里走谷底渐渐展开成一片开阔的雪原盆地，
// 远处的山脊压低一半——天空和极光因此占满画面的上半部分，光阵就立在盆地尽头。
const KNOLL=[24,-22],BASIN=[-6,-128];   // 红树小丘、光阵所在的盆地高台（与 valley-theme.js 的地标位置对应）
function height(x,z){
 const center=6*Math.sin(z*.035)*(1-T.MathUtils.smoothstep(-z,70,150));
 const far=T.MathUtils.smoothstep(-z,55,175);
 const halfWidth=17+far*30;
 // 冰川 U 形谷：谷底平缓，两侧更早、更陡地拔起成岩壁
 const across=clamp((Math.abs(x-center)-halfWidth)/70,0,1.6);
 const flank=Math.pow(across,1.15)*(1+.35*T.MathUtils.smoothstep(across,.25,.7));
 const spine=1-Math.sqrt(.045+noise(x*.43,z*.51)**2);
 const ridge=(74+26*Math.sin(z*.032+x*.022)+29*spine+1.5*noise(x*.71,z*.69))*(1-.52*far);
 let y=flank*ridge+2.9*noise(x,z)+Math.max(0,-z-40)*.075;
 // 红树小丘与光阵高台：两处缓缓隆起的雪丘，让地标从谷底“站”出来
 const k=(x-KNOLL[0])**2+(z-KNOLL[1])**2,bz=(x-BASIN[0])**2+(z-BASIN[1])**2;
 y+=6.5*Math.exp(-k/210)+4.5*Math.exp(-bz/260);
 // 岩壁细节：越高越陡的地方越粗糙——锯齿山脊 + 顺坡而下的雪崩沟
 const rock=T.MathUtils.smoothstep(across,.12,.55);
 y+=rock*(ridged(x*.045,z*.045)*22-9)*(.45+.55*T.MathUtils.smoothstep(across,.5,1.1));
 // 雪崩沟：沿 x（顺坡）方向拉长的脊状噪声，间距不规则，不会出现等距条纹
 const chutes=Math.pow(1-Math.abs(vnoise(x*.028+7,z*.2)*2-1),5);
 y-=rock*chutes*4.5*T.MathUtils.smoothstep(across,.2,.9);
 y+=rock*(vnoise(x*.35,z*.35)-.5)*2.4;
 for(let i=0;i<ANCHORS.length;i++){
  const a=ANCHORS[i],dx=x-a[0],dz=z-a[2],outer=a[3]+16,d2=dx*dx+dz*dz;
  if(d2<outer*outer)y=mix(a[1],y,T.MathUtils.smoothstep(Math.sqrt(d2),a[3],outer));
 }
 return y;
}
function addTerrain(scene,theme,styleUniforms){
 const seg=280,stride=seg+1,step=420/seg;   // 加密网格，岩壁和雪崩沟的细节才保得住
 const geometry=new T.PlaneGeometry(420,420,seg,seg);
 geometry.rotateX(-Math.PI/2);geometry.translate(0,0,-65);
 const positions=geometry.attributes.position,normals=geometry.attributes.normal;
 const grid=new Float32Array(positions.count);
 for(let i=0;i<positions.count;i++){
  const y=height(positions.getX(i),positions.getZ(i));
  grid[i]=y;positions.setY(i,y);
 }
 const twoStep=step*2;
 for(let r=0;r<stride;r++){
  const r0=r>0?r-1:0,r1=r<seg?r+1:seg;
  const dz=(r1-r0)*step;
  for(let c=0;c<stride;c++){
   const c0=c>0?c-1:0,c1=c<seg?c+1:seg;
   const dx=(c1-c0)*step;
   const nx=(grid[r*stride+c0]-grid[r*stride+c1])*(twoStep/dx);
   const nz=(grid[r0*stride+c]-grid[r1*stride+c])*(twoStep/dz);
   const inv=1/Math.hypot(nx,twoStep,nz);
   normals.setXYZ(r*stride+c,nx*inv,twoStep*inv,nz*inv);
  }
 }
 const material=new T.MeshBasicMaterial();
 const uniforms=configureGroundMaterial(material,theme,styleUniforms);
 scene.add(new T.Mesh(geometry,material));
 return uniforms;
}
// 预烘焙的可平铺噪声贴图（256²，每个通道一套 32 格周期值噪声）：
// 地面着色器用贴图采样代替逐像素的三维哈希噪声，岩石细节不变，开销降到原来的几分之一。
function createGroundNoise(){
 const size=256,cells=32,data=new Uint8Array(size*size*4);
 const lattice=(seed)=>{const r=randomSource(seed);return Float32Array.from({length:cells*cells},()=>r());};
 const grids=[lattice(311),lattice(733)];
 const sample=(grid,x,y)=>{
  const ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy,ux=fx*fx*(3-2*fx),uy=fy*fy*(3-2*fy);
  const at=(a,b)=>grid[((b%cells+cells)%cells)*cells+((a%cells+cells)%cells)];
  return mix(mix(at(ix,iy),at(ix+1,iy),ux),mix(at(ix,iy+1),at(ix+1,iy+1),ux),uy);
 };
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const u=x/size*cells,v=y/size*cells,o=(y*size+x)*4;
  for(let c=0;c<2;c++)data[o+c]=Math.round((sample(grids[c],u,v)*.7+sample(grids[c],u*2,v*2)*.3)*255);
  data[o+3]=255;
 }
 const texture=new T.DataTexture(data,size,size,T.RGBAFormat);
 texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter;
 texture.generateMipmaps=true;texture.needsUpdate=true;
 return texture;
}
function configureGroundMaterial(material,theme,styleUniforms){
 material.userData.isGround=true;
 material.customProgramCacheKey=()=>'valley-ground-unified';
 const groundUniforms={...styleUniforms,noiseMap:{value:createGroundNoise()},lightTint:{value:new T.Vector3(1,1,1)},
  snowTint:{value:new T.Color(theme.snow)},rockTint:{value:new T.Color(theme.rock)},
  shadeTint:{value:new T.Color(theme.terrainShade)},warmTint:{value:new T.Color(theme.snowGlow)},
  auroraTint:{value:new T.Color(theme.auroraSky.colors[1])},rootWarm:{value:new T.Color(theme.redwood.warmth)},rootTint:{value:new T.Color(theme.root)},rootRed:{value:new T.Color(theme.rootRed)},
  groundHaze:{value:theme.material.heightFog},detailLevel:{value:1},
  moonDirection:{value:new T.Vector3(...theme.lighting.moonPosition).normalize()},
  cabinXZ:{value:new T.Vector2(VIEWS.profile.anchor[0],VIEWS.profile.anchor[2])},
  treeXZ:{value:new T.Vector2(VIEWS.roots.anchor[0],VIEWS.roots.anchor[2])}
 };
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,groundUniforms);
  const varyings='varying vec3 groundPoint; varying vec3 groundNormal;\n';
  shader.vertexShader=varyings+shader.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\ngroundPoint=(modelMatrix*vec4(position,1.)).xyz; groundNormal=mat3(modelMatrix)*normal;');
  const groundSource=GROUND_SHADER+PAINT_GLSL;
  const paint=`
   #include <color_fragment>
   diffuseColor.rgb=groundColor();
   float localMix=styleLocalMix(groundPoint);
   if(localMix>.001)diffuseColor.rgb=mix(diffuseColor.rgb,violetGrade(diffuseColor.rgb),localMix);
   if(uMorphActive>.5){
    float edge=exp(-pow((length(groundPoint.xz-uMorphOrigin.xz)-uMorphRadius)/9.,2.));
    diffuseColor.rgb+=violetRidge*edge*.16;
   }
  `;
  shader.fragmentShader=varyings+groundSource+shader.fragmentShader.replace('#include <color_fragment>',paint).replace('#include <fog_fragment>',`
   #include <fog_fragment>
   #ifdef USE_FOG
    float lowHaze=(1.-smoothstep(1.,47.,groundPoint.y))*smoothstep(25.,178.,vFogDepth)*groundHaze;
    gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,lowHaze);
   #endif
  `);
 };
 return groundUniforms;
}
const GROUND_SHADER=STYLE_GLSL+`
 uniform vec3 snowTint,rockTint,shadeTint,warmTint,rootTint,rootRed,moonDirection,auroraTint,rootWarm;
 uniform vec2 cabinXZ,treeXZ;
 uniform float groundHaze,detailLevel;   // detailLevel：画质档位，低档时关掉岩壁裂缝与层理
 uniform sampler2D noiseMap;
 uniform vec3 lightTint;   // 时刻受光倍数：白天把地面整体提亮并带上晨曦 / 暮色的色温
 // 贴图噪声近似三维：水平面 (x,z) 一次 + 竖直剖面 (x+z, y) 一次，岩壁上也有变化。一格 = 贴图的 1/32。
 float texNoise(vec3 p){
  float a=texture2D(noiseMap,p.xz/32.).r,b=texture2D(noiseMap,vec2(p.x*.7+p.z*.7,p.y)/32.+.37).g;
  return (a+b)-1.;
 }
 float grainHash(vec3 p){
  p=fract(p*.1031);
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
 }
 // 三维值噪声：x、y、z 三个方向都做平滑插值（原来缺了 z 方向，在真实三维坐标上会出现方块）
 float rockNoise(vec3 p){
  vec3 cell=floor(p),f=fract(p);
  vec3 u=f*f*(3.-2.*f);
  float a=mix(grainHash(cell),grainHash(cell+vec3(1.,0.,0.)),u.x);
  float b=mix(grainHash(cell+vec3(0.,1.,0.)),grainHash(cell+vec3(1.,1.,0.)),u.x);
  float c=mix(grainHash(cell+vec3(0.,0.,1.)),grainHash(cell+vec3(1.,0.,1.)),u.x);
  float d=mix(grainHash(cell+vec3(0.,1.,1.)),grainHash(cell+vec3(1.,1.,1.)),u.x);
  return (mix(mix(a,b,u.y),mix(c,d,u.y),u.z)-.5)*2.;
 }
 // 岩壁贴图噪声：岩壁大多沿 z 方向延伸，按法线在 (z,y) 与 (x,y) 两个竖直面之间混合投影，竖直岩面上不会被拉长
 float wallNoise(vec3 p,vec3 n,vec2 offset){
  // 只采一次：按法线更偏 x 还是 z 选投影面，在两者之间用斜向坐标过渡，不出现硬接缝
  float w=smoothstep(.3,.7,abs(n.x)/(abs(n.x)+abs(n.z)+1e-4));
  return texture2D(noiseMap,(vec2(mix(p.x,p.z,w),p.y)+offset)/32.).g;
 }
 float bandHash(float id){return fract(sin(id*91.7)*43758.5453);}
 vec3 groundColor(){
  vec3 n=normalize(groundNormal);
  float footprint=length(fwidth(groundPoint));
  float textureMask=1.-smoothstep(.20,.95,footprint);
  float detailMask=(1.-smoothstep(.12,.6,footprint))*detailLevel;      // 裂缝、层理只在够近、像素够细时出现，远处不闪烁
  float big=texNoise(groundPoint*.045),mid=texNoise(groundPoint*.16+7.3),fine=texNoise(groundPoint*.62+3.1);
  float strataNoise=big*.55+mid*.3+fine*.15*textureMask;
  float steep=1.-smoothstep(.5,.86,n.y);                  // 岩壁程度：越陡越像裸岩
  // ---- 层理：略微倾斜的岩层，每层厚度、颜色各不相同；层与层之间是一道内凹的台阶 ----
  // 层理只在一部分岩壁上成片出现（strataZone），层厚随噪声忽宽忽窄，避免整面墙像等高线
  float strataZone=smoothstep(.05,.45,big+mid*.35)*detailMask*steep;
  float bed=(groundPoint.y*(1.+mid*.35)+groundPoint.x*.16-groundPoint.z*.07+big*9.+mid*3.)*.3;
  float bandId=floor(bed),band=fract(bed),bandTone=bandHash(bandId);
  float terrace=mix(1.,smoothstep(0.,.07,band)*(1.-smoothstep(.9,1.,band)*.55),strataZone*step(.35,bandHash(bandId+17.)));
  // ---- 裂缝：竖向拉长的脊状噪声取极细的一条，顺坡往下；再沿层面断开 ----
  // 只有近处的陡壁才算裂缝（远处和缓坡跳过这两次贴图采样）
  float crack=0.;
  if(detailMask*steep>.02){
   float cn=wallNoise(groundPoint*vec3(1.1,.26,1.1),n,vec2(3.7,1.3))+fine*.08;
   crack=smoothstep(.88,.975,1.-abs(cn*2.-1.))*smoothstep(-.1,.35,mid)*detailMask*steep;
  }
  // ---- 细节凹凸：把层理台阶、裂缝和细噪声当作微小起伏，扰动法线，让月光在岩面上勾出明暗 ----
  float bump=(terrace*.5+mid*.3-crack*.9)*steep*detailMask;
  vec3 dpdx=dFdx(groundPoint),dpdy=dFdy(groundPoint);
  vec3 r1=cross(dpdy,n),r2=cross(n,dpdx);
  float det=dot(dpdx,r1);
  vec3 grad=sign(det)*(dFdx(bump)*r1+dFdy(bump)*r2);
  vec3 bn=normalize(abs(det)*n-grad*.9);
  // ---- 积雪：边缘更利落（窄过渡 + 细碎的锯齿），层面台阶上积着一道道横向的雪线 ----
  float patchy=big*.08+mid*.1+fine*.06;
  float streak=texNoise(groundPoint*vec3(1.5,.45,1.5)+11.)*.75+fine*.25;
  float edgeJag=(fine*.6+streak*.4)*.07*textureMask;
  float coverField=n.y+patchy+edgeJag+min(groundPoint.y,70.)*.0012;
  float cover=smoothstep(.66,.74,coverField);
  cover=max(cover,smoothstep(.8,.95,n.y));
  float ledgeBreak=smoothstep(.1,.4,fine*.7+mid*.5);
  float ledgeSnow=(1.-smoothstep(.03,.12,band))*ledgeBreak*smoothstep(.14,.34,n.y)*strataZone*step(.35,bandHash(bandId+17.));
  float flecks=smoothstep(.62,.8,streak*.5+.5+mid*.08)*smoothstep(.16,.45,n.y)*textureMask;
  cover=max(cover,max(flecks*.5,ledgeSnow*.85));
  cover*=1.-crack*.8;                                     // 裂缝里存不住雪
  float grain=(grainHash(floor(groundPoint*18.))-.5)*(1.-smoothstep(.027,.075,footprint));
  vec3 rock=rockTint*(.7+.9*(mid*.5+.5)+(bandTone-.5)*.45*strataZone+fine*.25*textureMask+grain*.14);
  rock=mix(rock,rock*vec3(1.12,1.,.88),smoothstep(.2,.7,big*.5+.5)*.6);   // 局部偏暖褐的岩色
  rock=mix(rock,rock*vec3(.9,.95,1.08),smoothstep(.55,.85,bandTone)*.5*strataZone); // 个别岩层偏冷灰
  rock*=1.-crack*.75;                        // 裂缝是深色的细线
  rock*=.82+.18*terrace;                                       // 台阶内凹处更暗
  vec3 snow=snowTint*(1.+grain*.16+strataNoise*.05*textureMask);
  float moon=max(0.,dot(bn,moonDirection));
  vec3 color=mix(rock*(.5+moon*.85),snow*(.31+moon*.83),cover)+shadeTint*mix(.35,.63,cover);
  // 雪与岩交界：窄窄一道半透出岩色的薄雪，迎光一侧的雪檐边缘略亮
  float rim=1.-abs(cover*2.-1.);
  color=mix(color,mix(rock,snow,.55)*(.31+moon*.83)+shadeTint*.5,rim*.28);
  color+=snowTint*rim*moon*.12*textureMask;
  vec2 warm=groundPoint.xz-cabinXZ-vec2(1.4,2.8);
  vec2 roots=groundPoint.xz-treeXZ;
  float hot=1./(1.+dot(warm,warm)*.024);
  float soil=1./(1.+dot(roots,roots)*.17);
  color*=1.-soil*.44;
  color+=warmTint*(hot*hot*.94)+mix(rootRed,rootTint,smoothstep(-3.,4.,roots.x))*soil*soil*.20;
  color+=rootWarm*soil*soil*.18;
  color+=auroraTint*smoothstep(30.,88.,groundPoint.y)*cover*.042;
  return color*lightTint;
 }
`;
// 紫绘：不再把地面换成几档平涂色 + 描边（那样像贴纸），而是保留写实地面的全部细节（岩层、裂隙、积雪、凹凸），
// 只把它的明暗按一条平滑的“紫色调色曲线”重新映射：暗部深靛紫 → 中间调灰紫 → 亮部近白的淡紫，像电影调色那样。
const PAINT_GLSL=`
 uniform vec3 violetShade,violetRock,violetSnow,violetRidge,violetInk,violetWarm;
 vec3 violetGrade(vec3 real){
  float lum=dot(real,vec3(.2126,.7152,.0722));
  float t=smoothstep(.015,.62,lum);
  vec3 color=mix(violetShade,violetRock,smoothstep(0.,.42,t));
  color=mix(color,violetSnow,smoothstep(.3,.86,t));
  color=mix(color,violetRidge,smoothstep(.86,1.,t)*.5);
  color=mix(color,color*(real/max(lum,.001)),.12);              // 保留一点原有的冷暖差异
  vec2 warm=groundPoint.xz-cabinXZ-vec2(1.4,2.8);
  float hot=1./(1.+dot(warm,warm)*.024);
  return color+violetWarm*hot*hot*.5;                          // 木屋窗光在雪上的暖色光斑
 }
`;

function createBuilder(scene,theme){
 const cube=new T.BoxGeometry(1,1,1), cylinder=new T.CylinderGeometry(.65,1,1,7);
 const materials=new Map(),meshes=[];
 function material(color,glow){
  const id=glow?'g'+color:color;
  if(!materials.has(id))materials.set(id,glow?new T.MeshBasicMaterial({color}):new T.MeshLambertMaterial({color}));
  return materials.get(id);
 }
 function mesh(geometry,color,position,scale=[1,1,1],glow=false){
  const object=new T.Mesh(geometry,material(color,glow));
  object.position.set(...position);object.scale.set(...scale);scene.add(object);meshes.push(object);return object;
 }
 function segment(a,b,radius,color){
  const from=new T.Vector3(...a),to=new T.Vector3(...b);
  const direction=to.clone().sub(from);
  const object=mesh(cylinder,color,from.clone().lerp(to,.5).toArray(),[radius,direction.length(),radius]);
  object.quaternion.setFromUnitVectors(DOWN,direction.normalize());return object;
 }
 function batch(){
  const groups=new Map();
  for(const node of meshes){
   const key=node.geometry.uuid+node.material.uuid;
   if(!groups.has(key))groups.set(key,[]);
   groups.get(key).push(node);
  }
  for(const nodes of groups.values()){
   if(nodes.length<2)continue;
   const {geometry,material}=nodes[0];
   const instances=new T.InstancedMesh(geometry,material,nodes.length);
   nodes.forEach((node,index)=>{node.updateMatrix();instances.setMatrixAt(index,node.matrix);node.removeFromParent();});
   scene.add(instances);
  }
 }
 return {mesh,box:(color,p,size,glow)=>mesh(cube,color,p,size,glow),segment,material,batch};
}
// 把三角形顶点按位置合并成带索引的几何体：共享顶点只算一次，顶点着色器的工作量减半左右
function indexedGeometry(points){
 const map=new Map(),positions=[],index=[];
 for(let i=0;i<points.length;i+=3){
  const key=points[i].toFixed(4)+','+points[i+1].toFixed(4)+','+points[i+2].toFixed(4);
  let id=map.get(key);
  if(id===undefined){id=positions.length/3;map.set(key,id);positions.push(points[i],points[i+1],points[i+2]);}
  index.push(id);
 }
 const geometry=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(positions,3));
 geometry.setIndex(index);return geometry;
}
function pineGeometry(){
 // 云杉剪影：更窄、层数更多（原来是三层的胖圆锥）
 const profile=[[.6,.12],[.18,.38],[.46,.4],[.14,.66],[.28,.68],[0,1]];
 const points=[];
 for(let tier=0;tier<profile.length-1;tier++){
  const [low,y]=profile[tier], [high,top]=profile[tier+1];
  for(let face=0;face<3;face++){
   const a=face*2*Math.PI/3,b=(face+1)*2*Math.PI/3;
   const point=(r,h,angle)=>[Math.cos(angle)*r + h*.17,h,Math.sin(angle+h*.58)*r];
   const u=point(low,y,a),v=point(low,y,b),w=point(high,top,a),q=point(high,top,b);
   points.push(...u,...w,...v);
   if(high)points.push(...v,...w,...q);
  }
 }
return indexedGeometry(points);
}
// 远景简化树：用来铺满远处和高处的坡面
function farPineGeometry(){
 // 单层窄锥、三个面：远处看只是一个深色的尖剪影，3 个三角形、4 个顶点
 const points=[];
 for(let face=0;face<3;face++){
  const a=face*2*Math.PI/3,b=(face+1)*2*Math.PI/3;
  points.push(Math.cos(a)*.42,.08,Math.sin(a)*.42, 0,1,0, Math.cos(b)*.42,.08,Math.sin(b)*.42);
 }
 return indexedGeometry(points);
}
function forestDensity(x,z){
 const bands=Math.abs(x-6*Math.sin(z*.035));
 const treeline=T.MathUtils.smoothstep(bands,11,22)*(1-T.MathUtils.smoothstep(bands,78,104));
 // 林分：值噪声给出不规则的成片树林和林间空地（原来的正弦叠加会排成斜条）
 const stands=vnoise(x*.06+3.1,z*.06)*.65+vnoise(x*.17,z*.17+7.3)*.35;
 return treeline*T.MathUtils.smoothstep(stands,.22,.52);
}
function addPines(scene,theme){
 // 密林：主树 11000 棵成簇生长（一棵带出几棵小树），再加 16000 棵远景简化树铺满坡面
 const count=7500,farCount=13000,rng=randomSource(92),dummy=new T.Object3D();
 const forest=new T.InstancedMesh(pineGeometry(),new T.MeshBasicMaterial({side:T.FrontSide}),count);
 const farForest=new T.InstancedMesh(farPineGeometry(),forest.material,farCount);
 forest.castShadow=false;forest.material.userData.isForest=true;
 forest.material.onBeforeCompile=shader=>{
  shader.vertexShader='varying float forestRange,forestLocal,forestSeed;\n'+shader.vertexShader.replace('#include <project_vertex>',
   '#include <project_vertex>\nforestRange=length(mvPosition.xyz);forestLocal=position.y;forestSeed=fract(sin(float(gl_InstanceID)*12.9898)*43758.5453);');
  shader.fragmentShader='varying float forestRange,forestLocal,forestSeed;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   // 积雪：每层枝条上沿一道浅色雪带，树与树之间积雪多少不同
   float tierSnow=smoothstep(.45,.85,fract(forestLocal*3.6+.2));
   float snowAmount=(.18+forestSeed*.5)*(.4+.6*tierSnow)*smoothstep(.05,.3,forestLocal);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.26,.31,.41),snowAmount);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.035,.064,.115),.18*(1.-smoothstep(8.,40.,forestRange)));
  `);
 };
 const shade=new T.Color(),dark=new T.Color(theme.pine),light=new T.Color(theme.pineVariation);
 // 先收集，最后按离全景机位由近到远排序再写入：近处的树先画，被挡住的远树在深度测试里提前丢弃，少算很多像素
 const nearList=[],farList=[];
 let planted=0,farPlanted=0;
 const entry=(x,y,z)=>({matrix:dummy.matrix.clone(),color:shade.clone(),distance:(x-4)**2+(y-9)**2+(z-107)**2});
 function plant(x,y,z,h){
  dummy.position.set(x,y-h*.12,z);dummy.scale.set(h*.17,h,h*.17);
  dummy.rotation.set((rng()-.5)*.14,rng()*Math.PI*2,0);dummy.updateMatrix();
  shade.copy(dark).lerp(light,rng()*.72);nearList.push(entry(x,y,z));planted++;
 }
 function plantFar(x,y,z,h){
  dummy.position.set(x,y-h*.1,z);dummy.scale.set(h*.2,h,h*.2);
  dummy.rotation.set((rng()-.5)*.1,rng()*Math.PI*2,0);dummy.updateMatrix();
  shade.copy(dark).lerp(light,rng()*.6);farList.push(entry(x,y,z));farPlanted++;
 }
 function commit(mesh,list){
  list.sort((a,b)=>a.distance-b.distance);
  list.forEach((item,i)=>{mesh.setMatrixAt(i,item.matrix);mesh.setColorAt(i,item.color);});
  mesh.count=list.length;mesh.renderOrder=1;scene.add(mesh);
 }
 const [cabinX,,cabinZ]=VIEWS.profile.anchor;
 // 可见性：从几个主要机位（全景、三处地标、运镜起点）沿直线对地形做步进，
 // 被山脊挡住、任何机位都看不到的位置不种树，把数量留给看得见的坡面
 const EYES=[[4,10,108],[-4,8,64],[9,24,18],[4,19,-98],[10,6,122],[32,39,14],[6,30,130],[2,7.5,84],[34,21,6]];
 function visible(x,y,z){
  const top=y+1.5;
  return EYES.some(([ex,ey,ez])=>{
   for(let i=1;i<28;i++){const t=i/28,px=ex+(x-ex)*t,pz=ez+(z-ez)*t;if(height(px,pz)>ey+(top-ey)*t+.4)return false;}
   return true;
  });
 }
 function allowed(x,z,clear=10,steep=1.7){
  if(z>cabinZ&&z<cabinZ+25&&Math.abs(x-cabinX-(z-cabinZ)*.29)<8)return null;
  if(ANCHORS.some(([ax,,az])=>(x-ax)**2+(z-az)**2<clear*clear))return null;
  const y=height(x,z);
  if(y>58||rng()<T.MathUtils.smoothstep(y,30,58))return null;
  const gx=height(x+1,z)-y,gz=height(x,z+1)-y;
  if(gx*gx+gz*gz>steep)return null;
  if(!visible(x,y,z))return null;
  return y;
 }
 for(const side of [-1,1])for(let i=0;i<8;i++){
  const z=85+rng()*11,x=4+side*((107-z)*.70+rng()*4);
  plant(x,height(x,z),z,3.6+rng()*2.6);
 }
 // 林线：越往高处越稀，58 以上不再长树；陡坡和地标周围留空
 for(let attempt=0;planted<count&&attempt<count*30;attempt++){
  const x=(rng()-.5)*178,z=79-rng()*251;
  if(rng()>forestDensity(x,z))continue;
  const y=allowed(x,z);if(y===null)continue;
  const h=(.5+rng()*1.1)*2;plant(x,y,z,h);
  // 成簇：大树脚下再长出 1～4 棵小一些的树
  const kids=1+Math.floor(rng()*4);
  for(let k=0;k<kids&&planted<count;k++){
   const a=rng()*Math.PI*2,r=1.2+rng()*2.6,cx=x+Math.cos(a)*r,cz=z+Math.sin(a)*r,cy=allowed(cx,cz);
   if(cy!==null)plant(cx,cy,cz,h*(.45+rng()*.5));
  }
 }
 // 远景树：只种在离谷底较远处（两侧坡上和谷的深处），近处不出现简化模型
 for(let attempt=0;farPlanted<farCount&&attempt<farCount*30;attempt++){
  const x=(rng()-.5)*190,z=70-rng()*262;
  if(Math.abs(x)<34&&z>-30)continue;
  if(rng()>forestDensity(x,z)*1.15)continue;
  const y=allowed(x,z,12,2.8);if(y===null)continue;
  plantFar(x,y,z,1.2+rng()*1.6);
 }
 commit(forest,nearList);commit(farForest,farList);
 forest.userData.planted={near:planted,far:farPlanted};
 forest.material.userData.forestMeshes=[forest,farForest].map(mesh=>({mesh,full:mesh.count}));
 return forest.material;
}
function createGlow(scene,theme){
 const canvas=document.createElement('canvas');
 canvas.width=canvas.height=64;
 const context=canvas.getContext('2d'), gradient=context.createRadialGradient(32,32,0,32,32,32);
 gradient.addColorStop(0,'rgba(255,255,255,1)');
 gradient.addColorStop(.27,'rgba(255,255,255,.29)');
 gradient.addColorStop(1,'rgba(255,255,255,0)');
 context.fillStyle=gradient;context.fillRect(0,0,64,64);
 const texture=new T.CanvasTexture(canvas);
 function add(color,position,size,opacity=theme.material.glow){
  const sprite=new T.Sprite(new T.SpriteMaterial({map:texture,color,transparent:true,
   blending:T.AdditiveBlending,depthWrite:false,opacity}));
  sprite.position.set(...position);
  const [width,height]=Array.isArray(size)?size:[size,size];sprite.scale.set(width,height,1);scene.add(sprite);
 }
 return {add,texture};
}
// 木屋：一根根圆木叠成的墙（转角处原木交错出头）、三角山墙的竖向木板、带窗台积雪和百叶的窗、
// 木门 + 石阶、外墙石砌烟囱、屋檐的积雪卷边和冰凌；窗里的暖光投在门前雪地上。全部是共享几何体，最后合并成实例绘制。
const UNIT_LOG=new T.CylinderGeometry(1,1,1,8);
const UNIT_CONE=new T.ConeGeometry(1,1,5);
const UNIT_DOME=new T.SphereGeometry(1,10,5,0,Math.PI*2,0,Math.PI/2);
const GABLE=(()=>{const shape=new T.Shape();shape.moveTo(-.5,0);shape.lineTo(.5,0);shape.lineTo(0,1);shape.lineTo(-.5,0);
 const g=new T.ExtrudeGeometry(shape,{depth:1,bevelEnabled:false});g.translate(0,0,-.5);return g;})();
function buildCabins(scene,b,{theme:t,glow}){
 const [x,y,z]=VIEWS.profile.anchor;
 const chimneys=[],log=new T.CylinderGeometry(.16,.16,1.5,7),spills=[];
 const hash=n=>{const v=Math.sin(n*127.1+311.7)*43758.5453;return v-Math.floor(v);};
 // 一面原木墙：axis 为墙的走向（x 或 z），openings 是要留空的门窗 [沿墙起, 止, 底, 顶]（相对墙中心）
 function logWall({axis,center,face,len,base,height,r,openings=[],offset=0,seed}){
  const rows=Math.floor((height-offset)/(2*r));
  for(let i=0;i<rows;i++){
   const yy=base+offset+r+i*2*r;
   let parts=[[-len/2-1.7*r,len/2+1.7*r]];
   for(const [o0,o1,y0,y1] of openings){
    if(yy+r*.6<y0||yy-r*.6>y1)continue;
    parts=parts.flatMap(([p0,p1])=>p1<=o0||p0>=o1?[[p0,p1]]:[[p0,o0],[o1,p1]].filter(([q0,q1])=>q1-q0>.12));
   }
   for(const [p0,p1] of parts){
    const mid=(p0+p1)/2,color=hash(seed+i*7.3+mid)<.3?t.bark:t.timber;
    const pos=axis==='x'?[center[0]+mid,yy,face]:[face,yy,center[1]+mid];
    const m=b.mesh(UNIT_LOG,color,pos,[r*(.94+hash(seed+i)*.1),p1-p0,r]);
    if(axis==='x')m.rotation.z=Math.PI/2;else m.rotation.x=Math.PI/2;
   }
  }
 }
 // 窗：凹进去的暖光玻璃、十字窗棂、外框、窗台积雪、两侧百叶；front 为窗所在墙面的位置与朝向
 function windowAt(wx,wy,wz,w,h,dir,s){
  const along=dir[0]?'z':'x',out=dir[0]||dir[2];
  const P=(da,dn,dy)=>along==='x'?[wx+da,wy+dy,wz+dn*out]:[wx+dn*out,wy+dy,wz+da];
  const S=(sa,sn,sy)=>along==='x'?[sa,sy,sn]:[sn,sy,sa];
  b.box(t.glass,P(0,-.02,0),S(w,.06,h),true);
  b.box(t.timber,P(0,.06,0),S(.07,.08,h));b.box(t.timber,P(0,.06,0),S(w,.08,.065));
  // 半拉开的窗帘：两侧深色布挡住一点暖光，窗里才有“屋里”的纵深
  for(const k of [-1,1])b.box(t.timber,P(k*w*.43,.025,0),S(w*.14,.03,h*.96));
  for(const k of [-1,1]){b.box(t.bark,P(k*(w/2+.06),.08,0),S(.12,.14,h+.24));b.box(t.bark,P(0,.08,k*(h/2+.06)),S(w+.24,.14,.12));
   const shutter=b.box(t.timber,P(k*(w/2+.36*s+.12),.14,0),S(.5*s,.06,h+.1));shutter.rotation.y=k*.18*(along==='x'?1:-1);}
  b.box(t.bark,P(0,.2,-h/2-.13),S(w+.5,.26,.09));
  b.box(t.canopySnow,P(0,.24,-h/2-.04),S(w+.42,.24,.1));
  glow.add(t.glass,P(0,.15,0),1.7*w,.5);
  spills.push({x:wx+dir[0]*(1.3+h),z:wz+dir[2]*(1.3+h),w:w*2.1,l:2.8+h*1.8,rot:dir[0]?Math.PI/2:0,o:.62});
 }
 for(const [index,[dx,dz,s]] of [[0,0,.9],[7.5,-7.5,.56],[-8.5,-6.5,.46]].entries()){
  const px=x+dx,pz=z+dz, base=height(px,pz), floor=base+1.7*s;
  const W=6*s,D=4.5*s,H=3.4*s,r=.19*s,wall=base+.32*s;
  b.box(t.timber,[px,floor,pz],[W-.3*s,H,D-.3*s]);                    // 墙芯，挡住圆木之间的缝
  b.box(t.stone,[px,base+.12*s,pz],[W+.3*s,.42*s,D+.3*s]);             // 石砌墙基
  // 墙根被风堆起的积雪：沿四面墙一串压扁的雪包，门前石阶处留空
  for(const [ax,face,len] of [['x',pz+D/2+.2*s,W],['x',pz-D/2-.2*s,W],['z',px+W/2+.2*s,D],['z',px-W/2-.2*s,D]]){
   const n=Math.round(len/(.6*s));
   for(let k=0;k<n;k++){
    const u=-len/2+(k+.5)*len/n+(hash(index*17+k+face)-.5)*.3*s;
    if(ax==='x'&&face>pz&&Math.abs(u)<.9*s)continue;
    const dx2=ax==='x'?px+u:face,dz2=ax==='x'?face:pz+u,hh=(.12+hash(k*3.1+face)*.12)*s;
    const drift=b.mesh(UNIT_DOME,t.canopySnow,[dx2,Math.min(base,height(dx2,dz2))-.12,dz2],ax==='x'?[len/n*1.5,hh+.2*s,.7*s]:[.7*s,hh+.2*s,len/n*1.5]);
    drift.rotation.y=(hash(k+face*2)-.5)*.4;
   }
  }
  const winY=floor+.15,winW=1.1*s,winH=1.02*s,doorH=1.65*s,doorY=wall+doorH/2;
  const frontOpen=[[-1.76*s-winW/2-.1,-1.76*s+winW/2+.1,winY-winH/2-.1,winY+winH/2+.1],[1.76*s-winW/2-.1,1.76*s+winW/2+.1,winY-winH/2-.1,winY+winH/2+.1],[-.48*s,.48*s,wall,wall+doorH+.08]];
  const sideOpen=index===0?[[-winW/2-.1,winW/2+.1,winY-winH/2-.1,winY+winH/2+.1]]:[];
  logWall({axis:'x',center:[px,pz],face:pz+D/2-r*.35,len:W,base:wall,height:H-.32*s,r,openings:frontOpen,seed:index*13+1});
  logWall({axis:'x',center:[px,pz],face:pz-D/2+r*.35,len:W,base:wall,height:H-.32*s,r,seed:index*13+2});
  logWall({axis:'z',center:[px,pz],face:px+W/2-r*.35,len:D,base:wall,height:H-.32*s,r,offset:r,openings:sideOpen,seed:index*13+3});
  logWall({axis:'z',center:[px,pz],face:px-W/2+r*.35,len:D,base:wall,height:H-.32*s,r,offset:r,seed:index*13+4});
  // 三角山墙：竖向木板 + 几道压条
  const top=base+H,gableH=1.6*s;
  for(const side of [-1,1]){
   b.mesh(GABLE,t.timber,[px,top,pz+side*(D/2-.12)],[W,gableH,.2]);
   for(let k=-2;k<=2;k++){const bx=k*W/6,bh=gableH*(1-Math.abs(bx)/(W/2))-.1;if(bh>.15)b.box(t.bark,[px+bx,top+bh/2,pz+side*(D/2-.01)],[.07,bh,.05]);}
  }
  for(const side of [-1,1]){
   // 屋檐的深色封檐板 + 厚积雪屋面 + 檐口积雪卷边 + 冰凌
   const fascia=b.box(t.timber,[px+1.47*side*s,base+4.02*s,pz],[3.75*s,.14*s,5.5*s]);
   fascia.rotation.z=-side*.50;
   const roof=b.box(t.roof,[px+1.47*side*s,base+4.24*s,pz],[3.6*s,.38*s,5.4*s]);
   roof.rotation.z=-side*.50;
   b.mesh(UNIT_LOG,t.roof,[px+side*3.04*s,base+3.5*s,pz],[.15*s,5.45*s,.17*s]).rotation.x=Math.PI/2;
   for(let k=0;k<11;k++){
    const len=(.22+hash(index*31+k+side*5)**2*.75)*s;
    const icicle=b.mesh(UNIT_CONE,t.flakes,[px+side*3.06*s,base+3.36*s-len/2,pz-2.5*s+k*.5*s+hash(k+side)*.2*s],[.05*s,len,.05*s]);
    icicle.rotation.x=Math.PI;
   }
   windowAt(px+side*1.76*s,winY,pz+D/2,winW,winH,[0,0,1],s);
  }
  if(index===0)windowAt(px+W/2,winY,pz,winW,winH,[1,0,0],s);
  // 木门：深色门板、门框、门上一扇小亮窗，门前一级石阶
  b.box(t.bark,[px,doorY,pz+D/2+.02],[.82*s,doorH,.09]);
  b.box(t.glass,[px,doorY+doorH*.28,pz+D/2+.07],[.42*s,.32*s,.04],true);
  for(const k of [-1,1])b.box(t.timber,[px+k*.47*s,doorY,pz+D/2+.08],[.11,doorH+.1,.12]);
  b.box(t.timber,[px,wall+doorH+.06,pz+D/2+.08],[1.06*s,.13,.13]);
  b.box(t.stone,[px,base+.18*s,pz+D/2+.42*s],[1.3*s,.3*s,.7*s]);
  b.box(t.canopySnow,[px,base+.35*s,pz+D/2+.5*s],[1.2*s,.06,.55*s]);
  spills.push({x:px,z:pz+D/2+2.6*s,w:1.7*s,l:4.2*s,rot:0,o:.42});
  // 外墙石砌烟囱：从地面一直砌到屋脊之上
  const cx=px-W/2-.38*s,cz=pz-.7*s;
  b.box(t.stone,[cx,base+2.9*s,cz],[.78*s,5.8*s,.92*s]);
  b.box(t.stone,[cx,base+5.85*s,cz],[.95*s,.2*s,1.08*s]);
  b.box(t.roof,[cx,base+5.98*s,cz],[.9*s,.1*s,1.02*s]);
  chimneys.push([cx,base+6.05*s,cz,s]);
  glow.add(t.glass,[px,floor+.1,pz+2.4*s],4*s,.2);
  if(index)continue;
  // 门廊小雨棚：两根立柱撑着一块带积雪的斜顶
  for(const k of [-1,1])b.box(t.timber,[px+k*.66*s,wall+1.1*s,pz+D/2+1.15*s],[.13,2.2*s,.13]);
  const porch=b.box(t.timber,[px,wall+2.32*s,pz+D/2+.64*s],[1.62*s,.1,1.35*s]);porch.rotation.x=.22;
  const porchSnow=b.box(t.roof,[px,wall+2.42*s,pz+D/2+.64*s],[1.68*s,.16,1.38*s]);porchSnow.rotation.x=.22;
  // 主屋：门廊灯、靠墙的柴堆、半埋在雪里的木栅栏
  b.box(t.timber,[px-.75*s,floor+.55*s,pz+2.45*s],[.08,.08,.35]);
  b.box(t.glass,[px-.75*s,floor+.42*s,pz+2.62*s],[.16,.22,.16],true);
  glow.add(t.glass,[px-.75*s,floor+.42*s,pz+2.66*s],2.4,.75);
  for(let row=0;row<3;row++)for(let k=0;k<4-row;k++){
   const lx=px+3.45*s,ly=base+.2+row*.3,lz=pz+1.2-k*.34-row*.17;
   b.mesh(log,t.timber,[lx,ly,lz],[1,1,1]).rotation.z=Math.PI/2;
  }
  b.box(t.roof,[px+3.45*s,base+1.12,pz+.7],[1.6,.12,1.6]);
  // 柴堆旁的劈柴墩，斧头斜插在上面，墩面有一层雪
  {const sx=px+3.1*s,sz=pz+2.35*s,sy=height(sx,sz);
   b.mesh(UNIT_LOG,t.timber,[sx,sy+.22,sz],[.34,.6,.34]);
   b.mesh(UNIT_LOG,t.canopySnow,[sx,sy+.53,sz],[.3,.05,.3]);
   const handle=b.box(t.bark,[sx+.12,sy+.83,sz+.04],[.06,.72,.06]);handle.rotation.z=-.42;
   const head=b.box(t.stone,[sx-.02,sy+.56,sz+.04],[.2,.1,.05]);head.rotation.z=-.42;}
  for(let k=0;k<9;k++){
   const a=-.5+k*.16,fx=px+Math.sin(a)*9.5,fz=pz+Math.cos(a)*7.5,fy=height(fx,fz);
   b.box(t.timber,[fx,fy+.38,fz],[.14,.85,.14]).rotation.z=(k%3-1)*.06;
   b.mesh(UNIT_DOME,t.canopySnow,[fx,fy+.8,fz],[.11,.09,.11]);                       // 桩顶的一小团雪
   if(k<8){const nx=px+Math.sin(a+.08)*9.5,nz=pz+Math.cos(a+.08)*7.5,ny=height(nx,nz);const rail=b.box(t.timber,[nx,ny+.55,nz],[.08,.08,1.55]);rail.rotation.y=a+Math.PI/2;
    const cap=b.box(t.canopySnow,[nx,ny+.61,nz],[.1,.05,1.45]);cap.rotation.y=a+Math.PI/2;}
  }
 }
 // 窗光投在雪地上：几块柔和的暖色光斑贴着地面（加色混合，不参与紫绘换色）
 const spillMat=new T.MeshBasicMaterial({map:glow.texture,color:new T.Color(t.glass).lerp(new T.Color(t.snowGlow),.45),transparent:true,depthWrite:false,blending:T.AdditiveBlending,polygonOffset:true,polygonOffsetFactor:-2});
 spillMat.userData.manualStyle=true;
 const spillGeo=new T.PlaneGeometry(1,1);
 for(const {x:sx,z:sz,w,l,rot,o} of spills){
  const m=new T.Mesh(spillGeo,spillMat.clone());m.material.opacity=o;
  m.rotation.set(-Math.PI/2,0,rot);m.scale.set(w,l,1);m.position.set(sx,Math.max(height(sx,sz),height(sx+.8,sz),height(sx-.8,sz),height(sx,sz+1.2),height(sx,sz-1.2))+.32,sz);m.renderOrder=2;scene.add(m);
 }
 // 门前踩出来的脚印：从主屋门口一路走到灯笼小路的起点（深色浅坑，贴地，不参与紫绘换色）
 {const fpMat=new T.MeshBasicMaterial({map:glow.texture,color:0x0b1220,transparent:true,depthWrite:false,opacity:.34,polygonOffset:true,polygonOffsetFactor:-2});
  fpMat.userData.manualStyle=true;
  const s0=.9,from=new T.Vector2(x,z+4.5*s0/2+1.2),to=new T.Vector2(TRAIL[0][0],TRAIL[0][1]+1.5),dir=to.clone().sub(from),len=dir.length();dir.normalize();
  const side=new T.Vector2(-dir.y,dir.x),steps=Math.floor(len/.55);
  for(let i=0;i<steps;i++){
   const lr=i%2?1:-1,wob=Math.sin(i*.9)*.25,q=from.clone().addScaledVector(dir,i*.55+.3).addScaledVector(side,lr*.17+wob);
   const m=new T.Mesh(new T.PlaneGeometry(.2,.36),fpMat);m.rotation.set(-Math.PI/2,0,Math.atan2(dir.x,dir.y)+(hash(i)-.5)*.25);
   m.position.set(q.x,height(q.x,q.y)+.06,q.y);m.renderOrder=1;scene.add(m);
  }}
 // 炊烟：每根烟囱上方几团慢慢上升、变大、变淡的烟
 const smokeMat=new T.SpriteMaterial({map:glow.texture,color:t.smoke,transparent:true,depthWrite:false,opacity:.35});
 const puffs=[];
 for(const [cx,cy,cz,s] of chimneys)for(let k=0;k<7;k++){
  const sprite=new T.Sprite(smokeMat.clone());sprite.userData={cx,cy,cz,s,seed:k/7};scene.add(sprite);puffs.push(sprite);
 }
 const lamp=new T.PointLight(t.glass,t.lighting.cabin,15);
 lamp.position.set(x,y+1.8,z+2.8);scene.add(lamp);
 // 灯笼小路：从木屋门口出发，绕过谷中红树的小丘，一直通到尽头的光阵——让视线和脚步都有方向
 const trail=new T.CatmullRomCurve3(TRAIL.map(([px,pz])=>new T.Vector3(px,0,pz)),false,'catmullrom',.4);
 const lanterns=34;
 for(let i=0;i<lanterns;i++){
  const p=trail.getPointAt(i/(lanterns-1)),side=i%2?1:-1;
  const tangent=trail.getTangentAt(i/(lanterns-1));
  const px=p.x-tangent.z*1.6*side,pz=p.z+tangent.x*1.6*side,py=height(px,pz);
  if(ANCHORS.some(([ax,,az,r])=>(px-ax)**2+(pz-az)**2<(r+3.5)**2))continue;
  const far=i/(lanterns-1);
  glow.add(t.snowGlow,[px,py+.95,pz],3.4+far*2.6,.5);
  glow.add(t.glass,[px,py+.95,pz],[1.2+far*.8,.7+far*.4],.85);
  b.box(t.timber,[px,py+.45,pz],[.11,.9,.11]);
  b.box(t.glass,[px,py+.97,pz],[.2,.26,.2],true);
 }
 return {update(time){
  // 屋里的炉火让门前的暖光有极轻的起伏
  lamp.intensity=t.lighting.cabin*(.93+.045*Math.sin(time*6.7)+.025*Math.sin(time*15.3+1.2));
  for(const puff of puffs){
   const {cx,cy,cz,s,seed}=puff.userData,age=(time*.09+seed)%1;
   puff.position.set(cx+age*2.6*s+Math.sin(time*.6+seed*9)*.25,cy+age*6.5*s,cz-age*.8);
   const size=(.7+age*3.2)*s;puff.scale.set(size,size,1);
   puff.material.opacity=.32*Math.sin(Math.PI*Math.min(1,age*1.15))*(1-age*.4);
  }
 }};
}
// 小路经过的点（x,z）：木屋门前 → 绕红树小丘左侧 → 谷底 → 光阵高台前
const TRAIL=[[-11,30],[-5,16],[2,4],[6,-10],[7,-30],[4,-48],[1,-66],[-2,-86],[-5,-104],[-6,-117]];
const ALTAR_VERTEX=`varying vec2 vUv; varying vec3 vNorm,vViewDir;
void main(){
 vUv=uv;
 vec4 mvPos=modelViewMatrix*vec4(position,1.);
 vNorm=normalize(normalMatrix*normal);
 vViewDir=normalize(-mvPos.xyz);
 gl_Position=projectionMatrix*mvPos;
}`;
const ALTAR_DISC_FRAGMENT=`uniform float time; uniform vec3 toneA,toneB; varying vec2 vUv;
float hexRing(vec2 p,float rad){
 vec2 q=abs(p);
 float d=max(q.x*.866025+q.y*.5,q.y);
 return exp(-pow((d-rad)/.016,2.));
}
void main(){
 vec2 p=(vUv-.5)*2.;
 float r=length(p);
 if(r>1.)discard;
 float a=atan(p.y,p.x);
 float outerRing=exp(-pow((r-.78)/.024,2.));
 float midRing=exp(-pow((r-.58)/.018,2.));
 float innerRing=exp(-pow((r-.28)/.022,2.));
 float ticks=smoothstep(.15,.7,sin(a*12.+time*.45))*exp(-pow((r-.68)/.045,2.));
 float c1=cos(time*.24),s1=sin(time*.24);
 vec2 pRot=mat2(c1,-s1,s1,c1)*p;
 float hexA=hexRing(pRot,.48);
 float c2=cos(-time*.32+.5236),s2=sin(-time*.32+.5236);
 float hexB=hexRing(mat2(c2,-s2,s2,c2)*p,.48);
 float pulse=exp(-pow((r-fract(time*.24)*.9)/.055,2.))*(1.-r)*.75;
 float core=exp(-r*r*11.)*(.72+.28*sin(time*2.2));
 float intensity=outerRing*1.05+midRing*.72+innerRing*.85+ticks*.75+(hexA+hexB)*.62+pulse+core;
 float edgeFade=smoothstep(1.,.82,r);
 vec3 col=mix(toneA,toneB,smoothstep(.15,.85,r)+.18*sin(a*3.-time*.7));
 col+=vec3(.75,.9,1.)*(core*.45+outerRing*.22);
 gl_FragColor=vec4(col*intensity*edgeFade*1.15,1.);
}`;
const ALTAR_VEIL_FRAGMENT=`uniform float time; uniform vec3 toneA,toneB; varying vec2 vUv; varying vec3 vNorm,vViewDir;
void main(){
 float angle=vUv.x*6.2831853;
 float curtainA=.5+.5*sin(angle*6.+time*.85+vUv.y*3.2);
 float curtainB=.5+.5*sin(angle*10.-time*.65-vUv.y*2.4+1.4);
 float streak=pow(curtainA*.62+curtainB*.38,1.35);
 float vFade=smoothstep(0.,.14,vUv.y)*pow(1.-vUv.y,1.5);
 float ndv=abs(dot(normalize(vNorm),normalize(vViewDir)));
 float softEdge=smoothstep(.04,.42,ndv)*(.55+.45*pow(1.-ndv,1.2));
 vec3 col=mix(toneA,toneB,smoothstep(.08,.85,vUv.y));
 col+=vec3(.55,.85,1.)*pow(1.-vUv.y,2.4)*.38;
 gl_FragColor=vec4(col*streak*vFade*softEdge*.92,1.);
}`;
function buildRidge(scene,b,{theme:t,glow}){
 const [x,y,z]=VIEWS.stars.anchor;
 const rock=new T.IcosahedronGeometry(1,1);
 b.mesh(rock,t.stone,[x,y-1.4,z],[6.3,1.5,5]);
 for(let i=0;i<19;i++){
  const angle=i*2.399,reach=4.3+(i%4)*.72;
  const px=x+Math.cos(angle)*reach,pz=z+Math.sin(angle)*reach,py=height(px,pz);
  b.mesh(rock,i%3?t.canopySnow:t.stone,[px,py-.27,pz],[1.4+i%3*.35,.46+i%2*.24,1.17]).rotation.y=angle;
 }
 const ring=b.mesh(new T.TorusGeometry(3.6,.12,8,42),t.beacon,[x,y+.7,z],[1,1,1],true);
 ring.rotation.x=-Math.PI/2;
 // 立石：高低错落、微微内倾，像古老的石阵；顶上一点冷光
 const STONE_HEIGHTS=[3.6,2.5,4.4,2.8,3.9,2.3];
 for(let i=0;i<6;i++){
  const angle=i*Math.PI/3,px=x+Math.cos(angle)*3.7,pz=z+Math.sin(angle)*3.7,h=STONE_HEIGHTS[i];
  const stone=b.box(t.stone,[px,y+h/2-.1,pz],[.72,h,.6]);
  stone.rotation.set(Math.sin(angle)*.07,angle,-Math.cos(angle)*.07);
  b.box(t.canopySnow,[px,y+h-.02,pz],[.78,.14,.66]).rotation.y=angle;
  b.box(t.beacon,[px,y+h+.2,pz],[.14,.3,.14],true);
  glow.add(t.beacon,[px,y+h+.3,pz],2.4,.75);
 }
 const discMat=new T.ShaderMaterial({
  transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,fog:false,
  uniforms:{time:{value:0},toneA:{value:new T.Color(t.auroraSky.colors[0])},toneB:{value:new T.Color(t.auroraSky.colors[2])}},
  vertexShader:ALTAR_VERTEX,fragmentShader:ALTAR_DISC_FRAGMENT
 });
 const disc=new T.Mesh(new T.PlaneGeometry(10.6,10.6),discMat);
 disc.position.set(x,y+.76,z);disc.rotation.x=-Math.PI/2;
 scene.add(disc);
 const veilMat=new T.ShaderMaterial({
  transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,fog:false,
  uniforms:{time:{value:0},toneA:{value:new T.Color(t.auroraSky.colors[0])},toneB:{value:new T.Color(t.auroraSky.colors[2])}},
  vertexShader:ALTAR_VERTEX,fragmentShader:ALTAR_VEIL_FRAGMENT
 });
 const veil=new T.Mesh(new T.CylinderGeometry(2.7,3.65,11.6,36,1,true),veilMat);
 veil.position.set(x,y+6.55,z);
 scene.add(veil);
 // 光柱：从光阵中心笔直升向极光，越往上越淡；在全景和小路尽头远远就能看见，是整个山谷的“目的地”
 const pillarMat=new T.ShaderMaterial({
  transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,fog:false,
  uniforms:{time:{value:0},toneA:{value:new T.Color(t.auroraSky.colors[0])},toneB:{value:new T.Color(t.beacon)}},
  vertexShader:ALTAR_VERTEX,fragmentShader:`uniform float time; uniform vec3 toneA,toneB; varying vec2 vUv; varying vec3 vNorm,vViewDir;
  void main(){
   float ndv=abs(dot(normalize(vNorm),normalize(vViewDir)));
   float core=pow(ndv,2.2);
   float rise=fract(vUv.y*3.-time*.18);
   float shimmer=.75+.25*sin(vUv.y*40.-time*2.4+vUv.x*6.2831*3.)*smoothstep(.0,.4,rise);
   float fade=smoothstep(0.,.03,vUv.y)*pow(1.-vUv.y,1.6);
   vec3 col=mix(toneB,toneA,smoothstep(0.,.7,vUv.y));
   gl_FragColor=vec4(col*core*shimmer*fade*1.25,1.);
  }`
 });
 const pillar=new T.Mesh(new T.CylinderGeometry(1.1,.75,150,20,1,true),pillarMat);
 pillar.position.set(x,y+75.5,z);scene.add(pillar);
 const crystalMat=new T.MeshBasicMaterial({color:t.beacon});
 crystalMat.userData.manualStyle=true;
 const crystal=new T.Mesh(new T.OctahedronGeometry(1),crystalMat);
 crystal.scale.set(.52,1.22,.52);crystal.position.set(x,y+2.85,z);
 scene.add(crystal);
 const haloMat=new T.SpriteMaterial({map:glow.texture,color:t.beacon,transparent:true,blending:T.AdditiveBlending,depthWrite:false,opacity:.85});
 haloMat.userData.manualStyle=true;
 const halo=new T.Sprite(haloMat);
 halo.scale.set(4.6,4.6,1);halo.position.set(x,y+2.85,z);
 scene.add(halo);
 const light=new T.PointLight(t.auroraSky.colors[0],28,22);
 light.position.set(x,y+3.1,z);scene.add(light);
 const moteCount=40,moteSeeds=new Float32Array(moteCount*3);
 for(let i=0;i<moteCount;i++){moteSeeds[i*3]=(i/moteCount)*Math.PI*2;moteSeeds[i*3+1]=(i*.61803399)%1;moteSeeds[i*3+2]=2.2+(i%5)*.42;}
 const moteGeo=new T.BufferGeometry();
 moteGeo.setAttribute('position',new T.BufferAttribute(moteSeeds,3));
 const moteUniforms={altarTime:{value:0},altarOrigin:{value:new T.Vector3(x,y+.8,z)}};
 const moteMat=new T.PointsMaterial({color:t.beacon,size:.88,map:glow.texture,transparent:true,opacity:.92,blending:T.AdditiveBlending,depthWrite:false});
 moteMat.userData.manualStyle=true;
 moteMat.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,moteUniforms);
  shader.vertexShader='uniform float altarTime; uniform vec3 altarOrigin; varying float moteAlpha;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
   float age=fract(position.y+altarTime*.16);
   float ang=position.x+age*3.8+altarTime*.42;
   float rad=position.z*(1.-age*.28);
   vec3 transformed=altarOrigin+vec3(cos(ang)*rad,age*11.5,sin(ang)*rad);
   moteAlpha=smoothstep(0.,.14,age)*(1.-smoothstep(.72,1.,age));
  `);
  shader.fragmentShader='varying float moteAlpha;\n'+shader.fragmentShader.replace('vec4( diffuse, opacity )','vec4( diffuse, opacity*moteAlpha )');
 };
 const motes=new T.Points(moteGeo,moteMat);
 motes.frustumCulled=false;scene.add(motes);
 return {
  materials:[discMat,veilMat,pillarMat],crystalMat,haloMat,light,moteMat,
  update(time){
   discMat.uniforms.time.value=time;
   veilMat.uniforms.time.value=time;pillarMat.uniforms.time.value=time;
   moteUniforms.altarTime.value=time;
   const bob=y+2.85+Math.sin(time*1.9)*.34;
   crystal.position.y=bob;crystal.rotation.y=time*.68;
   halo.position.y=bob;
   const pulse=.78+.22*Math.sin(time*2.6);
   halo.material.opacity=.82*pulse;
   light.intensity=26+8*Math.sin(time*2.3);
  }
 };
}
function addTraveler(scene,t,glow){
 const [cx,,cz]=VIEWS.profile.anchor;
 const x=cx+3.4,z=cz+3.15,y=height(x,z);
 const traveler=new T.Group();
 traveler.position.set(x,y,z);traveler.rotation.y=-.6;
 const fabric=new T.MeshLambertMaterial({color:t.coat});
 const cape=new T.Mesh(new T.CylinderGeometry(.25,.36,1.06,7),fabric);
 cape.position.y=.83;cape.scale.z=.60;
 const hood=new T.Mesh(new T.IcosahedronGeometry(.21,1),fabric);
 hood.position.set(0,1.42,-.06);
 const backpack=new T.Mesh(new T.BoxGeometry(.36,.47,.20),new T.MeshLambertMaterial({color:t.maple[0]}));
 backpack.position.set(.03,1.05,.21);backpack.rotation.z=.11;
 const boots=new T.Mesh(new T.BoxGeometry(.34,.23,.31),fabric);
 boots.position.y=.12;
 const arm=new T.Mesh(new T.CapsuleGeometry(.08,.37,2,5),fabric);
 arm.position.set(.32,1.01,-.03);arm.rotation.z=.51;
 const lantern=new T.Mesh(new T.BoxGeometry(.12,.19,.12),new T.MeshBasicMaterial({color:t.glass}));
 lantern.position.set(.44,.84,-.03);
 traveler.add(boots,arm,lantern);
 traveler.updateMatrixWorld(true);
 glow.add(t.glass,lantern.getWorldPosition(new T.Vector3()).toArray(),.75,.50);
 traveler.add(cape,hood,backpack);scene.add(traveler);
 return time=>{cape.rotation.x=.09+Math.sin(time*1.9)*.045;};
}
const AURORA_VERTEX=`varying vec3 vSkyDir;
void main(){
 vSkyDir=normalize(position);
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;
const AURORA_FRAGMENT=`uniform float time,speed,strength;
uniform vec3 tone0,tone1,tone2,tone3,tone4;
varying vec3 vSkyDir;
const mat2 ROT=mat2(.80,-.60,.60,.80);
float aHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float aNoise(vec2 p){
 vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);
 return mix(mix(aHash(i),aHash(i+vec2(1.,0.)),u.x),mix(aHash(i+vec2(0.,1.)),aHash(i+vec2(1.,1.)),u.x),u.y);
}
float aFbm(vec2 p){
 float v=0.,a=.54;
 for(int i=0;i<3;i++){v+=a*aNoise(p);p=ROT*p*2.04+vec2(11.3,5.7);a*=.48;}
 return v;
}
float auroraSheet(vec2 p,float clock){
 vec2 q=ROT*(p*1.15);
 float w1=aFbm(q*.58+vec2(clock*.32,-clock*.20));
 float w2=aFbm(q*1.25+vec2(-clock*.24,clock*.18)+w1*1.1);
 float c1=sin(p.y*2.35+p.x*.95+w1*3.4+clock*.42+.4);
 float c2=sin(p.x*1.95-p.y*1.45+w2*3.1-clock*.34+1.6);
 float r1=exp(-pow(c1/.23,2.))*(.60+.40*w2);
 float r2=exp(-pow(c2/.27,2.))*(.52+.48*w1);
 float detail=smoothstep(.18,.86,aFbm(q*2.3+vec2(w1,-w2)+clock*.20));
 return (r1+r2*.82)*(.42+.58*detail);
}
void main(){
 vec3 dir=normalize(vSkyDir);
 float horizon=smoothstep(.0,.15,dir.y);   // 极光一直垂到远山脊线后面
 if(horizon<=.001)discard;
 float clock=time*speed;
 float skySpread=.6+.55*smoothstep(.75,-.6,dir.z);   // 山谷尽头方向（-z）的极光最浓
 vec3 sum=vec3(0.);
 float jitter=aHash(gl_FragCoord.xy)/12.;
 for(int i=0;i<12;i++){
  float t=(float(i)+jitter)/12.;
  float alt=.88+t*.58;
  vec2 p=dir.xz/(dir.y+.28)*alt;
  float density=auroraSheet(p+vec2(t*.06,-t*.09),clock);
  float bottomBoost=exp(-pow(t/.18,2.))*.65;
  float layerWeight=exp(-t*1.35)*(.38+.62*sin(t*3.14159))+bottomBoost;
  vec3 low=mix(tone0,tone1,smoothstep(.0,.28,t));
  vec3 mid=mix(low,tone2,smoothstep(.20,.56,t));
  vec3 col=mix(mid,mix(tone3,tone4,smoothstep(.54,1.,t)),smoothstep(.42,.88,t));
  sum+=col*(density*layerWeight*.26);
 }
 float glow=aFbm(ROT*(dir.xz/(dir.y+.45)*.8)+vec2(clock*.14,-clock*.09))*.10;
 sum+=mix(tone1,tone3,smoothstep(.15,.78,dir.y))*glow;
 // 柔光幕：一条斜贯天空的宽阔散射光带，把原来光环中间的暗洞填成连续的一片（参考视频里柔和散开的极光）
 vec2 sp=dir.xz/(dir.y+.35);
 float across=sp.x*.62+sp.y*.48+.12+sin(sp.x*1.3+clock*.25)*.18;
 float veil=exp(-pow(across/.62,2.))*(.55+.45*aFbm(sp*1.4+vec2(clock*.1,0.)));
 sum+=mix(tone0,tone2,smoothstep(-.6,.6,sp.x))*veil*.34*smoothstep(.1,.45,dir.y);
 vec3 finalCol=sum*horizon*skySpread*strength;
 gl_FragColor=vec4(finalCol,1.);
}`;
function createAurora(scene,t){
 const config=t.auroraSky;
 const geometry=new T.SphereGeometry(config.radius,56,28);
 const uniforms={time:{value:0},speed:{value:config.speed},strength:{value:config.strength}};
 config.colors.forEach((color,i)=>uniforms['tone'+i]={value:new T.Color(color)});
 const material=new T.ShaderMaterial({transparent:true,depthWrite:false,depthTest:true,
  side:T.BackSide,blending:T.AdditiveBlending,fog:false,uniforms,
  vertexShader:AURORA_VERTEX,fragmentShader:AURORA_FRAGMENT});
 const dome=new T.Mesh(geometry,material);
 dome.position.set(...config.center);
 scene.add(dome);
 return [material];
}
function starField(scene,t,rng){
 const coords=[];
 for(let i=0;i<1350;i++){
  const a=rng()*Math.PI*2,h=.04+rng()*1.42,r=285;
  coords.push(Math.cos(a)*Math.cos(h)*r,Math.sin(h)*r,Math.sin(a)*Math.cos(h)*r);
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(coords,3));
 const material=new T.PointsMaterial({color:t.stars,size:.72,fog:false,transparent:true,opacity:.75,depthWrite:false});
 scene.add(new T.Points(g,material));
 return material;
}
function particleCloud({count,color,size,opacity,texture,nearFade=0}){
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage));
 geometry.setAttribute('life',new T.BufferAttribute(new Float32Array(count),1).setUsage(T.DynamicDrawUsage));
 const material=new T.PointsMaterial({color,size,opacity,map:texture,sizeAttenuation:true,transparent:true,depthWrite:false});
 material.onBeforeCompile=shader=>{
  shader.uniforms.nearFade={value:nearFade};
  shader.vertexShader='uniform float nearFade; attribute float life; varying float opacityOverLife;\n'+shader.vertexShader
   .replace('#include <project_vertex>', '#include <project_vertex>\nfloat distanceFade=nearFade>0.?smoothstep(nearFade,nearFade+4.,length(mvPosition.xyz)):1.;')
   .replace('gl_PointSize = size;', 'gl_PointSize = size * mix(.62,1.75,life); opacityOverLife=sin(life*3.14159)*distanceFade;');
  shader.fragmentShader='varying float opacityOverLife;\n'+shader.fragmentShader
   .replace('vec4( diffuse, opacity )','vec4( diffuse, opacity * opacityOverLife )');
 };
 const cloud=new T.Points(geometry,material);
 cloud.frustumCulled=false;
 return cloud;
}
function updateAtmosphere({cloud,seeds,locate},time,camera){
 const {position,life}=cloud.geometry.attributes;
 seeds.forEach(([x,y,z],i)=>{
  const [px,py,pz,age]=locate({x,y,z},time,camera);
  position.setXYZ(i,px,py,pz);life.setX(i,age);
 });
 position.needsUpdate=life.needsUpdate=true;
}
function createSnowLayer(scene,{config,theme,texture,rng}){
 const positions=new Float32Array(config.count*3);
 for(let i=0;i<positions.length;i++)positions[i]=rng();
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.BufferAttribute(positions,3));
 const material=new T.PointsMaterial({color:theme.flakes,size:config.size,opacity:config.opacity,
  map:texture,sizeAttenuation:true,transparent:true,depthWrite:false});
 // fallTime / windOffset 由降雪预设逐帧累积（变速时雪花不跳）；density 决定显示多少比例的雪花
 const uniforms={snowTime:{value:0},boxSize:{value:new T.Vector3(...config.bounds)},
  speedRange:{value:new T.Vector2(...config.speed)},nearFade:{value:config.nearFade},
  fallTime:{value:0},windOffset:{value:0},density:{value:1},windTilt:{value:0}};
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,uniforms);
  shader.vertexShader='uniform float snowTime,nearFade,fallTime,windOffset,density,windTilt; uniform vec3 boxSize; uniform vec2 speedRange; varying float snowAlpha;\n'+shader.vertexShader
   .replace('#include <begin_vertex>',`
    vec3 anchor=position*boxSize;
    float speed=mix(speedRange.x,speedRange.y,position.x);
    vec3 drift=vec3(snowTime*.48+windOffset*(.7+position.y*.6)+sin(snowTime*.33+position.z*17.)*.94,
     -fallTime*speed,
     snowTime*.19+windOffset*.15+sin(snowTime*.24+position.x*19.)*.67);
    vec3 world=anchor+drift;
    world-=floor((world-cameraPosition+boxSize*.5)/boxSize)*boxSize;
    vec3 transformed=world;
    vec3 cellDistance=abs(world-cameraPosition)/(boxSize*.5);
    snowAlpha=(1.-smoothstep(.80,1.,max(cellDistance.x,max(cellDistance.y,cellDistance.z))));
    snowAlpha*=step(fract(sin(dot(position.xz,vec2(12.9898,78.233)))*43758.5453),density);
   `)
   .replace('#include <project_vertex>',`
    #include <project_vertex>
    snowAlpha*=smoothstep(nearFade,nearFade+3.,length(mvPosition.xyz));
   `);
  shader.fragmentShader='varying float snowAlpha;\n'+shader.fragmentShader.replace('vec4( diffuse, opacity )','vec4( diffuse, opacity*snowAlpha )');
 };
 const snow=new T.Points(geometry,material);
 snow.name='world-snow';snow.frustumCulled=false;scene.add(snow);
 return {update:time=>{uniforms.snowTime.value=time;},uniforms,material,baseOpacity:config.opacity};
}
function createFallingLeaves(scene,t,rng){
 const config=t.redwood,outline=new T.Shape(),seeds=[];
 for(let i=0;i<12;i++){
  const angle=i*Math.PI/6,radius=i%2?.46:1;
  const x=Math.sin(angle)*radius,y=Math.cos(angle)*radius;
  if(i===0)outline.moveTo(x,y);else outline.lineTo(x,y);
 }
 outline.closePath();
 const geometry=new T.ShapeGeometry(outline);
 for(let i=0;i<config.leaves;i++)seeds.push(rng(),rng(),rng());
 geometry.setAttribute('leafSeed',new T.InstancedBufferAttribute(new Float32Array(seeds),3));
 const material=new T.MeshBasicMaterial({color:t.maple[1],side:T.DoubleSide,transparent:true,depthWrite:false});
 const uniforms={leafTime:{value:0},leafAnchor:{value:new T.Vector3(...VIEWS.roots.anchor).add(new T.Vector3(-14,2,5))},
  fallSpeed:{value:config.fallSpeed},leafSize:{value:config.leafSize}};
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,uniforms);
  shader.vertexShader='attribute vec3 leafSeed; uniform float leafTime,fallSpeed,leafSize; uniform vec3 leafAnchor; varying float leafAlpha;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
   float age=fract(leafSeed.y+leafTime*fallSpeed);
   float turn=leafTime*.65+leafSeed.x*19.;
   vec3 local=position*leafSize;
   local=vec3(local.x*cos(turn),local.y,local.x*sin(turn));
   float flutter=sin(turn*.73);
   local.y+=position.x*leafSize*flutter*.75;
   vec3 transformed=leafAnchor+vec3((leafSeed.x-.5)*29.+sin(age*8.+leafSeed.z*5.)*1.1,
    15.-age*14.,(leafSeed.z-.5)*13.+sin(age*5.)*.8)+local;
   leafAlpha=smoothstep(0.,.12,age)*(1.-smoothstep(.85,1.,age));
  `);
  shader.fragmentShader='varying float leafAlpha;\n'+shader.fragmentShader.replace('vec4( diffuse, opacity )','vec4( diffuse, opacity*leafAlpha )');
 };
 const leaves=new T.InstancedMesh(geometry,material,config.leaves);
 const identity=new T.Matrix4();
 for(let i=0;i<config.leaves;i++)leaves.setMatrixAt(i,identity);
 leaves.frustumCulled=false;scene.add(leaves);
 return time=>{uniforms.leafTime.value=time;};
}
function particles(scene,t,{rng,texture}){
 const [cx,cy,cz]=VIEWS.profile.anchor;
 const wrap=T.MathUtils.euclideanModulo;
 const layers=[
  {count:34,color:t.smoke,size:.91,opacity:.39,locate({x,y,z},time){
   const age=wrap(y+time*.13,1);
   return [cx+1.03+age*3.7+Math.sin(age*7+time*.7+x)*age*.87,
    cy+4.1+age*4.6,cz-.49+(z-.5)*age*2.65,age];
  }}
 ];
 for(const layer of layers){
  layer.cloud=particleCloud({...layer,texture});
  layer.seeds=Array.from({length:layer.count},()=>[rng(),rng(),rng()]);
  scene.add(layer.cloud);
 }
 const snowLayers=t.snowfall.map(config=>createSnowLayer(scene,{config,theme:t,texture,rng}));
 const animateLeaves=createFallingLeaves(scene,t,rng);
 const animate=(time,camera)=>{
  for(const layer of snowLayers)layer.update(time);
  animateLeaves(time);
  for(const layer of layers)updateAtmosphere(layer,time,camera);
 };
 animate.snowLayers=snowLayers;
 return animate;
}
const QUALITY=[
 {pixel:1.5,trees:[1,1],detail:1,glow:1},
 {pixel:1,trees:[.75,.6],detail:1,glow:1},
 {pixel:.75,trees:[.55,.35],detail:0,glow:0}
];
export function createValley(stage,theme=THEME,{time='night',snow='light'}={}){
 const renderer=new T.WebGLRenderer({antialias:false,powerPreference:'default'});
 renderer.toneMapping=T.ACESFilmicToneMapping;
 renderer.toneMappingExposure=theme.material.exposure;
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(57,1,.25,650), rng=randomSource(159);
 scene.background=new T.Color(theme.sky);scene.fog=new T.FogExp2(theme.haze,theme.fog);
 const hemi=new T.HemisphereLight(theme.skyLight,theme.groundLight,theme.lighting.ambient);scene.add(hemi);
 const moon=new T.DirectionalLight(theme.moon,theme.lighting.moon);moon.position.set(...theme.lighting.moonPosition);scene.add(moon);
 const styleUniforms=createStyleUniforms();
 const builder=createBuilder(scene,theme);
 const glow=createGlow(scene,theme);
 const ground=addTerrain(scene,theme,styleUniforms),forestMaterial=addPines(scene,theme);
 const cabins=buildCabins(scene,builder,{theme,glow});
 const redwood=buildRedwood({THREE:T,scene,builder,theme,height,glow,anchor:VIEWS.roots.anchor});
 const altar=buildRidge(scene,builder,{theme,glow});builder.batch();
 const animateTraveler=addTraveler(scene,theme,glow);
 const stars=starField(scene,theme,rng);
 const aurora=createAurora(scene,theme),animateParticles=particles(scene,theme,{rng,texture:glow.texture});
 const hits=Object.entries(VIEWS).filter(([,v])=>v.anchor).flatMap(([key,v])=>{
  if(key==='roots'){
   return [[-13,16,5,23,6.5,13],[-2,6,1,4.1,7,4.1]].map(([x,y,z,sx,sy,sz])=>{
    const hit=new T.Mesh(new T.SphereGeometry(1,12,8));
    hit.position.set(v.anchor[0]+x,v.anchor[1]+y,v.anchor[2]+z);
    hit.scale.set(sx,sy,sz);hit.userData.view=key;hit.updateMatrixWorld();return hit;
   });
  }
  const hit=new T.Mesh(new T.SphereGeometry(6,12,8));
  hit.position.set(...v.anchor);hit.position.y+=key==='roots'?7:3;hit.userData.view=key;hit.updateMatrixWorld();
  return hit;
 });
 const ray=new T.Raycaster();
 const styleMorph=bindSceneStyles({scene,styleUniforms,aurora,altar});
 const post=createValleyPost(renderer);
 const atmosphere=createAtmosphere({scene,hemi,sun:moon,renderer,aurora,stars,ground,forest:forestMaterial,snowLayers:animateParticles.snowLayers,post},{time,snow});
 stage.append(renderer.domElement);
 let quality=0,size=null;
 return {camera,renderer,groundHeight:height,
  setStyle:(id,immediate=false)=>styleMorph.setStyle(id,immediate),
  getStyleState:()=>styleMorph.getState(),
  setTime:(id,immediate=false)=>atmosphere.setTime(id,immediate),
  setSnow:(id,immediate=false)=>atmosphere.setSnow(id,immediate),
  telemetry:()=>atmosphere.telemetry(),
  gust:(strength,dt)=>atmosphere.gust(strength,dt),
  breathe:(x,y)=>post.breathe(x,y),
  compile:()=>renderer.compileAsync(scene,camera),
  resize(width,height){size=[width,height];camera.aspect=width/height;camera.updateProjectionMatrix();renderer.setPixelRatio(Math.min(window.devicePixelRatio,QUALITY[quality].pixel));renderer.setSize(width,height,false);post.resize(width,height);},
  // 画质档位 0 高 / 1 中 / 2 低：渲染分辨率、树的数量（已按由近到远排序，裁掉的是最远的）、岩壁细节、画面光晕
  setQuality(level){
   quality=Math.max(0,Math.min(QUALITY.length-1,level));const q=QUALITY[quality];
   forestMaterial.userData.forestMeshes.forEach(({mesh,full},i)=>{mesh.count=Math.round(full*q.trees[i]);});
   ground.detailLevel.value=q.detail;post.setGlow(q.glow);
   if(size)this.resize(...size);
   return quality;
  },
  get quality(){return quality;},
  render(time){styleMorph.update(time);atmosphere.update(time,styleMorph.getState().mix??0);for(const mat of aurora)mat.uniforms.time.value=time;altar.update(time);cabins.update(time);animateParticles(time,camera.position);animateTraveler(time);
   post.render(scene,camera,time,styleMorph.getState().mix??0);},
  pick(x,y){ray.setFromCamera({x,y},camera);return ray.intersectObjects(hits)[0]?.object.userData.view;},
  project(point){return new T.Vector3(...point).project(camera);},
  dispose(){
   for(const node of hits){node.geometry.dispose();node.material.dispose();}
   const resources=new Set();
   scene.traverse(node=>{if(node.geometry)resources.add(node.geometry);if(node.material)resources.add(node.material);});
   for(const resource of resources)resource.dispose();
   redwood.dispose();
   glow.texture.dispose();post.dispose();
   renderer.dispose();renderer.domElement.remove();
  }
 };
}
