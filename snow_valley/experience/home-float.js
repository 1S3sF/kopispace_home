(() => {
 const poster = document.querySelector('.stage img');
 const motion = matchMedia('(prefers-reduced-motion: reduce)');
 const badge = document.querySelector('.home-badge');
 const BADGE_OPEN_FRAME_MS = 1000 / 30;   // 名片打开时背景降帧省 GPU（不再降分辨率，降分辨率会让整幅背景发糊）
 const DRAG_BACKGROUND_FRAME_MS = 1000 / 24;
 const HUB_DOCKED_FRAME_MS = 1000 / 22;
 const vertex = 'attribute vec2 position; varying vec2 imageUv; void main(){imageUv=position*vec2(.5,-.5)+.5;gl_Position=vec4(position,0.,1.);}';
 // Coordinates match the 1684 × 934 v18 source, measured from its top left.
 const fragment = `
 precision highp float;
 uniform sampler2D poster;
 uniform vec2 size;
 varying vec2 imageUv;
 uniform float time;
 const float PROP_SCALE = 1.10 * 1.20;
 vec2 drift(vec2 p, vec4 box, vec3 motion) {
   vec2 q = abs(p - box.xy) / box.zw;
   float weight = 1.0 - smoothstep(.72, 1.0, max(q.x, q.y));
   float beat = time + motion.x;
   vec2 translation = motion.y * vec2(.26 * sin(beat * .5), sin(beat));
   return weight * (translation + (p - box.xy - translation) * (1.0 - 1.0 / motion.z));
 }
 // Measure distance to the source silhouettes after inverse transformation.
 // The opaque core uses one rigid transform; only the surrounding fog blends.
 float outside(vec2 p, vec2 a, vec2 b) {
   vec2 edge = b-a;
   return (edge.y*(p.x-a.x)-edge.x*(p.y-a.y))/length(edge);
 }
 float quad(vec2 p, vec2 a, vec2 b, vec2 c, vec2 d) {
   return max(max(outside(p,a,b),outside(p,b,c)),max(outside(p,c,d),outside(p,d,a)));
 }
 vec3 computerDrift(vec2 p) {
   vec2 center = vec2(1271.,374.);
   float beat = time+3.1;
   vec2 offset = 6.0*vec2(.26*sin(beat*.5),sin(beat));
   vec2 source = center+(p-center-offset)/PROP_SCALE;
   float edge = min(quad(source,vec2(1220.,450.),vec2(1339.,417.),vec2(1328.,464.),vec2(1203.,494.)), quad(source,vec2(1185.,317.),vec2(1277.,253.),vec2(1372.,375.),vec2(1227.,425.)));
   return vec3(p-source,1.0-smoothstep(2.0,24.0,edge));
 }
 void main(){
   vec2 p = imageUv * size;
   vec2 shift = drift(p, vec4(836.,442.,355.,262.),vec3(0.,8.,1.0));
   shift += drift(p, vec4(582.,216.,125.,61.),vec3(1.9,5.,PROP_SCALE));
   shift += drift(p, vec4(850.,185.,98.,57.),vec3(2.7,5.,PROP_SCALE));
   shift += drift(p, vec4(1167.,217.,40.,39.),vec3(4.2,4.,PROP_SCALE));
   shift += drift(p, vec4(1107.,582.,101.,113.),vec3(2.0,5.,PROP_SCALE));
   shift += drift(p, vec4(427.,422.,83.,137.),vec3(4.8,5.,PROP_SCALE));
   vec3 computer = computerDrift(p);
   shift = mix(shift,computer.xy,computer.z);
   gl_FragColor = texture2D(poster, (p - shift)/size);
 }`;

 function linkProgram(gl) {
  const program = gl.createProgram();
  for (const [kind, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
   const shader = gl.createShader(kind);
   gl.shaderSource(shader, source);
   gl.compileShader(shader);
   gl.attachShader(program, shader);
   gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
   gl.deleteProgram(program);
   return null;
  }
  return program;
 }

 function prepareScene(canvas) {
  canvas.width = poster.naturalWidth;
  canvas.height = poster.naturalHeight;
  const gl = canvas.getContext('webgl', {alpha:false, antialias:false});
  if (!gl) return null;
  const program = linkProgram(gl);
  if (!program) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,1,1]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, 'position');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, axis, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, poster);
  gl.uniform2f(gl.getUniformLocation(program, 'size'), canvas.width, canvas.height);
  const timeUniform = gl.getUniformLocation(program, 'time');
  return {
   gl,
   draw(timestamp) {
    gl.uniform1f(timeUniform, (timestamp % 16000) * Math.PI / 4000);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
   }
  };
 }

 function isFloatSceneVisible() {
  const home = poster.closest('.home');
  const ds = document.documentElement.dataset;
  if (ds.homeScene === 'hub' || ds.homeScene === 'valley' || ds.hubActive === '1') return false;
  return !home || !home.dataset.scene || home.dataset.scene === 'float';
 }

 let started = false;
 function startScene() {
  if (started || !poster.naturalWidth || !isFloatSceneVisible()) return;
  if (motion.matches) {
   motion.addEventListener('change', startScene, {once:true});
   return;
  }
  started = true;
  const canvas = document.createElement('canvas');
  const prepared = prepareScene(canvas);
  if (!prepared) { started = false; return; }
  const { gl, draw } = prepared;
  let frame = 0;
  const home = poster.closest('.home');
  let lastDraw = -Infinity;
  draw(0);
  function isSceneActive() {
   return !home || !home.dataset.scene || home.dataset.scene === 'float';
  }
  function render(timestamp) {
   const morphing = document.documentElement.dataset.hubMorphing === '1';
   if (!morphing) {
    const hubActive = document.documentElement.dataset.hubActive === '1';
    const priority = badge?.hasAttribute('data-drag-priority');
    const badgeOpen = badge?.classList.contains('badge-live');
    const minInterval = priority ? DRAG_BACKGROUND_FRAME_MS : hubActive ? HUB_DOCKED_FRAME_MS : badgeOpen ? BADGE_OPEN_FRAME_MS : 0;
    if (!minInterval || timestamp - lastDraw >= minInterval) {
     draw(timestamp);
     lastDraw = timestamp;
    }
   }
   frame = requestAnimationFrame(render);
  }
  function sync() {
   cancelAnimationFrame(frame);
   const allowed = !motion.matches;
   canvas.hidden = !allowed;
   poster.classList.toggle('poster-in-motion', allowed);
   if (allowed && !document.hidden && isSceneActive()) frame = requestAnimationFrame(render);
  }
  function cleanup(loseCtx) {
   cancelAnimationFrame(frame);
   poster.classList.remove('poster-in-motion');
   if (loseCtx) gl.getExtension('WEBGL_lose_context')?.loseContext();
   canvas.remove();
   sceneObserver?.disconnect();
   motion.removeEventListener('change', sync);
   document.removeEventListener('visibilitychange', sync);
  }
  const sceneObserver = home ? new MutationObserver(sync) : null;
  sceneObserver?.observe(home, {attributes: true, attributeFilter: ['data-scene']});
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); cleanup(false); }, {once:true});
  addEventListener('pagehide', e => { if (!e.persisted) cleanup(true); }, {once:true});
  poster.after(canvas);
  motion.addEventListener('change', sync);
  document.addEventListener('visibilitychange', sync);
  sync();
 }

 const bootHome = poster.closest('.home');
 if (bootHome) {
  new MutationObserver(() => { if (!started) startScene(); })
   .observe(bootHome, {attributes: true, attributeFilter: ['data-scene']});
 }
 if (poster.complete) startScene();
 else poster.addEventListener('load', startScene, {once:true});
})();
