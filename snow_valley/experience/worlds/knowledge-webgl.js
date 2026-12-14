// Three.js WebGL stage engine for Star Tree (Cyera 1:1 3D cel-shaded visual & motion layer).
import { createGuardianPod, createTractorBeam } from './knowledge-cel.js';
import { buildHeroSpace, buildWorldTerrain, WORLD_THEMES } from './knowledge-world-builders.js';

const PAN_LIMIT = 4.8;
const DAMP = 6.5;
const POD_MAX_TILT = 0.24;          // 太空舱最大侧倾（弧度）
const POD_TILT_PER_SPEED = 0.06;    // 每单位横向速度带来的倾角
const POD_TILT_DAMP = 3.2;          // 倾角跟随的平滑程度（越小越柔）

export async function createKnowledgeWebGL(canvas, options = {}) {
  if (!canvas || document.body.classList.contains('embedded')) return null;
  const vendorPath = location.pathname.includes('/hub_preview/')
    ? '../../dist/experience/worlds/vendor/'
    : './vendor/';
  let THREE;
  try {
    THREE = await import(vendorPath + 'three.module.js');
  } catch (error) {
    console.warn('Three.js unavailable for Star Tree; using CSS fallback.', error);
    return null;
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (error) {
    console.warn('WebGL renderer init failed; using CSS fallback.', error);
    return null;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(44, 1, 0.1, 140);
  camera.position.set(0, 0.4, 13.5);

  const hemi = new THREE.HemisphereLight(0xfef2ff, 0x26103e, 1.15);
  const sun = new THREE.DirectionalLight(0xffffff, 1.25);
  sun.position.set(8, 13, 10);
  const rim = new THREE.DirectionalLight(0xd9a2ff, 0.45);
  rim.position.set(-9, 5, -6);
  scene.add(hemi, sun, rim);

  const hero = buildHeroSpace(THREE);
  const pod = createGuardianPod(THREE);
  const beam = createTractorBeam(THREE);
  scene.add(hero.root, pod, beam);

  const state = {
    mode: 'hero', // 'hero' | 'intro' | 'cockpit' | 'world'
    introBeat: 0,
    worldId: null,
    worldObj: null,
    pointerX: 0,
    pointerY: 0,
    smoothPX: 0,
    smoothPY: 0,
    targetPan: 0,
    pan: 0,
    hoveredNodeId: null,
    lockedNodeId: null,
    beamStrength: 0,
    reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
    paused: false,
    rafId: 0,
    lastTime: 0,
    disposed: false,
  };

  const projVec = new THREE.Vector3();
  const worldCache = new Map();
  let onProjectNodes = options.onProjectNodes || null;

  function resize() {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function snapHeroPose() {
    camera.position.set(0, 0.22, 13.5);
    camera.lookAt(0, 0, 0);
    pod.position.set(2.55, 1.48, -2.1);
    pod.scale.setScalar(1.02);
    pod.rotation.set(0, -0.35, 0);
    pod.userData.shaftMat.uniforms.uOpacity.value = 0;
    for (const f of hero.floaters) {
      f.position.copy(f.userData.basePos);
    }
  }

  function ensureWorld(worldId, entries) {
    if (worldCache.has(worldId)) return worldCache.get(worldId);
    const built = buildWorldTerrain(THREE, worldId, entries);
    built.root.visible = false;
    scene.add(built.root);
    worldCache.set(worldId, built);
    return built;
  }

  function setMode(nextMode, payload = {}) {
    state.mode = nextMode;
    hero.root.visible = nextMode === 'hero' || nextMode === 'intro';
    pod.visible = nextMode !== 'cockpit';
    beam.visible = nextMode === 'world';

    for (const [id, obj] of worldCache.entries()) {
      obj.root.visible = nextMode === 'world' && id === payload.worldId;
    }

    if (nextMode === 'hero') {
      scene.fog = null;
      hero.titlePlane.visible = true;
      hero.titlePlane.material.opacity = 1;
      state.hoveredNodeId = null;
      state.lockedNodeId = null;
      state.targetPan = 0;
      if (payload.snap) snapHeroPose();
    } else if (nextMode === 'intro') {
      scene.fog = null;
      state.introBeat = payload.beat ?? 0;
    } else if (nextMode === 'world' && payload.worldId) {
      state.worldId = payload.worldId;
      state.worldObj = ensureWorld(payload.worldId, payload.entries || []);
      state.worldObj.root.visible = true;
      const theme = WORLD_THEMES[payload.worldId] || WORLD_THEMES.notes;
      scene.fog = new THREE.Fog(theme.fogColor, 22, 62);
      state.targetPan = 0;
      if (state.reduced) state.pan = 0;
      state.hoveredNodeId = null;
      state.lockedNodeId = null;
      projectWorldNodes();
    }
    if (state.reduced) renderFrame(0, 0.016);
  }

  function setIntroBeat(beat) {
    state.introBeat = beat;
  }

  function panBy(delta) {
    if (state.mode !== 'world') return;
    state.targetPan = Math.max(-PAN_LIMIT, Math.min(PAN_LIMIT, state.targetPan + delta));
    if (state.reduced) {
      state.pan = state.targetPan;
      renderFrame(0, 0.016);
    }
  }

  function focusNode(nodeId, locked = false) {
    if (locked) state.lockedNodeId = nodeId;
    else state.hoveredNodeId = nodeId;
  }

  function projectWorldNodes() {
    if (state.mode !== 'world' || !state.worldObj || !onProjectNodes) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (w <= 900) return;
    const coords = [];
    for (const node of state.worldObj.nodes) {
      projVec.copy(node.holder.position);
      projVec.y += node.kind === 'challenge' ? 1.05 : 0.94;
      projVec.project(camera);
      const sx = (projVec.x * 0.5 + 0.5) * w;
      const sy = (-projVec.y * 0.5 + 0.5) * h;
      coords.push({ id: node.id, kind: node.kind, x: sx, y: sy, visible: projVec.z < 1 });
    }
    onProjectNodes(coords);
  }

  function updateHeroAndIntro(t, dt) {
    const intro = state.mode === 'intro';
    const beat2 = intro && state.introBeat >= 2;
    const k = state.reduced ? 1 : 1 - Math.exp(-dt * DAMP);

    // Camera glides smoothly with pointer parallax across Hero and all 3 Orbit Intro beats.
    const camZ = beat2 ? 11.4 : (intro && state.introBeat === 1 ? 12.6 : 13.5);
    const camX = state.smoothPX * (intro ? 0.5 : 0.95);
    const camY = 0.22 - state.smoothPY * (intro ? 0.35 : 0.65);
    camera.position.x += (camX - camera.position.x) * k;
    camera.position.y += (camY - camera.position.y) * k;
    camera.position.z += (camZ - camera.position.z) * k;
    camera.lookAt(0, 0, 0);

    // Beat 0-1: Pod dead-center squarely inside the 3 concentric rings.
    // Beat 2 (1:1 Cyera pre-slide frame): Pod glides right-center while rings fade and copy sits left.
    const targetPodX = !intro ? 2.55 : (beat2 ? 1.85 : 0);
    const targetPodY = intro ? 0.04 + Math.sin(t * 1.1) * 0.14 : 1.48 + Math.sin(t * 1.15) * 0.22;
    const targetPodZ = !intro ? -2.1 : (beat2 ? 2.15 : (state.introBeat === 1 ? 1.55 : 1.2));
    const targetScale = !intro ? 1.02 : (beat2 ? 1.28 : 1.16);

    pod.position.x += (targetPodX - pod.position.x) * k;
    pod.position.y += (targetPodY - pod.position.y) * k;
    pod.position.z += (targetPodZ - pod.position.z) * k;
    pod.scale.setScalar(pod.scale.x + (targetScale - pod.scale.x) * k);
    const targetYaw = !intro
      ? -0.35 + state.smoothPX * 0.25
      : (beat2 ? -0.28 + state.smoothPX * 0.18 : Math.sin(t * 0.65) * 0.26);
    pod.rotation.y += (targetYaw - pod.rotation.y) * k;
    pod.rotation.z += (Math.sin(t * 0.9) * 0.045 - pod.rotation.z) * k;
    pod.userData.shaftMat.uniforms.uOpacity.value += (0 - pod.userData.shaftMat.uniforms.uOpacity.value) * k;

    // Fade 3D Hero title out during Orbit Intro
    const titleTarget = intro ? 0 : 1;
    hero.titlePlane.material.opacity += (titleTarget - hero.titlePlane.material.opacity) * Math.min(1, dt * 8);
    hero.titlePlane.visible = hero.titlePlane.material.opacity > 0.02;

    // Float & spin crystals + asteroids smoothly across depth planes
    const spread = beat2 ? 1.32 : (intro ? 1.18 : 1.0);
    for (const f of hero.floaters) {
      const { basePos, spin, phase, fg } = f.userData;
      const pMul = fg ? 0.55 : 0.25;
      const tx = basePos.x * spread - state.smoothPX * pMul;
      const ty = basePos.y * spread + Math.sin(t * 0.9 + phase) * 0.22 + state.smoothPY * pMul;
      f.position.x += (tx - f.position.x) * k;
      f.position.y += (ty - f.position.y) * k;
      f.position.z += (basePos.z - f.position.z) * k;
      if (!state.reduced) {
        f.rotation.x += spin[0] * dt;
        f.rotation.y += spin[1] * dt;
        f.rotation.z += spin[2] * dt;
      }
    }
  }

  function updateWorldScene(t, dt) {
    if (!state.worldObj) return;
    const k = state.reduced ? 1 : 1 - Math.exp(-dt * DAMP);
    state.pan += (state.targetPan - state.pan) * k;

    camera.position.x += (state.pan + state.smoothPX * 0.65 - camera.position.x) * k;
    camera.position.y += (0.55 - state.smoothPY * 0.35 - camera.position.y) * k;
    camera.position.z += (13.6 - camera.position.z) * k;
    camera.lookAt(state.pan * 0.92, -0.35, 0);

    // Find active hovered or locked crystal node
    const activeId = state.lockedNodeId || state.hoveredNodeId;
    const activeNode = state.worldObj.nodes.find((n) => n.id === activeId) || null;

    // Guardian Pod glides smoothly toward hovered crystal or floats above center
    const podTargetX = activeNode ? activeNode.holder.position.x : state.pan * 0.85 + Math.sin(t * 0.55) * 0.5;
    const podTargetY = activeNode ? 2.15 : 2.38 + Math.sin(t * 1.1) * 0.2;
    const podTargetZ = activeNode ? activeNode.holder.position.z + 0.1 : -0.8;

    const prevX = pod.position.x;
    pod.position.x += (podTargetX - pod.position.x) * k;
    pod.position.y += (podTargetY - pod.position.y) * k;
    pod.position.z += (podTargetZ - pod.position.z) * k;
    pod.scale.setScalar(pod.scale.x + (0.94 - pod.scale.x) * k);
    // 按横向速度向行进方向倾斜（往左飞向左倾），倾角再平滑跟随：
    // 速度用位移 ÷ 帧时长算，帧时长忽长忽短也不会让倾角跳动
    const velocityX = (pod.position.x - prevX) / Math.max(dt, 1e-3);
    const tiltTarget = Math.max(-POD_MAX_TILT, Math.min(POD_MAX_TILT, -velocityX * POD_TILT_PER_SPEED));
    const tk = state.reduced ? 1 : 1 - Math.exp(-dt * POD_TILT_DAMP);
    pod.rotation.z += (tiltTarget - pod.rotation.z) * tk;
    pod.rotation.y += (state.smoothPX * 0.25 - pod.rotation.y) * k;
    const shaftTarget = state.worldId === 'thinking' ? 1.0 : 0.28;
    pod.userData.shaftMat.uniforms.uOpacity.value += (shaftTarget - pod.userData.shaftMat.uniforms.uOpacity.value) * k;

    // Giant world wordmark fades gently as user pans away from center
    const wordFade = Math.max(0.16, 0.86 - Math.abs(state.pan) * 0.18);
    state.worldObj.wordmark.material.opacity += (wordFade - state.worldObj.wordmark.material.opacity) * k;

    // Update Tractor Beam cone + ground pool + dashed targeting ring
    const beamTarget = activeNode ? 1 : 0;
    state.beamStrength += (beamTarget - state.beamStrength) * Math.min(1, dt * 8);
    beam.visible = state.beamStrength > 0.02;
    if (activeNode) {
      const topY = pod.position.y - 1.55;
      const botY = activeNode.groundY - 0.05;
      const height = Math.max(1.2, topY - botY);
      beam.position.set(pod.position.x, topY, pod.position.z);
      beam.userData.cone.scale.set(1, height, 1);
      beam.userData.cone.position.y = -height * 0.5;
      beam.userData.pool.position.y = -height + 0.05;
      beam.userData.targetRing.position.set(
        activeNode.holder.position.x - pod.position.x,
        activeNode.holder.position.y - topY,
        activeNode.holder.position.z - pod.position.z
      );
      if (!state.reduced) beam.userData.targetRing.rotation.z = t * 0.6;
    }
    beam.userData.coneMat.uniforms.uStrength.value = state.beamStrength;
    beam.userData.poolMat.opacity = state.beamStrength * 0.34;
    beam.userData.ringMat.opacity = state.beamStrength * 0.92;

    // Animate cel clouds, floating orbs, and hovering crystal nodes
    for (const c of state.worldObj.clouds) {
      if (!state.reduced) c.position.x = c.userData.baseX + Math.sin(t * 0.14 + c.userData.baseX) * 1.4;
    }
    for (const m of state.worldObj.motes) {
      if (!state.reduced) m.position.y = m.userData.baseY + Math.sin(t * 0.8 + m.userData.phase) * 0.35;
    }
    for (const node of state.worldObj.nodes) {
      const bob = state.reduced ? 0 : Math.sin(t * 1.45 + node.phase) * 0.18;
      node.holder.position.y = node.baseY + bob;
      node.shadow.position.y = node.groundY - node.holder.position.y;
      if (!state.reduced) {
        node.crystal.rotation.y += dt * (node.kind === 'challenge' ? 0.72 : 0.45);
        node.crystal.rotation.x += dt * (node.kind === 'challenge' ? 0.35 : 0.12);
      }
      const isFocused = node.id === activeId;
      const targetScale = isFocused ? 1.18 : 1.0;
      node.crystal.scale.setScalar(node.crystal.scale.x + (targetScale - node.crystal.scale.x) * k);
    }

    camera.updateMatrixWorld();
    projectWorldNodes();
  }

  function renderFrame(t, dt) {
    if (state.disposed) return;
    const pk = state.reduced ? 1 : 1 - Math.exp(-dt * 5.2);
    state.smoothPX += (state.pointerX - state.smoothPX) * pk;
    state.smoothPY += (state.pointerY - state.smoothPY) * pk;

    if (state.mode === 'hero' || state.mode === 'intro') {
      updateHeroAndIntro(t, dt);
      renderer.render(scene, camera);
    } else if (state.mode === 'world') {
      updateWorldScene(t, dt);
      renderer.render(scene, camera);
    }
  }

  function tick(now) {
    if (state.disposed) return;
    const t = now * 0.001;
    const dt = state.lastTime ? Math.min(0.05, (now - state.lastTime) * 0.001) : 0.016;
    state.lastTime = now;
    if (!document.hidden && !state.paused && state.mode !== 'cockpit') renderFrame(t, dt);
    if (!state.reduced) state.rafId = requestAnimationFrame(tick);
  }

  function onPointerMove(e) {
    state.pointerX = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
    state.pointerY = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
  }

  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('resize', () => {
    resize();
    renderFrame(performance.now() * 0.001, 0.016);
  });

  resize();
  setMode('hero');
  renderFrame(0, 0.016);
  if (!state.reduced) state.rafId = requestAnimationFrame(tick);

  return {
    setMode,
    setIntroBeat,
    setPaused(paused) { state.paused = Boolean(paused); },
    panBy,
    focusNode,
    projectWorldNodes,
    renderNow: () => renderFrame(performance.now() * 0.001, 0.016),
    setProjectionHandler(fn) { onProjectNodes = fn; },
    dispose() {
      state.disposed = true;
      cancelAnimationFrame(state.rafId);
      window.removeEventListener('pointermove', onPointerMove);
      renderer.dispose();
    },
  };
}
