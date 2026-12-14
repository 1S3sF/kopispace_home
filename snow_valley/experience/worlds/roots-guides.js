const SAMPLES=64;
const RING_SAMPLES=192;
const PARTICLES=28;
const LOWER_ROW=.68;
const DUST_JOIN=.46;
const GUIDE_LENGTH_PER_VIEW_HALF_HEIGHT=1.13;
// Local polar control skeleton: attachment, neck, outer body, return, tail.
const GUIDE_STATIONS=[0,.22,.50,.76,1];
const GUIDE_RADII=[1,1.03,1.38,1.12,.42];
const GUIDE_POSES=[
 {seconds:0,angles:[0,24,85,145,175]},
 {seconds:1.55,angles:[0,20,60,88,105]},
 {seconds:3.65,angles:[0,24,65,95,110]},
 {seconds:3.88,angles:[0,24,65,110,190]},
 {seconds:4.12,angles:[0,28,85,175,215]},
];
const FRONT_ALIGNMENT_ANGLE=20*Math.PI/180;
const FRONT_DEPTH_RATIO=.16;
const STRAND_STAGGER=.045;
const PALETTE=[0x74c7c4,0xd1ad68,0x956b9b];

export function getGuideTargets({canvas,button}){
 const viewport=canvas.getBoundingClientRect();
 const bounds=button.getBoundingClientRect();
 return {
  // Keep the particle field centered at its original screen anchor.
  x:0,
  y:1-2*(viewport.height*.88-bounds.height)/viewport.height,
 };
}

function lowerRingPoints({ring,mark,camera}){
 let top=-Infinity,bottom=Infinity;
 for(const vertex of ring){
  const point=vertex.projected.copy(vertex.local).applyMatrix4(mark.matrixWorld).project(camera);
  top=Math.max(top,point.y);bottom=Math.min(bottom,point.y);
 }
 const row=top+(bottom-top)*LOWER_ROW;
 const cuts=[];
 for(const [index,{projected:a}] of ring.entries()){
  const b=ring[(index+1)%ring.length].projected;
  if((a.y>=row)!==(b.y>=row)){
   const anchor=a.clone().lerp(b,(row-a.y)/(b.y-a.y));
   cuts.push(anchor);
  }
 }
 return {anchors:cuts.sort((a,b)=>a.x-b.x),height:top-bottom};
}

const GUIDE_GLINTS=[[.05,.34,.60,.84],[.08,.44,.65,.89]];
const GLINT_WIDTH=.052;

function guideGlint(side,t){
 return Math.max(...GUIDE_GLINTS[side].map(center=>Math.exp(-(((t-center)/GLINT_WIDTH)**2))));
}

function makeGeometry({THREE,count,segment}){
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(count*3),3).setUsage(THREE.DynamicDrawUsage));
 const palette=PALETTE.map(hex=>new THREE.Color(hex));
 const colors=[];
 for(let i=0;i<count;i++){
  const t=i/(count-1);
  const dust=segment===3;
  const u=dust?(i%3===2?DUST_JOIN+t*(1-DUST_JOIN):t*DUST_JOIN):t;
  const shade=Math.min(1,Math.floor(u*2));
  const color=palette[shade].clone().lerp(palette[shade+1],2*u-shade);
  const highlight=dust?0:guideGlint(segment,t);
  if(!dust)color.lerp(new THREE.Color(0xf3e9ce),highlight*.28);
  const opacity=dust?.22*(1-u)**1.2:(.33+.60*highlight)*(1-.80*t**9);
  colors.push(color.r,color.g,color.b,opacity);
 }
 geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,4));
 return geometry;
}

function createGuideMeshes({THREE,scene,segments}){
 return segments.map(segment=>{
  const dust=segment===3;
  const geometry=makeGeometry({THREE,count:dust?PARTICLES:SAMPLES,segment});
  const style={vertexColors:true,transparent:true,depthWrite:false};
  const mesh=dust
   ?new THREE.Points(geometry,new THREE.PointsMaterial({...style,size:1.35,sizeAttenuation:false}))
   :new THREE.Line(geometry,new THREE.LineBasicMaterial(style));
  mesh.frustumCulled=false;
  scene.add(mesh);
  return mesh;
 });
}

function dustPathPoint(curve,segment,t){
 const {anchors,center,depth,joinY,end,phase,width,spread}=curve;
 if(segment<2){
  const start=anchors[segment];
  const eased=t*t*(3-2*t);
  const remaining=1-eased**spread;
  return [center+(start.x-center)*remaining,start.y+(joinY-start.y)*t,start.z+(depth-start.z)*t];
 }
 const sway=Math.sin(t*2*Math.PI+phase)*Math.sin(Math.PI*t)**2;
 return [center+(end.x-center)*t+sway*width*.18,joinY+(end.y-joinY)*t,depth];
}

function smoothstep(value){
 const t=Math.min(1,Math.max(0,value));
 return t*t*(3-2*t);
}

function interpolateStations(values,t){
 const i=Math.min(GUIDE_STATIONS.length-2,Math.max(0,GUIDE_STATIONS.findIndex((v,index)=>index<4&&t<=GUIDE_STATIONS[index+1])));
 const weight=smoothstep((t-GUIDE_STATIONS[i])/(GUIDE_STATIONS[i+1]-GUIDE_STATIONS[i]));
 return values[i]+(values[i+1]-values[i])*weight;
}

function guidePose(seconds){
 const next=GUIDE_POSES.findIndex(pose=>pose.seconds>seconds);
 if(next<0)return GUIDE_POSES.at(-1).angles;
 const previous=GUIDE_POSES[Math.max(0,next-1)],following=GUIDE_POSES[next];
 const weight=smoothstep((seconds-previous.seconds)/(following.seconds-previous.seconds||1));
 return previous.angles.map((angle,i)=>angle+(following.angles[i]-angle)*weight);
}

function spaceGuidePoint({radius,length,angles,front,cameraDistance},side,t){
 const direction=side===0?-1:1;
 const arc=t+direction*STRAND_STAGGER*Math.sin(Math.PI*t)**2;
 // Interpolate angle and radius, so controls orbit through depth instead of cancelling across the center.
 const angle=interpolateStations(angles,arc)*Math.PI/180;
 const reach=radius*interpolateStations(GUIDE_RADII,arc);
 const curved=[direction*reach*Math.cos(angle),-length*t,-direction*reach*Math.sin(angle)];
 const depth=direction*radius*FRONT_DEPTH_RATIO*Math.sin(Math.PI*t)**2;
 const perspective=1-depth/cameraDistance;
 const diagonal=[direction*radius*(1-2*t)*perspective,-length*t*perspective,depth];
 return curved.map((value,index)=>value+(diagonal[index]-value)*front);
}

function updateMesh({mesh,segment,curve,shape,mark,point},toWorld){
 const positions=mesh.geometry.attributes.position;
 const dust=segment===3;
 for(let i=0;i<positions.count;i++){
  const t=i/(positions.count-1);
  const p=dust?dustPathPoint(curve,i%3,.07+.93*t):spaceGuidePoint(shape,segment,t);
  if(dust){
   const fade=1-t;
   p[0]+=Math.sin(i*2.4+curve.phase)*curve.height*.13*fade;
   p[1]+=Math.cos(i*1.9+curve.phase)*curve.height*.06*fade;
  }
  const vertex=dust?toWorld(p):point.fromArray(p).applyMatrix4(mark.matrixWorld);
  positions.setXYZ(i,vertex.x,vertex.y,vertex.z);
 }
 positions.needsUpdate=true;
}

export function createIntroGuides({THREE,view,radius,dustOnly=false}){
 const {scene,mark,camera}=view;
 const ring=Array.from({length:RING_SAMPLES},(_,index)=>{
  const angle=index*2*Math.PI/RING_SAMPLES;
  return {local:new THREE.Vector3(radius*Math.cos(angle),radius*Math.sin(angle),0),projected:new THREE.Vector3()};
 });
 const segments=dustOnly?[3]:[0,1,3];
 const meshes=createGuideMeshes({THREE,scene,segments});
 const point=new THREE.Vector3();
 // Only the unchanged dust field is laid out in screen space.
 const toWorld=p=>point.fromArray(p).unproject(camera);
 return function updateGuides(end,seconds=0){
  meshes.forEach(mesh=>{mesh.visible=Boolean(end);});
  if(!end)return;
  mark.updateMatrixWorld();
  camera.updateMatrixWorld();
  const {anchors,height}=lowerRingPoints({ring,mark,camera});
  const [left,right]=anchors;
  const width=right.x-left.x;
  const ratio=Math.min(1,width*camera.aspect/height);
  const curve={anchors,height,width,end,phase:mark.rotation.y*.53,spread:1+2*(1-ratio),
   center:(left.x+right.x)/2,depth:(left.z+right.z)/2,joinY:left.y+(end.y-left.y)*DUST_JOIN};
  const angles=guidePose(seconds);
  const viewHalfHeight=camera.position.z*Math.tan(camera.fov*Math.PI/360);
  // At the front pose the tail mirrors the opposite rim anchor at viewport bottom.
  const front=1-smoothstep(Math.abs(mark.rotation.y)/FRONT_ALIGNMENT_ANGLE);
  const lengthRatio=GUIDE_LENGTH_PER_VIEW_HALF_HEIGHT+(1-GUIDE_LENGTH_PER_VIEW_HALF_HEIGHT)*front;
  const shape={radius,angles,front,cameraDistance:camera.position.z/mark.scale.z,length:viewHalfHeight*lengthRatio/mark.scale.y};
  for(const [index,segment] of segments.entries())updateMesh({mesh:meshes[index],segment,curve,shape,mark,point},toWorld);
 };
}



// A small screen-plane dust trail shares its buffers across the two opening views.
export function createIntroPointerTrail(THREE){
 const count=48,positions=new Float32Array(count*3),births=new Float32Array(count).fill(-100);
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.BufferAttribute(positions,3).setUsage(THREE.DynamicDrawUsage));
 geometry.setAttribute('aBirth',new THREE.BufferAttribute(births,1).setUsage(THREE.DynamicDrawUsage));
 const time={value:0};
 const material=new THREE.ShaderMaterial({
  uniforms:{uTime:time},
  vertexShader:`attribute float aBirth;uniform float uTime;varying float alpha;
   void main(){float age=max(0.,uTime-aBirth);alpha=exp(-age*5.2);gl_PointSize=2.+alpha*2.;gl_Position=vec4(position.xy,0.,1.);}`,
  fragmentShader:`varying float alpha;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(.22,.85,.95,(1.-smoothstep(.1,1.,r))*alpha*.6);}`,
  transparent:true,depthWrite:false,depthTest:false,blending:THREE.AdditiveBlending
 });
 const mesh=new THREE.Points(geometry,material);mesh.frustumCulled=false;mesh.renderOrder=8;
 let cursor=0;
 return {mesh,update:value=>{time.value=value;},move(x,y,value){
  positions[cursor*3]=x;positions[cursor*3+1]=y;births[cursor]=value;cursor=(cursor+1)%count;
  geometry.attributes.position.needsUpdate=true;geometry.attributes.aBirth.needsUpdate=true;
 }};
}
