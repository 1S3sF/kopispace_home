// 全景中枢 3D 沙盒与 #M01 三层纵深透视座舱布局引擎（纯函数，无 DOM 副作用）。
// 为 5 个异形倒角玻璃视窗（左上弧翼、左中切角八边形、左下暖金弧翼、右上真实首页、右下云海终章）
// 生成全局坐标、局部像素 SVG 路径、0..1 objectBoundingBox 裁切路径及各自的 3D 透视纵深姿态角，
// 同时为中央 360° 开放式 3D 雪谷沙盒留出宽阔环视舞台。

const f2 = v => Number(v.toFixed(1));
const f5 = v => Number(v.toFixed(5));

function roundedPolyPath(points) {
 const n = points.length;
 const parts = [];
 for (let i = 0; i < n; i++) {
  const prev = points[(i - 1 + n) % n];
  const cur = points[i];
  const next = points[(i + 1) % n];
  const r = cur[2] || 0;
  const v1x = prev[0] - cur[0], v1y = prev[1] - cur[1];
  const v2x = next[0] - cur[0], v2y = next[1] - cur[1];
  const l1 = Math.hypot(v1x, v1y) || 1, l2 = Math.hypot(v2x, v2y) || 1;
  const cr = Math.min(r, l1 * 0.44, l2 * 0.44);
  const sx = cur[0] + (v1x / l1) * cr, sy = cur[1] + (v1y / l1) * cr;
  const ex = cur[0] + (v2x / l2) * cr, ey = cur[1] + (v2y / l2) * cr;
  parts.push(i === 0 ? `M ${f2(sx)} ${f2(sy)}` : `L ${f2(sx)} ${f2(sy)}`);
  if (cr > 0.5) parts.push(`Q ${f2(cur[0])} ${f2(cur[1])} ${f2(ex)} ${f2(ey)}`);
 }
 parts.push('Z');
 return parts.join(' ');
}

function transformPath(pathStr, mapPoint) {
 return pathStr.replace(/([MLQ])\s*([-\d.]+)\s+([-\d.]+)(?:\s+([-\d.]+)\s+([-\d.]+))?/g, (_, cmd, a, b, c, d) => {
  const [x1, y1] = mapPoint(Number(a), Number(b));
  if (cmd === 'Q') {
   const [x2, y2] = mapPoint(Number(c), Number(d));
   return `Q ${x1} ${y1} ${x2} ${y2}`;
  }
  return `${cmd} ${x1} ${y1}`;
 });
}

function enrichSlot(spec) {
 const { path, box } = spec;
 const bw = Math.max(1, box.w), bh = Math.max(1, box.h);
 return {
  ...spec,
  localPath: transformPath(path, (x, y) => [f2(x - box.x), f2(y - box.y)]),
  normPath: transformPath(path, (x, y) => [f5((x - box.x) / bw), f5((y - box.y) / bh)])
 };
}

function buildTopLeftStars(W, H) {
 const x0 = W * 0.022, y0 = H * 0.095, y1 = H * 0.358;
 const xTopR = W * 0.334, xBotR = W * 0.258;
 const path = [
  `M ${f2(x0 + 24)} ${f2(y0)}`,
  `L ${f2(xTopR - 20)} ${f2(y0 + H * 0.008)}`,
  `Q ${f2(xTopR + 6)} ${f2(y0 + H * 0.012)} ${f2(xTopR - 12)} ${f2(y0 + H * 0.055)}`,
  `Q ${f2(W * 0.288)} ${f2(H * 0.205)} ${f2(xBotR + 10)} ${f2(y1 - 22)}`,
  `Q ${f2(xBotR)} ${f2(y1)} ${f2(xBotR - 24)} ${f2(y1)}`,
  `L ${f2(x0 + 24)} ${f2(y1)}`,
  `Q ${f2(x0)} ${f2(y1)} ${f2(x0)} ${f2(y1 - 24)}`,
  `L ${f2(x0)} ${f2(y0 + 24)}`,
  `Q ${f2(x0)} ${f2(y0)} ${f2(x0 + 24)} ${f2(y0)} Z`
 ].join(' ');
 const box = { x: Math.floor(x0), y: Math.floor(y0), w: Math.ceil(xTopR - x0 + 6), h: Math.ceil(y1 - y0) };
 return enrichSlot({
  path,
  box,
  anchor: [xBotR + 2, y1 - H * 0.055],
  // 太空舱可平滑沿窗口上方从左飞至右侧（对准三颗水晶正上方）
  podStations: [
   [box.x + box.w * 0.16, y0 - Math.max(16, H * 0.024)],
   [box.x + box.w * 0.42, y0 - Math.max(18, H * 0.026)],
   [box.x + box.w * 0.68, y0 - Math.max(15, H * 0.021)]
  ],
  pose: { ry: 15, rx: -4, tz: 0, backX: -12, backY: 8, uiX: 12, uiY: -7 }
 });
}

function buildMidLeftRoots(W, H) {
 const x0 = W * 0.044, x1 = W * 0.246;
 const y0 = H * 0.398, y1 = H * 0.618;
 const ch = Math.round(Math.min(24, (y1 - y0) * 0.16));
 const pts = [
  [x0 + ch, y0, 6], [x1 - ch, y0, 6], [x1, y0 + ch, 6], [x1, y1 - ch, 6],
  [x1 - ch, y1, 6], [x0 + ch, y1, 6], [x0, y1 - ch, 6], [x0, y0 + ch, 6]
 ];
 return enrichSlot({
  path: roundedPolyPath(pts),
  box: { x: Math.floor(x0), y: Math.floor(y0), w: Math.ceil(x1 - x0), h: Math.ceil(y1 - y0) },
  anchor: [x1 + 2, (y0 + y1) * 0.5],
  pose: { ry: 17, rx: 0, tz: 14, backX: -13, backY: 6, uiX: 13, uiY: -5 }
 });
}

function buildBotLeftInterests(W, H) {
 const x0 = W * 0.024, y0 = H * 0.658, y1 = H * 0.934;
 const xTopR = W * 0.256, xBotR = W * 0.330;
 const path = [
  `M ${f2(x0 + 24)} ${f2(y0)}`,
  `L ${f2(xTopR - 20)} ${f2(y0)}`,
  `Q ${f2(xTopR + 4)} ${f2(y0)} ${f2(xTopR + 16)} ${f2(y0 + 24)}`,
  `Q ${f2(W * 0.288)} ${f2(H * 0.80)} ${f2(xBotR - 6)} ${f2(y1 - 22)}`,
  `Q ${f2(xBotR + 6)} ${f2(y1)} ${f2(xBotR - 20)} ${f2(y1)}`,
  `L ${f2(x0 + 24)} ${f2(y1)}`,
  `Q ${f2(x0)} ${f2(y1)} ${f2(x0)} ${f2(y1 - 24)}`,
  `L ${f2(x0)} ${f2(y0 + 24)}`,
  `Q ${f2(x0)} ${f2(y0)} ${f2(x0 + 24)} ${f2(y0)} Z`
 ].join(' ');
 return enrichSlot({
  path,
  box: { x: Math.floor(x0), y: Math.floor(y0), w: Math.ceil(xBotR - x0 + 6), h: Math.ceil(y1 - y0) },
  anchor: [xTopR + 10, y0 + H * 0.09],
  pose: { ry: 15, rx: 4.5, tz: 4, backX: -12, backY: 8, uiX: 12, uiY: -7 }
 });
}

function buildTopRightHome(W, H) {
 const x1 = W * 0.976, y0 = H * 0.094, y1 = H * 0.526;
 const xTopL = W * 0.664, xBotL = W * 0.752;
 const path = [
  `M ${f2(xTopL + 20)} ${f2(y0 + H * 0.006)}`,
  `L ${f2(x1 - 24)} ${f2(y0)}`,
  `Q ${f2(x1)} ${f2(y0)} ${f2(x1)} ${f2(y0 + 24)}`,
  `L ${f2(x1)} ${f2(y1 - 26)}`,
  `Q ${f2(x1)} ${f2(y1)} ${f2(x1 - 26)} ${f2(y1)}`,
  `L ${f2(xBotL + 22)} ${f2(y1)}`,
  `Q ${f2(xBotL)} ${f2(y1)} ${f2(xBotL - 6)} ${f2(y1 - 24)}`,
  `Q ${f2(W * 0.738)} ${f2(H * 0.275)} ${f2(xTopL + 10)} ${f2(y0 + H * 0.056)}`,
  `Q ${f2(xTopL - 8)} ${f2(y0 + H * 0.01)} ${f2(xTopL + 20)} ${f2(y0 + H * 0.006)} Z`
 ].join(' ');
 return enrichSlot({
  path,
  box: { x: Math.floor(xTopL - 6), y: Math.floor(y0), w: Math.ceil(x1 - xTopL + 6), h: Math.ceil(y1 - y0) },
  anchor: [xTopL + W * 0.042, y0 + H * 0.14],
  pose: { ry: -15, rx: -4, tz: 8, backX: 12, backY: 8, uiX: -12, uiY: -7 }
 });
}

function buildBotRightFinale(W, H) {
 const x1 = W * 0.958, y0 = H * 0.576, y1 = H * 0.936;
 const xTopL = W * 0.748, xBotL = W * 0.668;
 const path = [
  `M ${f2(xTopL + 20)} ${f2(y0)}`,
  `L ${f2(x1 - 24)} ${f2(y0)}`,
  `Q ${f2(x1)} ${f2(y0)} ${f2(x1)} ${f2(y0 + 24)}`,
  `L ${f2(x1)} ${f2(y1 - 26)}`,
  `Q ${f2(x1)} ${f2(y1)} ${f2(x1 - 26)} ${f2(y1)}`,
  `L ${f2(xBotL + 22)} ${f2(y1)}`,
  `Q ${f2(xBotL - 6)} ${f2(y1)} ${f2(xBotL + 10)} ${f2(y1 - 24)}`,
  `Q ${f2(W * 0.714)} ${f2(H * 0.768)} ${f2(xTopL - 6)} ${f2(y0 + 24)}`,
  `Q ${f2(xTopL + 2)} ${f2(y0)} ${f2(xTopL + 20)} ${f2(y0)} Z`
 ].join(' ');
 return enrichSlot({
  path,
  box: { x: Math.floor(xBotL - 4), y: Math.floor(y0), w: Math.ceil(x1 - xBotL + 4), h: Math.ceil(y1 - y0) },
  anchor: [xBotL + W * 0.04, y1 - H * 0.21],
  pose: { ry: -15, rx: 4.5, tz: 4, backX: 12, backY: 8, uiX: -12, uiY: -7 }
 });
}

export function computeSandboxHubLayout(width, height) {
 const compact = width <= 900;
 const stars = buildTopLeftStars(width, height);
 const roots = buildMidLeftRoots(width, height);
 const interests = buildBotLeftInterests(width, height);
 const home = buildTopRightHome(width, height);
 const finale = buildBotRightFinale(width, height);
 const sw = Math.round(width * 0.58);
 const sh = Math.round(height * 0.90);
 return {
  width,
  height,
  compact,
  sandbox: {
   // 整体下移 3D 雪谷沙盒，给顶部标题介绍、极光幕与升起太阳留出呼吸天际空间
   box: { x: Math.round((width - sw) * 0.5), y: Math.round(height * 0.085), w: sw, h: sh },
   cx: width * 0.5,
   cy: height * 0.55
  },
  podStations: stars.podStations,
  podPos: stars.podStations[0],
  slots: { stars, roots, interests, home, finale }
 };
}
