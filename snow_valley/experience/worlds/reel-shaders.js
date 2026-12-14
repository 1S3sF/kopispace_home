// 红杉根系与首页共用的卷纸影像着色器：REEL_VERTEX 负责卷曲与透视，MEDIA_FRAGMENT 负责铺图、圆角、色调与水波。
// 影像卡专用：像一张被卷起的纸，在真实透视下弯曲、倾斜（参考站 PLAY REEL 卡片）。
// 在像素空间里先卷曲、再绕 Y / X / Z 旋转，最后手动做透视除法，所以不需要换透视相机。
export const REEL_VERTEX=`
 uniform float uVel,uCurl,uTiltX,uTiltY,uRotZ,uPersp;
 uniform vec2 uSize,uCenter;
 varying vec2 vUv;varying float vDepth;
 void main(){
  vUv=uv;
  vec3 p=vec3(position.xy*uSize,0.);
  // 卷曲：左右两侧向后卷，上下两侧轻微向后弯
  float nx=position.x*2.,ny=position.y*2.;
  p.z=-uCurl*(nx*nx*uSize.x*.3+ny*ny*uSize.y*.12+nx*uSize.x*.24);
  // 果冻：滚动速度带来的整体波动
  p.y+=sin(uv.x*3.14159)*uVel*uSize.y*.08;
  p.z+=sin(uv.x*6.2832+uVel*3.)*uVel*uSize.x*.03;
  float cy=cos(uTiltY),sy=sin(uTiltY);p=vec3(cy*p.x+sy*p.z,p.y,-sy*p.x+cy*p.z);
  float cx=cos(uTiltX),sx=sin(uTiltX);p=vec3(p.x,cx*p.y-sx*p.z,sx*p.y+cx*p.z);
  float cz=cos(uRotZ),sz=sin(uRotZ);p.xy=vec2(cz*p.x-sz*p.y,sz*p.x+cz*p.y);
  vDepth=p.z/uSize.x;
  vec2 world=uCenter+p.xy*(uPersp/(uPersp-p.z));
  gl_Position=projectionMatrix*viewMatrix*vec4(world,0.,1.);
 }`;
export const MEDIA_FRAGMENT=`
 uniform sampler2D uTex;
 uniform vec2 uSize,uTexSize,uMouse;
 uniform float uVel,uTime,uHover,uRadius,uZoom,uShift,uOpacity,uDuotone,uDrift;
 // 可选叠加层（首页卷纸卡片的压暗+飘雪）：按卡片坐标直接铺满；未设置时 uOverlayMix 为 0，不参与
 uniform sampler2D uOverlay;
 uniform float uOverlayMix;
 varying vec2 vUv;varying float vDepth;
 vec3 sampleTex(vec2 uv){return texture2D(uTex,clamp(uv,.001,.999)).rgb;}
 void main(){
  // 等比铺满（object-fit: cover）
  float planeAspect=uSize.x/uSize.y,texAspect=uTexSize.x/uTexSize.y;
  vec2 ratio=vec2(min(planeAspect/texAspect,1.),min(texAspect/planeAspect,1.));
  vec2 uv=vUv*ratio+(1.-ratio)*.5;
  // 镜头漂移：占位画面缓慢推拉平移，像一段在播放的影像
  float push=1.+uDrift*(.06+.04*sin(uTime*.11));
  uv=(uv-.5)/(uZoom*push)+.5+uDrift*vec2(sin(uTime*.07),cos(uTime*.053))*.035;
  uv.y+=uShift;
  // 水流扭动：随滚动速度出现的轻微横向波动
  float flow=abs(uVel);
  uv.x+=sin(vUv.y*9.+uTime*1.6)*.012*flow;
  uv.y+=sin(vUv.x*7.+uTime*1.2)*.008*uVel;
  // 鼠标水波
  vec2 d=vUv-uMouse;d.x*=planeAspect;
  float dist=length(d);
  float ripple=sin(dist*34.-uTime*5.5)*exp(-dist*4.5)*uHover;
  uv+=normalize(d+1e-5)*ripple*.011/uZoom;
  // 速度色散
  float split=uVel*.014;
  vec3 color=vec3(sampleTex(uv+vec2(0.,split)).r,sampleTex(uv).g,sampleTex(uv-vec2(0.,split)).b);
  // 水波高光：波峰处略微提亮，像水面反光
  color+=vec3(.08,.06,.05)*max(ripple,0.)*2.;
  // 双色调：按亮度映射到 深心材 → 红杉红 → 暖奶油（参考站用的是蓝色单色调）
  if(uDuotone>.001){
   float l=smoothstep(.08,.78,dot(color,vec3(.299,.587,.114)));
   vec3 duo=mix(mix(vec3(.13,.05,.035),vec3(.62,.22,.13),smoothstep(.05,.5,l)),vec3(.99,.89,.76),smoothstep(.42,.95,l));
   color=mix(color,duo,uDuotone);
  }
  // 卷向后方的部分变暗，突出纸面的立体感
  if(uOverlayMix>.001){vec4 overlay=texture2D(uOverlay,vUv);color=mix(color,overlay.rgb,overlay.a*uOverlayMix);}
  color*=clamp(1.+vDepth*1.4,.55,1.08);
  // 圆角矩形遮罩（像素单位）
  vec2 px=(vUv-.5)*uSize;
  vec2 q=abs(px)-(uSize*.5-uRadius);
  float sd=length(max(q,0.))+min(max(q.x,q.y),0.)-uRadius;
  float alpha=1.-smoothstep(-1.,1.,sd);
  gl_FragColor=vec4(color,alpha*uOpacity);
  #include <colorspace_fragment>
 }`;
