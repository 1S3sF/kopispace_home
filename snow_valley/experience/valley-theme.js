// 雪夜：参考写实电影画面调色。雪不是纯白而是灰蓝，岩石为深板岩色，整体低饱和，远处被蓝灰雾吞没。
const snow = {
 sky: 0x111a29, haze: 0x36435a, fog: .0058,
 snow: 0x9eacc2, rock: 0x1c2230, ice: 0x2c3c50,
 terrainShade: 0x1b2436, snowGlow: 0xffa262, rootRed: 0xa24a50, smoke: 0xb8a493, coat: 0x374359, canopySnow: 0x8d9bb2,
 pine: 0x121821, pineVariation: 0x334050, bark: 0x2b1d1c,
 // 红杉：深红褐（原来是饱和的正红枫色）
 maple: [0x4f1a1e, 0x6f2328, 0x8b2f30, 0x3e1719],
 timber: 0x473028, roof: 0xb6c8d7, glass: 0xffbf72,
 stone: 0x56667f, root: 0x8fcad2, beacon: 0xa4eedb,
 aurora: [0x4ce3ba, 0x9284e6], stars: 0xc6ddff, flakes: 0xdfe7f2,
 groundLight: 0x3a3e52, skyLight: 0xa6b8d6, moon: 0xb8c6e0,
 snowfall: [
  { count: 1320, bounds: [64,40,72], size: .40, opacity: .77, speed: [2.2,3.8], nearFade: 3.6 },
  { count: 800, bounds: [145,72,155], size: .68, opacity: .41, speed: [1.4,2.4], nearFade: 6 },
  // 镜头前的大片失焦雪花（景深光斑）
  { count: 70, bounds: [16,11,16], size: 1.7, opacity: .2, speed: [.55,1.05], nearFade: .5 }
 ],
 // 极光：更柔、更散的一大片青绿光带，饱和度和亮度都压低
 auroraSky: {
  radius: 440,
  center: [0, -18, -35],
  colors: [0x5fd4b0, 0x3fb2a6, 0x3f7db4, 0x6f68b8, 0x8f72b8],
  strength: .72,
  speed: .07
 },
 redwood: { crownScale: 1.18, warmth: 0xffb875, warmPower: 29, warmRange: 12,
  foliageGlow: .19, leaves: 42, leafSize: .14, fallSpeed: .035 },
 lighting: { ambient: 1.1, moon: 2.55, cabin: 62, roots: 19, moonPosition: [-75, 65, -40] },
 material: { roughness: .91, snowOpacity: .78, auroraOpacity: .76, exposure: .9, glow: .32, heightFog: .46 }
};

// 紫绘：像“紫色时刻”的电影调色，而不是高饱和的平涂。整体降饱和、拉开明暗：
// 雪是近白的淡紫、阴影是深靛、远处是灰紫的雾；窗灯与灯笼保留琥珀暖色，和冷紫形成对比。
const violet = {
 ...snow, sky:0x1d1037, haze:0x5a417c, fog:.0052,
 terrainShade:0x1d1334, rock:0x4d3a74, snow:0xd8c6f0,
 ridgeHighlight:0xf1e6ff, inkLine:0x140520,
 pine:0x180f2a, pineVariation:0x42315e, timber:0x2d1f30,
 roof:0xb7a6d4, glass:0xffc07a, snowGlow:0xffa46c, smoke:0xb3a3cc,
 bark:0x24151f, maple:[0x5e1631,0x7d1f40,0x983052,0x46112a],
 canopySnow:0xc9b9e4, root:0xc9a6ef, stone:0x4b3c66, beacon:0xeedcff,
 flakes:0xece4fb, stars:0xefe8ff, skyLight:0xb6a0ea, groundLight:0x2f2149, moon:0xdac8f8,
 auroraSky:{...snow.auroraSky,colors:[0xe48ee8,0xb882ec,0x7d62d4,0x5046ac,0x8fd8e2]},
 redwood:{...snow.redwood,warmth:0xffa36e}
};
export const STYLES = {snow,violet};
export const THEME = STYLES.snow;
export const STYLE_IDS = ['snow','violet'];
export const STYLE_META = {
 snow:{name:'写实',english:'FIRST SNOW VALLEY',time:'23:40',status:'23:40 · 写实',caption:'极光在山脊上流动，雪谷亮起一盏暖灯。',toast:'已切换回写实视界。'},
 violet:{name:'紫绘',english:'VIOLET VALLEY',time:'23:40',status:'23:40 · 紫绘',caption:'山谷浸入紫雾画卷，三处地标静候启程。',toast:'已切换至紫绘视界。'}
};

export const VIEWS = {
 // 布局：木屋在前景，红树立在谷中小丘上，光阵在尽头开阔的雪原盆地，一条灯笼小路把三处串起来
 overview: { name:'全景', eye:[4,10,108], aim:[0,31,-70], caption:'沿着灯笼小路，往山谷深处走。' },
 profile: { name:'谷底木屋', english:'THE CABIN', description:'沿暖黄窗灯走进个人档案。', href:'worlds/profile.html',
  anchor:[-15,1,36], marker:[-15,5,36], eye:[-4,8,64], aim:[-16,4,30], caption:'谷底的窗灯始终亮着。' },
 roots: { name:'谷中红树', english:'THE REDWOOD', description:'沿古树的微光根系进入项目空间。', href:'worlds/roots.html',
  anchor:[24,18,-22], marker:[17,33,-21], eye:[9,24,18], aim:[15,27,-24], caption:'谷中小丘上的暗红树冠，背后就是极光。' },
 stars: { name:'极光光阵', english:'THE AURORA GATE', description:'走到山谷尽头，沿光柱进入星空树。', href:'worlds/stars.html',
  anchor:[-6,12.2,-128], marker:[-6,21,-128], eye:[4,19,-98], aim:[-8,40,-225], caption:'山谷尽头，光柱直通极光。' }
};
