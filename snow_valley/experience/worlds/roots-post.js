const FILM_GRAIN=.036, GLOW=.30, SCENE_SCALE=1;
const VERTEX=`varying vec2 vUv;
 void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position,1.);}`;
const FRAGMENT=`
 uniform sampler2D uScene;
 uniform vec2 uResolution;
 uniform float uTime,uVelocity,uProgress,uTransparent;
 varying vec2 vUv;
 float hash(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
 vec3 bright(vec3 color){
  float high=max(color.r,max(color.g,color.b)),low=min(color.r,min(color.g,color.b));
  return color*smoothstep(.72,1.6,high)*smoothstep(.045,.20,high-low);
 }
 void main(){
  vec2 uv=vUv,radial=uv-.5;
  vec4 source=texture2D(uScene,uv);
  float edge=dot(radial,radial);
  vec2 split=radial*abs(uVelocity)*.00055*smoothstep(.03,.30,edge);
  vec3 color=source.rgb;
  if(abs(uVelocity)>.01){
   color.r=texture2D(uScene,uv+split).r;
   color.b=texture2D(uScene,uv-split).b;
  }
  vec2 stepUv=2.4/uResolution;
  vec3 glow=bright(source.rgb);
  glow+=bright(texture2D(uScene,uv+stepUv).rgb);
  glow+=bright(texture2D(uScene,uv-stepUv).rgb);
  color+=glow*(${GLOW}/3.);
  float group=clamp(uProgress/4.,0.,2.);
  vec3 cold=vec3(.004,.032,.042),warm=vec3(.034,.006,.044),blue=vec3(.004,.015,.053);
  vec3 atmosphere=mix(mix(cold,warm,smoothstep(0.,1.,group)),blue,smoothstep(1.,2.,group));
  float corner=exp(-length(uv-vec2(.06,.94)) * 3.4)+exp(-length(uv-vec2(.96,.08))*4.);
  float mist=exp(-dot((uv-vec2(.43,.48))*vec2(1.1,1.5),(uv-vec2(.43,.48))*vec2(1.1,1.5))*5.);
  color+=(atmosphere*corner+vec3(.004,.012,.024)*mist)*(.65+.10*sin(uTime*.08))*(1.-uTransparent);
  // 左下角紫色雾光（参考站项目区的紫色底光），与左上青光形成冷暖对角。
  color+=vec3(.060,.016,.085)*exp(-length((uv-vec2(.02,.04))*vec2(1.,1.4))*2.4)*(1.-uTransparent);
  color*=1.-smoothstep(.08,.55,edge)*.29;
  gl_FragColor=vec4(color,mix(1.,source.a,uTransparent));
  #include <tonemapping_fragment>
  float grain=(hash(vec3(gl_FragCoord.xy,floor(uTime*24.)))-.5)*${FILM_GRAIN};
  #include <colorspace_fragment>
  float luminance=dot(gl_FragColor.rgb,vec3(.21,.72,.07));
  gl_FragColor.rgb=max(vec3(0.),gl_FragColor.rgb+grain*(.22+.78*smoothstep(.015,.18,luminance)));
 }`;
// Keep target lifetimes and pass methods together so resize/dispose remain atomic.
export function createRootPost({THREE,renderer}){
 const target=new THREE.WebGLRenderTarget(1,1,{
  type:THREE.UnsignedByteType,
  minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,depthBuffer:true,stencilBuffer:false
 });
 target.texture.name='roots-linear-scene';
 const backdrop=new THREE.WebGLRenderTarget(1,1,{type:THREE.UnsignedByteType,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,depthBuffer:true,stencilBuffer:false});
 backdrop.texture.name='roots-half-linear-refraction';
 const overlay=new THREE.WebGLRenderTarget(1,1,{type:THREE.UnsignedByteType,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,depthBuffer:true,stencilBuffer:false});
 const uniforms={uScene:{value:target.texture},uResolution:{value:new THREE.Vector2(1,1)},
  uTime:{value:0},uVelocity:{value:0},uProgress:{value:0},uTransparent:{value:0}};
 const material=new THREE.ShaderMaterial({uniforms,vertexShader:VERTEX,fragmentShader:FRAGMENT,depthTest:false,depthWrite:false,transparent:true});
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
 const scene=new THREE.Scene();scene.add(new THREE.Mesh(geometry,material));
 const camera=new THREE.Camera();
 const copyMaterial=new THREE.ShaderMaterial({uniforms:{uScene:{value:backdrop.texture}},vertexShader:VERTEX,
  fragmentShader:'uniform sampler2D uScene;varying vec2 vUv;void main(){gl_FragColor=texture2D(uScene,vUv);}',depthTest:false,depthWrite:false,toneMapped:false});
 const copyScene=new THREE.Scene();copyScene.add(new THREE.Mesh(geometry,copyMaterial));
 return {
  resize(width,height){const sceneWidth=Math.round(width*SCENE_SCALE),sceneHeight=Math.round(height*SCENE_SCALE);
   target.setSize(sceneWidth,sceneHeight);overlay.setSize(sceneWidth,sceneHeight);backdrop.setSize(Math.max(1,Math.round(sceneWidth*.5)),Math.max(1,Math.round(sceneHeight*.5)));uniforms.uResolution.value.set(sceneWidth,sceneHeight);},
  get backdrop(){return backdrop.texture;},
  get resolution(){return uniforms.uResolution.value;},
  prepareSpace(world,view){
   const mask=view.layers.mask;view.layers.set(0);
   renderer.setRenderTarget(target);renderer.render(world,view);view.layers.mask=mask;
   copyMaterial.uniforms.uScene.value=target.texture;renderer.setRenderTarget(backdrop);renderer.render(copyScene,camera);
  },
  renderSpace(world,view){
   renderer.setRenderTarget(target);
   const mask=view.layers.mask,background=world.background,autoClear=renderer.autoClear;
   view.layers.set(2);world.background=null;renderer.autoClear=false;renderer.clearDepth();
   try{renderer.render(world,view);}finally{world.background=background;view.layers.mask=mask;renderer.autoClear=autoClear;}
   renderer.setRenderTarget(null);renderer.render(scene,camera);
  },
  inspect(){return {backdrop:[backdrop.width,backdrop.height],scene:[target.width,target.height],linear:backdrop.texture.colorSpace===THREE.NoColorSpace};},
  setFrame({time,velocity,progress}){uniforms.uTime.value=time;uniforms.uVelocity.value=velocity;uniforms.uProgress.value=progress;},
  setTransparent(value){uniforms.uTransparent.value=Number(value);},
  render(world,view){
   const capture=uniforms.uTransparent.value>.5?overlay:target;
   renderer.setRenderTarget(capture);renderer.render(world,view);uniforms.uScene.value=capture.texture;
   renderer.setRenderTarget(null);renderer.render(scene,camera);uniforms.uScene.value=target.texture;
  },
  dispose(){target.dispose();backdrop.dispose();overlay.dispose();copyMaterial.dispose();geometry.dispose();material.dispose();}
 };
}
