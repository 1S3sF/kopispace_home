// Moebius / French-comic cel-shaded 3D primitives for Star Tree (stars.html).
// Uses crisp ink edge outlines and stepped toon shading with zero external textures.

const INK_COLOR = 0x160923;
const GRADIENT_CACHE = new WeakMap();

function getToonGradient(THREE) {
  if (GRADIENT_CACHE.has(THREE)) return GRADIENT_CACHE.get(THREE);
  const data = new Uint8Array([92, 92, 92, 255, 178, 178, 178, 255, 255, 255, 255, 255]);
  const map = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  map.minFilter = THREE.NearestFilter;
  map.magFilter = THREE.NearestFilter;
  map.generateMipmaps = false;
  map.needsUpdate = true;
  GRADIENT_CACHE.set(THREE, map);
  return map;
}

export function createCelMaterial(THREE, color, options = {}) {
  const material = new THREE.MeshToonMaterial({
    color,
    gradientMap: getToonGradient(THREE),
    emissive: options.emissive ?? 0x000000,
    emissiveIntensity: options.emissiveIntensity ?? 0,
    side: options.side ?? THREE.FrontSide,
    transparent: Boolean(options.transparent),
    opacity: options.opacity ?? 1,
    fog: options.fog ?? true,
  });
  return material;
}

export function addInkEdges(THREE, mesh, options = {}) {
  const threshold = options.threshold ?? 24;
  const color = options.color ?? INK_COLOR;
  const opacity = options.opacity ?? 0.92;
  const edges = new THREE.EdgesGeometry(mesh.geometry, threshold);
  const line = new THREE.LineSegments(
    edges,
    new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity })
  );
  line.renderOrder = 2;
  mesh.add(line);
  return line;
}

export function addHullOutline(THREE, mesh, thickness = 1.035, color = INK_COLOR) {
  const outline = new THREE.Mesh(
    mesh.geometry,
    new THREE.MeshBasicMaterial({ color, side: THREE.BackSide, depthWrite: true })
  );
  outline.scale.setScalar(thickness);
  outline.renderOrder = 1;
  mesh.add(outline);
  return outline;
}

export function createCelRock(THREE, options = {}) {
  const radius = options.radius ?? 1;
  const detail = options.detail ?? 1;
  const seed = options.seed ?? 1.7;
  const geo = new THREE.IcosahedronGeometry(radius, detail);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n = Math.sin(x * 3.1 + seed) * Math.cos(y * 2.7 - seed * 1.3) * Math.sin(z * 2.9 + seed * 0.7);
    const stretch = 0.84 + n * 0.24;
    pos.setXYZ(i, x * stretch * (options.scaleX ?? 1.15), y * stretch * (options.scaleY ?? 0.86), z * stretch);
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, createCelMaterial(THREE, options.color ?? 0x26123a));
  addInkEdges(THREE, mesh, { threshold: 22, opacity: 0.95 });
  if (options.hull !== false) addHullOutline(THREE, mesh, 1.032);
  return mesh;
}

export function createCelCrystal(THREE, options = {}) {
  const shape = options.shape ?? 'prism';
  const color = options.color ?? 0xa6fa82;
  let geo;
  if (shape === 'dodecahedron') {
    geo = new THREE.DodecahedronGeometry(options.size ?? 0.75, 0);
  } else if (shape === 'cube') {
    const s = options.size ?? 0.95;
    geo = new THREE.BoxGeometry(s, s, s);
  } else if (shape === 'shard') {
    geo = new THREE.CylinderGeometry(0.18, 0.42, options.size ?? 1.8, 6, 1);
  } else if (shape === 'obelisk') {
    const h = options.size ?? 2.6;
    // LatheGeometry winds outward when profile points are ordered bottom -> top.
    const pts = [
      new THREE.Vector2(0.56, -h * 0.5),
      new THREE.Vector2(0.46, h * 0.34),
      new THREE.Vector2(0.01, h * 0.54),
    ];
    geo = new THREE.LatheGeometry(pts, 6);
  } else {
    geo = new THREE.BoxGeometry(options.width ?? 0.28, options.height ?? 1.05, options.depth ?? 0.28);
  }
  const mesh = new THREE.Mesh(
    geo,
    createCelMaterial(THREE, color, {
      emissive: options.emissive ?? color,
      emissiveIntensity: options.emissiveIntensity ?? 0.18,
    })
  );
  addInkEdges(THREE, mesh, { threshold: 16, opacity: 0.96 });
  addHullOutline(THREE, mesh, 1.04);
  return mesh;
}

function createWindowPatch(THREE, radius, thetaStart, thetaLength, phiStart, phiLength) {
  const geo = new THREE.SphereGeometry(radius, 18, 12, thetaStart, thetaLength, phiStart, phiLength);
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({ color: 0x571d91, side: THREE.FrontSide })
  );
  addInkEdges(THREE, mesh, { threshold: 34, opacity: 0.95 });
  return mesh;
}

function createSeamRing(THREE, radius, y, tilt = 0) {
  const r = Math.sqrt(Math.max(0.02, radius * radius - y * y));
  const pts = [];
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
  }
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const line = new THREE.LineLoop(geo, new THREE.LineBasicMaterial({ color: INK_COLOR, transparent: true, opacity: 0.72 }));
  line.rotation.z = tilt;
  return line;
}

export function createGuardianPod(THREE) {
  const pod = new THREE.Group();
  const radius = 1.68;

  // Main cel-shaded lavender-violet hull
  const body = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 36, 26),
    createCelMaterial(THREE, 0xc88af7, { emissive: 0x3b1764, emissiveIntensity: 0.16 })
  );
  addHullOutline(THREE, body, 1.028);
  pod.add(body);

  // Three curved panoramic cockpit windows (center + flanking sides)
  const windowAngles = [0, 1.18, -1.18];
  for (const yaw of windowAngles) {
    const frame = createWindowPatch(THREE, radius * 1.008, yaw - 0.44 + Math.PI * 0.5, 0.88, 1.14, 0.74);
    const glass = new THREE.Mesh(
      new THREE.SphereGeometry(radius * 1.012, 16, 10, yaw - 0.39 + Math.PI * 0.5, 0.78, 1.19, 0.64),
      createCelMaterial(THREE, 0x6224a4, { emissive: 0x411776, emissiveIntensity: 0.45 })
    );
    const sheen = new THREE.Mesh(
      new THREE.SphereGeometry(radius * 1.015, 10, 6, yaw - 0.34 + Math.PI * 0.5, 0.24, 1.24, 0.48),
      new THREE.MeshBasicMaterial({ color: 0xdfa8ff, transparent: true, opacity: 0.28 })
    );
    pod.add(frame, glass, sheen);
  }

  // Moebius panel seam lines across the hull
  pod.add(
    createSeamRing(THREE, radius * 1.004, 1.02),
    createSeamRing(THREE, radius * 1.004, 0.72),
    createSeamRing(THREE, radius * 1.004, -0.78),
    createSeamRing(THREE, radius * 1.004, -1.06)
  );

  // Bottom thruster collar + luminous emitter ring
  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.68, 0.48, 0.24, 24),
    createCelMaterial(THREE, 0x4d2394, { emissive: 0x36146f, emissiveIntensity: 0.35 })
  );
  collar.position.y = -radius + 0.04;
  addInkEdges(THREE, collar, { threshold: 25 });
  pod.add(collar);

  const emitter = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 24),
    new THREE.MeshBasicMaterial({ color: 0xe6c8ff, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
  );
  emitter.rotation.x = Math.PI / 2;
  emitter.position.y = -radius - 0.09;
  pod.add(emitter);

  // Top subtle antenna fin (seen during intro spin)
  const antenna = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.48, 0.12),
    createCelMaterial(THREE, 0xe8a8ff, { emissive: 0x803ad4, emissiveIntensity: 0.2 })
  );
  antenna.position.set(-0.22, radius + 0.16, 0.1);
  antenna.rotation.z = 0.22;
  addInkEdges(THREE, antenna, { threshold: 20 });
  pod.add(antenna);

  // Soft vertical atmospheric shaft above pod (visible inside world exploration)
  const shaftMat = new THREE.ShaderMaterial({
    uniforms: { uOpacity: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uOpacity; varying vec2 vUv;
      void main(){
        float horiz = 1.0 - smoothstep(0.30, 0.5, abs(vUv.x - 0.5));
        float vert = smoothstep(0.0, 0.22, vUv.y) * (1.0 - smoothstep(0.52, 1.0, vUv.y));
        gl_FragColor = vec4(0.96, 0.90, 1.0, horiz * vert * 0.28 * uOpacity);
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const shaft = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 9.5), shaftMat);
  shaft.position.set(0, 4.6, -0.3);
  pod.add(shaft);
  pod.userData.shaftMat = shaftMat;

  return pod;
}

export function createTractorBeam(THREE) {
  const group = new THREE.Group();
  const coneMat = new THREE.ShaderMaterial({
    uniforms: { uStrength: { value: 0 }, uColor: { value: new THREE.Color(0xf6ecff) } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uStrength; uniform vec3 uColor; varying vec2 vUv;
      void main(){
        float fadeTop = smoothstep(1.0, 0.65, vUv.y);
        float fadeBot = smoothstep(0.0, 0.22, vUv.y);
        float alpha = (0.14 + 0.28 * (1.0 - vUv.y)) * fadeTop * fadeBot * uStrength;
        gl_FragColor = vec4(uColor, alpha);
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 2.35, 1, 28, 1, true), coneMat);
  cone.position.y = -0.5;
  group.add(cone);

  const poolMat = new THREE.MeshBasicMaterial({
    color: 0xf4e8ff,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const pool = new THREE.Mesh(new THREE.CircleGeometry(2.35, 36), poolMat);
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = -1;
  group.add(pool);

  // Dashed targeting ring orbiting locked crystal
  const ringPts = [];
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    ringPts.push(new THREE.Vector3(Math.cos(a) * 1.45, Math.sin(a) * 1.45, 0));
  }
  const ringGeo = new THREE.BufferGeometry().setFromPoints(ringPts);
  const ringMat = new THREE.LineDashedMaterial({
    color: 0xffffff,
    dashSize: 0.22,
    gapSize: 0.16,
    transparent: true,
    opacity: 0,
  });
  const targetRing = new THREE.LineLoop(ringGeo, ringMat);
  targetRing.computeLineDistances();
  group.add(targetRing);

  group.userData = { cone, coneMat, pool, poolMat, targetRing, ringMat };
  group.visible = false;
  return group;
}
