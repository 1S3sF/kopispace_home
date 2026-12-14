// 「序章」：首页（序章海报与山谷）的曲子，播放 audio/home-theme.webm（取自参考视频「主页效果.mp4」的配乐：约 91 BPM 的暗色电子律动）。
// 和合成曲一样接在播放器上：解码后无缝循环，尾部 1.5 秒与开头交叉淡化，循环接缝听不出“咔”的一下；
// 起播位置按全站乐曲零点换算，换页回到首页时接着放。
const SRC = new URL('../audio/home-theme.webm', import.meta.url).href;
const CLIP_SEC = 29.84;         // 取用的音频长度：原曲 32.5 秒后开始淡出，避开它；= 循环长度 + 接缝
const SEAM_SEC = 1.5;           // 循环接缝的交叉淡化长度
const LOOP_SEC = CLIP_SEC - SEAM_SEC;   // 28.34 秒：按节拍包络与开头最吻合的位置

// 把尾部 SEAM_SEC 秒淡出叠进开头的淡入，得到一段首尾相接的循环
function buildLoop(ctx, source) {
 const rate = source.sampleRate, len = Math.round(LOOP_SEC * rate), seam = Math.round(SEAM_SEC * rate);
 const loop = ctx.createBuffer(source.numberOfChannels, len, rate);
 for (let c = 0; c < source.numberOfChannels; c++) {
  const src = source.getChannelData(c), dst = loop.getChannelData(c);
  dst.set(src.subarray(0, len));
  for (let i = 0; i < seam; i++) {
   const t = i / seam;
   dst[i] = src[i] * Math.sin(t * Math.PI / 2) + src[len + i] * Math.cos(t * Math.PI / 2);
  }
 }
 return loop;
}

export default {
 title: '序章',
 volume: 0.55,
 reverb: { seconds: 1, curve: 3, wet: 0, dry: 1, tone: 8000 },
 sectionSec: LOOP_SEC,
 create({ ctx, dry }) {
  let first = null, source = null, disposed = false;
  const ready = fetch(SRC).then(r => r.arrayBuffer()).then(bytes => ctx.decodeAudioData(bytes));
  ready.then(decoded => {
   if (disposed || !first) return;
   source = ctx.createBufferSource();
   source.buffer = buildLoop(ctx, decoded);
   source.loop = true;
   source.connect(dry);
   const at = Math.max(first.at, ctx.currentTime + 0.05);
   source.start(at, ((at - first.nominal) % LOOP_SEC + LOOP_SEC) % LOOP_SEC);
  });
  return {
   // 播放器每段调用一次；循环音频只需要第一次的时刻来定起播位置
   play(index, at, nominal) { first ??= { at, nominal }; },
   dispose() { disposed = true; source?.stop(); }
  };
 }
};
