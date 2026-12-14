// 3D cel-shaded scene builders for the Hero space and 3 explorable Star Tree worlds.
import { createCelMaterial, addInkEdges, addHullOutline, createCelRock, createCelCrystal } from './knowledge-cel.js';
import { decorateNotesWorld, decorateReadingWorld, decorateThinkingWorld } from './knowledge-world-props.js';

export const WORLD_THEMES = {
  notes: {
    id: 'notes',
    title: '学习笔记',
    welcomeTitle: '把零散理解连成星图？',
    welcomeDesc: '进入青翠湖谷，沿每一颗水晶节点查看正在学习的主题与核心问题。',
    skyTop: '#6769e8',
    skyMid: '#a79df8',
    skyBottom: '#f2b8f7',
    bgGrad: 'linear-gradient(180deg, #e7b0f7 0%, #b4a7f9 44%, #8aa7f8 100%)',
    welcomeGrad: 'linear-gradient(330deg, #5d3b9b 15%, #7a7ceb 86%)',
    fogColor: 0x9aa4f2,
    challenge: { kind: 'constellation', label: '连结星图', title: '星图连结', desc: '顺次点亮星谷上空的四颗坐标星，将零散笔记连成清晰轨迹。' },
  },
  reading: {
    id: 'reading',
    title: '阅读清单',
    welcomeTitle: '让每次阅读都有坐标？',
    welcomeDesc: '穿越晴空赤土峡谷，在三座地标水晶间翻看阅读清单与想带着的问题。',
    skyTop: '#2478ed',
    skyMid: '#5ea4f8',
    skyBottom: '#b7ddff',
    bgGrad: 'linear-gradient(180deg, #277df0 0%, #5da5f8 56%, #b2d9ff 100%)',
    welcomeGrad: 'linear-gradient(330deg, #ffcb83 5%, #fea6d0 76%, #9565ff 131%)',
    fogColor: 0x7eb7f7,
    challenge: { kind: 'compass', label: '校准星盘', title: '罗盘校准', desc: '在旋转指针掠过绿色聚焦区间时按下锁定，完成赤土峡谷的方位校准。' },
  },
  thinking: {
    id: 'thinking',
    title: '问题与思考',
    welcomeTitle: '如何守住清晰判断？',
    welcomeDesc: '深入暮紫星海与暗岩山脊，逐一检视需求理解、规则撰写、自动化与团队协作的做法。',
    skyTop: '#230b42',
    skyMid: '#5d2394',
    skyBottom: '#cc68fa',
    bgGrad: 'linear-gradient(180deg, #240b44 0%, #5a2191 52%, #cb6af8 100%)',
    welcomeGrad: 'linear-gradient(254deg, #ce72f5 -4%, #160923 87%)',
    fogColor: 0x4b1d7c,
    challenge: { kind: 'shield', label: '守卫晶柱', title: '晶柱护盾', desc: '移动光标旋转绿色能量护盾，挡下四面飞来的暗紫碎岩，守护中心晶柱。' },
  },
};

function createSkyBackdrop(THREE, topHex, midHex, bottomHex) {
  const geo = new THREE.PlaneGeometry(140, 62);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTop: { value: new THREE.Color(topHex) },
      uMid: { value: new THREE.Color(midHex) },
      uBottom: { value: new THREE.Color(bottomHex) },
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 uTop, uMid, uBottom; varying vec2 vUv;
      void main(){
        vec3 c = vUv.y > 0.45
          ? mix(uMid, uTop, smoothstep(0.45, 1.0, vUv.y))
          : mix(uBottom, uMid, smoothstep(0.0, 0.45, vUv.y));
        gl_FragColor = vec4(c, 1.0);
      }`,
    depthWrite: false,
    fog: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0, 6, -38);
  return mesh;
}

function createTitleBillboard(THREE, text, subtitle) {
  const canvas = document.createElement('canvas');
  canvas.width = 1600;
  canvas.height = 520;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fbfbfb';
  ctx.font = '800 184px "Microsoft YaHei", "PingFang SC", system-ui, sans-serif';
  ctx.shadowColor = 'rgba(22, 9, 35, 0.35)';
  ctx.shadowBlur = 24;
  ctx.fillText(text, 800, 210);
  if (subtitle) {
    ctx.shadowBlur = 12;
    ctx.fillStyle = 'rgba(248, 236, 255, 0.92)';
    ctx.font = '500 44px "Microsoft YaHei", system-ui, sans-serif';
    ctx.fillText(subtitle, 800, 365);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, fog: false });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(13.8, 4.48), mat);
  plane.userData.texture = tex;
  return plane;
}

function createHeroHorizonPlanet(THREE) {
  const group = new THREE.Group();
  // Sweeping bottom-left curved purple asteroid/planet body
  const baseGeo = new THREE.SphereGeometry(7.8, 30, 18);
  const pos = baseGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const crater = Math.sin(x * 1.15) * Math.cos(y * 1.35 + z * 0.8) * 0.35;
    pos.setXYZ(i, x * 1.28 + crater, y * 0.88 + crater * 0.7, z * 0.75);
  }
  baseGeo.computeVertexNormals();
  const planet = new THREE.Mesh(baseGeo, createCelMaterial(THREE, 0x7b33ba, { emissive: 0x2a0e4b, emissiveIntensity: 0.25 }));
  addInkEdges(THREE, planet, { threshold: 20, opacity: 0.85 });
  addHullOutline(THREE, planet, 1.018);
  group.add(planet);

  // Dark foreground crater rim overlay
  const innerRim = new THREE.Mesh(
    new THREE.SphereGeometry(6.7, 22, 14),
    createCelMaterial(THREE, 0x3b1263)
  );
  innerRim.position.set(-0.5, -0.75, 1.15);
  innerRim.scale.set(1.24, 0.82, 0.72);
  addInkEdges(THREE, innerRim, { threshold: 22, opacity: 0.9 });
  group.add(innerRim);

  group.position.set(-6.9, -7.8, -3.5);
  return group;
}

export function buildHeroSpace(THREE) {
  const root = new THREE.Group();
  const floaters = [];

  // Rich Cyera deep-purple radial space sky backdrop
  const bg = createSkyBackdrop(THREE, '#3c1469', '#67279c', '#240b3f');
  bg.position.set(0, 0, -24);
  root.add(bg);

  // Bottom-left giant cel-shaded asteroid planet + bottom-right purple ridge rocks
  const planet = createHeroHorizonPlanet(THREE);
  root.add(planet);

  const rightMassif = createCelRock(THREE, { radius: 3.1, color: 0x5c2391, scaleX: 1.5, scaleY: 0.95, seed: 4.1 });
  rightMassif.position.set(7.4, -5.6, -2.2);
  root.add(rightMassif);

  // 3D-occluded Hero Title plane (foreground crystals float IN FRONT of z = 0.2!)
  const titlePlane = createTitleBillboard(THREE, '梦幻探索', '沿星空树的分枝，探索学习笔记、阅读清单与问题思考。');
  titlePlane.position.set(0, 0.48, 0.15);
  root.add(titlePlane);

  // Floating obsidian asteroids & vibrant cel-shaded lime/pink/lavender crystals
  const specs = [
    // Prominent bottom-left neon-lime dodecahedron (Cyera icon!)
    { type: 'crystal', shape: 'dodecahedron', size: 1.05, color: 0xb0fb86, pos: [-6.1, -3.3, 2.2], rot: [0.3, 0.6, 0.2], spin: [0.22, 0.36, 0.12], fg: true },
    // Foreground lavender prism passing in front of the left side of the title!
    { type: 'crystal', shape: 'prism', width: 0.42, height: 0.98, depth: 0.34, color: 0xd9a8ff, pos: [-3.25, -1.05, 1.9], rot: [0.4, 0.5, 0.45], spin: [0.28, 0.44, 0.2], fg: true },
    // Foreground pink vertical shard upper-center
    { type: 'crystal', shape: 'prism', width: 0.24, height: 0.92, depth: 0.24, color: 0xf48ef9, pos: [-0.45, 1.75, 1.85], rot: [0.2, 0.7, 0.28], spin: [0.2, 0.52, 0.14], fg: true },
    // Upper-right neon-lime floating crystal bar
    { type: 'crystal', shape: 'prism', width: 0.25, height: 0.82, depth: 0.25, color: 0x9df97f, pos: [4.2, 2.55, 1.4], rot: [0.35, 0.5, -0.25], spin: [0.32, 0.48, 0.15], fg: true },
    // Right mid lavender bar
    { type: 'crystal', shape: 'prism', width: 0.26, height: 1.05, depth: 0.24, color: 0xe2bcff, pos: [6.4, -0.95, 1.75], rot: [0.25, 0.4, -0.3], spin: [0.24, 0.42, 0.18], fg: true },
    // Mid-depth obsidian rocks matching Cyera's dramatic dark silhouettes
    { type: 'rock', radius: 1.15, color: 0x24103a, pos: [2.15, 3.85, -1.2], spin: [0.06, 0.12, 0.04], seed: 2.1 },
    { type: 'rock', radius: 1.18, color: 0x200e35, pos: [-2.75, -3.1, 1.25], spin: [0.07, -0.1, 0.05], seed: 5.4, fg: true },
    { type: 'rock', radius: 0.95, color: 0x27123f, pos: [4.7, -2.0, -0.8], spin: [-0.08, 0.11, 0.04], seed: 3.3 },
    { type: 'rock', radius: 1.25, color: 0x6b2ca8, pos: [-6.6, 1.0, -1.8], spin: [0.05, 0.08, -0.05], seed: 7.2 },
    { type: 'rock', radius: 0.55, color: 0x6f31aa, pos: [-1.1, 2.25, -2.1], spin: [0.1, 0.14, 0.06], seed: 8.8 },
    { type: 'rock', radius: 1.35, color: 0x1e0d31, pos: [6.9, 4.1, -1.4], spin: [0.04, -0.09, 0.03], seed: 6.2 },
    { type: 'rock', radius: 0.42, color: 0x5c278f, pos: [2.5, -2.75, -1.1], spin: [0.12, 0.15, 0.08], seed: 9.1 },
  ];

  for (const s of specs) {
    const mesh = s.type === 'crystal'
      ? createCelCrystal(THREE, s)
      : createCelRock(THREE, s);
    mesh.position.set(...s.pos);
    if (s.rot) mesh.rotation.set(...s.rot);
    mesh.userData = {
      basePos: mesh.position.clone(),
      spin: s.spin,
      phase: Math.random() * Math.PI * 2,
      fg: Boolean(s.fg),
    };
    root.add(mesh);
    floaters.push(mesh);
  }

  return { root, floaters, titlePlane, planet, rightMassif };
}

function createTerrainMesh(THREE, width, depth, segX, segZ, heightFn, color) {
  const geo = new THREE.PlaneGeometry(width, depth, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, heightFn(x, z));
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, createCelMaterial(THREE, color));
  addInkEdges(THREE, mesh, { threshold: 22, opacity: 0.72 });
  return mesh;
}

function createCelCloud(THREE, width, height, color = 0xf7b9ec) {
  const shape = new THREE.Shape();
  shape.moveTo(-width * 0.5, 0);
  shape.quadraticCurveTo(-width * 0.34, height * 0.85, -width * 0.1, height * 0.55);
  shape.quadraticCurveTo(width * 0.08, height * 1.15, width * 0.28, height * 0.6);
  shape.quadraticCurveTo(width * 0.44, height * 0.72, width * 0.5, 0);
  shape.closePath();
  const mesh = new THREE.Mesh(
    new THREE.ShapeGeometry(shape),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.92, fog: false })
  );
  return mesh;
}

function createShadowOval(THREE, radius = 0.85) {
  const oval = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 24),
    new THREE.MeshBasicMaterial({ color: 0x160923, transparent: true, opacity: 0.45, depthWrite: false })
  );
  oval.rotation.x = -Math.PI / 2;
  return oval;
}

function createWorldNodes(THREE, worldId, entries) {
  const nodes = [];
  const challenge = WORLD_THEMES[worldId].challenge;

  const palettes = {
    notes: [
      { x: -3.5, y: -1.42, z: 0.6, shape: 'shard', color: 0xf786fb, size: 1.55 },
      { x: 1.25, y: -1.32, z: 1.15, shape: 'dodecahedron', color: 0xb4fa82, size: 0.82 },
    ],
    reading: [
      { x: -4.2, y: -1.42, z: 0.9, shape: 'prism', color: 0xffd174, width: 0.72, height: 1.65, depth: 0.72 },
      { x: -0.4, y: -1.45, z: 1.4, shape: 'shard', color: 0xfb89cc, size: 1.55 },
      { x: 3.2, y: -1.35, z: 0.7, shape: 'dodecahedron', color: 0xaef982, size: 0.82 },
    ],
    thinking: [
      { x: -4.6, y: -1.42, z: 1.0, shape: 'dodecahedron', color: 0xb4fa84, size: 0.82 },
      { x: -1.65, y: -1.25, z: 0.55, shape: 'obelisk', color: 0xf9a4fa, size: 1.95 },
      { x: 1.35, y: -1.4, z: 1.3, shape: 'prism', color: 0xbc8cff, width: 0.68, height: 1.58, depth: 0.68 },
      { x: 4.1, y: -1.38, z: 0.85, shape: 'shard', color: 0x72f4cf, size: 1.52 },
    ],
  };

  const nodeSpecs = palettes[worldId] || palettes.notes;
  entries.forEach((entry, index) => {
    const spec = nodeSpecs[index] || { x: (index - 1) * 4.5, y: -1.1, z: 1.0, shape: 'dodecahedron', color: 0xaef982, size: 0.8 };
    const holder = new THREE.Group();
    const crystal = createCelCrystal(THREE, spec);
    holder.add(crystal);

    const shadow = createShadowOval(THREE, 0.82);
    shadow.position.y = -1.22;
    holder.add(shadow);

    holder.position.set(spec.x, spec.y, spec.z);
    nodes.push({
      id: entry.slug,
      kind: 'entry',
      title: entry.shortTitle || entry.title,
      holder,
      crystal,
      shadow,
      baseY: spec.y,
      groundY: spec.y - 1.22,
      phase: index * 1.4 + 0.5,
    });
  });

  // Add 1 iconic Cyera neon-lime mini-game cube node per world
  const challengeX = worldId === 'notes' ? 5.1 : worldId === 'reading' ? 5.65 : 6.15;
  const challengeHolder = new THREE.Group();
  const cube = createCelCrystal(THREE, { shape: 'cube', size: 1.12, color: 0x9cf97e, emissive: 0x45d65c, emissiveIntensity: 0.25 });
  cube.rotation.set(0.45, 0.65, 0.25);
  challengeHolder.add(cube);

  const shadow = createShadowOval(THREE, 0.92);
  shadow.position.y = -1.24;
  challengeHolder.add(shadow);

  challengeHolder.position.set(challengeX, -1.32, 1.35);
  nodes.push({
    id: `challenge-${worldId}`,
    kind: 'challenge',
    challengeKind: challenge.kind,
    title: challenge.label,
    holder: challengeHolder,
    crystal: cube,
    shadow,
    baseY: -1.32,
    groundY: -2.44,
    phase: 2.7,
  });

  return nodes;
}

export function buildWorldTerrain(THREE, worldId, entries) {
  const theme = WORLD_THEMES[worldId] || WORLD_THEMES.notes;
  const root = new THREE.Group();
  const clouds = [];
  const motes = [];

  root.add(createSkyBackdrop(THREE, theme.skyTop, theme.skyMid, theme.skyBottom));

  // Giant background 3D world wordmark sitting dramatically behind the hovering Guardian Pod!
  const wordmark = createTitleBillboard(THREE, theme.title, '');
  wordmark.position.set(0, 1.35, -7.8);
  wordmark.scale.setScalar(1.32);
  root.add(wordmark);

  if (worldId === 'notes') {
    // Discover palette: teal cel-shaded cliffs, lavender-lilac lake, stylized pink clouds
    const lake = new THREE.Mesh(
      new THREE.PlaneGeometry(70, 22),
      createCelMaterial(THREE, 0xd496f6, { emissive: 0x7b4cc2, emissiveIntensity: 0.22 })
    );
    lake.rotation.x = -Math.PI / 2;
    lake.position.set(0, -2.55, -5.5);
    root.add(lake);

    const mountains = createTerrainMesh(THREE, 68, 18, 28, 10, (x, z) => {
      const back = Math.max(0, (-z - 1) * 0.36);
      const ridge = Math.abs(Math.sin(x * 0.14 + 0.5)) * 3.4 + Math.cos(x * 0.34 - z * 0.18) * 0.9;
      const valley = 1 - Math.exp(-((x + 0.8) * (x + 0.8)) / 48) * 0.58;
      return -2.72 + back * ridge * valley;
    }, 0x227c72);
    mountains.position.set(0, 0, -12);
    root.add(mountains);

    const foregroundBank = createTerrainMesh(THREE, 64, 18, 24, 8, (x, z) => {
      const edge = Math.sin(x * 0.22) * 0.55 + Math.cos(x * 0.48) * 0.24;
      const lakeCut = x < -2.4 && z < -1.2 ? -1.4 : 0.35;
      return -2.46 + Math.max(0, lakeCut + edge * 0.35);
    }, 0x1b6860);
    foregroundBank.position.set(0, 0, 4.8);
    root.add(foregroundBank);

    for (const [cx, cy, cz, cw, ch] of [[-14.5, 4.8, -20, 7.6, 1.2], [-8.5, 5.5, -18, 8.8, 1.4], [4.5, 6.4, -22, 11.5, 1.55], [14.5, 4.9, -19, 8.0, 1.25]]) {
      const cloud = createCelCloud(THREE, cw, ch, 0xf8b9ee);
      cloud.position.set(cx, cy, cz);
      cloud.userData = { baseX: cx, speed: 0.12 + Math.abs(cx) * 0.008 };
      root.add(cloud);
      clouds.push(cloud);
    }
    decorateNotesWorld(THREE, root, motes);
  } else if (worldId === 'reading') {
    // Govern palette: vivid cerulean sky + terracotta stepped desert mesas & boulders
    const desertFloor = createTerrainMesh(THREE, 68, 28, 26, 12, (x, z) => {
      return -2.42 + Math.sin(x * 0.16) * 0.36 + Math.cos(z * 0.22 + x * 0.08) * 0.28;
    }, 0xc86649);
    desertFloor.position.set(0, 0, -2.5);
    root.add(desertFloor);

    const mesas = createTerrainMesh(THREE, 68, 16, 30, 8, (x, z) => {
      const raw = Math.sin(x * 0.18 - 0.5) * 2.4 + Math.cos(x * 0.42) * 1.2 + 2.2;
      const stepped = Math.round(raw * 1.4) / 1.4;
      const depthFade = Math.max(0, (-z + 2) * 0.14);
      return -2.45 + Math.max(0, stepped * depthFade);
    }, 0x913d30);
    mesas.position.set(0, 0, -13);
    root.add(mesas);

    for (const [rx, ry, rz, rad] of [[-8.5, -2.1, -3.2, 1.15], [2.4, -2.25, -4.5, 1.35], [12.5, -2.0, -2.6, 1.05], [-3.2, -2.35, 2.8, 0.72]]) {
      const rock = createCelRock(THREE, { radius: rad, color: 0x8d3d2f, scaleX: 1.35, scaleY: 0.72, seed: rx * 0.7 });
      rock.position.set(rx, ry, rz);
      root.add(rock);
    }

    for (const [cx, cy, cz, cw, ch] of [[-13.5, 5.3, -20, 8.2, 1.05], [-8.5, 6.3, -22, 9.5, 1.2], [5.8, 5.8, -24, 12.2, 1.3], [14.5, 4.9, -20, 7.8, 1.05]]) {
      const cloud = createCelCloud(THREE, cw, ch, 0xe8f3ff);
      cloud.position.set(cx, cy, cz);
      cloud.userData = { baseX: cx, speed: 0.1 };
      root.add(cloud);
      clouds.push(cloud);
    }
    decorateReadingWorld(THREE, root, motes);
  } else {
    // Protect palette: deep cosmic night-purple ridge, mirror violet sea, floating obsidian rocks & glowing orbs
    const purpleSea = new THREE.Mesh(
      new THREE.PlaneGeometry(76, 32),
      createCelMaterial(THREE, 0x6f43aa, { emissive: 0x3b186e, emissiveIntensity: 0.35 })
    );
    purpleSea.rotation.x = -Math.PI / 2;
    purpleSea.position.set(0, -2.42, -3);
    root.add(purpleSea);

    const ridge = createTerrainMesh(THREE, 72, 18, 32, 8, (x, z) => {
      const peak = Math.pow(Math.abs(Math.sin(x * 0.17 + 1.2)), 1.35) * 4.4 + Math.cos(x * 0.45) * 0.9;
      return -2.55 + Math.max(0, (-z + 2.5) * 0.13) * peak;
    }, 0x331257);
    ridge.position.set(0, 0, -13.5);
    root.add(ridge);

    const neonRidge = createTerrainMesh(THREE, 36, 6, 16, 4, (x) => {
      return -2.35 + Math.max(0, Math.sin(x * 0.22 + 0.4) * 1.9 + 0.8);
    }, 0x993ef2);
    neonRidge.position.set(-10, 0, -9.8);
    root.add(neonRidge);

    // Flat shoreline rocks & floating dark asteroids
    for (const [rx, ry, rz, rad, floating] of [
      [-10.2, -2.2, 0.5, 1.5, false], [-5.2, 2.9, -4.8, 0.55, true],
      [4.8, -2.3, -2.8, 1.4, false], [9.5, 2.5, -5.2, 0.62, true],
      [13.8, -2.15, 0.2, 1.65, false], [-1.8, -2.35, -3.5, 1.1, false],
    ]) {
      const rock = createCelRock(THREE, { radius: rad, color: 0x260f42, scaleX: floating ? 1.15 : 1.75, scaleY: floating ? 0.9 : 0.32, seed: rx + rz });
      rock.position.set(rx, ry, rz);
      rock.userData = { baseY: ry, floating, phase: rx * 0.6 };
      root.add(rock);
      if (floating) motes.push(rock);
    }

    // Soft glowing pink-violet spirit orbs drifting in the night sky
    const orbGeo = new THREE.SphereGeometry(0.24, 14, 12);
    for (let i = 0; i < 10; i++) {
      const orb = new THREE.Mesh(
        orbGeo,
        new THREE.MeshBasicMaterial({ color: 0xe68aff, transparent: true, opacity: 0.72, fog: false })
      );
      orb.position.set(-13 + i * 3.1, 0.8 + (i % 4) * 1.45, -8 - (i % 3) * 3.2);
      orb.userData = { baseY: orb.position.y, floating: true, phase: i * 1.1 };
      root.add(orb);
      motes.push(orb);
    }
    decorateThinkingWorld(THREE, root, motes);
  }

  const nodes = createWorldNodes(THREE, worldId, entries);
  for (const node of nodes) root.add(node.holder);

  return { root, wordmark, clouds, motes, nodes, theme };
}
