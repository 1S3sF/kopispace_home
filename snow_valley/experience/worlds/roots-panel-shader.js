const VERTEX=`
 varying vec2 vUv;varying vec3 vNormal,vView;
 void main(){vUv=uv;vNormal=normalize(normalMatrix*normal);vec4 p=modelViewMatrix*vec4(position,1.);vView=-p.xyz;gl_Position=projectionMatrix*p;}`;
const FRAGMENT=`
 uniform sampler2D uMap,uNoise,uBackdrop,uCover;
 uniform samplerCube uEnvironment;uniform mat4 uCameraMatrix;
 uniform vec2 uResolution;
 uniform float uTime,uVelocity,uFocus,uHover,uSeed,uOpacity,uAspect,uRefraction,uGroup,uHasCover,uCoverAspect;
 uniform vec3 uTint;
 varying vec2 vUv;varying vec3 vNormal,vView;
 float borderDistance(vec2 uv){vec2 p=(uv-.5)*vec2(1.,1./uAspect);vec2 q=abs(p)-vec2(.469,.5/uAspect-.031);return length(max(q,0.))+min(max(q.x,q.y),0.)-.031;}
 float nz(vec2 p){return texture2D(uNoise,p).r;}
 // ---- 卡面“视频”：程序生成、持续流动的占位画面，三组各一种风格 ----
 // 虹彩：域扭曲流体，青 / 品红 / 金。
 vec3 filmPrism(vec2 q,float t){
  vec2 w=vec2(nz(q*.8+vec2(t*.018,0.)),nz(q*.8+vec2(.37,.61)-vec2(0.,t*.014)));
  float f=nz(q*1.4+w*1.1+vec2(t*.006,0.));
  float g=nz(q*3.1-w*.7+vec2(.2,t*.01));
  vec3 c=mix(vec3(.02,.035,.06),vec3(.12,.42,.48),smoothstep(.38,.8,f));
  c=mix(c,vec3(.70,.28,.55),smoothstep(.58,.88,w.x)*smoothstep(.45,.85,g));
  return c+vec3(.95,.75,.42)*pow(smoothstep(.55,1.,g*f*1.7),3.)*.9;
 }
 // 木质：缓慢漂移的等高线地形，暖橙线条。
 vec3 filmTimber(vec2 q,float t){
  float h=nz(q*.9+vec2(t*.012,0.))*.7+nz(q*2.3-vec2(0.,t*.016))*.3;
  float bands=fract(h*11.-t*.06),d=min(bands,1.-bands);
  float line=1.-smoothstep(0.,.07,d);
  vec3 c=mix(vec3(.05,.015,.02),vec3(.34,.09,.07),h);
  return c+vec3(1.,.62,.32)*line*(.35+.65*h);
 }
 // 星点：地平线下滚动的线框地形 + 上方星空，靛紫色。
 vec3 filmStellar(vec2 uv,float t){
  float horizon=.56;
  vec3 sky=mix(vec3(.10,.05,.22),vec3(.01,.02,.06),smoothstep(horizon,1.,uv.y));
  float star=step(.86,nz(uv*vec2(uAspect,1.)*2.3+vec2(uSeed,t*.002)))*nz(uv*9.+t*.05);
  if(uv.y>horizon)return sky+vec3(.85,.8,1.)*star*1.4;
  float z=.22/max(.012,horizon-uv.y);
  vec2 grid=vec2((uv.x-.5)*z*6.,z*2.6+t*.9);
  float lift=nz(grid*.08)*.6;
  vec2 gd=abs(fract(grid+vec2(0.,lift))-.5);
  float line=max(smoothstep(.46,.5,gd.x),smoothstep(.46,.5,gd.y))*(1.-smoothstep(4.,14.,z));
  return sky*.6+vec3(.55,.45,1.)*line*(.6+lift)+vec3(.35,.2,.7)*exp(-(horizon-uv.y)*14.)*.5;
 }
 void main(){
  vec2 uv=vUv,screen=gl_FragCoord.xy/uResolution;
  vec2 cloud=texture2D(uNoise,uv*1.23+vec2(uSeed*.37+uTime*.003,-uTime*.002)).rg;
  vec2 slope=texture2D(uNoise,uv*1.23+vec2(uSeed*.37+.07+uTime*.003,-uTime*.002+.04)).rg-cloud;
  float safe=(1.-smoothstep(.22,.40,abs(uv.x-.5)))*(1.-smoothstep(.17,.34,abs(uv.y-.49)));
  float window=smoothstep(.34,.62,cloud.r)*(1.-safe*.92);
  float facing=abs(dot(normalize(vNormal),normalize(vView))),fresnel=pow(1.-facing,3.);
  vec2 bend=(slope*1.1+(cloud-.5)*.13)*(.035+.025*window+.015*fresnel)*.35;
  vec2 refracted=clamp(screen+bend,vec2(.002),vec2(.998));
  vec3 background=vec3(0.);
  if(uRefraction>.01){
   // 烟熏磨砂：中心 + 4 点旋转圆盘采样半分辨率背景，噪点旋转打散采样图案。
   vec2 texel=2./uResolution;
   float radius=mix(7.,13.,window);
   float spin=cloud.r*6.2832;
   background=texture2D(uBackdrop,refracted).rgb;
   for(int i=0;i<4;i++){
    float a=spin+float(i)*1.5708;
    vec2 o=vec2(cos(a),sin(a))*radius*texel*(.55+.45*fract(float(i)*.618+cloud.g));
    background+=texture2D(uBackdrop,clamp(refracted+o,vec2(.002),vec2(.998))).rgb;
   }
   background/=5.;
   float luma=dot(background,vec3(.2126,.7152,.0722));
   background=mix(vec3(luma),background,.72);
  }
  // 标题故障切片：滚动、悬停时出现，聚焦卡偶发一次短脉冲。
  float speed=clamp(abs(uVelocity),0.,1.);
  float tick=floor(uTime*2.4+uSeed*5.);
  float pulse=step(.88,fract(sin(tick*91.7+uSeed)*43758.5453))*step(fract(uTime*2.4+uSeed*5.),.22)*step(.8,uFocus);
  float glitch=(speed*.9+uHover*.28+pulse*.7)*safe;
  float shift=0.;
  vec3 art;
  if(glitch>.01){
   float band=floor(uv.y*38.);
   float r=fract(sin(band*12.9898+floor(uTime*20.)*78.233+uSeed*3.1)*43758.5453);
   shift=(r-.5)*.045*glitch*step(.58,r);
   float split=.0045*glitch;
   art=vec3(texture2D(uMap,uv+vec2(shift+split,0.)).r,texture2D(uMap,uv+vec2(shift,0.)).g,texture2D(uMap,uv+vec2(shift-split,0.)).b);
  }else art=texture2D(uMap,uv).rgb;
  // 卡面画面：有封面用封面（等比铺满），否则用本组的生成画面；故障时画面跟着错位。
  vec2 fuv=uv+vec2(shift*.6,0.);
  vec3 film;
  if(uHasCover>.5){
   vec2 scale=uCoverAspect>uAspect?vec2(uAspect/uCoverAspect,1.):vec2(1.,uCoverAspect/uAspect);
   film=texture2D(uCover,(fuv-.5)*scale+.5).rgb*.85;
  }else{
   vec2 q=fuv*vec2(uAspect,1.)*.55+uSeed;float t=uTime;
   film=uGroup<.5?filmPrism(q,t):uGroup<1.5?filmTimber(q,t):filmStellar(fuv,t);
  }
  // 画面压暗、加对比，像透过烟灰玻璃看视频；中心再压一档给标题留出反差。
  film=pow(film,vec3(1.5))*.72;
  film*=(.93+.07*sin(uv.y*640.+uTime*24.))*(1.-.5*safe)*(.55+.45*uFocus);
  // 文字背后的柔和暗晕：用文字纹理的模糊 mip 当阴影，小字也能读清。
  float halo=dot(texture2D(uMap,uv,3.5).rgb,vec3(.3333));
  film*=1.-smoothstep(0.,.18,halo)*.65;
  float textMask=smoothstep(.06,.5,dot(art,vec3(.3333)));
  float transmission=mix(.10,.55,window)*uRefraction;
  vec3 color=mix(film,background*vec3(.62,.68,.74)+film*.45,transmission);
  color=mix(color,art*1.04,textMask);
  if(speed>.025){
   float direction=sign(uVelocity);
   vec3 a=texture2D(uMap,uv+vec2(direction*speed*.0035,0.),speed*.7).rgb;
   vec3 b=texture2D(uMap,uv+vec2(direction*speed*.009,0.),speed*1.3).rgb;
   vec3 c=texture2D(uMap,uv+vec2(direction*speed*.019,0.),speed*1.7).rgb;
   float streak=dot(a,vec3(.2126,.7152,.0722))*smoothstep(.60,.92,max(a.r,max(a.g,a.b)))*.26;
   streak+=dot(b,vec3(.2126,.7152,.0722))*smoothstep(.60,.92,max(b.r,max(b.g,b.b)))*.09;
   streak+=dot(c,vec3(.2126,.7152,.0722))*smoothstep(.60,.92,max(c.r,max(c.g,c.b)))*.025;
   color+=vec3(.94,.97,1.)*streak*speed*safe;
  }
  float edge=borderDistance(uv),aa=max(fwidth(edge),.0007);
  float cut=1.-smoothstep(aa*.5,aa*1.8,abs(edge+.001));
  color*=mix(.45,1.,uFocus);
  if(cut>.02){
   vec3 direction=normalize(mat3(uCameraMatrix)*reflect(-normalize(vView),normalize(vNormal)));
   vec3 silver=textureLod(uEnvironment,direction,3.).rgb;
   color+=silver*cut*(.03+.12*fresnel+.025*uHover);
   // 顶光：上沿亮、下沿暗，模拟厚玻璃倒角受光。
   color+=vec3(.78,.88,.96)*cut*smoothstep(.25,1.,uv.y)*(.10+.14*uFocus);
  }
  // 内缘柔光：沿边框内侧一圈淡光晕，让卡片像有厚度的玻璃块。
  float inner=(1.-smoothstep(0.,.045,-edge))*step(edge,0.);
  color+=uTint*inner*(.16+.2*uFocus)+vec3(.5,.6,.68)*inner*smoothstep(.4,1.,uv.y)*.05;
  gl_FragColor=vec4(color,uOpacity);
 }`;
export function createRootPanelMaterial({THREE,texture,noiseTexture,palette,seed,aspect,group=0}){
 return new THREE.ShaderMaterial({uniforms:{uEnvironment:{value:null},uCameraMatrix:{value:new THREE.Matrix4()},uMap:{value:texture},uNoise:{value:noiseTexture},uBackdrop:{value:null},
  uResolution:{value:new THREE.Vector2(1,1)},uRefraction:{value:0},uTime:{value:0},uVelocity:{value:0},
  uFocus:{value:0},uHover:{value:0},uSeed:{value:seed},uOpacity:{value:1},uAspect:{value:aspect},
  uGroup:{value:group},uCover:{value:null},uHasCover:{value:0},uCoverAspect:{value:1},
  uTint:{value:new THREE.Color(palette.tint)}},
  vertexShader:VERTEX,fragmentShader:FRAGMENT,transparent:true,depthWrite:false,depthTest:true,side:THREE.FrontSide});
}
