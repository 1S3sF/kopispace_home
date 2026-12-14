import * as T from './worlds/vendor/three.module.js';

// 电影感后期：场景先渲染到离屏缓冲（带深度），再在一个全屏着色器里完成
//   1. 分层山雾：按真实深度变浓，靠近地平线更厚，噪声让雾成团地缓慢漂移；
//   2. 灯光柔晕：只对高亮像素做两圈采样，让木屋窗灯、缆车灯在雾里发光；
//   3. 色调映射 + 电影调色：低饱和、抬起黑位、冷暗部暖高光、暗角、细颗粒。
// 参考的是写实雪山视频的调色；紫绘也用同一套（雾、暗角、颗粒），只换色。
const FRAGMENT=`
 uniform sampler2D tColor,tDepth;
 uniform vec2 resolution;
 uniform float cameraNear,cameraFar,time,grade,mistDensity,mistMul,storm,windTravel,glowAmount;
 uniform vec3 mistLow,mistHigh,gradeTint;
 uniform vec4 breath;   // xy：呵气位置（屏幕 uv），z：浓度，w：扩散进度
 varying vec2 vUv;
 float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 float noise(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x),u.y);}
 float viewZ(float d){return cameraNear*cameraFar/(cameraFar-d*(cameraFar-cameraNear));}
 vec3 bright(vec3 c){return c*smoothstep(1.1,2.4,max(c.r,max(c.g,c.b)));}
 void main(){
  vec3 color=texture2D(tColor,vUv).rgb;
  float depth=texture2D(tDepth,vUv).r;
  float sky=step(.99995,depth);
  float dist=mix(viewZ(depth),cameraFar,sky);

  // ---- 分层山雾 ----
  float far=1.-exp(-pow(dist*mistDensity*mistMul,1.35));
  float horizon=exp(-pow((vUv.y-.42)/.24,2.));
  vec2 drift=vec2(time*.012,0.);
  float banks=noise(vUv*vec2(2.6,7.)+drift)*.6+noise(vUv*vec2(6.,15.)-drift*1.7)*.4;
  float mist=far*(.55+.45*horizon)*(.78+.44*banks);
  mist=mix(mist,horizon*.35*(.7+.6*banks),sky);           // 天空只在地平线附近蒙一层薄雾
  vec3 mistColor=mix(mistLow,mistHigh,smoothstep(.15,.85,vUv.y));
  color=mix(color,mistColor,clamp(mist*grade,0.,.92));

  // ---- 风雪雪帘：斜向拉长的噪声条纹随风高速飞掠，两层不同速度，近处的更粗更快 ----
  if(storm>.001){
   vec2 sv=vec2(vUv.x*resolution.x/resolution.y,vUv.y);
   mat2 slant=mat2(.88,-.47,.47,.88);
   vec2 a=slant*sv,b=slant*sv*1.7+.31;
   float streakNear=smoothstep(.72,.95,noise(a*vec2(4.,70.)+vec2(windTravel*.55,time*2.2)));
   float streakFar=smoothstep(.7,.92,noise(b*vec2(7.,120.)+vec2(windTravel*.35,time*1.4)));
   float veil=noise(sv*vec2(1.5,3.)+vec2(windTravel*.05,0.));
   color=mix(color,mistColor*1.25+.06,storm*(streakNear*.55+streakFar*.3));
   color=mix(color,mistColor,storm*.22*veil);
  }

  // ---- 灯光柔晕（一圈 6 点，半径随像素抖动打散，效果接近两圈但只采一半） ----
  vec2 px=1./resolution;vec3 glow=vec3(0.);
  float r=7.+hash(gl_FragCoord.xy)*7.;
  if(glowAmount>0.){   // 低画质档关掉，省 6 次采样
   for(int i=0;i<6;i++){float a=float(i)*1.0472+r;vec2 o=vec2(cos(a),sin(a));
    glow+=bright(texture2D(tColor,vUv+o*px*r).rgb);}
   color+=glow*.085*glowAmount;
  }

  // ---- 呼一口气：镜头前一团白雾（模糊 + 提亮），边缘带细碎霜花；同时整个画面四周起一圈薄霜 ----
  if(breath.z>.001){
   float aspect=resolution.x/resolution.y;
   vec2 d=(vUv-breath.xy)*vec2(aspect,1.);
   float edgeNoise=noise(vUv*vec2(9.*aspect,9.)+breath.xy*7.)*.6+noise(vUv*vec2(26.*aspect,26.))*.4;
   float radius=.16+.2*breath.w;
   float cloud=breath.z*smoothstep(radius,radius*.25,length(d)*(.75+.55*edgeNoise));
   vec2 edge=abs(vUv-.5)*2.;
   float rim=breath.z*.5*smoothstep(.72,1.05,max(edge.x,edge.y)+.18*edgeNoise);
   float fogged=clamp(cloud+rim,0.,1.);
   vec3 soft=vec3(0.);
   for(int i=0;i<6;i++){float a=float(i)*1.0472+r*.3;soft+=texture2D(tColor,vUv+vec2(cos(a),sin(a))*px*(10.+16.*fogged)).rgb;}
   soft/=6.;
   vec3 breathTint=mix(mistColor*1.4+.12,vec3(dot(mistColor,vec3(.33))*1.5+.18),.6);
   color=mix(color,soft,smoothstep(0.,.35,fogged));
   color=mix(color,breathTint,fogged*.5);
   // 霜花：两组斜向的细长针状纹理交错，只长在画面四周的霜圈和雾团外缘
   vec2 q=vUv*vec2(aspect,1.);
   float needles=mix(smoothstep(.84,.95,noise(mat2(.8,-.6,.6,.8)*q*vec2(210.,11.))),smoothstep(.84,.95,noise(mat2(.8,.6,-.6,.8)*q*vec2(210.,11.)+3.7)),smoothstep(.35,.65,noise(q*5.)));
   float frostZone=rim/max(breath.z,.001)+smoothstep(.1,.5,cloud/max(breath.z,.001))*(1.-smoothstep(.55,.95,cloud/max(breath.z,.001)));
   color+=needles*clamp(frostZone,0.,1.)*breath.z*.28*(mistColor+.3);
  }

  gl_FragColor=vec4(color,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>

  // ---- 电影调色（显示空间） ----
  vec3 c=gl_FragColor.rgb;
  float l=dot(c,vec3(.2126,.7152,.0722));
  c=mix(c,vec3(l),.32*grade);                                 // 降饱和
  c=mix(c,c*vec3(.92,.98,1.08),(1.-smoothstep(.0,.45,l))*grade); // 暗部偏冷
  c=mix(c,c*vec3(1.05,1.01,.94),smoothstep(.55,1.,l)*grade);    // 高光偏暖
  c=c*(1.-.1*grade)+vec3(.035,.042,.062)*grade;                 // 抬黑位、压高光（低对比的胶片感）
  c*=mix(vec3(1.),gradeTint,grade);                             // 时刻色温（晨曦偏粉、正午偏冷、暮色偏紫暖）
  vec2 v=vUv-.5;c*=1.-dot(v,v)*.55*grade;                       // 暗角
  c+=(hash(vUv*resolution+fract(time)*91.)-.5)*.022*grade;      // 细颗粒
  gl_FragColor.rgb=c;
 }`;

export function createValleyPost(renderer){
 const target=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:true});
 target.depthTexture=new T.DepthTexture(1,1);
 const uniforms={tColor:{value:target.texture},tDepth:{value:target.depthTexture},resolution:{value:new T.Vector2(1,1)},
  cameraNear:{value:.25},cameraFar:{value:650},time:{value:0},grade:{value:1},mistDensity:{value:.0062},mistMul:{value:1},storm:{value:0},windTravel:{value:0},glowAmount:{value:1},
  mistLow:{value:new T.Color(0x56627a)},mistHigh:{value:new T.Color(0x323d52)},gradeTint:{value:new T.Vector3(1,1,1)},breath:{value:new T.Vector4(.5,.5,0,0)}};
 const material=new T.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,
  vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:FRAGMENT});
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),material);quad.frustumCulled=false;
 const scene=new T.Scene();scene.add(quad);
 const camera=new T.OrthographicCamera(-1,1,1,-1,0,1);
 let breathAt=-1,breathTime=0;
 const violetLow=new T.Color(0x6c5694),violetHigh=new T.Color(0x34274f),snowLow=uniforms.mistLow.value.clone(),snowHigh=uniforms.mistHigh.value.clone();
 return {
  // 时刻 / 降雪：山雾颜色、浓度倍数与色温（由 valley-atmosphere.js 逐帧传入）
  setAtmosphere({mistLow,mistHigh,mistMul,grade,storm=0,wind=0}){
   snowLow.copy(mistLow);snowHigh.copy(mistHigh);uniforms.mistMul.value=mistMul;uniforms.gradeTint.value.copy(grade);
   uniforms.storm.value=storm;uniforms.windTravel.value=wind;
  },
  // 轻点呼气：0.3 秒内呵满，随后约 3 秒慢慢散开、退去
  setGlow(amount){uniforms.glowAmount.value=amount;},
  breathe(x,y){uniforms.breath.value.x=x;uniforms.breath.value.y=y;breathAt=breathTime;},
  resize(width,height){
   const ratio=renderer.getPixelRatio();
   target.setSize(Math.round(width*ratio),Math.round(height*ratio));
   uniforms.resolution.value.set(width*ratio,height*ratio);
  },
  // styleMix：0 为雪夜，1 为紫绘；紫绘同样走完整的电影调色，只是雾色换成灰紫
  render(scene3d,camera3d,time,styleMix=0){
   uniforms.cameraNear.value=camera3d.near;uniforms.cameraFar.value=camera3d.far;
   uniforms.time.value=time;uniforms.grade.value=1-styleMix*.25;
   if(breathAt>=0){const age=time-breathAt;
    uniforms.breath.value.z=age<0?0:age<.3?age/.3:Math.exp(-(age-.3)/1.15);
    uniforms.breath.value.w=Math.min(1,age/2.2);
    if(age>8){breathAt=-1;uniforms.breath.value.z=0;}}
   breathTime=time;
   uniforms.mistLow.value.copy(snowLow).lerp(violetLow,styleMix);uniforms.mistHigh.value.copy(snowHigh).lerp(violetHigh,styleMix);
   renderer.setRenderTarget(target);renderer.render(scene3d,camera3d);
   renderer.setRenderTarget(null);renderer.render(scene,camera);
  },
  dispose(){target.dispose();target.depthTexture.dispose();material.dispose();quad.geometry.dispose();}
 };
}
