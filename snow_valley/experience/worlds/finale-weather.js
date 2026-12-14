import { WORLD_METRICS, cssColor, mixColor } from './finale-state.js';

const MAX_LEAVES = 42;
const MAX_SNOW = 90;
const MAX_RAIN = 120;
const RAIN_TILT = 0.25;
const DECK_SPLASHES = 34;
const STORM_MIN_RAIN = 0.35;

function createLeafShape() {
    return new Path2D('M0 1 L-.13 .42 L-.72 .52 L-.48 .14 L-.95 -.12 L-.53 -.27 L-.62 -.74 L-.23 -.51 L0 -1 L.23 -.51 L.62 -.74 L.53 -.27 L.95 -.12 L.48 .14 L.72 .52 L.13 .42 Z');
}

function drawLeaves(context, { payload, particles, shape, count, depth }) {
    const { state, frame } = payload;
    for (let i = 0; i < count; i++) {
        const leaf = particles[i];
        if (leaf.depth !== depth)
            continue;
        const near = leaf.depth === 2;
        if (near && leaf.x > 0.13 && leaf.x < 0.90 && leaf.y < 0.88)
            continue;
        const size = frame.height * (leaf.depth === 0 ? 0.0045 : near ? 0.021 : 0.010);
        context.save();
        context.translate(leaf.x * frame.width, leaf.y * frame.height);
        context.rotate(leaf.angle + Math.sin(frame.time * 0.8 + leaf.phase) * 0.18);
        context.scale(size * (0.25 + 0.75 * Math.abs(Math.cos(frame.time * 0.65 + leaf.phase))), size);
        context.fillStyle = cssColor(mixColor([0.48, 0.055, 0.09], state.palette.accent, leaf.depth === 0 ? 0.04 : 0.16), near ? 0.32 : leaf.depth === 0 ? 0.56 : 0.78);
        context.fill(shape);
        if (leaf.depth === 1) {
            context.strokeStyle = cssColor(mixColor([1, 0.58, 0.25], state.palette.accent, 0.35), 0.55);
            context.lineWidth = 0.055;
            context.stroke(shape);
            context.beginPath();
            context.moveTo(0, 0.8);
            context.lineTo(0, -0.70);
            context.stroke();
        }
        if (near) {
            context.translate(0.06, 0.03);
            context.globalAlpha = 0.22;
            context.fill(shape);
        }
        context.restore();
    }
}

function drawSnow(context, { payload, particles, count, depth }) {
    const { state, frame } = payload;
    context.beginPath();
    for (let i = 0; i < count; i++) {
        const flake = particles[i];
        if (flake.depth !== depth)
            continue;
        const size = 0.55 + depth * 0.7;
        context.rect(flake.x * frame.width, flake.y * frame.height, size, size * 1.35);
    }
    context.fillStyle = cssColor(mixColor(state.palette.light, [0.94, 0.98, 1], 0.8), 0.24 + depth * 0.18);
    context.fill();
}

function getRainColor(state) {
    const cool = mixColor([0.58, 0.75, 0.95], [0.78, 0.65, 0.96], state.style.violet * 0.72);
    return mixColor(cool, state.palette.light, 0.36);
}

// Feathered volumetric lantern mist projected ahead of the cruiser pod (zero hard polygon edges).
function drawPodRainBeam(context, { state, frame }) {
    const rain = state.weather.rain;
    if (rain <= 0.15)
        return;
    const { width: w, height: h } = frame;
    const podX = state.motion.shipX * w + h * 0.016;
    const podY = h * WORLD_METRICS.deckHeight - h * WORLD_METRICS.shipRadius - 4;
    const reach = h * (0.25 + rain * 0.09);
    const beamColor = mixColor(state.palette.accent, [0.92, 0.86, 1], 0.38 + state.style.violet * 0.35);

    context.save();
    context.translate(podX, podY);
    context.rotate(-0.07);
    // Soft outer diffused mist ellipse + focused inner lantern glow.
    context.save();
    context.scale(1, 0.28);
    const outer = context.createRadialGradient(reach * 0.30, 0, h * 0.01, reach * 0.42, 0, reach * 0.78);
    outer.addColorStop(0, cssColor(beamColor, 0.18 * rain));
    outer.addColorStop(0.45, cssColor(beamColor, 0.08 * rain));
    outer.addColorStop(1, cssColor(beamColor, 0));
    context.fillStyle = outer;
    context.beginPath();
    context.arc(reach * 0.42, 0, reach * 0.78, 0, Math.PI * 2);
    context.fill();
    context.restore();

    context.save();
    context.scale(1, 0.14);
    const inner = context.createRadialGradient(h * 0.02, 0, 0, reach * 0.22, 0, reach * 0.56);
    inner.addColorStop(0, cssColor([1, 0.96, 0.88], 0.24 * rain));
    inner.addColorStop(0.42, cssColor(beamColor, 0.11 * rain));
    inner.addColorStop(1, cssColor(beamColor, 0));
    context.fillStyle = inner;
    context.beginPath();
    context.arc(reach * 0.22, 0, reach * 0.56, 0, Math.PI * 2);
    context.fill();
    context.restore();
    context.restore();
}

function drawRainStreaks(context, { payload, particles, count, depth }) {
    const { state, frame } = payload;
    const { width: w, height: h, time } = frame;
    const rain = state.weather.rain;
    const storm = state.lighting.storm[2];
    const tilt = RAIN_TILT + Math.sin(time * 0.36) * 0.036;
    const baseColor = getRainColor(state);
    const tipColor = mixColor(baseColor, [0.95, 0.99, 1], 0.56);
    const litColor = mixColor(state.palette.accent, [1, 0.94, 0.84], 0.48);
    const podX = state.motion.shipX * w;
    const deckY = WORLD_METRICS.deckHeight * h;

    const lengthScale = depth === 0 ? 0.030 : depth === 1 ? 0.068 : 0.128;
    context.beginPath();
    for (let i = 0; i < count; i++) {
        const drop = particles[i];
        if (drop.depth !== depth)
            continue;
        if (depth === 2 && drop.x < 0.38 && drop.y < 0.46)
            continue;
        const len = h * lengthScale * drop.scale;
        const x = drop.x * w;
        const y = drop.y * h;
        context.moveTo(x, y);
        context.lineTo(x - len * tilt, y + len);
    }
    const baseAlpha = depth === 0 ? 0.11 + rain * 0.15 : depth === 1 ? 0.14 + rain * 0.15 : 0.10 + rain * 0.13;
    context.strokeStyle = cssColor(baseColor, Math.min(0.62, baseAlpha + storm * 0.16));
    context.lineWidth = depth === 0 ? 0.55 : depth === 1 ? 0.72 : 1.45;
    context.stroke();

    if (depth !== 1)
        return;

    // Single crisp leading-tip pass + lantern-lit pass keeps Canvas 2D stroke count minimal for 60fps.
    context.beginPath();
    for (let i = 0; i < count; i++) {
        const drop = particles[i];
        if (drop.depth !== 1)
            continue;
        const len = h * lengthScale * drop.scale;
        const x = drop.x * w;
        const y = drop.y * h;
        context.moveTo(x - len * tilt * 0.56, y + len * 0.56);
        context.lineTo(x - len * tilt, y + len);
    }
    context.strokeStyle = cssColor(tipColor, Math.min(0.66, 0.20 + rain * 0.22 + storm * 0.16));
    context.lineWidth = 0.95;
    context.stroke();

    // Streaks passing through the cruiser lantern mist & bridge deck catch warm/accent shimmer.
    context.beginPath();
    for (let i = 0; i < count; i++) {
        const drop = particles[i];
        if (drop.depth !== 1)
            continue;
        const x = drop.x * w;
        const y = drop.y * h;
        const inBeam = x > podX - h * 0.02 && x < podX + h * 0.30 && y > deckY - h * 0.13 && y < deckY + h * 0.03;
        const nearDeck = y > deckY - h * 0.055 && y < deckY + h * 0.012;
        if (!inBeam && !nearDeck)
            continue;
        const len = h * lengthScale * drop.scale * 0.56;
        context.moveTo(x - len * tilt * 0.40, y + len * 0.40);
        context.lineTo(x - len * tilt, y + len);
    }
    context.strokeStyle = cssColor(litColor, Math.min(0.76, 0.26 + rain * 0.32));
    context.lineWidth = 1.15;
    context.stroke();
}

function drawRainImpacts(context, { state, frame }) {
    const rain = state.weather.rain;
    if (rain <= 0.12)
        return;
    const { width: w, height: h, time } = frame;
    const deck = h * WORLD_METRICS.deckHeight;
    const podX = state.motion.shipX * w;
    const podR = h * WORLD_METRICS.shipRadius;
    const sheenColor = mixColor(getRainColor(state), state.palette.accent, 0.38);

    // Subtle wet specular glint along the suspension deck rail.
    context.beginPath();
    context.moveTo(0, deck - 1);
    context.lineTo(w, deck - 1);
    context.strokeStyle = cssColor(sheenColor, 0.20 + rain * 0.24);
    context.lineWidth = 1.5;
    context.stroke();

    // Organic asymmetric micro-spray droplets & contact beads along the deck and pod dome.
    const splashCount = Math.max(12, Math.round(DECK_SPLASHES * rain));
    context.fillStyle = cssColor(mixColor(sheenColor, [1, 1, 1], 0.56), 0.34 + rain * 0.38);
    context.beginPath();
    for (let i = 0; i < splashCount; i++) {
        const phase = (time * (3.0 + (i % 5) * 0.46) + i * 0.237) % 1;
        if (phase > 0.36)
            continue;
        const t = phase / 0.36;
        const arc = Math.sin(t * Math.PI);
        const x = ((i * 0.0713 + Math.sin(i * 5.87) * 0.045 + 1) % 1) * w;
        const leftX = x - (1.4 + t * 5.4);
        const leftY = deck - 1.5 - arc * (2.6 + (i % 3) * 1.4);
        const rightX = x + (1.2 + t * 4.2);
        const rightY = deck - 1.5 - arc * (2.0 + ((i + 1) % 3) * 1.3);
        const size = (1 - t * 0.55) * 1.45;
        context.rect(leftX, leftY, size, size);
        context.rect(rightX, rightY, size * 0.9, size * 0.9);
        if (t < 0.45)
            context.rect(x - 1.2, deck - 2.2, 2.4, 1.0);
    }
    const podTop = deck - podR * 2 - 2;
    for (let i = 0; i < 6; i++) {
        const phase = (time * (3.4 + i * 0.37) + i * 0.23) % 1;
        if (phase > 0.34)
            continue;
        const t = phase / 0.34;
        const arc = Math.sin(t * Math.PI);
        const offset = (i - 2.5) * podR * 0.32;
        const baseY = podTop + Math.abs(offset) * 0.24;
        const s = (1 - t * 0.5) * 1.35;
        context.rect(podX + offset - t * 3.8, baseY - arc * 4.0, s, s);
        context.rect(podX + offset + t * 3.2, baseY - arc * 3.2, s * 0.85, s * 0.85);
    }
    context.fill();
}

function drawRain(context, options) {
    if (!options.count)
        return;
    if (options.depth === 1)
        drawPodRainBeam(context, options.payload);
    drawRainStreaks(context, options);
    if (options.depth === 1)
        drawRainImpacts(context, options.payload);
}

function updateRain(particles, { count, frame, random }) {
    const tilt = RAIN_TILT + Math.sin(frame.time * 0.36) * 0.036;
    for (let i = 0; i < count; i++) {
        const drop = particles[i];
        const speed = (drop.depth === 0 ? 0.68 : drop.depth === 1 ? 1.15 : 1.62) * drop.scale;
        drop.x -= frame.delta * speed * tilt * 0.86;
        drop.y += frame.delta * speed;
        if (drop.y > 1.08) {
            drop.y = -0.06 - random() * 0.08;
            drop.x = random() * 1.26;
        }
        if (drop.x < -0.08)
            drop.x = 1.14;
    }
}

function updateStorm(stormState, { state, delta, random }) {
    const eligible = !state.motion.reduced && state.weather.rain >= STORM_MIN_RAIN && state.style.dawn < 0.45 && state.style.cosmos < 0.65;
    if (!eligible) {
        state.lighting.storm[2] *= Math.exp(-delta * 7);
        if (state.lighting.storm[2] < 0.002)
            state.lighting.storm[2] = 0;
        return;
    }
    stormState.clock += delta;
    if (stormState.age >= 0) {
        stormState.age += delta;
        const t = stormState.age;
        const first = Math.exp(-Math.pow((t - 0.055) / 0.042, 2)) * 0.58;
        const second = Math.exp(-Math.pow((t - 0.20) / 0.082, 2)) * 0.98;
        const tail = t > 0.20 ? Math.exp(-(t - 0.20) * 4.8) * 0.38 : 0;
        const strength = (0.58 + 0.42 * state.weather.rain) * stormState.power;
        state.lighting.storm[2] = Math.min(1, Math.max(first, second, tail) * strength);
        if (t > 0.95) {
            stormState.age = -1;
            state.lighting.storm[2] = 0;
        }
        return;
    }
    if (stormState.clock >= stormState.next) {
        stormState.age = 0;
        stormState.power = 0.74 + random() * 0.26;
        state.lighting.storm[0] = 0.20 + random() * 0.64;
        state.lighting.storm[1] = 0.46 + random() * 0.16;
        const cadence = 6.5 - state.weather.rain * 2.4;
        stormState.next = stormState.clock + Math.max(3.4, cadence) + random() * 3.2;
    }
}

// One bounded weather system owns precipitation, its three render phases, storm bloom and snow mass.
export function createWeather(state) {
    let seed = 61091, disposed = false;
    const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    const leafShape = createLeafShape();
    const leaves = Array.from({ length: MAX_LEAVES }, (_, i) => ({ x: random() * 1.12, y: random() * 1.1 - 0.12, depth: i % 14 === 0 ? 2 : i % 3 === 0 ? 0 : 1, angle: random() * 6.28, phase: random() * 6.28, spin: (random() - 0.5) * 1.2 }));
    const snow = Array.from({ length: MAX_SNOW }, (_, i) => ({ x: random(), y: random(), depth: i % 3, phase: random() * 6.28 }));
    const rain = Array.from({ length: MAX_RAIN }, (_, i) => ({
        x: random() * 1.24,
        y: random() * 1.14 - 0.06,
        depth: i % 7 === 0 ? 2 : i % 2 === 0 ? 0 : 1,
        scale: 0.76 + random() * 0.60
    }));
    const stormState = { clock: 0, next: 3.0, age: -1, power: 1 };

    const rainCount = () => Math.round(MAX_RAIN * state.weather.rain);
    const leafCount = () => Math.round(MAX_LEAVES * state.weather.leaves);
    const snowCount = () => Math.round(MAX_SNOW * state.weather.snow);

    return {
        id: 'weather',
        layers: ['backdrop', 'atmosphere', 'overlay'],
        update({ frame }) {
            if (disposed || frame.delta === 0)
                return;
            const delta = frame.delta;
            updateRain(rain, { count: rainCount(), frame, random });
            updateStorm(stormState, { state, delta, random });
            for (let i = 0, count = leafCount(); i < count; i++) {
                const leaf = leaves[i];
                leaf.x -= delta * (0.012 + leaf.depth * 0.018) * (1 + 0.18 * Math.sin(frame.time * 0.32 + leaf.phase));
                leaf.y += delta * (0.014 + leaf.depth * 0.011) + Math.sin(frame.time * 0.7 + leaf.phase) * delta * 0.004;
                leaf.angle += delta * leaf.spin;
                if (leaf.x < -0.12 || leaf.y > 1.14) {
                    leaf.x = 0.8 + random() * 0.34;
                    leaf.y = -0.08 - random() * 0.20;
                }
            }
            for (let i = 0, count = snowCount(); i < count; i++) {
                const flake = snow[i];
                flake.x -= delta * (0.016 + flake.depth * 0.015) + Math.sin(frame.time * 0.6 + flake.phase) * delta * 0.007;
                flake.y += delta * (0.035 + flake.depth * 0.035);
                if (flake.y > 1.04) {
                    flake.y = -0.04;
                    flake.x = random() * 1.08;
                }
                if (flake.x < -0.04)
                    flake.x = 1.04;
            }
            const pile = state.weather.snowPile;
            const snowfall = Math.max(0, (state.weather.snow - 0.5) * 2);
            const dawnHeat = state.style.dawn * (1 - Math.min(1, snowfall * state.style.aurora) * 0.72);
            const growth = snowfall * 0.40 * (1 - dawnHeat) * (1 - pile);
            const melt = 0.015 + dawnHeat * 0.14 + Math.max(0, 0.5 - state.weather.snow) * 0.04;
            state.weather.snowPile = Math.max(0, Math.min(1, pile + (growth - melt) * delta));
        },
        render(payload, layer) {
            const depth = layer === 'backdrop' ? 0 : layer === 'overlay' ? 2 : 1;
            drawLeaves(payload.context, { payload, particles: leaves, shape: leafShape, count: leafCount(), depth });
            drawRain(payload.context, { payload, particles: rain, count: rainCount(), depth });
            drawSnow(payload.context, { payload, particles: snow, count: snowCount(), depth });
        },
        inspect() {
            return { leaves: leafCount(), snow: snowCount(), rain: rainCount(), maxRain: MAX_RAIN, maxLeaves: MAX_LEAVES, maxSnow: MAX_SNOW, snowPile: state.weather.snowPile, stormIntensity: state.lighting.storm[2] };
        },
        dispose() {
            disposed = true;
            leaves.length = 0;
            snow.length = 0;
            rain.length = 0;
            state.lighting.storm[2] = 0;
        }
    };
}
