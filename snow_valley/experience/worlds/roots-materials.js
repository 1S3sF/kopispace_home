const BARK_SIZE=1024;
function createBarkMaps(THREE){
 const heightCanvas=document.createElement('canvas'),roughCanvas=document.createElement('canvas');
 heightCanvas.width=heightCanvas.height=roughCanvas.width=roughCanvas.height=BARK_SIZE;
 const heightContext=heightCanvas.getContext('2d'),roughContext=roughCanvas.getContext('2d');
 const heights=heightContext.createImageData(BARK_SIZE,BARK_SIZE),rough=roughContext.createImageData(BARK_SIZE,BARK_SIZE);
 for(let y=0;y<BARK_SIZE;y++)for(let x=0;x<BARK_SIZE;x++){
  const warp=x+Math.sin(y*Math.PI*4/BARK_SIZE)*8+Math.sin(y*Math.PI*12/BARK_SIZE+x*.014)*3.4;
  const fiber=.5+.5*Math.sin(warp*Math.PI*14/BARK_SIZE+Math.sin(warp*Math.PI*6/BARK_SIZE)*1.3);
  const fissure=Math.pow(1-fiber,7);
  const splinter=.5+.5*Math.sin(warp*.91+Math.sin(y*.026)*2);
  const ridge=Math.max(0,Math.min(1,.63-fissure*.57+(splinter-.5)*.18));
  const grain=((Math.imul(x+1,374761393)^Math.imul(y+1,668265263))>>>0)%255/255;
  const height=Math.round((ridge+(grain-.5)*.065)*255);
  const offset=(y*BARK_SIZE+x)*4;
  heights.data.set([height,height,height,255],offset);
  const matte=Math.round((.48+fissure*.43)*255);rough.data.set([matte,matte,matte,255],offset);
 }
 heightContext.putImageData(heights,0,0);roughContext.putImageData(rough,0,0);
 return [heightCanvas,roughCanvas].map(canvas=>{
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.NoColorSpace;texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  // TubeGeometry uses uv.x along the root and uv.y around its circumference.
  texture.rotation=Math.PI/2;texture.repeat.set(3,1);texture.anisotropy=4;return texture;
 });
}
// Physical materials consume scene.environment's PMREM through Three's native lighting path.
// 开场徽标：高光铬金属 + 满强度薄膜虹彩，边缘随视角在青、紫、金之间流转。
export function createRootOpticalMaterial({THREE,barkTexture=null,roughnessTexture=null,strength=1}){
 return new THREE.MeshPhysicalMaterial({
  color:0x9aa3b1,metalness:1,roughness:barkTexture ? .76 : .13,roughnessMap:roughnessTexture,
  bumpMap:barkTexture,bumpScale:.09,clearcoat:.85,clearcoatRoughness:.07,
  iridescence:1,iridescenceIOR:1.48,iridescenceThicknessRange:[160,640],
  envMapIntensity:strength*1.55
 });
}
function createSculptureMaterial({THREE,environment,barkTexture,roughnessTexture,polished=false}){
 const base=new THREE.Color(0x343b46);
 const material=new THREE.ShaderMaterial({uniforms:{uEnvironment:{value:environment},uBark:{value:barkTexture},uRough:{value:roughnessTexture},
  uBase:{value:base},uPolished:{value:Number(polished)},uCameraMatrix:{value:new THREE.Matrix4()},
  uKeyPosition:{value:new THREE.Vector3()},uRimPosition:{value:new THREE.Vector3()},uKeyColor:{value:new THREE.Color()},uRimColor:{value:new THREE.Color()}},
  vertexShader:`varying vec2 vUv;varying vec3 vNormal,vView;void main(){vUv=uv;vec4 p=modelViewMatrix*vec4(position,1.);vView=-p.xyz;vNormal=normalize(normalMatrix*normal);gl_Position=projectionMatrix*p;}`,
  fragmentShader:`uniform samplerCube uEnvironment;uniform sampler2D uBark,uRough;
   uniform mat4 uCameraMatrix;uniform vec3 uBase,uKeyPosition,uRimPosition,uKeyColor,uRimColor;uniform float uPolished;
   varying vec2 vUv;varying vec3 vNormal,vView;
   vec3 lamp(vec3 position,vec3 color,vec3 N,vec3 V,float roughness){
    vec3 delta=(viewMatrix*vec4(position,1.)).xyz+vView;float distance2=max(dot(delta,delta),1.);
    vec3 L=normalize(delta),H=normalize(L+V);float highlight=pow(max(0.,dot(N,H)),mix(24.,90.,1.-roughness));
    return color*(max(0.,dot(N,L))*.016+highlight*.18)*85./distance2;
   }
   void main(){
    vec2 uv=vUv.yx*vec2(1.,3.);float height=texture2D(uBark,uv).r;
    vec3 N=normalize(vNormal+normalize(dFdx(vView))*dFdx(height)*.45+normalize(dFdy(vView))*dFdy(height)*.45);
    vec3 V=normalize(vView);float cosine=clamp(dot(N,V),0.,1.);
    float roughness=clamp(texture2D(uRough,uv).r*mix(.88,.56,uPolished),.23,.85);
    vec3 worldReflection=normalize(mat3(uCameraMatrix)*reflect(-V,N));
    vec3 radiance=textureLod(uEnvironment,worldReflection,mix(1.2,6.4,roughness)).rgb;
    float fresnel=.045+.955*pow(1.-cosine,5.);
    vec3 film=.5+.5*cos(12.56637*1.34*.36*cosine/vec3(.65,.51,.47));
    vec3 reflection=radiance*mix(vec3(1.),.55+film*.70,.18+fresnel*.33);
    vec3 color=uBase*(.055+.06*height)+reflection*(.045+fresnel*.65)*mix(.9,1.18,uPolished);
    color+=lamp(uKeyPosition,uKeyColor,N,V,roughness)+lamp(uRimPosition,uRimColor,N,V,roughness)*.65;
    gl_FragColor=vec4(color,1.);
   }`});
 material.color=base;material.userData.environment=environment;return material;
}
function createGleam(THREE){
 return new THREE.ShaderMaterial({
  uniforms:{uTime:{value:0}},
  vertexShader:`varying vec2 vUv;varying vec3 vTint;void main(){vUv=uv;vTint=color;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`uniform float uTime;varying vec2 vUv;varying vec3 vTint;
   void main(){float wave=.5+.5*sin(vUv.x*47.-uTime*.32);gl_FragColor=vec4(vTint,.05+.13*pow(wave,6.));}`,
  vertexColors:true,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending
 });
}
export function createRootMaterials({THREE,environment}){
 const [barkTexture,roughnessTexture]=createBarkMaps(THREE);
 return {
  wood:createSculptureMaterial({THREE,environment,barkTexture,roughnessTexture}),
  glass:createSculptureMaterial({THREE,environment,barkTexture,roughnessTexture,polished:true}),
  gleam:createGleam(THREE)
 };
}
