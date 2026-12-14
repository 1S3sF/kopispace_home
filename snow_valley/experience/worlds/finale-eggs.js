import { WORLD_METRICS, cssColor, mixColor, getCloudHorizon } from './finale-state.js';

const EGGS = Object.freeze([
    { key: 'cabin', label: '木屋暖炉' },
    { key: 'redtree', label: '红树脉络' },
    { key: 'cards', label: '漂流卡包' },
    { key: 'crystals', label: '星域浮晶' }
]);

// Layered organic leaf-tuft puffs forming an asymmetric wind-sculpted sacred redwood crown.
const CANOPY_CLUSTERS = Object.freeze([
    { x: -0.48, y: -0.60, rx: 0.20, ry: 0.095, rot: -0.22, tier: 0 },
    { x: -0.32, y: -0.71, rx: 0.24, ry: 0.115, rot: -0.14, tier: 0 },
    { x: -0.06, y: -0.79, rx: 0.26, ry: 0.125, rot: -0.04, tier: 0 },
    { x: 0.22, y: -0.75, rx: 0.25, ry: 0.115, rot: 0.08, tier: 0 },
    { x: 0.46, y: -0.65, rx: 0.22, ry: 0.095, rot: 0.18, tier: 0 },
    { x: 0.62, y: -0.57, rx: 0.14, ry: 0.065, rot: 0.25, tier: 0 },
    { x: -0.38, y: -0.66, rx: 0.17, ry: 0.08, rot: -0.16, tier: 1 },
    { x: -0.18, y: -0.78, rx: 0.20, ry: 0.095, rot: -0.08, tier: 1 },
    { x: 0.08, y: -0.84, rx: 0.22, ry: 0.098, rot: 0.03, tier: 1 },
    { x: 0.34, y: -0.73, rx: 0.19, ry: 0.085, rot: 0.14, tier: 1 },
    { x: 0.52, y: -0.63, rx: 0.14, ry: 0.06, rot: 0.22, tier: 1 },
    { x: -0.24, y: -0.81, rx: 0.12, ry: 0.052, rot: -0.10, tier: 2 },
    { x: -0.04, y: -0.87, rx: 0.14, ry: 0.056, rot: -0.02, tier: 2 },
    { x: 0.18, y: -0.84, rx: 0.14, ry: 0.055, rot: 0.07, tier: 2 },
    { x: 0.38, y: -0.74, rx: 0.11, ry: 0.046, rot: 0.15, tier: 2 },
    { x: 0.54, y: -0.64, rx: 0.08, ry: 0.034, rot: 0.22, tier: 2 }
]);

// Billowing multi-puff cumulus banks matching the WebGL cloud-sea silhouette & light->mid->shadow strata.
const CLOUD_PUFFS_TREE = Object.freeze([
    { x: -1.16, y: 0.24, rx: 0.28, ry: 0.14 },
    { x: -0.84, y: 0.14, rx: 0.36, ry: 0.22 },
    { x: -0.46, y: 0.04, rx: 0.42, ry: 0.28 },
    { x: -0.06, y: -0.02, rx: 0.46, ry: 0.30 },
    { x: 0.36, y: 0.03, rx: 0.42, ry: 0.27 },
    { x: 0.76, y: 0.13, rx: 0.36, ry: 0.22 },
    { x: 1.12, y: 0.23, rx: 0.27, ry: 0.14 },
    { x: -1.48, y: 0.30, rx: 0.18, ry: 0.075 },
    { x: 1.44, y: 0.28, rx: 0.20, ry: 0.08 }
]);

const CLOUD_PUFFS_CABIN = Object.freeze([
    { x: -1.12, y: 0.24, rx: 0.26, ry: 0.14 },
    { x: -0.78, y: 0.13, rx: 0.36, ry: 0.22 },
    { x: -0.38, y: 0.02, rx: 0.42, ry: 0.27 },
    { x: 0.04, y: -0.02, rx: 0.46, ry: 0.29 },
    { x: 0.46, y: 0.05, rx: 0.40, ry: 0.26 },
    { x: 0.84, y: 0.15, rx: 0.34, ry: 0.20 },
    { x: 1.18, y: 0.25, rx: 0.24, ry: 0.13 },
    { x: -1.44, y: 0.30, rx: 0.17, ry: 0.07 },
    { x: 1.48, y: 0.29, rx: 0.18, ry: 0.075 }
]);

function buildPuffPath(puffs) {
    const path = new Path2D();
    for (const p of puffs) {
        path.moveTo(p.x + p.rx, p.y);
        path.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, Math.PI * 2);
    }
    return path;
}

const TREE_CLOUD_PATH = buildPuffPath(CLOUD_PUFFS_TREE);
const TREE_BELLY_PATH = buildPuffPath(CLOUD_PUFFS_TREE.slice(0, 7));
const CABIN_CLOUD_PATH = buildPuffPath(CLOUD_PUFFS_CABIN);
const CABIN_BELLY_PATH = buildPuffPath(CLOUD_PUFFS_CABIN.slice(0, 7));
const FRONT_CURL_PUFFS = Object.freeze([
    { x: -0.70, y: 0.18, rx: 0.32, ry: 0.15 },
    { x: -0.26, y: 0.12, rx: 0.34, ry: 0.16 },
    { x: 0.24, y: 0.13, rx: 0.34, ry: 0.16 },
    { x: 0.68, y: 0.19, rx: 0.30, ry: 0.14 }
]);
const FRONT_CURL_PATH = buildPuffPath(FRONT_CURL_PUFFS);

// 云团从云海里涌起：中间的先鼓起来，两侧依次跟上；每团底边贴着云海往上长高，同时从外侧微微向中心聚拢。
// rise 0→1；到 1 时直接用缓存好的完整路径。
function risingPuffPath(puffs, rise) {
    const path = new Path2D();
    const order = puffs.map((p, i) => [Math.abs(p.x), i]).sort((a, b) => a[0] - b[0]);
    const stagger = 0.5 / Math.max(1, puffs.length - 1);
    order.forEach(([, index], rank) => {
        const p = puffs[index];
        const t = Math.max(0, Math.min(1, (rise - rank * stagger) / 0.5));
        if (t <= 0)
            return;
        const e = t * t * (3 - 2 * t), ry = p.ry * e, rx = p.rx * (0.55 + 0.45 * e);
        const x = p.x * (1.18 - 0.18 * e), y = p.y + p.ry - ry;   // 底边不动，往上长
        path.moveTo(x + rx, y);
        path.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    });
    return path;
}

function drawCloudCradleBack(ctx, { state, frame, width: w, height: h, accentTint, accentStrength = 0, seed = 0, rise = 1 }) {
    const puffs = seed > 1 ? CLOUD_PUFFS_CABIN : CLOUD_PUFFS_TREE;
    const mainPath = rise >= 1 ? (seed > 1 ? CABIN_CLOUD_PATH : TREE_CLOUD_PATH) : risingPuffPath(puffs, rise);
    const bellyPath = rise >= 1 ? (seed > 1 ? CABIN_BELLY_PATH : TREE_BELLY_PATH) : risingPuffPath(puffs.slice(0, 7), rise);
    const drift = Math.sin(frame.time * 0.42 + seed);
    const rim = mixColor(
        mixColor(state.palette.light, [1, 0.78, 0.48], state.style.dawn * 0.42),
        accentTint,
        accentStrength
    );
    const mid = mixColor(state.palette.mid, state.palette.light, 0.18);
    const deep = mixColor(state.palette.shadow, state.palette.mid, 0.22);

    ctx.save();
    ctx.translate(drift * 1.4, h * 0.14 + drift * 1.1);
    ctx.scale(w, h);

    // 1. Bright sunlit cumulus crown silhouette (matching WebGL cloud-top rim).
    const crownGrad = ctx.createLinearGradient(0, -0.34, 0, 0.56);
    crownGrad.addColorStop(0, cssColor(mixColor(rim, [1, 0.96, 0.92], 0.22), 0.98));
    crownGrad.addColorStop(0.32, cssColor(rim, 0.96));
    crownGrad.addColorStop(0.68, cssColor(mid, 0.88));
    crownGrad.addColorStop(1, cssColor(deep, 0));
    ctx.fillStyle = crownGrad;
    ctx.save();
    ctx.translate(0, -0.04);
    ctx.fill(mainPath);
    ctx.restore();

    // 2. Sculpted mid-tone volumetric billows shifted slightly downward to reveal bright top rims.
    const midGrad = ctx.createLinearGradient(0, -0.20, 0, 0.62);
    midGrad.addColorStop(0, cssColor(mid, 0.95));
    midGrad.addColorStop(0.55, cssColor(deep, 0.88));
    midGrad.addColorStop(0.88, cssColor(deep, 0.30));
    midGrad.addColorStop(1, cssColor(deep, 0));
    ctx.fillStyle = midGrad;
    ctx.save();
    ctx.translate(0, 0.08);
    ctx.scale(0.97, 0.94);
    ctx.fill(mainPath);
    ctx.restore();

    // 3. Deep shadowed underside belly fading softly into atmospheric mist.
    const bellyGrad = ctx.createLinearGradient(0, 0.04, 0, 0.66);
    bellyGrad.addColorStop(0, cssColor(deep, 0.82));
    bellyGrad.addColorStop(0.65, cssColor(state.palette.shadow, 0.45));
    bellyGrad.addColorStop(1, cssColor(state.palette.shadow, 0));
    ctx.fillStyle = bellyGrad;
    ctx.save();
    ctx.translate(0, 0.22);
    ctx.scale(0.90, 0.80);
    ctx.fill(bellyPath);
    ctx.restore();

    ctx.restore();
}

function drawCloudCradleFront(ctx, { state, frame, width: w, height: h, accentTint, accentStrength = 0, seed = 0, rise = 1 }) {
    if (rise <= 0)
        return;
    const drift = Math.sin(frame.time * 0.42 + seed);
    const rim = mixColor(state.palette.light, accentTint, accentStrength * 0.85);
    const mid = mixColor(state.palette.mid, state.palette.shadow, 0.28);

    // Billowing foreground cloud puffs hugging the very base of the cabin / tree roots.
    ctx.save();
    ctx.translate(drift * 1.4, h * 0.16 + drift * 1.1);
    ctx.scale(w, h);
    const frontGrad = ctx.createLinearGradient(0, -0.04, 0, 0.48);
    frontGrad.addColorStop(0, cssColor(rim, 0.52));
    frontGrad.addColorStop(0.42, cssColor(mid, 0.56));
    frontGrad.addColorStop(1, cssColor(mid, 0));
    ctx.fillStyle = frontGrad;
    ctx.fill(rise >= 1 ? FRONT_CURL_PATH : risingPuffPath(FRONT_CURL_PUFFS, rise));
    ctx.restore();
}

// presence 0→1：先让托着木屋的云原地淡入（不移动），木屋随后原地渐显，最后窗灯亮起
function drawCabin(ctx, { state, frame }, presence = 1) {
    // 0~0.4 云从云海涌起堆成一团；0.3~0.75 木屋原地渐显；0.6~1 窗灯亮起
    const cloudRise = Math.min(1, presence / 0.4), cloudA = easeInOut(cloudRise / 0.6);   // 云团还扁的时候是淡的，长高了才变实
    const frontRise = Math.max(0, Math.min(1, (presence - 0.22) / 0.3));
    const cabinA = easeInOut((presence - 0.3) / 0.45), lightA = easeInOut((presence - 0.6) / 0.4);
    const s = frame.height * 0.056;
    const x = frame.width * 0.72;
    const y = getCloudHorizon(state) * frame.height + s * 0.20;
    const flicker = (0.88 + 0.12 * Math.sin(frame.time * 2.3) * Math.cos(frame.time * 1.1)) * lightA;
    const snowCap = Math.min(1, 0.32 + state.weather.snowPile * 0.85 + state.style.aurora * 0.25);

    ctx.save();
    ctx.translate(x, y);

    // Floating cloud island permanently cradling the sanctuary cabin regardless of cloud sparsity.
    const baseAlpha = ctx.globalAlpha;
    ctx.globalAlpha = baseAlpha * cloudA;
    drawCloudCradleBack(ctx, { state, frame, width: s * 1.55, height: s * 0.64, accentTint: [1, 0.72, 0.36], accentStrength: 0.28 * flicker, seed: 2.1, rise: cloudRise });
    ctx.globalAlpha = baseAlpha * cabinA;

    // Warm sanctuary ambient glow radiating into the night mist and cloud crest below.
    const aura = ctx.createRadialGradient(0, -s * 0.34, s * 0.08, 0, -s * 0.28, s * 1.65);
    aura.addColorStop(0, `rgba(255,182,82,${(0.38 * flicker).toFixed(3)})`);
    aura.addColorStop(0.45, `rgba(255,134,58,${(0.14 * flicker).toFixed(3)})`);
    aura.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, -s * 0.28, s * 1.65, 0, Math.PI * 2);
    ctx.fill();

    // Soft dark crest terrace anchoring the cabin timber walls into the cloud cushion.
    const baseGrad = ctx.createLinearGradient(0, -s * 0.08, 0, s * 0.22);
    baseGrad.addColorStop(0, cssColor(mixColor(state.palette.shadow, [0.14, 0.10, 0.18], 0.55), 0.88));
    baseGrad.addColorStop(1, cssColor(state.palette.mid, 0));
    ctx.fillStyle = baseGrad;
    ctx.beginPath();
    ctx.moveTo(-s * 0.92, s * 0.14);
    ctx.quadraticCurveTo(-s * 0.48, -s * 0.06, 0, -s * 0.04);
    ctx.quadraticCurveTo(s * 0.56, -s * 0.05, s * 0.96, s * 0.14);
    ctx.quadraticCurveTo(s * 0.42, s * 0.22, -s * 0.92, s * 0.14);
    ctx.closePath();
    ctx.fill();

    // Stone chimney & softly curling hearth smoke puffs.
    const wallDark = mixColor(state.palette.shadow, [0.16, 0.10, 0.14], 0.52);
    const wallWarm = mixColor(wallDark, [0.42, 0.24, 0.18], 0.35 + state.style.dawn * 0.25);
    ctx.fillStyle = cssColor(wallDark, 0.96);
    ctx.fillRect(s * 0.28, -s * 1.16, s * 0.16, s * 0.56);
    ctx.fillStyle = cssColor(mixColor(state.palette.light, [1, 0.95, 0.9], 0.5), 0.45);
    ctx.fillRect(s * 0.26, -s * 1.18, s * 0.20, s * 0.05);

    const smokeColor = mixColor(state.palette.light, [1, 0.92, 0.85], 0.45);
    for (let i = 0; i < 5; i++) {
        const cycle = (frame.time * 0.18 + i * 0.20) % 1;
        const puffX = s * 0.36 + cycle * s * 0.44 + Math.sin(frame.time * 0.9 + i * 1.7) * s * 0.08;
        const puffY = -s * 1.22 - cycle * s * 1.05;
        const puffR = s * (0.055 + cycle * 0.14);
        const puffAlpha = Math.sin(cycle * Math.PI) * 0.16;
        ctx.fillStyle = cssColor(smokeColor, puffAlpha);
        ctx.beginPath();
        ctx.arc(puffX, puffY, puffR, 0, Math.PI * 2);
        ctx.fill();
    }

    // Side alcove & cozy porch extension on the right.
    ctx.fillStyle = cssColor(wallDark, 0.94);
    ctx.fillRect(s * 0.36, -s * 0.42, s * 0.36, s * 0.42);
    ctx.beginPath();
    ctx.moveTo(s * 0.32, -s * 0.48);
    ctx.lineTo(s * 0.80, -s * 0.35);
    ctx.lineTo(s * 0.78, -s * 0.29);
    ctx.lineTo(s * 0.32, -s * 0.42);
    ctx.closePath();
    ctx.fill();

    // Main Nordic chalet timber body with subtle vertical shading.
    const bodyGrad = ctx.createLinearGradient(-s * 0.56, 0, s * 0.52, 0);
    bodyGrad.addColorStop(0, cssColor(wallDark, 0.98));
    bodyGrad.addColorStop(0.65, cssColor(wallWarm, 0.96));
    bodyGrad.addColorStop(1, cssColor(wallDark, 0.98));
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(-s * 0.52, 0);
    ctx.lineTo(-s * 0.52, -s * 0.58);
    ctx.lineTo(0, -s * 1.12);
    ctx.lineTo(s * 0.52, -s * 0.58);
    ctx.lineTo(s * 0.52, 0);
    ctx.closePath();
    ctx.fill();

    // Steep overhanging Nordic A-frame roof + thick sculpted snow-cap ridge.
    ctx.fillStyle = cssColor(mixColor(state.palette.shadow, [0.10, 0.08, 0.16], 0.65), 0.98);
    ctx.beginPath();
    ctx.moveTo(-s * 0.76, -s * 0.48);
    ctx.lineTo(0, -s * 1.26);
    ctx.lineTo(s * 0.76, -s * 0.48);
    ctx.lineTo(s * 0.64, -s * 0.44);
    ctx.lineTo(0, -s * 1.11);
    ctx.lineTo(-s * 0.64, -s * 0.44);
    ctx.closePath();
    ctx.fill();

    const snowTint = mixColor(state.palette.light, [0.97, 0.98, 1], 0.68);
    ctx.fillStyle = cssColor(snowTint, 0.45 + snowCap * 0.48);
    ctx.beginPath();
    ctx.moveTo(-s * 0.75, -s * 0.50);
    ctx.quadraticCurveTo(-s * 0.36, -s * 0.90, 0, -s * 1.27);
    ctx.quadraticCurveTo(s * 0.36, -s * 0.90, s * 0.75, -s * 0.50);
    ctx.quadraticCurveTo(s * 0.38, -s * 0.80, 0, -s * 1.15);
    ctx.quadraticCurveTo(-s * 0.38, -s * 0.80, -s * 0.75, -s * 0.50);
    ctx.closePath();
    ctx.fill();

    // Warm glowing multi-pane hearth window, arched attic window and porch lantern.
    const winColor = cssColor([1, 0.78, 0.38], 0.92 * flicker);
    const winHot = cssColor([1, 0.94, 0.76], 0.95 * flicker);

    // Main 4-pane living window.
    ctx.fillStyle = winColor;
    ctx.fillRect(-s * 0.24, -s * 0.46, s * 0.34, s * 0.28);
    ctx.fillStyle = winHot;
    ctx.fillRect(-s * 0.20, -s * 0.42, s * 0.26, s * 0.20);
    ctx.strokeStyle = cssColor(wallDark, 0.92);
    ctx.lineWidth = Math.max(0.8, s * 0.032);
    ctx.strokeRect(-s * 0.24, -s * 0.46, s * 0.34, s * 0.28);
    ctx.beginPath();
    ctx.moveTo(-s * 0.07, -s * 0.46);
    ctx.lineTo(-s * 0.07, -s * 0.18);
    ctx.moveTo(-s * 0.24, -s * 0.32);
    ctx.lineTo(s * 0.10, -s * 0.32);
    ctx.stroke();

    // Warm arched attic loft window.
    ctx.fillStyle = winColor;
    ctx.beginPath();
    ctx.arc(0, -s * 0.79, s * 0.105, Math.PI, 0);
    ctx.lineTo(s * 0.105, -s * 0.66);
    ctx.lineTo(-s * 0.105, -s * 0.66);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Tiny porch lantern glowing softly under the side eave.
    const lanternX = s * 0.56, lanternY = -s * 0.27;
    const lanternGlow = ctx.createRadialGradient(lanternX, lanternY, 0, lanternX, lanternY, s * 0.24);
    lanternGlow.addColorStop(0, `rgba(255,218,125,${(0.75 * flicker).toFixed(3)})`);
    lanternGlow.addColorStop(1, 'rgba(255,160,60,0)');
    ctx.fillStyle = lanternGlow;
    ctx.beginPath();
    ctx.arc(lanternX, lanternY, s * 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = winHot;
    ctx.beginPath();
    ctx.arc(lanternX, lanternY, Math.max(1.1, s * 0.032), 0, Math.PI * 2);
    ctx.fill();

    // Crisp illuminated eave trim.
    ctx.strokeStyle = cssColor(mixColor(state.palette.light, [1, 0.85, 0.62], 0.45), 0.36);
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(-s * 0.74, -s * 0.49);
    ctx.lineTo(0, -s * 1.25);
    ctx.lineTo(s * 0.74, -s * 0.49);
    ctx.stroke();

    // Soft foreground mist wrap nestling the cabin base into its cloud cushion.
    ctx.globalAlpha = baseAlpha * cloudA;
    drawCloudCradleFront(ctx, { state, frame, width: s * 1.32, height: s * 0.52, accentTint: [1, 0.74, 0.38], accentStrength: 0.32 * flicker, seed: 2.1, rise: frontRise });

    ctx.restore();
}

// 云上的嫩芽：一根细茎带两片小叶，长出来后再交给整棵树
function drawSprout(ctx, h, grow, alpha, sway, state) {
    if (alpha <= 0.01)
        return;
    const stem = h * (0.05 + 0.16 * grow), lean = sway * h * 0.6;
    const green = mixColor([0.55, 0.82, 0.46], state.palette.light, 0.25 + state.style.violet * 0.2);
    const tip = mixColor([0.96, 0.42, 0.36], state.palette.accent, 0.3);
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.strokeStyle = cssColor(green, 0.95);
    ctx.lineWidth = Math.max(1.1, h * 0.018);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.02);
    ctx.quadraticCurveTo(-h * 0.02, -stem * 0.5, lean, -stem);
    ctx.stroke();
    const leaf = h * (0.035 + 0.05 * grow);
    for (const side of [-1, 1]) {
        ctx.fillStyle = cssColor(side < 0 ? green : tip, 0.92);
        ctx.beginPath();
        ctx.ellipse(lean + side * leaf * 0.75, -stem + leaf * 0.15, leaf, leaf * 0.42, side * -0.55, 0, Math.PI * 2);
        ctx.fill();
    }
    const glow = ctx.createRadialGradient(lean, -stem, 0, lean, -stem, h * 0.22);
    glow.addColorStop(0, cssColor([1, 0.86, 0.62], 0.35));
    glow.addColorStop(1, cssColor([1, 0.86, 0.62], 0));
    ctx.fillStyle = glow;
    ctx.fillRect(lean - h * 0.22, -stem - h * 0.22, h * 0.44, h * 0.44);
    ctx.restore();
}

// presence 0→1：托着红杉的云先原地淡入（不移动）；云顶冒出一棵嫩芽；嫩芽拔高成树干，树冠一层层舒展开
function drawRedtree(ctx, { state, frame }, presence = 1) {
    // 0~0.32 云从云海涌起；0.26~0.46 云顶冒出嫩芽；0.4~1 长成大树
    const cloudRise = Math.min(1, presence / 0.32), cloudA = easeInOut(cloudRise / 0.6);
    const frontRise = Math.max(0, Math.min(1, (presence - 0.18) / 0.26));
    const sproutGrow = easeInOut((presence - 0.26) / 0.2);
    const growth = easeInOut((presence - 0.4) / 0.6);
    const sproutA = Math.min(easeInOut((presence - 0.24) / 0.08), 1 - easeInOut((presence - 0.46) / 0.12));
    const treeA = easeInOut((presence - 0.4) / 0.14);
    const treeScale = 0.18 + 0.82 * growth;
    const h = frame.height * 0.092;
    const x = frame.width * 0.55;
    const y = getCloudHorizon(state) * frame.height + h * 0.18;
    const sway = Math.sin(frame.time * 0.55) * 0.025;
    const pulse = 0.72 + 0.28 * Math.sin(frame.time * 1.25);

    ctx.save();
    ctx.translate(x, y);

    // Floating cloud island permanently cradling the sacred redwood regardless of cloud sparsity.
    const baseAlpha = ctx.globalAlpha;
    ctx.globalAlpha = baseAlpha * cloudA;
    drawCloudCradleBack(ctx, { state, frame, width: h * 1.22, height: h * 0.46, accentTint: [0.95, 0.38, 0.42], accentStrength: 0.22 * pulse, seed: 0.4, rise: cloudRise });
    drawSprout(ctx, h, sproutGrow, sproutA, sway, state);
    // 整棵树以根部为原点从小长大
    ctx.save();
    ctx.globalAlpha = baseAlpha * treeA;
    ctx.scale(treeScale, treeScale);

    // Subtle sacred crimson-amber mist halo anchoring the tree into the cloud crest.
    const halo = ctx.createRadialGradient(0, -h * 0.42, h * 0.05, 0, -h * 0.42, h * 1.15);
    const haloTint = mixColor([0.86, 0.20, 0.28], state.palette.accent, 0.24 + state.style.violet * 0.25);
    halo.addColorStop(0, cssColor(haloTint, 0.24 * pulse));
    halo.addColorStop(0.55, cssColor(haloTint, 0.08 * pulse));
    halo.addColorStop(1, cssColor(haloTint, 0));
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, -h * 0.42, h * 1.15, 0, Math.PI * 2);
    ctx.fill();

    // Sinuous bioluminescent root veins weaving organically out of the flared dark roots.
    const rootDefs = [
        [-0.08, -0.02, -0.24, 0.06, -0.44, 0.08, -0.66, 0.22],
        [-0.05, 0.00, -0.18, 0.12, -0.28, 0.14, -0.44, 0.28],
        [-0.02, 0.02, -0.10, 0.13, -0.06, 0.20, -0.18, 0.32],
        [0.01, 0.02, 0.06, 0.14, -0.02, 0.22, 0.06, 0.34],
        [0.04, 0.01, 0.14, 0.12, 0.18, 0.18, 0.32, 0.30],
        [0.07, -0.01, 0.22, 0.08, 0.36, 0.10, 0.56, 0.24],
        [0.09, -0.02, 0.28, 0.04, 0.48, 0.09, 0.72, 0.18]
    ];
    for (let i = 0; i < rootDefs.length; i++) {
        const [x0, y0, c1x, c1y, c2x, c2y, x1, y1] = rootDefs[i];
        const wave = Math.sin(frame.time * 0.55 + i * 1.1) * 0.02;
        const veinColor = i % 2 === 0
            ? mixColor([0.96, 0.36, 0.34], state.palette.accent, 0.35)
            : mixColor([0.42, 0.88, 0.92], [0.80, 0.56, 1], state.style.violet * 0.62);

        ctx.beginPath();
        ctx.moveTo(x0 * h, y0 * h);
        ctx.bezierCurveTo((c1x + wave) * h, c1y * h, (c2x - wave) * h, c2y * h, x1 * h, y1 * h);
        ctx.strokeStyle = cssColor(veinColor, 0.24 + 0.10 * Math.sin(frame.time * 0.9 + i * 1.1));
        ctx.lineWidth = Math.max(1.3, h * 0.022);
        ctx.lineCap = 'round';
        ctx.stroke();

        ctx.strokeStyle = cssColor(mixColor(veinColor, [1, 0.96, 0.92], 0.58), 0.52);
        ctx.lineWidth = 0.75;
        ctx.stroke();

        // Cubic Bezier traveling energy pulse gliding smoothly along each root.
        const t = (frame.time * 0.26 + i * 0.163) % 1;
        const u = 1 - t;
        const px = (u * u * u * x0 + 3 * u * u * t * (c1x + wave) + 3 * u * t * t * (c2x - wave) + t * t * t * x1) * h;
        const py = (u * u * u * y0 + 3 * u * u * t * c1y + 3 * u * t * t * c2y + t * t * t * y1) * h;
        ctx.fillStyle = cssColor([1, 0.96, 0.88], Math.sin(t * Math.PI) * 0.88);
        ctx.beginPath();
        ctx.arc(px, py, Math.max(1.0, h * 0.014), 0, Math.PI * 2);
        ctx.fill();
    }

    // Sculpted wind-curved tapered trunk with organic flared root buttresses (no flat bottom cut).
    const barkDark = mixColor([0.20, 0.04, 0.08], state.palette.shadow, 0.45);
    const barkRim = mixColor([0.62, 0.18, 0.22], state.palette.accent, 0.34);
    ctx.fillStyle = cssColor(barkDark, 0.96);
    ctx.beginPath();
    ctx.moveTo(-h * 0.26, h * 0.08);
    ctx.quadraticCurveTo(-h * 0.11, h * 0.02, -h * 0.07, -h * 0.16);
    ctx.bezierCurveTo(-h * 0.09, -h * 0.36, -h * 0.06 + sway * h, -h * 0.52, -h * 0.02 + sway * h, -h * 0.66);
    ctx.lineTo(h * 0.04 + sway * h, -h * 0.66);
    ctx.bezierCurveTo(h * 0.02, -h * 0.40, h * 0.07, -h * 0.16, h * 0.11, h * 0.02);
    ctx.quadraticCurveTo(h * 0.17, h * 0.05, h * 0.28, h * 0.08);
    ctx.quadraticCurveTo(h * 0.11, h * 0.04, h * 0.04, h * 0.09);
    ctx.quadraticCurveTo(0, h * 0.04, -h * 0.08, h * 0.09);
    ctx.quadraticCurveTo(-h * 0.14, h * 0.04, -h * 0.26, h * 0.08);
    ctx.closePath();
    ctx.fill();

    // Organic main & secondary branches spreading gracefully into the canopy.
    ctx.strokeStyle = cssColor(barkDark, 0.94);
    ctx.lineCap = 'round';
    const branches = [
        [-0.02, -0.44, -0.22, -0.56, -0.46, -0.64, 0.032],
        [0.01, -0.48, 0.22, -0.60, 0.48, -0.61, 0.030],
        [-0.01, -0.55, -0.14, -0.70, -0.24, -0.78, 0.022],
        [0.02, -0.58, 0.14, -0.72, 0.26, -0.79, 0.022],
        [0.00, -0.60, 0.03, -0.73, 0.04, -0.84, 0.018]
    ];
    for (const [x0, y0, cx, cy, x1, y1, w] of branches) {
        ctx.beginPath();
        ctx.moveTo(x0 * h, y0 * h);
        ctx.quadraticCurveTo((cx + sway) * h, cy * h, (x1 + sway * 1.4) * h, y1 * h);
        ctx.lineWidth = Math.max(1.0, h * w);
        ctx.stroke();
    }
    // Delicate warm sunlit bark rim along the right-facing trunk edge.
    ctx.strokeStyle = cssColor(barkRim, 0.42);
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(h * 0.07, 0);
    ctx.bezierCurveTo(h * 0.03, -h * 0.22, h * 0.01, -h * 0.44, h * 0.04 + sway * h, -h * 0.64);
    ctx.stroke();

    // Three-tier painterly crimson-vermilion canopy with luminous sunlit upper rims.
    const tierColors = [
        mixColor([0.30, 0.035, 0.09], state.palette.shadow, 0.28),
        mixColor([0.62, 0.09, 0.16], state.palette.mid, 0.14 + state.style.violet * 0.18),
        mixColor([0.96, 0.34, 0.28], mixColor(state.palette.accent, [1, 0.54, 0.42], 0.5), 0.38)
    ];
    const tierAlphas = [0.92, 0.90, 0.78];
    for (let tier = 0; tier < 3; tier++) {
        ctx.fillStyle = cssColor(tierColors[tier], tierAlphas[tier]);
        ctx.beginPath();
        for (const cluster of CANOPY_CLUSTERS) {
            if (cluster.tier !== tier)
                continue;
            const open = easeInOut((growth - 0.25 - tier * 0.14) / 0.45);
            if (open <= 0.01)
                continue;
            const cx = (cluster.x * (0.55 + 0.45 * open) + sway * (1.2 + tier * 0.25)) * h;
            const cy = cluster.y * h;
            ctx.moveTo(cx + cluster.rx * h * open, cy);
            ctx.ellipse(cx, cy, cluster.rx * h * open, cluster.ry * h * open, cluster.rot, 0, Math.PI * 2);
        }
        ctx.fill();
    }

    // Delicate wind-swept trailing foliage droplets peeling off the right crown.
    ctx.fillStyle = cssColor(tierColors[2], 0.72 * easeInOut((growth - 0.8) / 0.2));
    for (let i = 0; i < 5; i++) {
        const drift = (frame.time * 0.22 + i * 0.21) % 1;
        const lx = (0.46 + drift * 0.42) * h;
        const ly = (-0.64 + Math.sin(drift * 4 + i) * 0.06 + drift * 0.12) * h;
        ctx.beginPath();
        ctx.ellipse(lx, ly, h * 0.026 * (1 - drift * 0.4), h * 0.013, 0.35 + drift, 0, Math.PI * 2);
        ctx.fill();
    }

    ctx.restore();
    // Soft translucent mist veil wrapping gently over the lower root bed so roots weave into the cloud.
    ctx.globalAlpha = baseAlpha * cloudA;
    drawCloudCradleFront(ctx, { state, frame, width: h * 1.05, height: h * 0.38, accentTint: [0.96, 0.42, 0.48], accentStrength: 0.24 * pulse, seed: 0.4, rise: frontRise });

    // Rising glowing crimson/gold spirit motes drifting softly from the canopy.
    ctx.globalAlpha = baseAlpha * easeInOut((growth - 0.85) / 0.15);
    for (let i = 0; i < 8; i++) {
        const cycle = (frame.time * 0.14 + i * 0.137) % 1;
        const mx = (Math.sin(i * 3.7 + frame.time * 0.4) * 0.45) * h;
        const my = -h * 0.56 - cycle * h * 0.58;
        const alpha = Math.sin(cycle * Math.PI) * 0.78;
        const moteColor = i % 2 === 0 ? [1, 0.78, 0.48] : [1, 0.42, 0.48];
        ctx.fillStyle = cssColor(moteColor, alpha);
        ctx.beginPath();
        ctx.arc(mx, my, Math.max(0.9, h * 0.014 * (1 - cycle * 0.4)), 0, Math.PI * 2);
        ctx.fill();
    }

    ctx.restore();
}

function cardLayout(frame, index) {
    return {
        x: frame.width * (0.43 + index * 0.145) + Math.sin(frame.time * 0.22 + index * 1.9) * 16,
        y: frame.height * 0.695 + Math.sin(frame.time * 0.58 + index * 2.1) * 8,
        width: frame.height * 0.036,
        height: frame.height * 0.052,
        flip: 0.52 + 0.48 * Math.abs(Math.cos(frame.time * 0.28 + index * 1.1))
    };
}

function drawCardSigil(ctx, { width: w, height: h, index, accent, core }) {
    ctx.strokeStyle = cssColor(accent, 0.88);
    ctx.fillStyle = cssColor(core, 0.90);
    ctx.lineWidth = 0.9;
    if (index === 0) {
        // Card 1: Celestial 4-point star & orbital compass emblem.
        const r = w * 0.28;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.95, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.45);
        ctx.quadraticCurveTo(r * 0.18, -r * 0.18, r * 1.25, 0);
        ctx.quadraticCurveTo(r * 0.18, r * 0.18, 0, r * 1.45);
        ctx.quadraticCurveTo(-r * 0.18, r * 0.18, -r * 1.25, 0);
        ctx.quadraticCurveTo(-r * 0.18, -r * 0.18, 0, -r * 1.45);
        ctx.closePath();
        ctx.fill();
        return;
    }
    // Card 2: Sacred archive diamond crest & twin horizon rays.
    const r = w * 0.26;
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.35);
    ctx.lineTo(r * 0.85, 0);
    ctx.lineTo(0, r * 1.35);
    ctx.lineTo(-r * 0.85, 0);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.68);
    ctx.lineTo(r * 0.42, 0);
    ctx.lineTo(0, r * 0.68);
    ctx.lineTo(-r * 0.42, 0);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-w * 0.24, -h * 0.28);
    ctx.lineTo(w * 0.24, -h * 0.28);
    ctx.moveTo(-w * 0.24, h * 0.28);
    ctx.lineTo(w * 0.24, h * 0.28);
    ctx.stroke();
}

function drawCards(ctx, payload, flash) {
    const { state, frame } = payload;
    for (let i = 0; i < 2; i++) {
        const card = cardLayout(frame, i);
        const accent = i === 0 ? [0.80, 0.58, 1] : [1, 0.80, 0.40];
        const core = i === 0 ? [0.88, 0.94, 1] : [1, 0.95, 0.76];
        const w = card.width, h = card.height;

        ctx.save();
        ctx.translate(card.x, card.y);

        // Soft arcane aura radiating behind each floating collector card.
        const auraR = h * (0.95 + flash * 0.55);
        const aura = ctx.createRadialGradient(0, 0, h * 0.12, 0, 0, auraR);
        aura.addColorStop(0, cssColor(accent, 0.26 + flash * 0.36));
        aura.addColorStop(0.55, cssColor(accent, 0.09 + flash * 0.14));
        aura.addColorStop(1, cssColor(accent, 0));
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(0, 0, auraR, 0, Math.PI * 2);
        ctx.fill();

        ctx.rotate(Math.sin(frame.time * 0.34 + i * 1.4) * 0.11);
        ctx.scale(card.flip, 1);

        // Deep velvet-indigo metallic card face.
        const face = ctx.createLinearGradient(-w * 0.5, -h * 0.5, w * 0.5, h * 0.5);
        face.addColorStop(0, cssColor(mixColor(state.palette.shadow, accent, 0.22), 0.92));
        face.addColorStop(0.5, cssColor(mixColor(state.palette.shadow, [0.06, 0.05, 0.14], 0.65), 0.94));
        face.addColorStop(1, cssColor(mixColor(state.palette.mid, accent, 0.28), 0.90));
        ctx.fillStyle = face;
        ctx.beginPath();
        ctx.roundRect(-w * 0.5, -h * 0.5, w, h, 3.5);
        ctx.fill();

        // Holographic diagonal foil shimmer drawn directly inside card bounds (zero clip-mask overhead).
        const phase = ((frame.time * 0.42 + i * 0.5) % 1.4) / 1.4;
        const innerW = w * 0.44, innerH = h * 0.44;
        const bandY = -innerH + phase * innerH * 2;
        const sheen = ctx.createLinearGradient(-innerW, bandY - innerH * 0.35, innerW, bandY + innerH * 0.35);
        sheen.addColorStop(0, cssColor(core, 0));
        sheen.addColorStop(0.5, cssColor(core, 0.24 + flash * 0.28));
        sheen.addColorStop(1, cssColor(core, 0));
        ctx.fillStyle = sheen;
        ctx.fillRect(-innerW, -innerH, innerW * 2, innerH * 2);

        // Double filigree gold/amethyst frame + corner jewel pips.
        ctx.strokeStyle = cssColor(accent, 0.78 + flash * 0.22);
        ctx.lineWidth = 1.15 + flash * 0.6;
        ctx.beginPath();
        ctx.roundRect(-w * 0.5, -h * 0.5, w, h, 3.5);
        ctx.stroke();

        ctx.strokeStyle = cssColor(core, 0.40 + flash * 0.30);
        ctx.lineWidth = 0.65;
        ctx.beginPath();
        ctx.roundRect(-w * 0.5 + 2.6, -h * 0.5 + 2.6, w - 5.2, h - 5.2, 1.8);
        ctx.stroke();

        drawCardSigil(ctx, { width: w, height: h, index: i, accent, core });
        ctx.restore();
    }
}

function drawFacetedCrystal(ctx, { x, y, radius: r, spin, color, highlight, deep, alpha }) {
    ctx.save();
    ctx.translate(x, y);

    // Localized prismatic glow behind each floating crystal.
    const aura = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 2.5);
    aura.addColorStop(0, cssColor(highlight, alpha * 0.45));
    aura.addColorStop(0.45, cssColor(color, alpha * 0.18));
    aura.addColorStop(1, cssColor(color, 0));
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, r * 2.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(spin);
    const tipY = r * 1.65;
    const midY = r * 0.28;
    const wideX = r * 0.72;
    const ridgeX = r * 0.16;

    // 4 sculpted crystal facets (lit top-left, vibrant top-right, deep lower-right, translucent lower-left).
    ctx.fillStyle = cssColor(highlight, alpha * 0.94);
    ctx.beginPath();
    ctx.moveTo(0, -tipY);
    ctx.lineTo(-wideX, -midY * 0.4);
    ctx.lineTo(ridgeX, midY * 0.3);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = cssColor(color, alpha * 0.86);
    ctx.beginPath();
    ctx.moveTo(0, -tipY);
    ctx.lineTo(wideX, -midY * 0.4);
    ctx.lineTo(ridgeX, midY * 0.3);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = cssColor(deep, alpha * 0.88);
    ctx.beginPath();
    ctx.moveTo(0, tipY);
    ctx.lineTo(wideX, -midY * 0.4);
    ctx.lineTo(ridgeX, midY * 0.3);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = cssColor(mixColor(color, deep, 0.45), alpha * 0.84);
    ctx.beginPath();
    ctx.moveTo(0, tipY);
    ctx.lineTo(-wideX, -midY * 0.4);
    ctx.lineTo(ridgeX, midY * 0.3);
    ctx.closePath();
    ctx.fill();

    // Crisp outer crystalline outline + blazing inner star heart.
    ctx.strokeStyle = cssColor([1, 1, 1], alpha * 0.58);
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(0, -tipY);
    ctx.lineTo(wideX, -midY * 0.4);
    ctx.lineTo(0, tipY);
    ctx.lineTo(-wideX, -midY * 0.4);
    ctx.closePath();
    ctx.stroke();

    ctx.fillStyle = cssColor([1, 1, 1], alpha * 0.92);
    ctx.beginPath();
    ctx.arc(ridgeX * 0.2, -r * 0.22, Math.max(1.0, r * 0.16), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

function drawCrystals(ctx, { state, frame }) {
    const shipX = state.motion.shipX * frame.width;
    const shipY = frame.height * (WORLD_METRICS.deckHeight - 0.036);
    const orbitRx = frame.height * 0.088;
    const orbitRy = frame.height * 0.036;

    // Delicate orbital constellation ring framing the cruiser pod.
    ctx.save();
    ctx.translate(shipX, shipY);
    ctx.rotate(-0.14);
    ctx.strokeStyle = cssColor(mixColor(state.palette.accent, [0.76, 0.84, 1], 0.45), 0.18);
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.ellipse(0, 0, orbitRx, orbitRy, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    const palettes = [
        { color: [0.46, 0.94, 0.88], highlight: [0.88, 1, 0.98], deep: [0.16, 0.44, 0.58] },
        { color: [0.78, 0.56, 1], highlight: [0.96, 0.88, 1], deep: [0.34, 0.18, 0.62] },
        { color: [0.58, 0.82, 1], highlight: [0.92, 0.97, 1], deep: [0.22, 0.34, 0.66] },
        { color: [0.98, 0.76, 0.52], highlight: [1, 0.95, 0.82], deep: [0.56, 0.32, 0.24] }
    ];

    const items = [];
    for (let i = 0; i < 4; i++) {
        const angle = frame.time * 0.36 + i * (Math.PI * 0.5);
        const depth = Math.sin(angle);
        const lx = Math.cos(angle) * orbitRx;
        const ly = depth * orbitRy;
        const cosT = Math.cos(-0.14), sinT = Math.sin(-0.14);
        const x = shipX + lx * cosT - ly * sinT;
        const y = shipY + lx * sinT + ly * cosT + Math.sin(frame.time * 1.1 + i) * 2.5;
        const scale = 0.80 + (depth + 1) * 0.20;
        items.push({
            x,
            y,
            depth,
            radius: frame.height * (0.0085 + (i % 2) * 0.0022) * scale,
            spin: Math.sin(frame.time * 0.55 + i * 1.4) * 0.28 + (i % 2 ? 0.12 : -0.12),
            alpha: 0.66 + (depth + 1) * 0.17,
            ...palettes[i]
        });
    }
    items.sort((a, b) => a.depth - b.depth);
    for (const crystal of items) {
        drawFacetedCrystal(ctx, crystal);
        // Tiny trailing crystal-dust glint.
        ctx.fillStyle = cssColor(crystal.highlight, crystal.alpha * 0.65);
        ctx.beginPath();
        ctx.arc(crystal.x - 8, crystal.y + 3, 1.0, 0, Math.PI * 2);
        ctx.fill();
    }
}

// 入场节奏：终幕自动播放时四样东西依次出现（先红杉在云上从嫩芽长成大树，再木屋原地渐显，最后水晶和卡片），
// 手动开关时不等待；托着红杉和木屋的云先从云海里一团团涌起、堆好，东西再长出来。消失时整体淡出。
const EGG_ENTRY = Object.freeze({
    redtree: { delay: 0.5, duration: 6.2 },
    cabin: { delay: 1.8, duration: 4.4 },
    crystals: { delay: 2.4, duration: 1.8 },
    cards: { delay: 3.0, duration: 1.8 }
});
const easeInOut = x => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };

// 前景的卡片 / 水晶：淡入并从下方轻轻浮上来
function drawFloating(ctx, presence, draw) {
    if (presence <= 0.001)
        return;
    const e = easeInOut(presence);
    ctx.save();
    ctx.globalAlpha *= e;
    ctx.translate(0, (1 - e) * 16);
    draw();
    ctx.restore();
}

export function createEggs(state, host, invalidate, onUserToggle, { interactive = true } = {}) {
    const pendingSince = {};
    let frame = { width: innerWidth, height: innerHeight, time: 0 }, flash = 0, hits = 0;
    const sparks = [], rings = [], buttons = new Map(), container = document.createElement('div');
    container.className = 'egg-controls';
    const caption = document.createElement('p');
    caption.textContent = '个站记忆微光';
    container.append(caption);

    function syncUI() {
        for (const [key, button] of buttons)
            button.setAttribute('aria-pressed', String(Boolean(state.easterEggs[key])));
    }

    if (host) {
        for (const egg of EGGS) {
            const button = document.createElement('button');
            button.type = 'button';
            button.id = 'egg-' + egg.key;
            button.textContent = egg.label;
            button.setAttribute('aria-pressed', 'false');
            button.addEventListener('click', () => {
                state.easterEggs[egg.key] = !state.easterEggs[egg.key];
                button.setAttribute('aria-pressed', String(state.easterEggs[egg.key]));
                onUserToggle?.(egg.key);
                invalidate?.();
            });
            buttons.set(egg.key, button);
            container.append(button);
        }
        host.append(container);
    }

    function pointer(event) {
        if (!state.easterEggs.cards || event.target.closest('aside,header,button,a,input,[data-contact-terminal]'))
            return;
        for (let i = 0; i < 2; i++) {
            const card = cardLayout(frame, i);
            if (Math.abs(event.clientX - card.x) < card.width * 0.85 && Math.abs(event.clientY - card.y) < card.height * 0.85) {
                event.stopPropagation();
                flash = 1;
                hits++;
                const tint = i === 0 ? [0.82, 0.62, 1] : [1, 0.82, 0.42];
                rings.push({ x: card.x, y: card.y, age: 0, color: tint });
                for (let j = 0; j < 12; j++) {
                    const angle = (j / 12) * Math.PI * 2 + 0.2;
                    const speed = 18 + (j % 3) * 10;
                    sparks.push({ x: card.x, y: card.y, age: 0, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 6, color: tint });
                }
                invalidate?.();
                break;
            }
        }
    }
    if (interactive)
        document.addEventListener('pointerdown', pointer, true);

    return {
        id: 'eggs',
        layers: ['backdrop', 'atmosphere'],
        syncUI,
        update(payload) {
            frame = payload.frame;
            const delta = payload.frame.delta;
            flash = Math.max(0, flash - delta * 1.5);
            for (let i = sparks.length - 1; i >= 0; i--) {
                const spark = sparks[i];
                spark.age += delta;
                spark.x += spark.vx * delta;
                spark.y += spark.vy * delta;
                spark.vx *= Math.exp(-delta * 1.8);
                spark.vy *= Math.exp(-delta * 1.8);
                if (spark.age > 1.0)
                    sparks.splice(i, 1);
            }
            if (sparks.length > 24)
                sparks.splice(0, sparks.length - 24);
            // 入场 / 退场进度
            const presence = state.eggPresence;
            const auto = state.director?.mode === 'auto';
            for (const key of Object.keys(EGG_ENTRY)) {
                const on = Boolean(state.easterEggs[key]), entry = EGG_ENTRY[key];
                if (state.motion.reduced) {
                    presence[key] = on ? 1 : 0;
                    continue;
                }
                if (on && presence[key] < 1) {
                    pendingSince[key] = (pendingSince[key] ?? 0) + delta;
                    if (pendingSince[key] >= (auto ? entry.delay : 0))
                        presence[key] = Math.min(1, presence[key] + delta / entry.duration);
                } else if (!on && presence[key] > 0) {
                    presence[key] = Math.max(0, presence[key] - delta / 1.0);
                }
                if (!on || presence[key] >= 1)
                    pendingSince[key] = 0;
            }
            // 渲染循环每帧都在跑，这里只更新进度，不再额外触发渲染（会递归）
            for (let i = rings.length - 1; i >= 0; i--) {
                rings[i].age += delta * 1.7;
                if (rings[i].age > 1)
                    rings.splice(i, 1);
            }
        },
        render(payload, layer) {
            const ctx = payload.context;
            ctx.save();
            if (layer === 'backdrop') {
                const fade = Math.max(0, Math.min(1, (WORLD_METRICS.deckHeight - 0.040 - getCloudHorizon(state)) / 0.055));
                ctx.globalAlpha *= fade * fade * (3 - 2 * fade);
                if (fade === 0) {
                    ctx.restore();
                    return;
                }
                const presence = state.eggPresence;
                if (presence.cabin > 0.001)
                    drawCabin(ctx, payload, presence.cabin);
                if (presence.redtree > 0.001)
                    drawRedtree(ctx, payload, presence.redtree);
            } else {
                drawFloating(ctx, state.eggPresence.cards, () => drawCards(ctx, payload, flash));
                drawFloating(ctx, state.eggPresence.crystals, () => drawCrystals(ctx, payload));
                for (const ring of rings) {
                    ctx.strokeStyle = cssColor(ring.color, (1 - ring.age) * 0.65);
                    ctx.lineWidth = 1.4 * (1 - ring.age * 0.5);
                    ctx.beginPath();
                    ctx.arc(ring.x, ring.y, 10 + ring.age * 36, 0, Math.PI * 2);
                    ctx.stroke();
                }
                for (const spark of sparks) {
                    ctx.fillStyle = cssColor(spark.color || state.palette.accent, 1 - spark.age);
                    ctx.beginPath();
                    ctx.arc(spark.x, spark.y, Math.max(0.8, 1.7 * (1 - spark.age * 0.5)), 0, Math.PI * 2);
                    ctx.fill();
                }
            }
            ctx.restore();
        },
        inspect() {
            return {
                enabled: { ...state.easterEggs },
                presence: { ...state.eggPresence },
                backdropOpacity: Math.max(0, Math.min(1, (WORLD_METRICS.deckHeight - 0.040 - getCloudHorizon(state)) / 0.055)),
                cardHits: hits,
                cardFlash: flash,
                cards: [cardLayout(frame, 0), cardLayout(frame, 1)],
                sparks: sparks.length
            };
        },
        dispose() {
            document.removeEventListener('pointerdown', pointer, true);
            container.remove();
            sparks.length = 0;
            rings.length = 0;
            buttons.clear();
        }
    };
}
