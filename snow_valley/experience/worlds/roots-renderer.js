import {createRootPost} from './roots-post.js';
import {createRootEnvironment} from './roots-env.js';
import {createRootMaterials} from './roots-materials.js';
import {createRootGeometry} from './roots-geometry.js';
import {createIntroAtmosphere as createRootAtmosphere} from './roots-intro-atmosphere.js';
import {createRootDust} from './roots-dust.js';
import {loadSmallLy} from './roots-small-ly.js';
import {getGuideTargets} from './roots-guides.js';
import {createIntroWipe, createRootIntro} from './roots-mark.js';
import {getRootCameraPose,offsetRootCameraPose} from './roots-camera.js';
import {getPanelLayout, createPanelMeshes} from './roots-panels.js';

const ROOT_VIEW = {
  lift: .06, heightPadding: 12, maxPixelRatio: 1.5, renderScale: .75, exposure: 1.10,
  fogColor: 0x0a1423, fogDensity: .030,
  fieldOfView: 43, near: .1, far: 120, narrowWidth: 900,
  skyColor: 0xb7c8ef, groundColor: 0x281a23, ambientStrength: 1.08,
  keyColor: 0x8fdde4, keyPower: 85, keyDistance: 30,
  keyAngle: .6, keyRadius: 6, keyHeight: 4,
  rimColor: 0xbeb5ff, rimPower: 155, rimDistance: 28,
  rimX: -5, rimHeight: -2, rimZ: -4,
  linePickThreshold: .008, readerWidthRatio: .75, readerHeightRatio: .65,
};
const HANDOFF = {
  foregroundLayer: 1, viewportHeights: 1.2,
  lateralPanelWidths: .32, yaw: 18 * Math.PI / 180,
};
const ROOT_GROUP_COLORS = [0x343b46,0x3b333e,0x333849];
const ROOT_RIM_COLORS = [0xa5b6e8,0xda9c70,0xb5c7ff];

async function loadOpeningModel(options) {
  try {
    return await loadSmallLy(options);
  } catch (error) {
    console.warn('Blender LY asset unavailable; using procedural opening', error);
    return null;
  }
}

function createRootScene({THREE, canvas, panels, smallLy}) {
  const layouts = panels.map(getPanelLayout);
  const rootHeight = Math.max(...layouts.map(layout => -layout.y)) + ROOT_VIEW.heightPadding;
  const renderer = new THREE.WebGLRenderer({canvas, antialias: false, alpha: true});
  renderer.setPixelRatio(Math.min(devicePixelRatio, ROOT_VIEW.maxPixelRatio)*ROOT_VIEW.renderScale);
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=ROOT_VIEW.exposure;
  const scene = new THREE.Scene();
  const environment=createRootEnvironment({THREE,renderer});
  scene.environment=environment.texture;
  const atmosphere = createRootAtmosphere(THREE);
  scene.background = atmosphere.texture;
  scene.fog = new THREE.FogExp2(ROOT_VIEW.fogColor, ROOT_VIEW.fogDensity);
  const camera = new THREE.PerspectiveCamera(ROOT_VIEW.fieldOfView, 1, ROOT_VIEW.near, ROOT_VIEW.far);
  scene.add(new THREE.HemisphereLight(ROOT_VIEW.skyColor, ROOT_VIEW.groundColor, ROOT_VIEW.ambientStrength));
  const key = new THREE.PointLight(ROOT_VIEW.keyColor, ROOT_VIEW.keyPower, ROOT_VIEW.keyDistance);
  const rim = new THREE.PointLight(ROOT_VIEW.rimColor, ROOT_VIEW.rimPower, ROOT_VIEW.rimDistance);
  scene.add(key, rim);
  const materials = createRootMaterials({THREE,environment:environment.texture});
  // Bind stable scene objects once; Three uploads their components when they change.
  for(const material of [materials.wood,materials.glass]){
    const u=material.uniforms;u.uCameraMatrix.value=camera.matrixWorld;
    u.uKeyPosition.value=key.position;u.uRimPosition.value=rim.position;u.uKeyColor.value=key.color;u.uRimColor.value=rim.color;
  }
  const root = createRootGeometry({THREE, rootHeight, materials});
  const dust=createRootDust({THREE,rootHeight,root});
  const introDust=createRootDust({THREE,rootHeight:24,intro:true});
  scene.add(root,dust);
  const panelMeshes = createPanelMeshes({THREE, panels, scene, anisotropy:renderer.capabilities.getMaxAnisotropy()});
  const intro = createRootIntro({THREE, smallLy, background: atmosphere.texture, environment:environment.texture, dust:introDust});
  const layer = canvas.parentElement.querySelector('.intro-mask');
  const post=createRootPost({THREE,renderer});
  for(const panel of panelMeshes){const u=panel.front.material.uniforms;u.uBackdrop.value=post.backdrop;u.uResolution.value=post.resolution;u.uEnvironment.value=environment.texture;u.uCameraMatrix.value=camera.matrixWorld;}
  const introWipe = createIntroWipe({layer, renderer:post, canvas});
  for(const panel of panelMeshes)panel.holder.traverse(object=>object.layers.set(2));
  panelMeshes[0].holder.traverse(object => object.layers.enable(HANDOFF.foregroundLayer));
  scene.traverse(object => {
    if (object.isLight){object.layers.enable(HANDOFF.foregroundLayer);object.layers.enable(2);}
  });
  return {canvas, panels, layouts, renderer, scene, atmosphere, environment, dust, introDust, camera, key, rim, materials, root, panelMeshes, intro, introWipe, post};
}

class RootRenderer {
  constructor(options) {
    this.sceneState = createRootScene(options);
    this.pickStats={count:0,totalMs:0,maxMs:0};
    this.raycaster = new options.THREE.Raycaster();
    this.raycaster.params.Line.threshold = ROOT_VIEW.linePickThreshold;
    this.pointer = new options.THREE.Vector2();
    this.pullTarget = new options.THREE.Vector3();
    this.groupTint = new options.THREE.Color();
    this.entryRight = new options.THREE.Vector3();
    this.button = document.querySelector('.intro-entry');
    this.inspectHandler=event=>{event.detail.snapshot=this.inspect();};
    options.canvas.addEventListener('roots:inspect',this.inspectHandler);
    this.resize();
  }

  resize() {
    const {renderer, atmosphere, intro, camera, post} = this.sceneState;
    renderer.setSize(innerWidth, innerHeight, false);
    post.resize(renderer.domElement.width,renderer.domElement.height);
    const aspect = innerWidth / innerHeight;
    atmosphere.resize(aspect);
    intro.resize(aspect);
    intro.setPixelRatio(renderer.getPixelRatio());
    camera.setViewOffset(innerWidth, innerHeight, 0, innerHeight * ROOT_VIEW.lift, innerWidth, innerHeight);
  }

  updateCamera({progress, cameraProgress, color, viewOffset}) {
    const {camera, panels, materials, key, rim} = this.sceneState;
    const options = {
      progress: Math.max(0, progress), aspect: camera.aspect,
      fieldOfView: camera.fov, narrow: innerWidth <= ROOT_VIEW.narrowWidth,
    };
    const baseline = getRootCameraPose(options);
    const pathPose=cameraProgress === progress ? baseline : getRootCameraPose({...options, progress: cameraProgress});
    const pose=offsetRootCameraPose(pathPose,viewOffset);
    this.cameraTarget=pose.target;
    camera.position.set(pose.position.x, pose.position.y, pose.position.z);
    camera.lookAt(pose.target.x, pose.target.y, pose.target.z);
    camera.updateMatrixWorld();
    key.position.set(
      Math.sin(baseline.angle + ROOT_VIEW.keyAngle) * ROOT_VIEW.keyRadius,
      baseline.height + ROOT_VIEW.keyHeight,
      Math.cos(baseline.angle + ROOT_VIEW.keyAngle) * ROOT_VIEW.keyRadius,
    );
    key.color.setHex(color);
    rim.position.set(ROOT_VIEW.rimX, baseline.height + ROOT_VIEW.rimHeight, ROOT_VIEW.rimZ);
    const groupProgress=Math.max(0,Math.min(2,(progress-2.5)/4));
    const from=Math.floor(groupProgress),to=Math.min(2,from+1),blend=groupProgress-from;
    materials.wood.color.setHex(ROOT_GROUP_COLORS[from]).lerp(this.groupTint.setHex(ROOT_GROUP_COLORS[to]),blend);
    rim.color.setHex(ROOT_RIM_COLORS[from]).lerp(this.groupTint.setHex(ROOT_RIM_COLORS[to]),blend);
  }

  positionPanels({focusIndex, pull, progress=focusIndex}) {
    const {camera, layouts, panelMeshes} = this.sceneState;
    const halfFov = Math.tan(camera.fov * Math.PI / 360);
    const focused = layouts[focusIndex];
    const readDistance = Math.max(
      focused.width / (ROOT_VIEW.readerWidthRatio * 2 * halfFov * camera.aspect),
      focused.height / (ROOT_VIEW.readerHeightRatio * 2 * halfFov),
    );
    camera.getWorldDirection(this.pullTarget).multiplyScalar(readDistance).add(camera.position);
    for (const [index, panel] of panelMeshes.entries()) {
      const amount = index === focusIndex ? pull : 0;
      panel.holder.position.copy(panel.origin).lerp(this.pullTarget, amount);
      panel.holder.quaternion.copy(panel.rotation).slerp(camera.quaternion, amount);
      const q=panel.holder.quaternion,p=panel.holder.position,dx=camera.position.x-p.x,dy=camera.position.y-p.y,dz=camera.position.z-p.z;
      const facing=(2*(q.x*q.z+q.w*q.y)*dx+2*(q.y*q.z-q.w*q.x)*dy+(1-2*(q.x*q.x+q.y*q.y))*dz)/Math.hypot(dx,dy,dz);
      // 侧转的卡也保留一条窄边（参考站左侧那条竖向卡边），完全背对才隐藏。
      const fade=Math.max(0,Math.min(1,(facing-.015)/.16));
      // 走过的卡不再消失：向上退到当前卡后方，只降到约六成亮度，整条队列始终可见。
      const passed=index===focusIndex&&pull>0?0:Math.max(0,Math.min(1,(progress-index-.22)/.8));
      const leave=1-passed*passed*(3-2*passed)*.38;
      panel.facing=facing;panel.holder.visible=panel.holder.visible&&facing>.015;
      panel.front.material.uniforms.uOpacity.value=fade*fade*(3-2*fade)*leave;
      for(const material of panel.rim.material)if(material.visible)material.opacity=.7*fade*leave;

    }
  }

  paintHandoff() {
    if (this.introFrame?.entry === undefined) return;
    const {camera, scene, renderer, post, introWipe, panelMeshes} = this.sceneState;
    const halfFov = Math.tan(camera.fov * Math.PI / 360);
    const {holder: first, layout} = panelMeshes[0];
    const remaining = 1 - this.introFrame.entry;
    const centerDepth = camera.position.z - first.position.z;
    first.position.y -= HANDOFF.viewportHeights * 2 * halfFov * centerDepth * remaining;
    this.entryRight.setFromMatrixColumn(camera.matrixWorld, 0);
    first.position.addScaledVector(this.entryRight, layout.width * HANDOFF.lateralPanelWidths * remaining);
    first.rotateY(HANDOFF.yaw * remaining);
    camera.layers.set(HANDOFF.foregroundLayer);
    const background = scene.background;
    scene.background = null;
    try {
      post.setTransparent(true);post.render(scene, camera);
      introWipe.compositeForeground();
    } finally {
      post.setTransparent(false);
      scene.background = background;
      camera.layers.set(0);
    }
  }

  render({progress, cameraProgress = progress, focusIndex, pull, color, time=0, focused=false, scrollVelocity=0,interaction={introRotation:0}}) {
    const {canvas, intro, introWipe, renderer, scene, camera, dust, introDust, materials, panelMeshes, post} = this.sceneState;
    dust.userData.update(time,renderer.getPixelRatio(),scrollVelocity);
    this.updateCursor({time,dust,introDust,aspect:camera.aspect});
    if(progress<0)introDust.userData.update(time,renderer.getPixelRatio(),scrollVelocity);
    materials.gleam.uniforms.uTime.value=time;
    this.frameTime=time;post.setFrame({time,velocity:scrollVelocity,progress:Math.max(0,progress)});
    this.updatePanelGlow({panelMeshes,focusIndex,focused,time,progress,scrollVelocity});
    if (progress < 0 && this.button.getClientRects().length) {
      this.guideTargets = getGuideTargets({canvas, button: this.button});
    }
    this.interaction=interaction;
    intro.setRotation(interaction.introRotation);intro.setViewOffset(interaction.view);
    this.introFrame = progress < 0 ? intro.frame(progress, this.guideTargets,time) : undefined;
    introWipe.paint(this.introFrame);
    const view = this.introFrame?.view;
    if (view) {
      post.render(view.scene, view.camera);
      return;
    }
    this.updateCamera({progress, cameraProgress, color,viewOffset:interaction.view});
    this.positionPanels({focusIndex, pull, progress:Math.max(0,progress)});
    dust.userData.setForegroundDepth(camera.position.distanceTo(panelMeshes[focusIndex].holder.position));
    post.prepareSpace(scene,camera);
    this.paintHandoff();
    post.renderSpace(scene,camera);
  }

  inspect(){
    const {camera,intro,panelMeshes}=this.sceneState;
    const active=this.introFrame?.view?.camera??camera;
    return {intro:intro.inspect(),camera:active.position.toArray(),interaction:this.interaction,target:this.cameraTarget??null,
      optics:{...this.sceneState.post.inspect(),
        environmentBound:this.sceneState.materials.wood.uniforms.uEnvironment.value===this.sceneState.environment.texture,
        particleLayers:this.sceneState.dust.children.length,backplates:panelMeshes.filter(p=>p.back.visible).length,
        refracting:panelMeshes.filter(p=>p.holder.visible&&p.front.material.uniforms.uRefraction.value>0).length,
        texture:[panelMeshes[0].front.material.uniforms.uMap.value.image.width,panelMeshes[0].front.material.uniforms.uMap.value.image.height]},pickStats:{...this.pickStats},hovered:this.hovered??null,visiblePanels:panelMeshes.filter(panel=>panel.holder.visible).length};
  }

  setHover(index) {this.hovered=index;}

  // 光标以 NDC 传入；null 表示离开画布。渲染时指数平滑，让粒子“被拨开”而不是瞬移。
  setCursor(point) {
    if(point)this.cursorTarget={x:point.x,y:point.y,active:1};
    else if(this.cursorTarget)this.cursorTarget.active=0;
  }

  updateCursor({time,dust,introDust,aspect}) {
    const target=this.cursorTarget;
    if(!target)return;
    const delta=Math.min(.1,Math.max(0,time-(this.cursorTime??time)));this.cursorTime=time;
    const cursor=this.cursor??={x:target.x,y:target.y,active:0};
    const follow=1-Math.exp(-delta*9),fade=1-Math.exp(-delta*(target.active?5:2.5));
    cursor.x+=(target.x-cursor.x)*follow;cursor.y+=(target.y-cursor.y)*follow;
    cursor.active+=(target.active-cursor.active)*fade;
    for(const group of [dust,introDust])group.userData.setPointer(cursor.x,cursor.y,cursor.active,aspect);
  }

  updatePanelGlow({panelMeshes,focusIndex,focused,time,progress,scrollVelocity}) {
    const delta=Math.min(.1,Math.max(0,time-(this.glowTime??time)));
    const immediate=time===0||this.glowTime===undefined;
    this.glowTime=time;
    for(const [index,panel] of panelMeshes.entries()){
      // 渲染窗口：前 2 张 + 当前 + 后 4 张，组成可见的螺旋队列（原来只有前 1 后 2）。
      const current=Math.floor(Math.max(0,progress));
      panel.holder.visible=index>=current-2&&index<=current+4;
      if(!panel.holder.visible)continue;
      const target=index===this.hovered||(focused&&index===focusIndex)?1:0;
      panel.glow+=(target-panel.glow)*(immediate?1:1-Math.exp(-delta*9));
      const distance=Math.abs(index-Math.max(0,progress));
      const focus=Math.exp(-distance*distance*.7);
      const uniforms=panel.front.material.uniforms;
      uniforms.uTime.value=time;uniforms.uVelocity.value=scrollVelocity;
      uniforms.uRefraction.value=Math.max(0,Math.min(1,(.9-distance)*3));
      uniforms.uHover.value=panel.glow;uniforms.uFocus.value=focus;uniforms.uOpacity.value=1;
      panel.back.material.opacity=.96;
      for(const material of panel.rim.material)if(material.visible)material.opacity=.96;
    }
  }

  setIntroPointer(x,y) {this.sceneState.intro.pointer(x,y,this.frameTime??0);}

  dispose() {this.sceneState.canvas.removeEventListener('roots:inspect',this.inspectHandler);this.sceneState.post.dispose();this.sceneState.environment.dispose();this.sceneState.renderer.dispose();this.sceneState.renderer.forceContextLoss();}

  pick(point){
    const started=performance.now(),index=this.pickPanels(point),elapsed=performance.now()-started;
    this.pickStats.count++;this.pickStats.totalMs+=elapsed;this.pickStats.maxMs=Math.max(this.pickStats.maxMs,elapsed);
    return index;
  }

  pickPanels({x, y}) {
    const {canvas, camera, panelMeshes} = this.sceneState;
    const bounds = canvas.getBoundingClientRect();
    this.pointer.set((x - bounds.left) / bounds.width * 2 - 1, -(y - bounds.top) / bounds.height * 2 + 1);
    if (this.introFrame?.cover) return null;
    const view = this.introFrame?.view;
    if (view) {
      this.raycaster.layers.mask=view.camera.layers.mask;
      this.raycaster.setFromCamera(this.pointer, view.camera);
      return this.raycaster.intersectObject(view.rotationRoot, true).length ? -1 : null;
    }
    this.raycaster.layers.set(2);
    this.raycaster.setFromCamera(this.pointer, camera);
    const hit = this.raycaster.intersectObjects(panelMeshes.filter(panel=>panel.holder.visible).map(panel => panel.holder), true)[0];
    return hit?.object.userData.panelIndex ?? null;
  }
}

export async function createRootRenderer(canvas, panels) {
  const vendorPath = location.pathname.includes('/hub_preview/')
    ? '../../dist/experience/worlds/vendor/' : './vendor/';
  const THREE = await import(vendorPath + 'three.module.js');
  const smallLy = await loadOpeningModel({THREE, vendorPath});
  return new RootRenderer({THREE, canvas, panels, smallLy});
}
