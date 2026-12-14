import { cssColor, mixColor, getCloudHorizon } from './finale-state.js';

const MAX_METEORS = 10;
const MAX_AFTERGLOW = 10;
const MAX_DUST = 64;
const MAX_BLOOMS = 6;

function getMeteorColors(meteor, state) {
    const violet = state.style.violet;
    if (meteor.warm) {
        return {
            core: [1, 0.97, 0.88],
            mid: [1, 0.76, 0.36],
            outer: mixColor([0.96, 0.42, 0.22], [0.92, 0.38, 0.66], violet * 0.55)
        };
    }
    return {
        core: [0.95, 0.99, 1],
        mid: mixColor([0.46, 0.90, 1], [0.76, 0.66, 1], violet * 0.45),
        outer: mixColor([0.24, 0.54, 0.96], [0.64, 0.34, 0.96], violet * 0.72)
    };
}

function drawTaperedRibbon(ctx, geometry, { width, gradient, alpha }) {
    const { x, y, dx, dy, nx, ny, span } = geometry;
    const tx = x + dx * span;
    const ty = y + dy * span;
    ctx.beginPath();
    ctx.moveTo(x + nx * width, y + ny * width);
    ctx.lineTo(tx, ty);
    ctx.lineTo(x - nx * width, y - ny * width);
    ctx.closePath();
    ctx.fillStyle = gradient;
    ctx.globalAlpha = alpha;
    ctx.fill();
}

function drawStarGlint(ctx, { x, y, radius, colors, alpha, hero }) {
    const halo = ctx.createRadialGradient(x, y, 0, x, y, radius * (hero ? 5.2 : 3.6));
    halo.addColorStop(0, cssColor(colors.core, 0.95));
    halo.addColorStop(0.24, cssColor(colors.mid, 0.58));
    halo.addColorStop(0.58, cssColor(colors.outer, 0.18));
    halo.addColorStop(1, cssColor(colors.outer, 0));
    ctx.globalAlpha = alpha;
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(x, y, radius * (hero ? 5.2 : 3.6), 0, Math.PI * 2);
    ctx.fill();

    if (hero) {
        const spike = radius * 6.4;
        const cross = radius * 3.4;
        const diag = radius * 2.4;
        ctx.strokeStyle = cssColor(colors.core, 0.86);
        ctx.lineCap = 'round';
        ctx.lineWidth = Math.max(0.85, radius * 0.36);
        ctx.globalAlpha = alpha * 0.82;
        ctx.beginPath();
        ctx.moveTo(x - spike, y);
        ctx.lineTo(x + spike, y);
        ctx.moveTo(x, y - cross);
        ctx.lineTo(x, y + cross);
        ctx.stroke();
        ctx.strokeStyle = cssColor(colors.mid, 0.72);
        ctx.lineWidth = Math.max(0.65, radius * 0.24);
        ctx.globalAlpha = alpha * 0.52;
        ctx.beginPath();
        ctx.moveTo(x - diag, y - diag);
        ctx.lineTo(x + diag, y + diag);
        ctx.moveTo(x - diag, y + diag);
        ctx.lineTo(x + diag, y - diag);
        ctx.stroke();
    }

    ctx.globalAlpha = alpha;
    ctx.fillStyle = cssColor([1, 1, 1], 0.98);
    ctx.beginPath();
    ctx.arc(x, y, Math.max(1.1, radius * 0.72), 0, Math.PI * 2);
    ctx.fill();
}

function drawMeteor(ctx, meteor, frame, state) {
    const x = meteor.x * frame.width;
    const y = meteor.y * frame.height;
    const vxPx = meteor.vx * frame.width;
    const vyPx = meteor.vy * frame.height;
    const pixelSpeed = Math.hypot(vxPx, vyPx) || 1;
    const ux = vxPx / pixelSpeed;
    const uy = vyPx / pixelSpeed;
    const nx = -uy;
    const ny = ux;
    const growth = Math.min(1, 0.35 + meteor.age * 2.4);
    const length = meteor.length * frame.height * growth;
    const dx = -ux * length;
    const dy = -uy * length;
    const colors = getMeteorColors(meteor, state);
    const flicker = 0.92 + 0.12 * Math.sin(meteor.age * 38 + meteor.seed * 19);
    const flare = meteor.hero ? Math.sin(Math.min(1, meteor.age * 1.15) * Math.PI * 0.75) * 0.32 + 0.85 : 0.95;
    const alpha = Math.max(0, Math.min(1, meteor.alpha * flicker));
    const width = meteor.width * flare;
    const geometry = { x, y, dx, dy, nx, ny };

    const auraGrad = ctx.createLinearGradient(x + dx, y + dy, x, y);
    auraGrad.addColorStop(0, cssColor(colors.outer, 0));
    auraGrad.addColorStop(0.55, cssColor(colors.outer, 0.18));
    auraGrad.addColorStop(0.86, cssColor(colors.mid, 0.34));
    auraGrad.addColorStop(1, cssColor(colors.core, 0.45));
    drawTaperedRibbon(ctx, { ...geometry, span: 1.0 }, { width: width * 3.1, gradient: auraGrad, alpha: alpha * 0.72 });

    const bodyGrad = ctx.createLinearGradient(x + dx * 0.92, y + dy * 0.92, x, y);
    bodyGrad.addColorStop(0, cssColor(colors.mid, 0));
    bodyGrad.addColorStop(0.42, cssColor(colors.mid, 0.38));
    bodyGrad.addColorStop(0.80, cssColor(colors.core, 0.84));
    bodyGrad.addColorStop(1, 'rgba(255,255,255,0.98)');
    drawTaperedRibbon(ctx, { ...geometry, span: 0.92 }, { width: width * 1.05, gradient: bodyGrad, alpha });

    const spineGrad = ctx.createLinearGradient(x + dx * 0.52, y + dy * 0.52, x, y);
    spineGrad.addColorStop(0, cssColor(colors.core, 0));
    spineGrad.addColorStop(1, 'rgba(255,255,255,1)');
    drawTaperedRibbon(ctx, { ...geometry, span: 0.52 }, { width: width * 0.44, gradient: spineGrad, alpha });

    drawStarGlint(ctx, { x, y, radius: width, colors, alpha, hero: meteor.hero });
    ctx.globalAlpha = 1;
}

function drawAfterglows(ctx, afterglows, frame) {
    for (const trail of afterglows) {
        const ratio = Math.max(0, trail.life / trail.duration);
        const fade = ratio * ratio;
        const drift = (1 - ratio) * frame.width * 0.012;
        const x0 = trail.x0 * frame.width + drift;
        const y0 = trail.y0 * frame.height;
        const x1 = trail.x1 * frame.width + drift * 0.6;
        const y1 = trail.y1 * frame.height;
        const grad = ctx.createLinearGradient(x0, y0, x1, y1);
        grad.addColorStop(0, cssColor(trail.outer, 0));
        grad.addColorStop(0.45, cssColor(trail.outer, 0.14 * fade));
        grad.addColorStop(0.85, cssColor(trail.mid, 0.24 * fade));
        grad.addColorStop(1, cssColor(trail.mid, 0));
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.strokeStyle = grad;
        ctx.lineCap = 'round';
        ctx.lineWidth = trail.width * (1.2 + (1 - ratio) * 2.4);
        ctx.stroke();
    }
}

function drawBlooms(ctx, blooms, frame) {
    for (const bloom of blooms) {
        const ratio = Math.max(0, bloom.life / bloom.duration);
        const expand = 1 - ratio;
        const x = bloom.x * frame.width;
        const y = bloom.y * frame.height;
        const rx = frame.height * (0.045 + expand * 0.095) * bloom.scale;
        const ry = rx * 0.44;
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(1, ry / rx);
        const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
        grad.addColorStop(0, cssColor(bloom.core, ratio * 0.58));
        grad.addColorStop(0.42, cssColor(bloom.mid, ratio * 0.30));
        grad.addColorStop(1, cssColor(bloom.mid, 0));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }
}

function drawDust(ctx, particles, frame) {
    for (const particle of particles) {
        const ratio = Math.max(0, particle.life / particle.duration);
        const twinkle = 0.65 + 0.35 * Math.sin(particle.life * 22 + particle.seed * 17);
        const alpha = ratio * twinkle * 0.85;
        const x = particle.x * frame.width;
        const y = particle.y * frame.height;
        ctx.fillStyle = cssColor(particle.color, alpha);
        ctx.beginPath();
        ctx.arc(x, y, particle.size, 0, Math.PI * 2);
        ctx.fill();
    }
}

// One bounded emitter owns tiered meteors, ablation sparks, ionized afterglows and cloud-impact blooms.
export function createMeteors(state) {
    const meteors = [];
    const afterglows = [];
    const dust = [];
    const blooms = [];
    let clock = 0, nextMeteor = 0.55, impacts = 0, seed = 9237;
    const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };

    function pushAfterglow(meteor) {
        const colors = getMeteorColors(meteor, state);
        const span = Math.min(1, 0.35 + meteor.age * 2.4) * meteor.length;
        const dirScale = span / (meteor.speed || 1);
        afterglows.push({
            x0: meteor.x - meteor.vx * dirScale * 0.85,
            y0: meteor.y - meteor.vy * dirScale * 0.85,
            x1: meteor.x,
            y1: meteor.y,
            mid: colors.mid,
            outer: colors.outer,
            width: meteor.hero ? 2.4 : 1.1,
            life: meteor.hero ? 1.35 : 0.65,
            duration: meteor.hero ? 1.35 : 0.65
        });
        if (afterglows.length > MAX_AFTERGLOW)
            afterglows.shift();
    }

    function spawnMeteor(point = {}) {
        if (meteors.length >= MAX_METEORS)
            return false;
        const explicit = point.x !== undefined || point.y !== undefined || point.hero === true;
        const hero = explicit ? true : random() < 0.44;
        const vx = hero ? 0.21 + random() * 0.12 : 0.28 + random() * 0.16;
        const vy = hero ? 0.29 + random() * 0.13 : 0.25 + random() * 0.14;
        const warm = point.warm ?? (random() > 0.46);
        meteors.push({
            x: point.x ?? (0.08 + random() * 0.66),
            y: point.y ?? (-0.04 + random() * 0.16),
            vx,
            vy,
            speed: Math.hypot(vx, vy),
            length: hero ? 0.26 + random() * 0.14 : 0.15 + random() * 0.09,
            width: hero ? 2.3 + random() * 0.9 : 1.15 + random() * 0.45,
            hero,
            warm,
            seed: random(),
            sparkTimer: 0,
            alpha: 1,
            impacted: false,
            age: explicit ? 0.22 : 0
        });
        return true;
    }

    function impact(meteor) {
        meteor.impacted = true;
        impacts++;
        pushAfterglow(meteor);
        const colors = getMeteorColors(meteor, state);
        state.lighting.meteor = [meteor.x, meteor.y, meteor.warm ? 1 : 0];
        state.lighting.intensity = meteor.hero ? 1.55 : 1.05;
        blooms.push({
            x: meteor.x,
            y: meteor.y,
            core: colors.core,
            mid: colors.mid,
            scale: meteor.hero ? 1.25 : 0.72,
            life: meteor.hero ? 0.62 : 0.40,
            duration: meteor.hero ? 0.62 : 0.40
        });
        if (blooms.length > MAX_BLOOMS)
            blooms.shift();
        const emberCount = meteor.hero ? 13 : 6;
        for (let i = 0; i < emberCount && dust.length < MAX_DUST; i++) {
            const duration = 0.75 + random() * 0.95;
            const spread = (random() - 0.5) * (meteor.hero ? 0.055 : 0.032);
            dust.push({
                x: meteor.x + (random() - 0.5) * 0.008,
                y: meteor.y + (random() - 0.5) * 0.006,
                vx: spread + meteor.vx * 0.08,
                vy: -(0.012 + random() * 0.028),
                life: duration,
                duration,
                color: i % 3 === 0 ? colors.core : colors.mid,
                size: 0.7 + random() * (meteor.hero ? 1.6 : 1.0),
                seed: random()
            });
        }
    }

    function pointer(event) {
        if (event.target.closest('aside,header,button,input,a,summary,[data-contact-terminal]') || state.motion.reduced)
            return;
        if (state.style.stars > 0.15 || state.style.meteors > 0.05) {
            spawnMeteor({
                x: event.clientX / innerWidth,
                y: Math.min(event.clientY / innerHeight, getCloudHorizon(state) - 0.10),
                hero: true
            });
        }
    }
    addEventListener('pointerdown', pointer);

    return {
        id: 'meteors',
        layer: 'atmosphere',
        spawnMeteor,
        inspect() {
            return { active: meteors.length, dust: dust.length, afterglows: afterglows.length, blooms: blooms.length, impacts, lighting: structuredClone(state.lighting), max: MAX_METEORS };
        },
        update({ frame }) {
            const delta = frame.delta;
            clock += delta;
            state.lighting.intensity *= Math.exp(-delta * 2.15);
            if (clock >= nextMeteor && state.style.meteors > 0.04 && !state.motion.reduced) {
                spawnMeteor();
                const cadence = Math.max(0.45, 2.75 - state.style.meteors * 2.05);
                nextMeteor = clock + cadence * (0.65 + random() * 0.75);
            }
            for (let i = meteors.length - 1; i >= 0; i--) {
                const meteor = meteors[i];
                meteor.age += delta;
                if (!meteor.impacted) {
                    meteor.x += meteor.vx * delta;
                    meteor.y += meteor.vy * delta;
                    if (meteor.hero && state.lighting.intensity < 0.34) {
                        state.lighting.meteor = [meteor.x, Math.min(meteor.y, getCloudHorizon(state)), meteor.warm ? 1 : 0];
                        state.lighting.intensity = 0.34;
                    }
                    if (meteor.hero && dust.length < MAX_DUST) {
                        meteor.sparkTimer += delta;
                        if (meteor.sparkTimer >= 0.036) {
                            meteor.sparkTimer = 0;
                            const colors = getMeteorColors(meteor, state);
                            const life = 0.45 + random() * 0.52;
                            dust.push({
                                x: meteor.x - meteor.vx * (0.02 + random() * 0.05),
                                y: meteor.y - meteor.vy * (0.02 + random() * 0.05),
                                vx: meteor.vx * 0.14 + (random() - 0.5) * 0.026,
                                vy: meteor.vy * 0.14 + (random() - 0.5) * 0.024,
                                life,
                                duration: life,
                                color: random() > 0.30 ? colors.core : colors.mid,
                                size: 0.75 + random() * 1.15,
                                seed: random()
                            });
                        }
                    }
                    if (meteor.y >= getCloudHorizon(state))
                        impact(meteor);
                } else {
                    meteor.alpha = Math.max(0, meteor.alpha - delta * 4.4);
                }
                if (meteor.alpha <= 0 || meteor.x > 1.2 || meteor.age > 5)
                    meteors.splice(i, 1);
            }
            for (let i = afterglows.length - 1; i >= 0; i--) {
                afterglows[i].life -= delta;
                if (afterglows[i].life <= 0)
                    afterglows.splice(i, 1);
            }
            for (let i = blooms.length - 1; i >= 0; i--) {
                blooms[i].life -= delta;
                if (blooms[i].life <= 0)
                    blooms.splice(i, 1);
            }
            for (let i = dust.length - 1; i >= 0; i--) {
                const particle = dust[i];
                particle.life -= delta;
                const drag = Math.exp(-delta * 1.6);
                particle.vx *= drag;
                particle.vy *= drag;
                particle.x += particle.vx * delta;
                particle.y += particle.vy * delta;
                if (particle.life <= 0)
                    dust.splice(i, 1);
            }
        },
        render({ context, frame }) {
            context.save();
            drawAfterglows(context, afterglows, frame);
            drawBlooms(context, blooms, frame);
            for (const meteor of meteors)
                drawMeteor(context, meteor, frame, state);
            drawDust(context, dust, frame);
            context.restore();
        },
        dispose() {
            removeEventListener('pointerdown', pointer);
            meteors.length = 0;
            afterglows.length = 0;
            blooms.length = 0;
            dust.length = 0;
            state.lighting.intensity = 0;
        }
    };
}
