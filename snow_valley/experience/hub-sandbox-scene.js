// 正中三维世界沙盒：开放式 3D 等距切面「初雪红树谷」地形岛 + 等高线着色 + 开放极光幕 + #D04 空间脉冲点阵底座。
// 纯 Three.js 实时渲染，支持鼠标拖拽 3D 环视、地标射线拾取共振、写实↔紫绘切换与 3D 锚点实时屏幕投影。
import * as T from './worlds/vendor/three.module.js';

const OCT_RADIUS = 17.6;
const BASE_Y = -5.2;
const OCT_OFFSET = Math.PI / 8; // 使正前方呈平直切面，还原概念图等距视角
// 底座点阵与同心环的整体亮度：原来比沙盒本身还抢眼，压到约一半，让沙盒与四周窗口当主角
const MATRIX_INTENSITY = 0.5;
const RING_INTENSITY = 0.55;
// 省电模式隔帧绘制：略小于 33.3ms，避免 60Hz 屏上垂直同步抖动导致降到 20fps
const IDLE_FRAME_MS = 30;
// 操作后保持全帧率的时长，足够镜头回正与日出 / 紫绘过渡走完
const INTERACTION_HOLD_MS = 3000;

function octPoint(angle, scale = 1) {
 const sector = Math.PI / 4;
 const rel = (((angle - OCT_OFFSET) % sector) + sector) % sector;
 const edgeDist = Math.cos(sector * 0.5) / Math.cos(rel - sector * 0.5);
 const r = OCT_RADIUS * edgeDist * scale;
 return [Math.cos(angle) * r, Math.sin(angle) * r];
}

function hash2(x, z) {
 const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
 return s - Math.floor(s);
}

function vnoise(x, z) {
 const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
 const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
 const a = hash2(ix, iz), b = hash2(ix + 1, iz), c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
 return (a + (b - a) * ux) + ((c + (d - c) * ux) - (a + (b - a) * ux)) * uz;
}

function ridged(x, z) {
 let sum = 0, amp = 1, freq = 1;
 for (let i = 0; i < 3; i++) {
  const n = 1 - Math.abs(vnoise(x * freq, z * freq) * 2 - 1);
  sum += n * n * amp;
  amp *= 0.5;
  freq *= 2.05;
 }
 return sum / 1.75;
}

// 沙盒微缩雪谷地形高度：左右双峰挺拔峭立夹出深 U 形雪谷，右坡隆起红树丘，北端开阔光阵台
export function sandboxHeight(x, z) {
 const valleyAxis = Math.sin(z * 0.14) * 1.3;
 const across = Math.abs(x - valleyAxis);
 const flank = T.MathUtils.smoothstep(across, 3.2, 14.8);
 const northOpen = 1 - 0.28 * T.MathUtils.smoothstep(-z, 4, 15);
 const peak = flank * flank * (11.8 + 7.2 * ridged(x * 0.15 + 2.3, z * 0.15 - 1.1)) * northOpen;
 const ridgeBack = T.MathUtils.smoothstep(-z, 8, 16.5) * (1.0 + flank * 2.2);
 const floorDrift = Math.max(0, -z + 6) * 0.06 + (vnoise(x * 0.25, z * 0.25) - 0.5) * 0.55;
 // 右侧红杉小丘
 const knollD2 = (x - 4.9) ** 2 + (z + 0.8) ** 2;
 const knoll = 2.8 * Math.exp(-knollD2 / 22);
 // 左前木屋与北端光阵平整台
 let y = peak + ridgeBack + floorDrift + knoll;
 const cabinD2 = (x + 5.8) ** 2 + (z - 7.2) ** 2;
 y = T.MathUtils.lerp(0.65, y, T.MathUtils.smoothstep(Math.sqrt(cabinD2), 2.2, 5.4));
 const altarD2 = x * x + (z + 10.6) ** 2;
 y = T.MathUtils.lerp(1.45, y, T.MathUtils.smoothstep(Math.sqrt(altarD2), 2.4, 5.8));
 return y;
}

function createSoftGlowTexture() {
 const canvas = document.createElement('canvas');
 canvas.width = canvas.height = 64;
 const ctx = canvas.getContext('2d');
 const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
 g.addColorStop(0, 'rgba(255,255,255,1)');
 g.addColorStop(0.28, 'rgba(255,255,255,.35)');
 g.addColorStop(1, 'rgba(255,255,255,0)');
 ctx.fillStyle = g;
 ctx.fillRect(0, 0, 64, 64);
 return new T.CanvasTexture(canvas);
}

// 1. 极坐标八边形地形网格（外沿严丝合缝贴合 8 条直线，零锯齿）+ 半透明玻璃剖面侧壁 + 青金发光棱线
function buildCutawayTerrain(group, uniforms) {
 const rings = 28, segs = 96; // 8 边 × 12 段
 const positions = [0, sandboxHeight(0, 0), 0];
 const indices = [];
 const perimeter = [];
 for (let r = 1; r <= rings; r++) {
  const frac = r / rings;
  for (let s = 0; s < segs; s++) {
   const angle = OCT_OFFSET + (s / segs) * Math.PI * 2;
   const [x, z] = octPoint(angle, frac);
   const y = sandboxHeight(x, z);
   positions.push(x, y, z);
   if (r === rings) perimeter.push([x, y, z]);
  }
 }
 for (let s = 0; s < segs; s++) indices.push(0, 1 + ((s + 1) % segs), 1 + s);
 for (let r = 1; r < rings; r++) {
  const rowA = 1 + (r - 1) * segs, rowB = 1 + r * segs;
  for (let s = 0; s < segs; s++) {
   const sn = (s + 1) % segs;
   indices.push(rowA + s, rowA + sn, rowB + sn, rowA + s, rowB + sn, rowB + s);
  }
 }
 const geo = new T.BufferGeometry();
 geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
 geo.setIndex(indices);
 geo.computeVertexNormals();

 const mat = new T.ShaderMaterial({
  uniforms,
  vertexShader: `
   varying vec3 vPos; varying vec3 vNorm;
   void main(){
    vPos = position; vNorm = normalize(normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
   }`,
  fragmentShader: `
   uniform float uTime, uViolet, uSun;
   varying vec3 vPos; varying vec3 vNorm;
   void main(){
    vec3 n = normalize(vNorm);
    vec3 nightDir = normalize(vec3(-0.52, 0.72, 0.45));
    vec3 sunDir = normalize(vec3(0.42, 0.34 + uSun * 0.44, -0.78));
    float diff = max(0.0, dot(n, nightDir));
    float sunDiff = max(0.0, dot(n, sunDir));
    float steep = 1.0 - smoothstep(0.42, 0.78, n.y);

    // 月夜冷蓝 ↔ 紫绘紫罗兰 ↔ 破晓日照金山三态平滑混合
    vec3 snowBase = mix(vec3(0.56, 0.68, 0.84), vec3(0.76, 0.50, 0.94), uViolet);
    vec3 snowShade = mix(vec3(0.14, 0.23, 0.38), vec3(0.28, 0.12, 0.44), uViolet);
    vec3 rockDark = mix(vec3(0.05, 0.10, 0.19), vec3(0.16, 0.07, 0.28), uViolet);
    snowBase = mix(snowBase, vec3(1.0, 0.84, 0.72), uSun * 0.86);
    snowShade = mix(snowShade, vec3(0.36, 0.24, 0.34), uSun * 0.78);
    rockDark = mix(rockDark, vec3(0.18, 0.11, 0.15), uSun * 0.72);

    vec3 snowCol = mix(snowShade, snowBase, 0.28 + diff * 0.56 + sunDiff * uSun * 0.48);
    vec3 col = mix(snowCol, rockDark * (0.58 + diff * 0.72), steep * 0.90);
    // 太阳升起时的日照金山高光（暖橘金洒满山脊向阳面）
    float alpenglow = smoothstep(2.4, 11.5, vPos.y) * (0.35 + 0.65 * sunDiff) * uSun;
    col += mix(vec3(1.0, 0.58, 0.28), vec3(1.0, 0.44, 0.76), uViolet * 0.65) * alpenglow * 0.52;

    // 全息等高线：冰青 / 兰紫 / 鎏金随模式实时共振
    float contourPhase = abs(fract(vPos.y * 0.82) - 0.5) * 2.0;
    float contour = smoothstep(0.84, 0.96, contourPhase) * steep * smoothstep(1.2, 3.8, vPos.y);
    float scan = 0.80 + 0.20 * sin(vPos.y * 1.4 - uTime * 1.5);
    vec3 contourCol = mix(vec3(0.36, 0.94, 1.0), vec3(0.92, 0.56, 1.0), uViolet);
    contourCol = mix(contourCol, vec3(1.0, 0.78, 0.42), uSun * 0.75);
    col += contourCol * contour * 0.84 * scan;

    // 木屋窗灯暖光斑
    float cabinGlow = exp(-dot(vPos.xz - vec2(-5.8, 7.2), vPos.xz - vec2(-5.8, 7.2)) * 0.085);
    col += vec3(1.0, 0.64, 0.26) * cabinGlow * (0.34 - uSun * 0.14);

    // 北方光阵能量光晕与同心波纹
    float altarDist = length(vPos.xz - vec2(0.0, -10.6));
    float altarGlow = exp(-altarDist * altarDist * 0.075);
    float altarRing = smoothstep(0.82, 0.95, sin(altarDist * 2.7 - uTime * 2.2) * 0.5 + 0.5) * exp(-altarDist * 0.26);
    vec3 auroraTint = mix(vec3(0.28, 0.94, 0.86), vec3(0.86, 0.48, 1.0), uViolet);
    auroraTint = mix(auroraTint, vec3(1.0, 0.76, 0.48), uSun * 0.65);
    col += auroraTint * (altarGlow * 0.46 + altarRing * 0.36) * (1.0 - uSun * 0.32);

    col += auroraTint * smoothstep(4.5, 13.0, vPos.y) * 0.14;
    gl_FragColor = vec4(col, 1.0);
   }`
 });
 group.add(new T.Mesh(geo, mat));

 // 半透明深蓝玻璃剖面侧壁（#D05 立体架构块厚壁质感）
 const wallPos = [], wallUv = [], wallIdx = [];
 for (let s = 0; s < segs; s++) {
  const [x, y, z] = perimeter[s];
  wallPos.push(x, y, z, x, BASE_Y, z);
  wallUv.push(s / segs, 1, s / segs, 0);
  const a = s * 2, b = ((s + 1) % segs) * 2;
  wallIdx.push(a, a + 1, b + 1, a, b + 1, b);
 }
 const wallGeo = new T.BufferGeometry();
 wallGeo.setAttribute('position', new T.Float32BufferAttribute(wallPos, 3));
 wallGeo.setAttribute('uv', new T.Float32BufferAttribute(wallUv, 2));
 wallGeo.setIndex(wallIdx);
 const wallMat = new T.ShaderMaterial({
  uniforms, transparent: true, side: T.DoubleSide, depthWrite: false,
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: `
   uniform float uViolet, uSun; varying vec2 vUv;
   void main(){
    vec3 topC = mix(vec3(0.22, 0.56, 0.78), vec3(0.56, 0.32, 0.86), uViolet);
    topC = mix(topC, vec3(0.88, 0.56, 0.34), uSun * 0.72);
    vec3 botC = mix(vec3(0.04, 0.09, 0.18), vec3(0.12, 0.06, 0.14), max(uViolet * 0.7, uSun * 0.6));
    vec3 col = mix(botC, topC, pow(vUv.y, 1.4));
    float edge = smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.9, vUv.y);
    float alpha = mix(0.76, 0.46, edge);
    gl_FragColor = vec4(col, alpha);
   }`
 });
 group.add(new T.Mesh(wallGeo, wallMat));

 // 底部深色封底面（挡住背面穿帮）
 const baseShape = new T.Shape();
 for (let i = 0; i < 8; i++) {
  const [bx, bz] = octPoint(OCT_OFFSET + (i * Math.PI) / 4, 1);
  if (i === 0) baseShape.moveTo(bx, -bz);
  else baseShape.lineTo(bx, -bz);
 }
 baseShape.closePath();
 const baseGeo = new T.ShapeGeometry(baseShape);
 baseGeo.rotateX(-Math.PI / 2);
 const baseMesh = new T.Mesh(baseGeo, new T.MeshBasicMaterial({ color: 0x060d1c, transparent: true, opacity: 0.92 }));
 baseMesh.position.y = BASE_Y;
 group.add(baseMesh);

 // 锐利青金剖面发光棱线（上沿、下沿 + 8 条垂直切角棱）
 const linePts = [];
 for (let s = 0; s < segs; s++) {
  const a = perimeter[s], b = perimeter[(s + 1) % segs];
  linePts.push(a[0], a[1] + 0.08, a[2], b[0], b[1] + 0.08, b[2]);
  linePts.push(a[0], BASE_Y + 0.04, a[2], b[0], BASE_Y + 0.04, b[2]);
 }
 for (let i = 0; i < 8; i++) {
  const c = perimeter[i * (segs / 8)];
  linePts.push(c[0], c[1] + 0.06, c[2], c[0], BASE_Y + 0.04, c[2]);
 }
 const wireGeo = new T.BufferGeometry();
 wireGeo.setAttribute('position', new T.Float32BufferAttribute(linePts, 3));
 group.add(new T.LineSegments(wireGeo, new T.LineBasicMaterial({ color: 0x86f4ff, transparent: true, opacity: 0.92 })));
}

// 2. 微缩 3D 暖灯木屋 + 蜿蜒灯笼小路 + 山丘暗红杉树
function buildLandmarks(group, glowTex) {
 const hitMeshes = [];
 const registerHit = (key, pos, radius) => {
  const m = new T.Mesh(new T.SphereGeometry(radius, 12, 8), new T.MeshBasicMaterial({ visible: false }));
  m.position.set(...pos);
  m.userData.landmark = key;
  group.add(m);
  hitMeshes.push(m);
 };

 // 木屋群（左下谷底）
 const woodMat = new T.MeshLambertMaterial({ color: 0x3b2318 });
 const roofMat = new T.MeshLambertMaterial({ color: 0xaec2da });
 const winMat = new T.MeshBasicMaterial({ color: 0xffd076 });
 const cabinSpecs = [[-5.8, 7.2, 1.05, 0.25], [-8.2, 6.6, 0.64, 0.48], [-3.4, 7.3, 0.54, -0.22]];
 for (const [cx, cz, s, rot] of cabinSpecs) {
  const cy = sandboxHeight(cx, cz);
  const cGroup = new T.Group();
  cGroup.position.set(cx, cy, cz);
  cGroup.rotation.y = rot;
  const body = new T.Mesh(new T.BoxGeometry(2.4 * s, 1.35 * s, 1.8 * s), woodMat);
  body.position.y = 0.65 * s;
  const roof = new T.Mesh(new T.ConeGeometry(1.95 * s, 1.15 * s, 4), roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 1.78 * s;
  const win1 = new T.Mesh(new T.BoxGeometry(0.45 * s, 0.42 * s, 0.08), winMat);
  win1.position.set(-0.55 * s, 0.72 * s, 0.9 * s);
  const win2 = win1.clone();
  win2.position.x = 0.55 * s;
  const door = new T.Mesh(new T.BoxGeometry(0.36 * s, 0.65 * s, 0.08), winMat);
  door.position.set(0, 0.45 * s, 0.9 * s);
  cGroup.add(body, roof, win1, win2, door);
  group.add(cGroup);
  const halo = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0xffb454, transparent: true, opacity: 0.48, blending: T.AdditiveBlending, depthWrite: false }));
  halo.position.set(cx, cy + 1.0 * s, cz + 0.5);
  halo.scale.set(3.8 * s, 3.8 * s, 1);
  group.add(halo);
 }
 const cabinPos = [-5.8, sandboxHeight(-5.8, 7.2) + 2.2, 7.2];
 registerHit('profile', cabinPos, 3.6);

 // 蜿蜒灯笼小路（木屋 → 山谷深处光阵）
 const trailCurve = new T.CatmullRomCurve3([
  new T.Vector3(-5.0, 0, 6.8),
  new T.Vector3(-1.4, 0, 5.2),
  new T.Vector3(1.1, 0, 2.2),
  new T.Vector3(-1.2, 0, -1.8),
  new T.Vector3(0.6, 0, -6.2),
  new T.Vector3(0.0, 0, -10.0)
 ]);
 const postGeo = new T.BoxGeometry(0.11, 0.55, 0.11);
 const lampGeo = new T.SphereGeometry(0.14, 6, 6);
 const lampMat = new T.MeshBasicMaterial({ color: 0xffd280 });
 for (let i = 0; i < 18; i++) {
  const t = i / 17;
  const p = trailCurve.getPointAt(t);
  const side = i % 2 === 0 ? 0.55 : -0.55;
  const px = p.x + side, pz = p.z, py = sandboxHeight(px, pz);
  const post = new T.Mesh(postGeo, woodMat);
  post.position.set(px, py + 0.26, pz);
  const bulb = new T.Mesh(lampGeo, lampMat);
  bulb.position.set(px, py + 0.58, pz);
  group.add(post, bulb);
  const glow = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0xffb85e, transparent: true, opacity: 0.62, blending: T.AdditiveBlending, depthWrite: false }));
  glow.position.set(px, py + 0.62, pz);
  glow.scale.set(1.85, 1.85, 1);
  group.add(glow);
 }

 // 右侧山丘暗红古树（标志性暗红伞冠红杉）
 const rx = 5.2, rz = -0.8, ry = sandboxHeight(rx, rz);
 const treeGroup = new T.Group();
 treeGroup.position.set(rx, ry, rz);
 const barkMat = new T.MeshLambertMaterial({ color: 0x2c1718 });
 const trunk = new T.Mesh(new T.CylinderGeometry(0.28, 0.62, 4.6, 8), barkMat);
 trunk.position.y = 2.1;
 trunk.rotation.z = -0.14;
 treeGroup.add(trunk);
 const branchOffsets = [[-1.3, 3.6, 0.4, 0.55], [1.4, 3.8, -0.3, -0.5], [0.2, 4.1, 1.1, 0.2], [-0.5, 3.9, -1.0, -0.3]];
 for (const [bx, by, bz, rotZ] of branchOffsets) {
  const br = new T.Mesh(new T.CylinderGeometry(0.1, 0.24, 2.5, 6), barkMat);
  br.position.set(bx * 0.55, by - 0.5, bz * 0.55);
  br.rotation.set(bz * 0.45, 0, rotZ);
  treeGroup.add(br);
 }
 const crownColors = [0x6f1a24, 0x8a2430, 0x54131c, 0x9c323d];
 const crownCoords = [
  [0, 5.2, 0, 2.3], [-2.0, 4.7, 0.6, 1.65], [2.1, 4.8, -0.4, 1.75],
  [-0.9, 5.5, -1.4, 1.55], [1.2, 5.4, 1.3, 1.5], [-2.9, 4.3, -0.7, 1.25],
  [2.8, 4.4, 0.8, 1.25], [0.2, 6.0, 0.1, 1.45]
 ];
 crownCoords.forEach(([fx, fy, fz, rad], idx) => {
  const mat = new T.MeshLambertMaterial({ color: crownColors[idx % crownColors.length] });
  const blob = new T.Mesh(new T.IcosahedronGeometry(rad, 1), mat);
  blob.position.set(fx, fy, fz);
  blob.scale.set(1.22, 0.54, 1.15);
  treeGroup.add(blob);
 });
 group.add(treeGroup);
 const redwoodPos = [rx, ry + 5.2, rz];
 registerHit('roots', redwoodPos, 4.0);

 // 几簇微缩深色雪松点缀两侧山脚
 const pineMat = new T.MeshLambertMaterial({ color: 0x162234 });
 const pineGeo = new T.ConeGeometry(0.48, 1.7, 5);
 for (let i = 0; i < 36; i++) {
  const side = i % 2 === 0 ? -1 : 1;
  const px = side * (7.2 + hash2(i, 3.1) * 7.2);
  const pz = -10 + hash2(i, 9.7) * 20;
  if (Math.hypot(px + 6.4, pz - 7.8) < 4.5 || Math.hypot(px - 5.2, pz + 0.8) < 4.2) continue;
  const py = sandboxHeight(px, pz);
  if (py > 6.8) continue;
  const s = 0.65 + hash2(i, 5.5) * 0.75;
  const pine = new T.Mesh(pineGeo, pineMat);
  pine.position.set(px, py + 0.75 * s, pz);
  pine.scale.setScalar(s);
  group.add(pine);
 }

 // 北端极光光阵（光柱 + 发光核心 + 开放极光幕：透明画布下严格以强度驱动 alpha，彻底消除黑框）
 const ax = 0, az = -10.6, ay = sandboxHeight(ax, az);
 const pillarMat = new T.ShaderMaterial({
  transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
  uniforms: { uTime: { value: 0 }, uViolet: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: `
   uniform float uTime, uViolet; varying vec2 vUv;
   void main(){
    float radial = sin(vUv.x * 3.14159);
    float core = pow(max(0.0, radial), 2.6);
    float rise = 0.78 + 0.22 * sin(vUv.y * 28.0 - uTime * 3.2);
    float fade = smoothstep(0.0, 0.06, vUv.y) * pow(1.0 - vUv.y, 1.35);
    float intensity = core * rise * fade;
    vec3 c1 = mix(vec3(0.72, 1.0, 0.96), vec3(0.96, 0.78, 1.0), uViolet);
    vec3 c2 = mix(vec3(0.24, 0.92, 0.86), vec3(0.66, 0.44, 1.0), uViolet);
    gl_FragColor = vec4(mix(c1, c2, vUv.y) * intensity * 1.4, clamp(intensity, 0.0, 1.0));
   }`
 });
 const pillar = new T.Mesh(new T.CylinderGeometry(0.92, 0.58, 22, 18, 1, true), pillarMat);
 pillar.position.set(ax, ay + 10.8, az);
 group.add(pillar);

 const altarHalo = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0x8efcf0, transparent: true, opacity: 0.78, blending: T.AdditiveBlending, depthWrite: false }));
 altarHalo.position.set(ax, ay + 1.2, az);
 altarHalo.scale.set(5.4, 5.4, 1);
 group.add(altarHalo);

 // 开放式 3D 极光幕带（透明融合，悬浮于山谷正上方自由飘动）
 const auroraMat = new T.ShaderMaterial({
  transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
  uniforms: { uTime: { value: 0 }, uViolet: { value: 0 } },
  vertexShader: `
   uniform float uTime; varying vec2 vUv;
   void main(){
    vUv = uv;
    vec3 p = position;
    p.z += sin(uv.x * 6.283 + uTime * 0.65) * 1.65;
    p.x += cos(uv.x * 4.2 - uTime * 0.45) * 0.7;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
   }`,
  fragmentShader: `
   uniform float uTime, uViolet; varying vec2 vUv;
   void main(){
    float xFade = pow(max(0.0, sin(vUv.x * 3.14159)), 1.4);
    float yFade = smoothstep(0.0, 0.28, vUv.y) * pow(1.0 - vUv.y, 1.55);
    float rays = 0.46 + 0.54 * sin(vUv.x * 30.0 + sin(vUv.x * 8.0 + uTime * 0.7) * 2.2 - uTime * 1.1);
    float intensity = xFade * yFade * rays * 0.85;
    vec3 low = mix(vec3(0.24, 0.98, 0.80), vec3(0.86, 0.46, 0.98), uViolet);
    vec3 high = mix(vec3(0.38, 0.52, 1.0), vec3(0.44, 0.74, 1.0), uViolet);
    vec3 col = mix(low, high, smoothstep(0.15, 0.88, vUv.y));
    gl_FragColor = vec4(col * intensity, clamp(intensity, 0.0, 1.0));
   }`
 });
 const curtainGeo = new T.PlaneGeometry(24, 14, 42, 8);
 const curtain1 = new T.Mesh(curtainGeo, auroraMat);
 curtain1.position.set(0, ay + 12.0, az + 1.0);
 const curtain2 = new T.Mesh(curtainGeo, auroraMat);
 curtain2.position.set(-1.2, ay + 13.5, az - 2.4);
 curtain2.rotation.y = 0.28;
 curtain2.scale.set(0.86, 0.92, 1);
 group.add(curtain1, curtain2);

 const altarPos = [ax, ay + 2.4, az];
 registerHit('stars', altarPos, 3.8);

 const rightPeakPos = [13.4, sandboxHeight(13.4, -3.4) + 0.65, -3.4];
 const rightSnowPos = [6.4, sandboxHeight(6.4, 7.8) + 0.55, 7.8];

 return {
  hitMeshes,
  anchors: {
   stars: new T.Vector3(...altarPos),
   roots: new T.Vector3(...redwoodPos),
   profile: new T.Vector3(...cabinPos),
   home: new T.Vector3(...rightPeakPos),
   finale: new T.Vector3(...rightSnowPos)
  },
  update(time, violetMix) {
   pillarMat.uniforms.uTime.value = time;
   pillarMat.uniforms.uViolet.value = violetMix;
   auroraMat.uniforms.uTime.value = time;
   auroraMat.uniforms.uViolet.value = violetMix;
   altarHalo.material.opacity = 0.78 + 0.22 * Math.sin(time * 2.4);
  }
 };
}

// 3. #D04 三维空间点阵脉冲底座（金 → 绿 → 青 径向涟漪波纹 + 同心发光环）
function buildSpatialDotMatrix(group) {
 const tileCoords = [];
 const spacing = 2.65;
 for (let gx = -9; gx <= 9; gx++) {
  for (let gz = -9; gz <= 9; gz++) {
   const wx = gx * spacing, wz = gz * spacing;
   const dist = Math.hypot(wx, wz);
   if (dist < 4.0 || dist > 25.5) continue;
   tileCoords.push([wx, wz, dist]);
  }
 }
 const geo = new T.PlaneGeometry(1.92, 1.92);
 geo.rotateX(-Math.PI / 2);
 const distAttr = new Float32Array(tileCoords.length);
 const mat = new T.ShaderMaterial({
  transparent: true, depthWrite: false, blending: T.AdditiveBlending,
  uniforms: { uTime: { value: 0 }, uViolet: { value: 0 }, uIntensity: { value: MATRIX_INTENSITY } },
  vertexShader: `
   attribute float aDist;
   uniform float uTime;
   varying vec2 vUv; varying float vDist; varying float vPulse;
   void main(){
    vUv = uv; vDist = aDist;
    float wave = sin(aDist * 0.42 - uTime * 2.1);
    vPulse = 0.5 + 0.5 * wave;
    vec3 p = position;
    p.y += wave * 0.24;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
   }`,
  fragmentShader: `
   uniform float uViolet, uIntensity;
   varying vec2 vUv; varying float vDist; varying float vPulse;
   void main(){
    vec2 q = abs(vUv - 0.5) * 2.0;
    float edge = max(q.x, q.y);
    float corner = length(max(q - 0.62, 0.0));
    float mask = 1.0 - smoothstep(0.32, 0.39, corner);
    if (mask < 0.02) discard;
    float border = smoothstep(0.64, 0.84, max(edge, corner + 0.48));
    // 让底座由沙盒正下方露出暖金 → 中圈翡翠绿 → 外圈冰青的三段渐变（贴合概念图）
    float t = clamp((vDist - 15.5) / 10.5, 0.0, 1.0);
    vec3 gold = vec3(1.0, 0.80, 0.30);
    vec3 emerald = mix(vec3(0.26, 0.98, 0.60), vec3(0.80, 0.48, 1.0), uViolet);
    vec3 cyan = vec3(0.26, 0.92, 1.0);
    vec3 col = t < 0.44 ? mix(gold, emerald, t / 0.44) : mix(emerald, cyan, (t - 0.44) / 0.56);
    float falloff = smoothstep(28.0, 14.5, vDist);
    float alpha = (0.26 + border * 0.86) * (0.64 + 0.36 * vPulse) * falloff * mask * uIntensity;
    gl_FragColor = vec4(col * (1.08 + 0.45 * vPulse), clamp(alpha, 0.0, 1.0));
   }`
 });
 const inst = new T.InstancedMesh(geo, mat, tileCoords.length);
 const dummy = new T.Object3D();
 tileCoords.forEach(([wx, wz, dist], i) => {
  dummy.position.set(wx, BASE_Y - 1.5, wz);
  dummy.rotation.y = Math.PI / 4; // 45° 菱格点阵与概念图一致
  dummy.updateMatrix();
  inst.setMatrixAt(i, dummy.matrix);
  distAttr[i] = dist;
 });
 geo.setAttribute('aDist', new T.InstancedBufferAttribute(distAttr, 1));
 group.add(inst);

 // 4 道发光同心脉冲底环（内暖金 → 中翡翠 → 外冰青）
 const ringColors = [0xffcf5e, 0xf2c868, 0x4ef5a4, 0x3edcff];
 [16.8, 19.6, 22.8, 26.2].forEach((radius, idx) => {
  const rGeo = new T.RingGeometry(radius - 0.11, radius + 0.11, 72);
  rGeo.rotateX(-Math.PI / 2);
  const rMesh = new T.Mesh(rGeo, new T.MeshBasicMaterial({
   color: ringColors[idx], transparent: true, opacity: (0.62 - idx * 0.10) * RING_INTENSITY,
   side: T.DoubleSide, blending: T.AdditiveBlending, depthWrite: false
  }));
  rMesh.position.y = BASE_Y - 1.4;
  group.add(rMesh);
 });

 return {
  update(time, violetMix) {
   mat.uniforms.uTime.value = time;
   mat.uniforms.uViolet.value = violetMix;
  }
 };
}

// 4. 沙盒飘雪模拟（轻雪 220 粒 / 暴风雪 560 粒风雪斜吹 / 停雪三档）
function buildSnowParticles(group, glowTex) {
 const MAX_COUNT = 560;
 const pos = new Float32Array(MAX_COUNT * 3);
 const seeds = new Float32Array(MAX_COUNT * 4);
 for (let i = 0; i < MAX_COUNT; i++) {
  seeds[i * 4] = (Math.random() - 0.5) * 36;
  seeds[i * 4 + 1] = Math.random() * 26;
  seeds[i * 4 + 2] = (Math.random() - 0.5) * 36;
  seeds[i * 4 + 3] = 0.65 + Math.random() * 0.9;
 }
 const geo = new T.BufferGeometry();
 geo.setAttribute('position', new T.BufferAttribute(pos, 3));
 geo.setDrawRange(0, 220);
 const mat = new T.PointsMaterial({ color: 0xeaf4ff, size: 0.46, map: glowTex, transparent: true, opacity: 0.70, depthWrite: false, blending: T.AdditiveBlending });
 const pts = new T.Points(geo, mat);
 group.add(pts);
 let mode = 'light';
 return {
  setMode(next) {
   mode = next;
   pts.visible = next !== 'none';
   geo.setDrawRange(0, next === 'heavy' ? MAX_COUNT : 220);
   mat.opacity = next === 'heavy' ? 0.95 : 0.68;
   mat.size = next === 'heavy' ? 0.68 : 0.45;
  },
  getMode: () => mode,
  update(time) {
   if (!pts.visible) return;
   const activeCount = mode === 'heavy' ? MAX_COUNT : 220;
   const speed = mode === 'heavy' ? 5.2 : 1.5;
   const wind = mode === 'heavy' ? 4.4 : 0.45;
   const attr = geo.attributes.position;
   for (let i = 0; i < activeCount; i++) {
    const sx = seeds[i * 4], sy = seeds[i * 4 + 1], sz = seeds[i * 4 + 2], sp = seeds[i * 4 + 3];
    const y = ((sy - time * speed * sp) % 26 + 26) % 26 - 1.5;
    const x = ((sx + time * wind * sp + Math.sin(time * 1.4 + i) * (mode === 'heavy' ? 1.4 : 0.65) + 18) % 36 + 36) % 36 - 18;
    const z = sz + Math.cos(time * 0.9 + i) * (mode === 'heavy' ? 1.1 : 0.5);
    attr.setXYZ(i, x, y, z);
   }
   attr.needsUpdate = true;
  }
 };
}

// 5. 3D 升起太阳（金红日轮 + 双层日晕 + 实时暖金方向光，沿雪谷东北部山脊缓缓升起）
function buildSunriseRig(group, glowTex) {
 const sunGroup = new T.Group();
 const coreMat = new T.MeshBasicMaterial({ color: 0xfff0c8, transparent: true, opacity: 0 });
 const core = new T.Mesh(new T.SphereGeometry(2.15, 24, 18), coreMat);
 const innerHaloMat = new T.SpriteMaterial({ map: glowTex, color: 0xffb85c, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false });
 const innerHalo = new T.Sprite(innerHaloMat);
 innerHalo.scale.set(14.5, 14.5, 1);
 const outerHaloMat = new T.SpriteMaterial({ map: glowTex, color: 0xff6e48, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false });
 const outerHalo = new T.Sprite(outerHaloMat);
 outerHalo.scale.set(28, 20, 1);
 sunGroup.add(core, innerHalo, outerHalo);
 group.add(sunGroup);

 const sunLight = new T.DirectionalLight(0xffb468, 0);
 group.add(sunLight);

 return {
  update(time, sunMix, violetMix) {
   sunGroup.visible = sunMix > 0.01;
   const arc = sunMix * sunMix * (3 - 2 * sunMix);
   const sx = 8.5 - arc * 2.2;
   const sy = 1.2 + arc * 15.8;
   const sz = -17.5;
   sunGroup.position.set(sx, sy, sz);
   sunLight.position.set(sx * 1.5, sy + 6, sz * 1.2);
   sunLight.intensity = arc * 2.15;
   coreMat.opacity = Math.min(1, arc * 1.35);
   const pulse = 1 + Math.sin(time * 2.0) * 0.05;
   innerHaloMat.opacity = arc * 0.88;
   outerHaloMat.opacity = arc * 0.46;
   innerHalo.scale.set(14.5 * pulse, 14.5 * pulse, 1);
   outerHalo.scale.set(28 * pulse, 20 * pulse, 1);
   // 紫绘 + 日出叠加时呈现出梦幻粉紫霞光太阳
   innerHaloMat.color.setHex(violetMix > 0.45 ? 0xff92c8 : 0xffbe64);
   outerHaloMat.color.setHex(violetMix > 0.45 ? 0xd25eff : 0xff6a44);
  }
 };
}

export function createSandboxScene(container, { reduced, onLandmarkHover, onLandmarkClick, onFrame } = {}) {
 // 统一使用 default 显卡策略，避免 Windows 双显卡笔记本在 Chrome 下跨 GPU 切换引发 ANGLE TDR 上下文丢失
 const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'default' });
 // 1 倍像素：沙盒是中枢里最重的一块，核显上按设备像素比渲染会明显掉帧（实测 1.25 倍屏 21→24fps），开着抗锯齿边缘仍然干净
 renderer.setPixelRatio(1);
 renderer.toneMapping = T.ACESFilmicToneMapping;
 renderer.toneMappingExposure = 0.96;
 container.append(renderer.domElement);

 const scene = new T.Scene();
 const camera = new T.PerspectiveCamera(34, 1, 0.5, 260);
 const root = new T.Group();
 scene.add(root);

 scene.add(new T.HemisphereLight(0x8ec4f5, 0x101c30, 0.98));
 const key = new T.DirectionalLight(0xcbe2ff, 1.35);
 key.position.set(-18, 28, 16);
 scene.add(key);
 // 背面冷青轮廓光：支持 360° 完整环绕观看山谷背面与冰青等高线，任意角度皆具雕塑立体感
 const backKey = new T.DirectionalLight(0x74c6f8, 0.85);
 backKey.position.set(16, 20, -24);
 scene.add(backKey);
 const warmLight = new T.PointLight(0xffb458, 16, 18);
 warmLight.position.set(-5.8, 3.8, 7.2);
 root.add(warmLight);

 const glowTex = createSoftGlowTexture();
 const terrainUniforms = { uTime: { value: 0 }, uViolet: { value: 0 }, uSun: { value: 0 } };
 buildCutawayTerrain(root, terrainUniforms);
 const landmarks = buildLandmarks(root, glowTex);
 const matrix = buildSpatialDotMatrix(root);
 const snow = buildSnowParticles(root, glowTex);
 const sunrise = buildSunriseRig(root, glowTex);

 // 轨道视角控制：默认等距俯拍并适度下移，支持自由 360° 环绕与日出/紫绘/降雪互动
 let yaw = -0.06, pitch = 0.52, targetYaw = -0.06, targetPitch = 0.52;
 let dragging = false, moved = false, dragX = 0, dragY = 0;
 let violetTarget = 0, violetCur = 0;
 let sunTarget = 0, sunCur = 0;
 let hoveredLandmark = null, paused = false, frameId = 0;
 // 省电模式（慢设备由 home-hub.js 开启）：无人操作时只缓慢摇摆，隔帧绘制约 30fps；拖动、点击、切换效果后恢复全帧率
 let lowPower = false, lastRenderAt = 0, interactiveUntil = 0;
 const markInteraction = () => { interactiveUntil = performance.now() + INTERACTION_HOLD_MS; };
 const ray = new T.Raycaster(), ndc = new T.Vector2();
 const projVec = new T.Vector3();

 function pickLandmark(clientX, clientY) {
  const rect = renderer.domElement.getBoundingClientRect();
  if (rect.width < 2 || rect.height < 2) return null;
  ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  return ray.intersectObjects(landmarks.hitMeshes)[0]?.object.userData.landmark || null;
 }

 renderer.domElement.addEventListener('pointerdown', e => {
  dragging = true; moved = false; dragX = e.clientX; dragY = e.clientY;
  markInteraction();
  renderer.domElement.setPointerCapture(e.pointerId);
 });
 renderer.domElement.addEventListener('pointermove', e => {
  if (dragging) {
   const dx = e.clientX - dragX, dy = e.clientY - dragY;
   if (Math.hypot(dx, dy) > 3) moved = true;
   // 解除水平夹角限制：支持自由 360° 无死角环绕查看中央 3D 雪谷全貌
   targetYaw -= dx * 0.0072;
   targetPitch = T.MathUtils.clamp(targetPitch + dy * 0.005, 0.16, 1.32);
   dragX = e.clientX; dragY = e.clientY;
   return;
  }
  const hit = pickLandmark(e.clientX, e.clientY);
  if (hit !== hoveredLandmark) {
   hoveredLandmark = hit;
   renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
   onLandmarkHover?.(hit);
  }
 });
 const endDrag = e => {
  if (!dragging) return;
  dragging = false;
  markInteraction();
  if (!moved) {
   const hit = pickLandmark(e.clientX, e.clientY);
   if (hit) {
    // 轻转镜头呼应所点地标
    targetYaw = hit === 'profile' ? 0.22 : hit === 'roots' ? -0.26 : 0;
    onLandmarkClick?.(hit);
   }
  }
 };
 renderer.domElement.addEventListener('pointerup', endDrag);
 renderer.domElement.addEventListener('pointercancel', () => { dragging = false; });
 renderer.domElement.addEventListener('dblclick', () => { targetYaw = -0.06; targetPitch = 0.52; markInteraction(); });

 function resize() {
  const rect = container.getBoundingClientRect();
  if (rect.width < 2 || rect.height < 2) return;
  camera.aspect = rect.width / rect.height;
  camera.updateProjectionMatrix();
  renderer.setSize(rect.width, rect.height, false);
  renderOnce(performance.now() / 1000);
 }

 function projectAnchors() {
  const rect = renderer.domElement.getBoundingClientRect();
  const result = {};
  for (const [key, worldPt] of Object.entries(landmarks.anchors)) {
   projVec.copy(worldPt).applyMatrix4(root.matrixWorld).project(camera);
   result[key] = [
    rect.left + (projVec.x * 0.5 + 0.5) * rect.width,
    rect.top + (-projVec.y * 0.5 + 0.5) * rect.height
   ];
  }
  return result;
 }

 function renderOnce(t) {
  yaw += (targetYaw - yaw) * 0.08;
  pitch += (targetPitch - pitch) * 0.08;
  violetCur += (violetTarget - violetCur) * 0.07;
  sunCur += (sunTarget - sunCur) * 0.055;
  const idleSway = dragging || reduced?.matches ? 0 : Math.sin(t * 0.32) * 0.065;
  const dist = 78;
  const effYaw = yaw + idleSway;
  camera.position.set(
   Math.sin(effYaw) * Math.cos(pitch) * dist,
   Math.sin(pitch) * dist + 2.4,
   Math.cos(effYaw) * Math.cos(pitch) * dist
  );
  // 抬高视点目标使 3D 雪谷整体下移，上方留给顶部标题、升起太阳与极光幕
  camera.lookAt(0, 1.45, -0.6);
  root.position.y = reduced?.matches ? 0 : Math.sin(t * 0.65) * 0.32;
  root.updateMatrixWorld(true);

  terrainUniforms.uTime.value = t;
  terrainUniforms.uViolet.value = violetCur;
  terrainUniforms.uSun.value = sunCur;
  landmarks.update(t, violetCur);
  matrix.update(t, violetCur);
  snow.update(t);
  sunrise.update(t, sunCur, violetCur);
  renderer.render(scene, camera);
  onFrame?.(projectAnchors());
 }

 function tick(now) {
  frameId = 0;
  if (paused || document.hidden) return;
  const throttled = lowPower && !dragging && now >= interactiveUntil;
  if (!throttled || now - lastRenderAt >= IDLE_FRAME_MS) {
   lastRenderAt = now;
   renderOnce(now / 1000);
  }
  if (!reduced?.matches) frameId = requestAnimationFrame(tick);
 }

 function start() {
  if (paused || frameId) return;
  renderOnce(performance.now() / 1000);
  if (!reduced?.matches) frameId = requestAnimationFrame(tick);
 }

 // 监听容器真实尺寸变化与 WebGL 上下文恢复：彻底杜绝 0×0 锁死及多标签/频繁刷新导致的上下文丢失黑屏
 const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => resize()) : null;
 ro?.observe(container);
 let contextLost = false;
 const onCtxLost = e => {
  e.preventDefault();
  contextLost = true;
  cancelAnimationFrame(frameId);
  frameId = 0;
 };
 const onCtxRestored = () => {
  contextLost = false;
  resize();
  if (!paused) start();
 };
 renderer.domElement.addEventListener('webglcontextlost', onCtxLost);
 renderer.domElement.addEventListener('webglcontextrestored', onCtxRestored);

 resize();
 start();

 return {
  resize,
  projectAnchors,
  toggleStyle() { markInteraction(); violetTarget = violetTarget > 0.5 ? 0 : 1; return violetTarget > 0.5 ? 'violet' : 'snow'; },
  toggleSun() { markInteraction(); sunTarget = sunTarget > 0.5 ? 0 : 1; return sunTarget > 0.5 ? 'sunrise' : 'night'; },
  setLowPower(next) { lowPower = Boolean(next); },
  cycleSnow() {
   const order = ['light', 'heavy', 'none'];
   const next = order[(order.indexOf(snow.getMode()) + 1) % order.length];
   snow.setMode(next);
   return next;
  },
  setPaused(next) {
   paused = Boolean(next);
   if (paused || contextLost) { cancelAnimationFrame(frameId); frameId = 0; }
   else { resize(); start(); }
  },
  dispose() {
   ro?.disconnect();
   cancelAnimationFrame(frameId);
   renderer.domElement.removeEventListener('webglcontextlost', onCtxLost);
   renderer.domElement.removeEventListener('webglcontextrestored', onCtxRestored);
   renderer.dispose();
   renderer.getContext()?.getExtension('WEBGL_lose_context')?.loseContext();
   renderer.domElement.remove();
  }
 };
}
