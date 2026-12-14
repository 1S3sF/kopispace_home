// Moebius cel-shaded 3D scenic prop builders for the 3 Star Tree worlds.
// Enriches foreground shoreline, left/right horizon framing, water details, and sky
// while keeping interactive crystal nodes and camera/drag feel completely untouched.
import { createCelMaterial, addInkEdges, addHullOutline, createCelRock, createCelCrystal } from './knowledge-cel.js';

function createCrystalCluster(THREE, { colors, scale = 1, spires = 4, seed = 1 }) {
  const group = new THREE.Group();
  const base = createCelRock(THREE, { radius: 0.52 * scale, color: 0x241336, scaleX: 1.4, scaleY: 0.48, seed, hull: false });
  base.position.y = 0.08 * scale;
  group.add(base);

  for (let i = 0; i < spires; i++) {
    const a = (i / spires) * Math.PI * 2 + seed;
    const h = (0.72 + ((i * 37) % 10) * 0.08) * scale;
    const r = (0.14 + (i % 2) * 0.05) * scale;
    const geo = new THREE.CylinderGeometry(r * 0.35, r, h, 6, 1);
    const color = colors[i % colors.length];
    const spire = new THREE.Mesh(geo, createCelMaterial(THREE, color, { emissive: color, emissiveIntensity: 0.24 }));
    addInkEdges(THREE, spire, { threshold: 18, opacity: 0.92 });
    spire.position.set(Math.cos(a) * 0.24 * scale, h * 0.45, Math.sin(a) * 0.2 * scale);
    spire.rotation.set(Math.sin(a) * 0.24, a, -Math.cos(a) * 0.26);
    group.add(spire);
  }
  return group;
}

function createMonolith(THREE, { height = 3.2, width = 0.85, color = 0x2e5b68, bandColor = 0xe9a4ff }) {
  const group = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, width * 0.72),
    createCelMaterial(THREE, color)
  );
  body.position.y = height * 0.5;
  addInkEdges(THREE, body, { threshold: 20, opacity: 0.9 });
  addHullOutline(THREE, body, 1.035);
  group.add(body);

  // Glowing carved Moebius rune band
  const band = new THREE.Mesh(
    new THREE.BoxGeometry(width * 1.04, 0.16, width * 0.76),
    new THREE.MeshBasicMaterial({ color: bandColor })
  );
  band.position.y = height * 0.72;
  group.add(band);

  // Subtle top cap slab
  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(width * 0.36, width * 0.56, 0.34, 4),
    createCelMaterial(THREE, color)
  );
  cap.rotation.y = Math.PI * 0.25;
  cap.position.y = height + 0.16;
  addInkEdges(THREE, cap, { threshold: 20, opacity: 0.9 });
  group.add(cap);
  return group;
}

function createStoneArch(THREE, { radius = 2.6, tube = 0.55, color = 0x236f67 }) {
  const geo = new THREE.TorusGeometry(radius, tube, 6, 12, Math.PI);
  const mesh = new THREE.Mesh(geo, createCelMaterial(THREE, color));
  addInkEdges(THREE, mesh, { threshold: 20, opacity: 0.88 });
  addHullOutline(THREE, mesh, 1.03);
  return mesh;
}

function createBotanicalTuft(THREE, { color = 0x2ca08b, tipColor = 0x9ef987, scale = 1, blades = 5 }) {
  const group = new THREE.Group();
  for (let i = 0; i < blades; i++) {
    const t = blades === 1 ? 0 : (i / (blades - 1)) * 2 - 1;
    const h = (0.68 + (1 - Math.abs(t)) * 0.45) * scale;
    const blade = new THREE.Mesh(
      new THREE.ConeGeometry(0.11 * scale, h, 4),
      createCelMaterial(THREE, i === Math.floor(blades / 2) ? tipColor : color)
    );
    blade.position.set(t * 0.24 * scale, h * 0.46, (i % 2 - 0.5) * 0.14 * scale);
    blade.rotation.set((i % 2 - 0.5) * 0.18, t * 0.5, -t * 0.46);
    addInkEdges(THREE, blade, { threshold: 22, opacity: 0.85 });
    group.add(blade);
  }
  return group;
}

function createCairnStack(THREE, { color = 0xa84b38, accent = 0xffca7a, scale = 1 }) {
  const group = new THREE.Group();
  const radii = [0.46, 0.34, 0.22];
  let y = 0.12 * scale;
  radii.forEach((r, idx) => {
    const stone = createCelRock(THREE, {
      radius: r * scale,
      color: idx === 2 ? accent : color,
      scaleX: 1.35,
      scaleY: 0.52,
      seed: idx * 2.4 + 1.1,
      hull: false,
    });
    stone.position.y = y;
    group.add(stone);
    y += r * 0.78 * scale;
  });
  return group;
}

function createRippleRings(THREE, { radius = 1.6, color = 0xf4dcff, opacity = 0.42 }) {
  const group = new THREE.Group();
  for (const mul of [1, 1.48]) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius * mul - 0.045, radius * mul, 32),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: opacity / mul, side: THREE.DoubleSide, depthWrite: false })
    );
    ring.rotation.x = -Math.PI / 2;
    group.add(ring);
  }
  return group;
}

function createSkyCelestial(THREE, { radius = 1.5, color = 0xf6d8ff, ringColor = 0xffffff, haloColor = 0xe9a6ff }) {
  const group = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 32),
    new THREE.MeshBasicMaterial({ color, fog: false })
  );
  group.add(body);

  const halo = new THREE.Mesh(
    new THREE.CircleGeometry(radius * 1.42, 32),
    new THREE.MeshBasicMaterial({ color: haloColor, transparent: true, opacity: 0.18, fog: false, depthWrite: false })
  );
  halo.position.z = -0.1;
  group.add(halo);

  const orbit = new THREE.Mesh(
    new THREE.RingGeometry(radius * 1.62, radius * 1.68, 48),
    new THREE.MeshBasicMaterial({ color: ringColor, transparent: true, opacity: 0.42, side: THREE.DoubleSide, fog: false, depthWrite: false })
  );
  orbit.rotation.set(1.12, 0.25, -0.35);
  group.add(orbit);
  return group;
}

function createConstellationLines(THREE, points, color = 0xfaf0ff) {
  const group = new THREE.Group();
  const vecs = points.map(([x, y, z]) => new THREE.Vector3(x, y, z));
  const lineGeo = new THREE.BufferGeometry().setFromPoints(vecs);
  const lineMat = new THREE.LineDashedMaterial({ color, dashSize: 0.28, gapSize: 0.22, transparent: true, opacity: 0.45, fog: false });
  const line = new THREE.Line(lineGeo, lineMat);
  line.computeLineDistances();
  group.add(line);

  const starGeo = new THREE.OctahedronGeometry(0.14, 0);
  const starMat = new THREE.MeshBasicMaterial({ color, fog: false });
  for (const v of vecs) {
    const s = new THREE.Mesh(starGeo, starMat);
    s.position.copy(v);
    group.add(s);
  }
  return group;
}

function addFloatingMotes(THREE, root, motes, specs, color) {
  const geo = new THREE.OctahedronGeometry(0.11, 0);
  for (let i = 0; i < specs.length; i++) {
    const [x, y, z, s = 1] = specs[i];
    const m = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({ color: Array.isArray(color) ? color[i % color.length] : color, transparent: true, opacity: 0.78, fog: false })
    );
    m.scale.setScalar(s);
    m.position.set(x, y, z);
    m.userData = { baseY: y, phase: i * 1.3 + x * 0.4 };
    root.add(m);
    motes.push(m);
  }
}

export function decorateNotesWorld(THREE, root, motes) {
  // Upper-left ringed lilac moon & dual sky constellations
  const moon = createSkyCelestial(THREE, { radius: 1.35, color: 0xfbe8ff, ringColor: 0xffffff, haloColor: 0xdca5ff });
  moon.position.set(-10.2, 5.1, -21);
  root.add(moon);

  root.add(
    createConstellationLines(THREE, [[-11.8, 3.6, -19], [-9.2, 4.7, -19], [-6.8, 3.3, -19], [-5.2, 4.4, -19]]),
    createConstellationLines(THREE, [[6.4, 4.4, -19], [8.5, 3.2, -19], [10.6, 4.6, -19], [12.4, 3.4, -19]])
  );

  // Left horizon framing: wayfinder monolith, cliff boulder, lilac crystal cluster & floating prism
  const leftMonolith = createMonolith(THREE, { height: 3.1, width: 0.82, color: 0x25696c, bandColor: 0xf7a2ff });
  leftMonolith.position.set(-7.6, -2.55, -2.1);
  leftMonolith.rotation.y = 0.34;
  root.add(leftMonolith);

  const leftCliff = createCelRock(THREE, { radius: 1.55, color: 0x1b625c, scaleX: 1.55, scaleY: 0.9, seed: 2.3 });
  leftCliff.position.set(-9.2, -2.1, -0.4);
  root.add(leftCliff);

  const leftCluster = createCrystalCluster(THREE, { colors: [0xf78ef9, 0xdca8ff, 0x9cf988], scale: 1.15, spires: 5, seed: 1.4 });
  leftCluster.position.set(-6.0, -2.35, 1.8);
  root.add(leftCluster);

  // Right horizon framing: sculpted Moebius rock arch + twin crystal cluster
  const rightArch = createStoneArch(THREE, { radius: 2.35, tube: 0.48, color: 0x206f69 });
  rightArch.position.set(9.6, -2.5, -3.5);
  rightArch.rotation.y = -0.44;
  root.add(rightArch);

  const rightSpire = createMonolith(THREE, { height: 2.75, width: 0.74, color: 0x26656c, bandColor: 0x9bf985 });
  rightSpire.position.set(8.6, -2.45, -1.5);
  rightSpire.rotation.y = -0.32;
  root.add(rightSpire);

  const rightCluster = createCrystalCluster(THREE, { colors: [0x9cf988, 0xf296fb, 0xc9a8ff], scale: 1.05, spires: 4, seed: 3.7 });
  rightCluster.position.set(7.3, -2.15, 1.8);
  root.add(rightCluster);

  // Lake water ripples & small crystal islet
  for (const [x, z, r] of [[-5.6, -4.4, 1.3], [3.6, -5.2, 1.65], [9.4, -4.8, 1.4]]) {
    const rip = createRippleRings(THREE, { radius: r, color: 0xf7e6ff, opacity: 0.48 });
    rip.position.set(x, -2.52, z);
    root.add(rip);
  }
  const islet = createCelRock(THREE, { radius: 0.95, color: 0x226863, scaleX: 1.8, scaleY: 0.34, seed: 4.9, hull: false });
  islet.position.set(3.6, -2.46, -5.2);
  root.add(islet);

  // Mid-foreground shoreline strip (visible stepping stones + reeds + pebbles perched cleanly on bank)
  const steppingSpecs = [
    [-8.4, 3.6, 0.66], [-5.1, 3.6, 0.58], [-2.2, 3.8, 0.54], [0.2, 4.15, 0.58],
    [2.5, 3.7, 0.52], [4.4, 4.1, 0.6], [6.9, 3.5, 0.62], [9.4, 3.8, 0.6],
  ];
  for (const [x, z, r] of steppingSpecs) {
    const slab = createCelRock(THREE, { radius: r, color: 0x309184, scaleX: 1.65, scaleY: 0.28, seed: x * 0.9, hull: false });
    slab.position.set(x, -2.02, z);
    root.add(slab);
  }

  for (const [x, z, s] of [
    [-6.6, 3.2, 1.05], [-3.8, 4.3, 0.88], [-1.1, 4.5, 0.82], [1.5, 4.55, 0.86],
    [3.5, 4.2, 0.92], [5.8, 3.8, 1.05], [8.1, 4.2, 1.0], [-9.4, 4.1, 1.05],
  ]) {
    const tuft = createBotanicalTuft(THREE, { color: 0x2da38d, tipColor: 0xb4fa8c, scale: s, blades: 5 });
    tuft.position.set(x, -2.1, z);
    root.add(tuft);
  }

  // Bottom-right & bottom-left foreground parallax ledges with glowing crystal buds
  const brRock = createCelRock(THREE, { radius: 1.25, color: 0x185c55, scaleX: 1.75, scaleY: 0.64, seed: 6.4 });
  brRock.position.set(5.45, -2.26, 5.1);
  root.add(brRock);
  const brCluster = createCrystalCluster(THREE, { colors: [0xf794fa, 0x9cf988], scale: 0.86, spires: 4, seed: 6.8 });
  brCluster.position.set(5.05, -2.04, 4.85);
  root.add(brCluster);

  const blRock = createCelRock(THREE, { radius: 1.2, color: 0x185c55, scaleX: 1.7, scaleY: 0.62, seed: 8.1 });
  blRock.position.set(-5.6, -2.28, 5.1);
  root.add(blRock);
  const blCluster = createCrystalCluster(THREE, { colors: [0xd9a8ff, 0x9cf988], scale: 0.72, spires: 3, seed: 8.4 });
  blCluster.position.set(-4.95, -2.06, 4.8);
  root.add(blCluster);

  // Drifting pastel firefly motes
  addFloatingMotes(THREE, root, motes, [
    [-8.5, 0.4, -3.5, 1.1], [-6.1, 1.4, -1.8, 0.9], [-3.8, 2.2, -4.5, 1.0], [-1.6, 0.6, 2.2, 0.8],
    [0.8, 2.4, -5.2, 1.0], [2.9, 0.9, 2.5, 0.85], [5.8, 1.8, -2.1, 1.1], [8.2, 0.7, -1.2, 1.0],
    [10.4, 2.1, -4.4, 0.95], [-9.8, 2.0, -5.5, 1.0], [4.4, -0.8, 4.1, 0.75], [-4.8, -0.7, 4.0, 0.75],
  ], [0xfcf4ff, 0xa8fa8e, 0xf8b2ff]);
}

export function decorateReadingWorld(THREE, root, motes) {
  // Golden warm sun + orbital halo rings in upper-right sky
  const sun = createSkyCelestial(THREE, { radius: 1.55, color: 0xfff3d4, ringColor: 0xffdf99, haloColor: 0xffc670 });
  sun.position.set(9.4, 5.2, -21);
  root.add(sun);

  // Left horizon framing: monumental terracotta natural arch + golden-capped monolith
  const leftArch = createStoneArch(THREE, { radius: 2.6, tube: 0.56, color: 0xa34736 });
  leftArch.position.set(-8.8, -2.45, -3.6);
  leftArch.rotation.y = 0.46;
  root.add(leftArch);

  const leftPillar = createMonolith(THREE, { height: 2.9, width: 0.78, color: 0x9b4232, bandColor: 0xffd578 });
  leftPillar.position.set(-6.9, -2.42, -1.1);
  leftPillar.rotation.y = 0.28;
  root.add(leftPillar);

  // Right horizon framing: stepped compass obelisk + floating golden halo + red canyon crag
  const rightPillar = createMonolith(THREE, { height: 3.3, width: 0.84, color: 0x8e3a2d, bandColor: 0x9df985 });
  rightPillar.position.set(8.2, -2.45, -2.0);
  rightPillar.rotation.y = -0.35;
  root.add(rightPillar);

  const haloRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.95, 0.045, 6, 24),
    new THREE.MeshBasicMaterial({ color: 0xffe08a })
  );
  haloRing.position.set(8.2, 1.45, -2.0);
  haloRing.rotation.x = 1.2;
  haloRing.userData = { baseY: 1.45, phase: 1.2 };
  root.add(haloRing);
  motes.push(haloRing);

  const rightCrag = createCelRock(THREE, { radius: 1.65, color: 0x984232, scaleX: 1.4, scaleY: 1.1, seed: 5.2 });
  rightCrag.position.set(10.6, -1.9, -4.4);
  root.add(rightCrag);

  // Mid-foreground desert floor: balanced stone cairns, wind-carved slabs & desert crystal cacti
  for (const [x, z, s] of [[-6.4, 3.1, 1.05], [-1.8, 3.8, 0.82], [2.4, 3.9, 0.88], [6.4, 3.2, 1.0], [-9.2, 3.5, 1.1]]) {
    const cairn = createCairnStack(THREE, { color: 0xb1503c, accent: 0xffcd7a, scale: s });
    cairn.position.set(x, -2.42, z);
    root.add(cairn);
  }

  for (const [x, z, r] of [[-4.4, 4.3, 0.58], [0.4, 4.5, 0.54], [4.2, 4.2, 0.62], [8.6, 4.1, 0.68], [-8.0, 4.4, 0.64]]) {
    const slab = createCelRock(THREE, { radius: r, color: 0xb85842, scaleX: 1.75, scaleY: 0.25, seed: x * 0.7, hull: false });
    slab.position.set(x, -2.38, z);
    root.add(slab);
  }

  for (const [x, z, s] of [[-5.6, 3.9, 0.92], [1.4, 4.4, 0.76], [5.8, 4.1, 0.96], [8.2, 3.4, 0.9]]) {
    const flora = createBotanicalTuft(THREE, { color: 0xd97d4d, tipColor: 0xffe08a, scale: s, blades: 5 });
    flora.position.set(x, -2.4, z);
    root.add(flora);
  }

  // Bottom-right & bottom-left foreground parallax boulders + warm amber crystal clusters
  const brBoulder = createCelRock(THREE, { radius: 1.2, color: 0x89392c, scaleX: 1.7, scaleY: 0.62, seed: 3.1 });
  brBoulder.position.set(5.75, -2.54, 5.15);
  root.add(brBoulder);
  const brCrystals = createCrystalCluster(THREE, { colors: [0xffd274, 0xfb90cc], scale: 0.78, spires: 4, seed: 2.5 });
  brCrystals.position.set(5.35, -2.42, 4.95);
  root.add(brCrystals);

  const blBoulder = createCelRock(THREE, { radius: 1.15, color: 0x89392c, scaleX: 1.6, scaleY: 0.6, seed: 7.4 });
  blBoulder.position.set(-5.7, -2.54, 5.1);
  root.add(blBoulder);

  addFloatingMotes(THREE, root, motes, [
    [-8.4, 1.3, -2.6, 0.95], [-5.4, 0.9, 2.2, 0.8], [-2.2, 2.1, -4.8, 0.9], [1.4, 1.2, 2.6, 0.8],
    [4.6, 2.3, -3.5, 1.0], [7.6, 1.0, -1.6, 0.95], [10.2, 2.4, -4.2, 1.05], [-10.0, 2.2, -5.0, 0.9],
  ], [0xfff2cc, 0xffd274, 0xffe4f0]);
}

export function decorateThinkingWorld(THREE, root, motes) {
  // Eclipsed ringed violet planet & deep-space constellations
  const planet = createSkyCelestial(THREE, { radius: 1.5, color: 0x2a0f4d, ringColor: 0xe698ff, haloColor: 0xc268ff });
  planet.position.set(9.8, 5.0, -21);
  root.add(planet);

  root.add(
    createConstellationLines(THREE, [[-11.6, 4.5, -19], [-8.8, 3.4, -19], [-6.6, 4.8, -19]], 0xe8a8ff),
    createConstellationLines(THREE, [[5.4, 3.8, -19], [7.6, 4.7, -19], [11.8, 3.6, -19]], 0x9cf9d8)
  );

  // Left horizon framing: floating fractured obsidian island + amethyst crystal monolith
  const leftIsland = createCelRock(THREE, { radius: 1.45, color: 0x260f44, scaleX: 1.5, scaleY: 0.72, seed: 4.2 });
  leftIsland.position.set(-8.6, 0.25, -3.1);
  leftIsland.userData = { baseY: 0.25, phase: 0.7 };
  root.add(leftIsland);
  motes.push(leftIsland);

  const leftMonolith = createMonolith(THREE, { height: 3.2, width: 0.8, color: 0x35145d, bandColor: 0x76f5d0 });
  leftMonolith.position.set(-7.5, -2.42, -1.4);
  leftMonolith.rotation.y = 0.36;
  root.add(leftMonolith);

  const leftCluster = createCrystalCluster(THREE, { colors: [0xf794fa, 0x72f4cf, 0xb884ff], scale: 1.12, spires: 5, seed: 5.5 });
  leftCluster.position.set(-6.4, -2.38, 1.9);
  root.add(leftCluster);

  // Right horizon framing: twin amethyst spire cluster + hovering geometric prism
  const rightMonolith = createMonolith(THREE, { height: 3.4, width: 0.82, color: 0x34135c, bandColor: 0xf792fb });
  rightMonolith.position.set(9.7, -2.44, -2.3);
  rightMonolith.rotation.y = -0.32;
  root.add(rightMonolith);

  const rightPrism = createCelCrystal(THREE, { shape: 'prism', width: 0.42, height: 1.35, depth: 0.42, color: 0x74f5d2 });
  rightPrism.position.set(8.8, 1.45, -2.2);
  rightPrism.rotation.set(0.2, 0.6, -0.25);
  rightPrism.userData = { baseY: 1.45, phase: 2.1 };
  root.add(rightPrism);
  motes.push(rightPrism);

  // Mirror-sea ripples & foreground dark basalt stepping stones with glowing crystal sprouts
  for (const [x, z, r] of [[-6.8, 2.8, 1.2], [-2.6, 3.6, 1.05], [2.4, 3.5, 1.15], [6.6, 2.9, 1.25]]) {
    const rip = createRippleRings(THREE, { radius: r, color: 0xd99aff, opacity: 0.38 });
    rip.position.set(x, -2.39, z);
    root.add(rip);
    const stone = createCelRock(THREE, { radius: 0.56, color: 0x240e3f, scaleX: 1.6, scaleY: 0.24, seed: x * 0.8, hull: false });
    stone.position.set(x, -2.36, z);
    root.add(stone);
  }

  for (const [x, z, s] of [[-4.6, 4.3, 0.82], [-0.2, 4.5, 0.78], [3.6, 4.2, 0.85], [7.8, 4.1, 0.95]]) {
    const cluster = createCrystalCluster(THREE, { colors: [0xe688ff, 0x7bf583], scale: s * 0.78, spires: 3, seed: x + 3 });
    cluster.position.set(x, -2.4, z);
    root.add(cluster);
  }

  // Bottom-right & bottom-left foreground obsidian parallax crags
  const brCrag = createCelRock(THREE, { radius: 1.22, color: 0x1e0a36, scaleX: 1.72, scaleY: 0.66, seed: 9.2 });
  brCrag.position.set(5.2, -2.52, 5.1);
  root.add(brCrag);
  const brCrystals = createCrystalCluster(THREE, { colors: [0xf996fb, 0x72f4cf], scale: 0.9, spires: 4, seed: 4.1 });
  brCrystals.position.set(4.55, -2.4, 4.75);
  root.add(brCrystals);

  const blCrag = createCelRock(THREE, { radius: 1.18, color: 0x1e0a36, scaleX: 1.65, scaleY: 0.62, seed: 6.3 });
  blCrag.position.set(-5.7, -2.54, 5.1);
  root.add(blCrag);

  addFloatingMotes(THREE, root, motes, [
    [-9.4, 1.8, -4.0, 1.0], [-4.4, -0.5, 4.1, 0.8], [0.2, 2.5, -5.0, 0.95], [4.8, -0.4, 4.2, 0.85],
    [8.8, 2.2, -3.5, 1.0], [-6.2, 2.4, -5.2, 0.9], [11.2, 1.0, -2.8, 1.0],
  ], [0xf49bff, 0x7ef5d8, 0xa8fa8c]);
}
