// Sculptural ancient red maple tree matching the reference gnarled trunk,
// rock-gripping buttress roots, sweeping horizontal boughs, and delicate feathery maple foliage.
export function buildRedwood({THREE:T,scene,builder,theme,height,glow,anchor}){
 const config=theme.redwood,random=seededRandom(842);
 const wood=[],sprays=[];
 const point=local=>new T.Vector3(local[0]+anchor[0],local[1]+anchor[1],local[2]+anchor[2]);
 const addTube=(controls,options)=>wood.push(taperedTube(T,controls,options));

 buildBraidedTrunk({point,addTube});
 buildButtressRoots({T,anchor,height,theme,builder,glow,addTube,random});
 buildCanopySkeleton({T,point,random,addTube,sprays});

 const geometry=mergeWood(T,wood);
 const trunk=builder.mesh(geometry,theme.bark,[0,0,0]);
 trunk.name='redwood-wood';
 configureBark(trunk.material,theme);

 const texture=createMapleSprigTexture(T,random);
 addCanopyFoliage({T,scene,theme,texture,sprays,random});

 // Soft warm grazing lantern light from front-below illuminating bark furrows and rocky root collar.
 const lamp=new T.PointLight(config.warmth,config.warmPower*.85,config.warmRange*1.45);
 lamp.position.set(anchor[0]-2.8,anchor[1]+2.4,anchor[2]+3.6);
 scene.add(lamp);
 glow.add(config.warmth,[anchor[0]-1.4,anchor[1]+1.4,anchor[2]+2.2],[4.6,3.2],.14);

 return {dispose(){texture.dispose();}};
}

function seededRandom(seed){
 return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
}

// Single source of truth for the leaning trunk spine so every bough attaches seamlessly inside the wood.
function trunkSpine(t){
 const leanX=-4.4*Math.pow(t,1.18)-Math.sin(t*Math.PI)*.95;
 const leanZ=1.6*t+Math.sin(t*Math.PI*.9)*.65;
 const y=-.9+13.0*t;
 return [leanX,y,leanZ];
}

function buildBraidedTrunk({point,addTube}){
 const strands=5;
 for(let s=0;s<strands;s++){
  const controls=[];
  const baseAngle=s*Math.PI*2/strands;
  for(let i=0;i<=12;i++){
   const t=i/12;
   const [cx,cy,cz]=trunkSpine(t);
   const flare=Math.pow(1-t,2.6)*1.3;
   const wrap=.92*(1-t*.58)+flare;
   const twist=baseAngle+t*4.6;
   controls.push(point([cx+Math.cos(twist)*wrap,cy,cz+Math.sin(twist)*wrap*.85]));
  }
  addTube(controls,{radius:1.08,tip:.34,segments:36,sides:7});
 }
}

function buildButtressRoots({T,anchor,height,theme,builder,glow,addTube,random}){
 const rock=new T.DodecahedronGeometry(1,0);
 const rootCount=8;
 for(let i=0;i<rootCount;i++){
  const angle=i*Math.PI*2/rootCount+.28+(random()-.5)*.20;
  const reach=5.8+random()*2.6;
  const controls=[];
  for(let step=0;step<=12;step++){
   const t=step/12;
   const dist=.25+reach*Math.pow(t,.90);
   const wiggle=Math.sin(t*3.8+i)*.48*t;
   const x=anchor[0]+Math.cos(angle)*dist-Math.sin(angle)*wiggle;
   const z=anchor[2]+Math.sin(angle)*dist+Math.cos(angle)*wiggle;
   const groundY=height(x,z);
   // Arch seamlessly out of the lower trunk core and dive solidly underground on steep slopes.
   const collarLift=Math.pow(1-t,2.5)*3.1;
   const bury=t<.38?0:Math.pow((t-.38)/.62,1.45)*1.65;
   const y=groundY+collarLift-.22-bury;
   controls.push(new T.Vector3(x,y,z));
  }
  addTube(controls,{radius:.96,tip:.16,segments:28,sides:6});

  // Subtle glowing root veins tucked along the upper-middle root ridges.
  for(let seg=2;seg<6;seg++){
   const p=controls[seg],q=controls[seg+1];
   const color=i%2?theme.root:theme.rootRed;
   const vein=builder.segment([p.x,p.y+.15,p.z],[q.x,q.y+.12,q.z],.028,color);
   vein.material=builder.material(color,true);
  }

  // Deeply embedded faceted rock ledges gripping the root base (no floating pebbles).
  if(i%2===0){
   const bp=controls[4];
   const bx=bp.x+Math.cos(angle+.35)*.6, bz=bp.z+Math.sin(angle+.35)*.6;
   const by=height(bx,bz);
   const boulder=builder.mesh(rock,theme.stone,[bx,by-.62,bz],[1.75+random()*.55,.95+random()*.35,1.5+random()*.5]);
   boulder.rotation.set((random()-.5)*.35,angle,(random()-.5)*.3);
   // Thin snow crust hugging the upper ledge of the rock.
   const cap=builder.mesh(rock,theme.canopySnow,[bx,by-.28,bz],[1.32+random()*.35,.32,1.1+random()*.3]);
   cap.rotation.y=angle;
   glow.add(theme.redwood.warmth,[controls[3].x,controls[3].y+.32,controls[3].z],[2.6,1.2],.20);
  }
 }
}

function buildCanopySkeleton({T,point,random,addTube,sprays}){
 // Every main bough starts directly on trunkSpine(t) so there are zero seam gaps.
 const mainBoughs=[
  { r:.90, tip:.11, tier:'sweep', pts:[trunkSpine(.72),[-8.4,10.2,2.6],[-14.4,9.8,4.0],[-20.2,11.6,3.4],[-24.4,11.2,4.5]] },
  { r:.80, tip:.10, tier:'sweep', pts:[trunkSpine(.88),[-9.6,13.4,-.2],[-15.4,13.0,-2.0],[-20.8,15.2,-1.6],[-24.6,14.8,-2.7]] },
  { r:.76, tip:.10, tier:'crown', pts:[trunkSpine(.96),[-7.6,15.4,2.8],[-10.8,18.2,1.4],[-13.6,19.0,.2]] },
  { r:.78, tip:.10, tier:'crown', pts:[trunkSpine(.98),[-4.6,16.2,-.4],[-3.6,19.6,-1.2],[-1.8,20.4,.4]] },
  { r:.70, tip:.09, tier:'crown', pts:[trunkSpine(.94),[-.4,15.6,2.6],[2.8,18.4,1.8],[5.6,18.8,.6]] },
  { r:.68, tip:.09, tier:'right', pts:[trunkSpine(.80),[1.8,11.8,-.4],[6.6,13.6,-1.3],[10.8,14.0,-2.2]] },
  { r:.60, tip:.08, tier:'right', pts:[trunkSpine(.74),[1.6,10.6,3.2],[5.8,11.9,4.2],[9.2,11.9,3.5]] }
 ];

 for(const bough of mainBoughs){
  const worldPts=bough.pts.map(point);
  const curve=new T.CatmullRomCurve3(worldPts,false,'centripetal');
  addTube(worldPts,{radius:bough.r,tip:bough.tip,segments:32,sides:6});
  growSubBranches({T,curve,tier:bough.tier,random,addTube,sprays});
 }
}

function growSubBranches({T,curve,tier,random,addTube,sprays}){
 const count=tier==='sweep'?7:5;
 for(let i=0;i<count;i++){
  const frac=.24+(i/(count-1))*.72;
  const base=curve.getPointAt(frac);
  const tangent=curve.getTangentAt(frac);
  const side=i%2?1:-1;
  const spread=tier==='sweep'?(3.2+random()*2.6):(2.6+random()*2.3);
  const lift=1.0+random()*1.7+(tier==='crown'?.8:0);
  const lateral=new T.Vector3(-tangent.z,0,tangent.x).normalize().multiplyScalar(side*spread*.75);
  const forward=tangent.clone().multiplyScalar(spread*.65);
  const mid=base.clone().addScaledVector(forward,.48).addScaledVector(lateral,.52).add(new T.Vector3(0,lift*.65,0));
  const tip=base.clone().add(forward).add(lateral).add(new T.Vector3(0,lift,0));
  addTube([base,mid,tip],{radius:.25*(1-frac*.55)+.055,tip:.026,segments:12,sides:5});

  for(let fork=0;fork<3;fork++){
   const start=mid.clone().lerp(tip,fork*.36);
   const end=start.clone().add(new T.Vector3((random()-.5)*3.4,1.0+random()*1.6,(random()-.5)*3.2));
   const bend=start.clone().lerp(end,.5).add(new T.Vector3(0,.52,0));
   addTube([start,bend,end],{radius:.068,tip:.015,segments:7,sides:4});
   sprays.push({position:end,role:fork===2?'outer':'inner',size:3.2+random()*1.9});
  }
  sprays.push({position:tip.clone().add(new T.Vector3(0,.55,0)),role:'outer',size:3.7+random()*2.1});
  sprays.push({position:mid.clone().add(new T.Vector3(0,.95,0)),role:'inner',size:3.5+random()*1.9});
 }
 const tipEnd=curve.getPointAt(1);
 sprays.push({position:tipEnd.clone().add(new T.Vector3(0,.45,0)),role:'outer',size:4.2});
}

function taperedTube(T,controls,{radius,tip,segments=24,sides=6}){
 const curve=new T.CatmullRomCurve3(controls,false,'centripetal');
 curve.arcLengthDivisions=Math.max(16,segments*2);
 const geometry=new T.TubeGeometry(curve,segments,1,sides,false);
 const positions=geometry.attributes.position,vertex=new T.Vector3();
 for(let ring=0;ring<=segments;ring++){
  const t=ring/segments,center=curve.getPointAt(t);
  const size=tip+(radius-tip)*Math.pow(1-t,1.22);
  for(let side=0;side<=sides;side++){
   const index=ring*(sides+1)+side;
   vertex.fromBufferAttribute(positions,index).sub(center).multiplyScalar(size).add(center);
   positions.setXYZ(index,vertex.x,vertex.y,vertex.z);
  }
 }
 geometry.computeVertexNormals();
 return geometry;
}

function mergeWood(T,geometries){
 let vertices=0,indexCount=0;
 for(const g of geometries){vertices+=g.attributes.position.count;indexCount+=g.index.count;}
 const positions=new Float32Array(vertices*3),normals=new Float32Array(vertices*3);
 const uvs=new Float32Array(vertices*2),indices=new Uint32Array(indexCount);
 let offset=0,indexOffset=0;
 for(const g of geometries){
  positions.set(g.attributes.position.array,offset*3);
  normals.set(g.attributes.normal.array,offset*3);
  uvs.set(g.attributes.uv.array,offset*2);
  for(const idx of g.index.array)indices[indexOffset++]=idx+offset;
  offset+=g.attributes.position.count;g.dispose();
 }
 const merged=new T.BufferGeometry();
 merged.setAttribute('position',new T.BufferAttribute(positions,3));
 merged.setAttribute('normal',new T.BufferAttribute(normals,3));
 merged.setAttribute('uv',new T.BufferAttribute(uvs,2));
 merged.setIndex(new T.BufferAttribute(indices,1));
 return merged;
}

function configureBark(material,theme){
 material.emissive.setHex(theme.bark);material.emissiveIntensity=.34;
 material.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec2 barkUv;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nbarkUv=uv;');
  shader.fragmentShader='varying vec2 barkUv;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   float furrow=sin(barkUv.x*112.+sin(barkUv.y*22.)*1.6);
   float grain=sin(barkUv.x*257.+barkUv.y*29.);
   diffuseColor.rgb*=.85+.19*furrow+.06*grain;
  `);
 };
}

function drawDelicateLeaflet(ctx,{x,y,angle,size,tier}){
 ctx.save();ctx.translate(x,y);ctx.rotate(angle);
 const grad=ctx.createLinearGradient(0,-size,0,size);
 if(tier===2){
  grad.addColorStop(0,'#fff3e6');grad.addColorStop(.45,'#f5b5ad');grad.addColorStop(1,'#a64456');
 }else if(tier===1){
  grad.addColorStop(0,'#f2c2bc');grad.addColorStop(.5,'#ce6e79');grad.addColorStop(1,'#782a3b');
 }else{
  grad.addColorStop(0,'#c97b84');grad.addColorStop(.55,'#8c3446');grad.addColorStop(1,'#471522');
 }
 ctx.fillStyle=grad;
 // Fine 5-lobe Japanese maple / feathery leaflet silhouette matching reference red-tree-fjord & 中枢底稿.
 const pts=[[0,-1],[-.16,-.44],[-.54,-.74],[-.34,-.24],[-.94,-.34],[-.52,.04],
  [-.82,.24],[-.26,.22],[-.28,.56],[0,.34],[.28,.56],[.26,.22],
  [.82,.24],[.52,.04],[.94,-.34],[.34,-.24],[.54,-.74],[.16,-.44]];
 ctx.beginPath();
 pts.forEach(([px,py],i)=>{if(i===0)ctx.moveTo(px*size,py*size);else ctx.lineTo(px*size,py*size);});
 ctx.closePath();ctx.fill();
 ctx.restore();
}

function createMapleSprigTexture(T,random){
 // Delicate feathery cluster of 150+ fine small maple leaves along slender dark twigs for ultra-crisp close-up beauty.
 const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
 const ctx=canvas.getContext('2d');
 ctx.strokeStyle='#291219';ctx.lineCap='round';
 const twigs=[
  [256,456,250,275,256,92],[252,376,162,306,84,238],[254,362,350,292,430,224],
  [252,292,138,214,68,142],[254,282,374,206,442,134],[252,212,175,142,118,82],
  [254,206,338,136,396,76],[186,280,126,272,72,276],[328,272,388,266,442,272]
 ];
 for(const [x0,y0,cx,cy,x1,y1] of twigs){
  ctx.lineWidth=2.3;
  ctx.beginPath();ctx.moveTo(x0,y0);ctx.quadraticCurveTo(cx,cy,x1,y1);ctx.stroke();
  for(let k=0;k<18;k++){
   const t=.10+k*.05;
   const u=1-t;
   const px=u*u*x0+2*u*t*cx+t*t*x1+(random()-.5)*46;
   const py=u*u*y0+2*u*t*cy+t*t*y1+(random()-.5)*40;
   const size=11+random()*12;
   const tier=t>.62?2:(random()>.42?1:0);
   drawDelicateLeaflet(ctx,{x:px,y:py,angle:(random()-.5)*Math.PI*1.9,size,tier});
  }
 }
 const texture=new T.CanvasTexture(canvas);
 texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=2;
 return texture;
}

function addCanopyFoliage({T,scene,theme,texture,sprays,random}){
 const geometry=new T.PlaneGeometry(1,1),dummy=new T.Object3D();
 const deepMat=new T.MeshLambertMaterial({
  map:texture,color:theme.maple[1],emissive:theme.maple[0],emissiveIntensity:.32,alphaTest:.30,side:T.DoubleSide
 });
 const brightMat=new T.MeshLambertMaterial({
  map:texture,color:theme.maple[2],emissive:theme.maple[2],emissiveIntensity:.34,alphaTest:.30,side:T.DoubleSide
 });
 const frostMat=new T.MeshLambertMaterial({
  map:texture,color:theme.canopySnow,alphaTest:.36,side:T.DoubleSide
 });
 deepMat.userData.preserveLeafMap=brightMat.userData.preserveLeafMap=frostMat.userData.preserveLeafMap=true;

 const deepCount=230, brightCount=340, frostCount=24;
 const deepMesh=new T.InstancedMesh(geometry,deepMat,deepCount);
 const brightMesh=new T.InstancedMesh(geometry,brightMat,brightCount);
 const frostMesh=new T.InstancedMesh(geometry,frostMat,frostCount);
 deepMesh.name='redwood-deep-cards';brightMesh.name='redwood-leaf-cards';frostMesh.name='redwood-snow-cards';

 const innerSprays=sprays.filter(s=>s.role==='inner');
 const outerSprays=sprays.filter(s=>s.role==='outer');
 const populate=(mesh,count,pool,options)=>{
  const tint=new T.Color();
  for(let i=0;i<count;i++){
   const s=pool[Math.floor(i/2)%pool.length];
   if(i%2===0){
    const sz=(s.size||3.6)*options.scale*(.84+random()*.38);
    dummy.position.copy(s.position).add(new T.Vector3(
     (random()-.5)*options.jitter, options.yBias+(random()-.5)*options.yJitter, (random()-.5)*options.jitter
    ));
    dummy.rotation.set((random()-.5)*1.12, random()*Math.PI*2, (random()-.5)*.88);
    dummy.scale.set(sz, sz*(.70+random()*.26), 1);
   }else{
    dummy.rotateY(Math.PI*.52);
    dummy.rotateX(.26);
   }
   dummy.updateMatrix();
   mesh.setMatrixAt(i,dummy.matrix);
   mesh.setColorAt(i,tint.setScalar(options.brightMin+random()*options.brightRange));
  }
  mesh.castShadow=false;
 };

 populate(deepMesh,deepCount,innerSprays.length?innerSprays:sprays,{scale:1.05,jitter:3.3,yBias:-.2,yJitter:1.7,brightMin:.70,brightRange:.28});
 populate(brightMesh,brightCount,outerSprays.length?outerSprays:sprays,{scale:1.02,jitter:3.2,yBias:.42,yJitter:1.6,brightMin:.86,brightRange:.30});
 populate(frostMesh,frostCount,outerSprays.length?outerSprays:sprays,{scale:.40,jitter:2.5,yBias:1.15,yJitter:.65,brightMin:.85,brightRange:.2});
 scene.add(deepMesh,brightMesh,frostMesh);
}
