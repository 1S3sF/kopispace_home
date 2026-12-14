import { applyTearState, resetTear } from './interest-tear.js';

const AUTO_ZIP_MS = 270;
const PACK_DROP_MS = 560;
const DEAL_MS = 900;
const DEAL_STAGGER_MS = 52;
const TURN_HALF_MS = 185;
const COSMIC_DEVOUR_MS = 440;
const COSMIC_REVEAL_MS = 220;
const SHOWCASE_MS = 1040;
const SHOWCASE_RARE_MS = 740;
const EASE_OUT = 'cubic-bezier(.16,.84,.28,1)';
const EASE_DEAL = 'cubic-bezier(.18,.88,.24,1)';

const activeStageReveals = new Map();
let stageRevealSeq = 0;

function syncStageReveal(stage) {
  if (!stage) return;
  let winner = null;
  for (const entry of activeStageReveals.values()) {
    if (entry.stage !== stage) continue;
    if (!winner || entry.priority >= winner.priority) winner = entry;
  }
  if (winner) {
    stage.dataset.revealFx = winner.mode;
    document.body.dataset.revealFx = winner.mode;
    document.body.style.setProperty('--fx-x', `${winner.x.toFixed(1)}px`);
    document.body.style.setProperty('--fx-y', `${winner.y.toFixed(1)}px`);
  } else {
    delete stage.dataset.revealFx;
    delete document.body.dataset.revealFx;
  }
}

function setStageReveal(token, { stage, mode, priority, origin }) {
  if (!stage) return;
  activeStageReveals.set(token, {
    stage,
    mode,
    priority,
    x: origin.x,
    y: origin.y,
  });
  syncStageReveal(stage);
}

function releaseStageReveal(token, stage) {
  if (!activeStageReveals.delete(token)) return;
  syncStageReveal(stage);
}

const RARITY_SPARKS = {
  cosmic: ['#8bf2e6', '#d4b8ff', '#ffffff', '#f8dc9a'],
  golden: ['#f8d88a', '#fff4cc', '#e8a84a', '#ffffff'],
};

const FLIGHT = {
  fanRatio: 0.64,
  maxFanWidth: 112,
  fanLift: 68,
  fanSlope: 16,
  startScale: 0.24,
  fanAngle: 13.5,
  fanScale: 0.74,
  spreadOffset: 0.34,
  holdOffset: 0.52,
  settleOffset: 0.87,
  settleLift: -10,
  settleScale: 1.035,
  originLift: 2,
};

const TURN = {
  perspective: 900,
  lift: -8,
  angle: 88,
  narrowQuery: '(max-width: 700px), (max-height: 500px)',
  narrowLift: -5,
  wideLift: -20,
  narrowScale: 1.06,
  wideScale: 1.15,
  rareScale: 1.10,
  showcaseStart: 0.22,
  showcaseHold: 0.72,
};

async function play(node, { frames, timing }, signal) {
  if (signal.aborted) return;
  const animation = node.animate(frames, timing);
  const stop = () => animation.cancel();
  signal.addEventListener('abort', stop, { once: true });
  try {
    await animation.finished;
  } catch (error) {
    if (!signal.aborted || error.name !== 'AbortError') throw error;
  } finally {
    signal.removeEventListener('abort', stop);
  }
}

function center(rect) {
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

function autoZipTear({ pack, rect, direction, fx }, signal) {
  return new Promise(resolve => {
    if (signal.aborted) { resolve(); return; }
    pack.dataset.tearing = 'true';
    const start = performance.now();
    let lastSparkStep = -1;
    let rafId = 0;

    const abortHandler = () => {
      if (rafId) cancelAnimationFrame(rafId);
      resetTear(pack);
      resolve();
    };
    signal.addEventListener('abort', abortHandler, { once: true });

    function frame(now) {
      if (signal.aborted) return;
      const raw = Math.min(1, (now - start) / AUTO_ZIP_MS);
      const eased = 1 - Math.pow(1 - raw, 2.2);
      applyTearState(pack, { progress: eased, direction, jitter: raw < 0.96 });
      const step = Math.floor(eased * 9);
      if (fx && step > lastSparkStep) {
        lastSparkStep = step;
        const tearX = direction === 'rtl' ? 1 - eased : eased;
        fx.emitRipSparks({
          clientX: rect.left + rect.width * tearX,
          clientY: rect.top,
          direction,
          progress: eased,
        });
      }
      if (raw < 1) {
        rafId = requestAnimationFrame(frame);
      } else {
        signal.removeEventListener('abort', abortHandler);
        delete pack.dataset.tearing;
        pack.dataset.torn = 'true';
        applyTearState(pack, { progress: 1, direction, jitter: false });
        resolve();
      }
    }
    rafId = requestAnimationFrame(frame);
  });
}

async function launchTornFlap(pack, direction, signal) {
  const flap = pack.querySelector('.tear-flap');
  if (!flap) return;
  const sign = direction === 'rtl' ? -1 : 1;
  await play(flap, {
    frames: [
      { transform: `perspective(600px) rotateZ(${sign * 24}deg) rotateX(32deg)`, opacity: 1 },
      { transform: `translate(${sign * 96}px, -54px) rotateZ(${sign * 42}deg) rotateX(55deg)`, opacity: 0.96, offset: 0.42 },
      { transform: `translate(${sign * 220}px, 118px) rotateZ(${sign * 148}deg) rotateX(72deg) scale(0.84)`, opacity: 0 },
    ],
    timing: { duration: 640, easing: 'cubic-bezier(.22,.62,.36,1)', fill: 'forwards' },
  }, signal);
}

async function emitRadialSparks({ layer, origin, count, colors, duration }, signal) {
  const bounds = layer.getBoundingClientRect();
  const ox = origin.x - bounds.left;
  const oy = origin.y - bounds.top;
  const sparks = Array.from({ length: count }, (_, index) => {
    const spark = document.createElement('i');
    const size = index % 3 === 0 ? 7 : index % 2 === 0 ? 5 : 4;
    spark.style.left = `${ox}px`;
    spark.style.top = `${oy}px`;
    spark.style.width = `${size}px`;
    spark.style.height = `${size}px`;
    spark.style.setProperty('--spark-color', colors[index % colors.length]);
    return spark;
  });
  layer.append(...sparks);
  try {
    await Promise.all(sparks.map((spark, index) => {
      const angle = (index / count) * Math.PI * 2;
      const distance = 48 + (index * 27) % 118;
      const dx = Math.cos(angle) * distance;
      const dy = Math.sin(angle) * distance;
      return play(spark, {
        frames: [
          { transform: 'translate(0,0) scale(0.25) rotate(0deg)', opacity: 0 },
          { opacity: 1, offset: 0.18 },
          { transform: `translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px) scale(0.1) rotate(150deg)`, opacity: 0 },
        ],
        timing: { delay: 18 + index * 7, duration, easing: EASE_OUT },
      }, signal);
    }));
  } finally {
    sparks.forEach(spark => spark.remove());
  }
}

async function flyCard(card, { origin, index, count, delayBase }, signal) {
  const slot = card.getBoundingClientRect();
  const target = center(slot);
  const offset = index - (count - 1) / 2;
  const fanWidth = Math.min(slot.width * FLIGHT.fanRatio, FLIGHT.maxFanWidth);
  const fanX = origin.x + offset * fanWidth - target.x;
  const fanY = origin.y - target.y - FLIGHT.fanLift + Math.abs(offset) * FLIGHT.fanSlope;
  const start = `translate(${origin.x - target.x}px,${origin.y - target.y + 30}px) scale(${FLIGHT.startScale})`;
  const fan = `translate(${fanX}px,${fanY}px) rotate(${offset * FLIGHT.fanAngle}deg) scale(${FLIGHT.fanScale})`;
  await play(card, {
    frames: [
      { transform: start, opacity: 0 },
      { transform: fan, opacity: 1, offset: FLIGHT.spreadOffset },
      { transform: fan, opacity: 1, offset: FLIGHT.holdOffset },
      { transform: `translate(0,${FLIGHT.settleLift}px) rotate(0deg) scale(${FLIGHT.settleScale})`, opacity: 1, offset: FLIGHT.settleOffset },
      { transform: 'none', opacity: 1 },
    ],
    timing: { delay: delayBase + index * DEAL_STAGGER_MS, duration: DEAL_MS, easing: EASE_DEAL, fill: 'backwards' },
  }, signal);
}

export function canAnimatePack() {
  return !matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export async function performDeal({ pack, deck, layer, fx = null, rippedByDrag = false, direction = 'ltr' }, signal) {
  const rect = pack.getBoundingClientRect();
  const origin = { x: rect.left + rect.width / 2, y: rect.top + FLIGHT.originLift };
  const cards = [...deck.children];
  const zipDelay = rippedByDrag ? 0 : AUTO_ZIP_MS;

  const packFrames = rippedByDrag
    ? [
        { transform: 'perspective(1200px) scale(1.06)', opacity: 1 },
        { transform: 'perspective(1200px) translateY(8px) scale(1.09)', opacity: 0.96, offset: 0.24 },
        { transform: 'translateY(48px) scale(0.84)', opacity: 0, offset: 0.9 },
        { transform: 'translateY(56px) scale(0.8)', opacity: 0 },
      ]
    : [
        { transform: 'perspective(1200px) rotateY(-4deg) rotateZ(-1.5deg) scale(1)', opacity: 1 },
        { transform: 'perspective(1200px) rotateY(0deg) rotateZ(0deg) scale(1.06)', opacity: 1, offset: 0.42 },
        { transform: 'translateY(46px) scale(0.84)', opacity: 0, offset: 0.92 },
        { transform: 'translateY(56px) scale(0.8)', opacity: 0 },
      ];

  const packAnim = play(pack, {
    frames: packFrames,
    timing: { duration: zipDelay + PACK_DROP_MS, easing: 'cubic-bezier(.22,.72,.28,1)', fill: 'forwards' },
  }, signal);

  const sequence = async () => {
    if (!rippedByDrag) {
      await autoZipTear({ pack, rect, direction, fx }, signal);
      if (signal.aborted) return;
    }

    if (layer) {
      const bounds = layer.getBoundingClientRect();
      layer.style.setProperty('--burst-x', `${origin.x - bounds.left}px`);
      layer.style.setProperty('--burst-y', `${origin.y - bounds.top}px`);
    }

    if (fx) {
      fx.triggerTearBurst({ originClientX: origin.x, originClientY: origin.y, direction });
    }

    await Promise.all([
      launchTornFlap(pack, direction, signal),
      ...cards.map((card, index) => flyCard(card, { origin, index, count: cards.length, delayBase: 85 }, signal)),
    ]);
  };

  try {
    await Promise.all([packAnim, sequence()]);
  } finally {
    resetTear(pack);
  }
}

async function featureCard({ card, layer, tier }, signal) {
  const narrow = matchMedia(TURN.narrowQuery).matches;
  const isLegendary = tier === 'cosmic';
  const scale = narrow ? TURN.narrowScale : (isLegendary ? TURN.wideScale : TURN.rareScale);
  const lift = narrow ? TURN.narrowLift : (isLegendary ? TURN.wideLift : -14);
  const peak = `translateY(${lift - (isLegendary ? 4 : 2)}px) scale(${(scale + (isLegendary ? 0.025 : 0.015)).toFixed(3)})`;
  const lifted = `translateY(${lift}px) scale(${scale})`;
  card.dataset.featured = tier;
  const tasks = [
    play(card, {
      frames: [
        { transform: 'none' },
        { transform: peak, offset: TURN.showcaseStart },
        { transform: lifted, offset: TURN.showcaseHold },
        { transform: 'none' },
      ],
      timing: { duration: isLegendary ? SHOWCASE_MS : SHOWCASE_RARE_MS, easing: 'cubic-bezier(.22,.82,.26,1)' },
    }, signal),
  ];
  if (layer && RARITY_SPARKS[tier]) {
    tasks.push(emitRadialSparks({
      layer,
      origin: center(card.getBoundingClientRect()),
      count: isLegendary ? 24 : 16,
      colors: RARITY_SPARKS[tier],
      duration: isLegendary ? 760 : 580,
    }, signal));
  }
  try {
    await Promise.all(tasks);
  } finally {
    delete card.dataset.featured;
  }
}

export async function flipCard({ card, reveal, rare, tier, layer, fx = null, stage = null }, signal) {
  const back = card.querySelector('.card-back');
  const front = card.querySelector('.card-front');
  const showcaseTier = tier || (rare ? 'cosmic' : '');
  const isCosmic = showcaseTier === 'cosmic';
  const isGolden = showcaseTier === 'golden';
  const origin = center(card.getBoundingClientRect());
  const token = ++stageRevealSeq;
  card.dataset.turning = 'true';
  try {
    if (isCosmic) {
      setStageReveal(token, { stage, mode: 'cosmic-devour', priority: 2, origin });
      fx?.triggerCosmicReveal({ originClientX: origin.x, originClientY: origin.y });
    }
    const backTurn = play(back, {
      frames: [
        { transform: `perspective(${TURN.perspective}px) rotateY(0deg)` },
        { transform: `perspective(${TURN.perspective}px) translateY(${TURN.lift}px) rotateY(${TURN.angle}deg)` },
      ],
      timing: { duration: isCosmic ? COSMIC_DEVOUR_MS : TURN_HALF_MS, easing: isCosmic ? 'cubic-bezier(.55,0,.85,.28)' : 'ease-in', fill: 'forwards' },
    }, signal);

    if (isCosmic) {
      const chargeShake = play(card, {
        frames: [
          { transform: 'translateY(0) scale(1)' },
          { transform: 'translateY(-6px) rotateZ(-2.2deg) scale(1.04)', offset: 0.25 },
          { transform: 'translateY(-10px) rotateZ(2.2deg) scale(1.07)', offset: 0.52 },
          { transform: 'translateY(-14px) rotateZ(-1.2deg) scale(1.09)', offset: 0.78 },
          { transform: 'translateY(-12px) scale(1.04)' },
        ],
        timing: { duration: COSMIC_DEVOUR_MS, easing: 'ease-in-out' },
      }, signal);
      await Promise.all([backTurn, chargeShake]);
    } else {
      await backTurn;
    }
    if (signal.aborted) return;

    reveal();
    if (isCosmic) {
      card.dataset.featured = 'cosmic';
      setStageReveal(token, { stage, mode: 'cosmic-burst', priority: 2, origin });
    } else if (isGolden) {
      card.dataset.featured = 'golden';
      setStageReveal(token, { stage, mode: 'golden-glow', priority: 1, origin });
      fx?.triggerGoldenReveal({ originClientX: origin.x, originClientY: origin.y });
    }

    const frontTurn = play(front, {
      frames: [
        { transform: `perspective(${TURN.perspective}px) translateY(${TURN.lift}px) rotateY(${-TURN.angle}deg)` },
        { transform: `perspective(${TURN.perspective}px) rotateY(0deg)` },
      ],
      timing: { duration: isCosmic ? COSMIC_REVEAL_MS : TURN_HALF_MS, easing: 'cubic-bezier(.16,.88,.24,1)' },
    }, signal);

    if (isCosmic || isGolden) {
      await Promise.all([frontTurn, featureCard({ card, layer, tier: showcaseTier }, signal)]);
    } else {
      await frontTurn;
    }
  } finally {
    releaseStageReveal(token, stage);
    delete card.dataset.featured;
    delete card.dataset.turning;
  }
}
