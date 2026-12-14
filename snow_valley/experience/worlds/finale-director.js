import { createRangeControl } from './finale-controls.js';
import { PALETTES, STYLE_CONTROLS, WORLD_METRICS, VIOLET_PALETTES, CONTROLS } from './finale-state.js';
import { BACKDROP_DEFAULTS } from './finale-backdrop.js';

const STORAGE_KEY = 'finale-custom-presets-v1';

// Unified cloud height scale (cloudShift = 0 everywhere): -0.23 matches the exact low vista from Act 2 onward.
const PRESETS = Object.freeze({
    night: { depth: 1, dawn: 0, aurora: 0, cosmos: 0, meteors: 0 },
    cosmos: { depth: 1, dawn: 0, aurora: 0, cosmos: 1, meteors: 1 },
    dawn: { depth: 0, dawn: 1, aurora: 0, cosmos: 0, meteors: 0 },
    aurora: { depth: 0.60, dawn: 0, aurora: 1, cosmos: 0, meteors: 0.12 },
    finale: { depth: 0.72, dawn: 0.62, aurora: 1, cosmos: 0.58, meteors: 1 }
});
const WEATHER_PRESETS = Object.freeze({
    night: { leaves: 0, snow: 0, rain: 0.95 },
    cosmos: { leaves: 0, snow: 0, rain: 0 },
    dawn: { leaves: 0.58, snow: 0, rain: 0 },
    aurora: { leaves: 0, snow: 0.92, rain: 0 },
    finale: { leaves: 0.84, snow: 0.82, rain: 0.09 }
});
const DEFAULT_CLOUDS = Object.freeze(Object.fromEntries(CONTROLS.map(c => [c.key, c.value])));
const SCENERY_PRESETS = Object.freeze({
    night: { ...DEFAULT_CLOUDS, ...BACKDROP_DEFAULTS, sparsity: 0, height: 0, amplitude: 1.8, density: 1.38, mist: 0, reflection: 0.75 },
    cosmos: { ...DEFAULT_CLOUDS, ...BACKDROP_DEFAULTS, sparsity: 0.55, height: -0.23, amplitude: 1.8, density: 1.0, mist: 0.20, reflection: 0.95 },
    dawn: { ...DEFAULT_CLOUDS, ...BACKDROP_DEFAULTS, sparsity: 0.65, height: -0.23, amplitude: 1.8, density: 0.88, mist: 0, reflection: 0.88 },
    aurora: { ...DEFAULT_CLOUDS, ...BACKDROP_DEFAULTS, sparsity: 0.35, height: -0.23, amplitude: 1.8, density: 1.15, mist: 0.30, reflection: 0.82 },
    finale: { ...DEFAULT_CLOUDS, ...BACKDROP_DEFAULTS, sparsity: 0.41, height: -0.23, amplitude: 1.8, density: 1.08, mist: 0, reflection: 1.0 }
});

const STYLE_KEYS = Object.freeze(Object.keys(PRESETS.night));
const PALETTE_KEYS = Object.freeze(Object.keys(PALETTES.night));
const PALETTE_SOURCES = Object.freeze([PALETTES.night, PALETTES.dawn, PALETTES.aurora, PALETTES.cosmos]);
const VIOLET_SOURCES = Object.freeze([VIOLET_PALETTES.night, VIOLET_PALETTES.dawn, VIOLET_PALETTES.aurora, VIOLET_PALETTES.cosmos]);
const WEATHER_KEYS = Object.freeze(['leaves', 'snow', 'rain']);
const CLOUD_KEYS = Object.freeze(CONTROLS.map(c => c.key));
const BACKDROP_KEYS = Object.freeze(['mist', 'peak', 'reflection', 'parallax']);
const EGG_KEYS = Object.freeze(['cabin', 'redtree', 'cards', 'crystals']);
const ACT_KEYS = Object.freeze(['night', 'cosmos', 'dawn', 'aurora', 'finale']);
export const ACT_NAMES = Object.freeze({
    night: '黑夜雨夜',
    cosmos: '星空流星',
    dawn: '破晓云开',
    aurora: '极光雪夜',
    finale: '紫绘终幕'
});

const smooth = value => {
    const x = Math.max(0, Math.min(1, value));
    return x * x * (3 - 2 * x);
};

function blendMap(first, second, amount) {
    return Object.fromEntries(Object.keys(first).map(key => [key, first[key] + (second[key] - first[key]) * amount]));
}

function getDefaultActConfig(act) {
    const allEggs = act === 'finale';
    return {
        style: PRESETS[act],
        weather: WEATHER_PRESETS[act],
        scenery: SCENERY_PRESETS[act],
        violet: act === 'finale' ? 1 : 0,
        eggs: Object.fromEntries(EGG_KEYS.map(k => [k, allEggs]))
    };
}

function getActConfig(act, customPresets) {
    return customPresets?.[act] || getDefaultActConfig(act);
}

function buildActFrame(act, fromAct, toAct, blend, customPresets, extras = {}) {
    const from = getActConfig(fromAct, customPresets);
    const to = getActConfig(toAct, customPresets);
    // 紫绘随幕间过渡连续变化（终幕单独用一条更慢的曲线），不再在换幕那一刻跳变
    const violetBlend = extras.violetBlend ?? blend;
    return {
        act,
        ...blendMap(from.style, to.style, blend),
        ...blendMap(from.weather, to.weather, blend),
        scenery: blendMap(from.scenery, to.scenery, blend),
        violet: to.violet,
        violetMix: from.violet + (to.violet - from.violet) * violetBlend,
        eggs: to.eggs,
        wave: extras.wave ?? 0,
        waveX: extras.waveX ?? 0
    };
}

// Five-act 25s tour: cloud height glides continuously from 0s -> 6.2s into Act 2, then locks steady.
export function getTourFrame(elapsed, customPresets = null) {
    const nightHeight = getActConfig('night', customPresets).scenery.height;
    const cosmosHeight = getActConfig('cosmos', customPresets).scenery.height;
    const openingHeight = nightHeight + (cosmosHeight - nightHeight) * smooth(elapsed / 6.2);
    if (elapsed < 5) {
        const frame = buildActFrame('night', 'night', 'night', 0, customPresets);
        frame.scenery.height = openingHeight;
        return frame;
    }
    if (elapsed < 10) {
        const frame = buildActFrame('cosmos', 'night', 'cosmos', smooth((elapsed - 5) / 2.4), customPresets);
        frame.scenery.height = openingHeight;
        return frame;
    }
    if (elapsed < 18)
        return buildActFrame('dawn', 'cosmos', 'dawn', smooth((elapsed - 10) / 3.4), customPresets);
    if (elapsed < 25) {
        const phase = (elapsed - 18) / 1.6;
        const wave = phase < 1 ? Math.sin(Math.PI * phase) * 0.45 : 0;
        return buildActFrame('aurora', 'dawn', 'aurora', smooth((elapsed - 18) / 3.4), customPresets, { wave, waveX: Math.min(1, phase) });
    }
    // 终幕：一道较缓的光波从左往右扫过，紫色跟在光波后面用 3.6 秒慢慢染满画面
    const phase = (elapsed - 25) / 2.8;
    const wave = phase < 1 ? Math.sin(Math.PI * phase) * 0.5 : 0;
    return buildActFrame('finale', 'aurora', 'finale', smooth((elapsed - 25) / 3.2), customPresets, {
        wave,
        waveX: Math.min(1, phase),
        violetBlend: smooth((elapsed - 25.2) / 3.6)
    });
}

function loadCustomPresets() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw)
            return {};
        const parsed = JSON.parse(raw);
        const valid = {};
        for (const act of ACT_KEYS) {
            if (parsed?.[act]?.style && parsed[act].weather && parsed[act].scenery)
                valid[act] = parsed[act];
        }
        return valid;
    } catch {
        return {};
    }
}

function persistCustomPresets(presets) {
    try {
        if (Object.keys(presets).length === 0)
            localStorage.removeItem(STORAGE_KEY);
        else
            localStorage.setItem(STORAGE_KEY, JSON.stringify(presets));
    } catch {
        // Ignore private-mode storage restrictions without breaking rendering.
    }
}

export function updatePalette(state) {
    const style = state.style;
    const weights = [style.depth * (1 - style.cosmos), style.dawn, style.aurora, style.cosmos * style.depth];
    let total = weights.reduce((sum, value) => sum + value, 0);
    if (total === 0) {
        weights[0] = 1;
        total = 1;
    }
    const violet = Math.min(1, style.violet + style.wave * 0.35);
    for (const key of PALETTE_KEYS) {
        for (let channel = 0; channel < 3; channel++) {
            let mixed = 0, painted = 0;
            for (let i = 0; i < PALETTE_SOURCES.length; i++) {
                mixed += PALETTE_SOURCES[i][key][channel] * weights[i] / total;
                painted += VIOLET_SOURCES[i][key][channel] * weights[i] / total;
            }
            state.palette[key][channel] = mixed + (painted - mixed) * violet;
        }
    }
    // Single unified cloud-height coordinate across all five modes: cloudShift stays zero.
    style.cloudShift = 0;
    style.stars = Math.min(1, style.depth * 0.45 + style.cosmos * 0.55 + style.aurora * 0.25);
    state.particles.intensity = style.meteors;
}

function mountDirectorControls(host, api, state) {
    const styles = document.createElement('div');
    styles.className = 'style-controls';
    styles.setAttribute('role', 'group');
    styles.setAttribute('aria-label', '全局画风');
    for (const [key, label, value] of [['base', '本色', 0], ['violet', '紫绘', 1]]) {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.style = key;
        button.textContent = label;
        button.addEventListener('click', () => api.setStyle('violet', value));
        styles.append(button);
    }
    host.append(styles);

    const presets = document.createElement('div');
    presets.className = 'presets';
    for (const [key, label] of [['night', '黑夜'], ['cosmos', '星空'], ['dawn', '破晓'], ['aurora', '极光'], ['finale', '终幕']]) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = label;
        button.dataset.preset = key;
        button.addEventListener('click', () => api.setPreset(key));
        presets.append(button);
    }

    const play = document.createElement('button');
    play.type = 'button';
    play.id = 'tour';
    play.textContent = '自动巡礼';
    play.addEventListener('click', api.play);

    const indicator = document.createElement('p');
    indicator.className = 'director-status';
    indicator.setAttribute('aria-live', 'polite');
    host.append(presets, play, indicator);

    const ranges = STYLE_CONTROLS.map(control => {
        const range = createRangeControl({
            key: 'style-' + control.key,
            label: control.label,
            min: 0,
            max: 1,
            step: 0.01,
            value: state[control.domain || 'style'][control.key],
            onInput: value => api.setStyle(control.key, value)
        });
        host.append(range.element);
        return { key: control.key, domain: control.domain || 'style', range };
    });

    let previousStatus = '';
    return (customSet, notice = '') => {
        const baseStatus = (state.director.mode === 'auto' ? '自动巡礼 · ' : '自由观景 · ') + ACT_NAMES[state.director.act];
        const status = notice || baseStatus;
        if (status !== previousStatus) {
            indicator.textContent = status;
            previousStatus = status;
            play.setAttribute('aria-pressed', String(state.director.mode === 'auto'));
            for (const button of presets.children)
                button.setAttribute('aria-pressed', String(state.director.act === button.dataset.preset));
        }
        for (const button of presets.children) {
            const hasCustom = Boolean(customSet[button.dataset.preset]);
            if (button.dataset.custom !== String(hasCustom))
                button.dataset.custom = String(hasCustom);
        }
        for (const button of styles.children) {
            const pressed = String(button.dataset.style === document.body.dataset.style);
            if (button.getAttribute('aria-pressed') !== pressed)
                button.setAttribute('aria-pressed', pressed);
        }
        for (const { key, domain, range } of ranges)
            range.sync(state[domain][key]);
    };
}

// One director lifecycle coordinates the 5-act tour, user-saved per-act presets and UI synchronization.
export function createDirector(state, host, invalidate, hooks = {}) {
    const customPresets = loadCustomPresets();
    const initialNight = getActConfig('night', customPresets);
    let targets = { ...initialNight.style };
    let weatherTargets = { ...initialNight.weather };
    let refresh = 0, disposed = false;
    let violetTarget = initialNight.violet, waveAge = 2, themeValue = '';
    let userVioletOverride = null, userEggsOverride = false;
    let noticeText = '', noticeTimer = 0;
    const backdropOverrides = new Set();
    document.body.dataset.style = violetTarget ? 'violet' : 'base';

    function applyViolet(value, triggerWave = true) {
        const next = value > 0.5 ? 1 : 0;
        if (triggerWave && next !== violetTarget)
            waveAge = 0;
        violetTarget = next;
        document.body.dataset.style = violetTarget ? 'violet' : 'base';
    }

    function applyEggsMap(eggMap) {
        let changed = false;
        for (const key of EGG_KEYS) {
            const next = typeof eggMap === 'boolean' ? eggMap : Boolean(eggMap?.[key]);
            if (state.easterEggs[key] !== next) {
                state.easterEggs[key] = next;
                changed = true;
            }
        }
        if (changed)
            hooks.syncExternal?.();
    }

    function takeControl() {
        if (state.director.mode === 'auto') {
            targets = Object.fromEntries(STYLE_KEYS.map(key => [key, state.style[key]]));
            weatherTargets = Object.fromEntries(WEATHER_KEYS.map(key => [key, state.weather[key]]));
        }
        state.director.mode = 'manual';
    }

    function applyConfigImmediate(config, { includeScenery = true } = {}) {
        targets = { ...config.style };
        weatherTargets = { ...config.weather };
        for (const key of STYLE_KEYS)
            state.style[key] = config.style[key];
        for (const key of WEATHER_KEYS)
            state.weather[key] = config.weather[key];
        if (includeScenery) {
            for (const key of CLOUD_KEYS)
                state.clouds[key] = config.scenery[key];
            for (const key of BACKDROP_KEYS)
                if (!backdropOverrides.has(key))
                    state.backdrop[key] = config.scenery[key];
        }
        if (userVioletOverride === null) {
            applyViolet(config.violet, false);
            state.style.violet = violetTarget;
            themeValue = state.style.violet.toFixed(3);
            document.body.style.setProperty('--style-mix', themeValue);
        }
        if (!userEggsOverride)
            applyEggsMap(config.eggs);
    }

    function applyTourImmediate(elapsed) {
        const tour = getTourFrame(elapsed, customPresets);
        state.director.act = tour.act;
        targets = { ...tour };
        weatherTargets = { ...tour };
        for (const key of STYLE_KEYS)
            state.style[key] = tour[key];
        for (const key of WEATHER_KEYS)
            state.weather[key] = tour[key];
        for (const key of CLOUD_KEYS)
            state.clouds[key] = tour.scenery[key];
        for (const key of BACKDROP_KEYS)
            if (!backdropOverrides.has(key))
                state.backdrop[key] = tour.scenery[key];
        if (userVioletOverride === null) {
            applyViolet(tour.violet, false);
            state.style.violet = violetTarget;
            themeValue = state.style.violet.toFixed(3);
            document.body.style.setProperty('--style-mix', themeValue);
        }
        if (!userEggsOverride)
            applyEggsMap(tour.eggs);
        state.motion.shipX = elapsed < 4.2 ? -0.03 + (WORLD_METRICS.shipX + 0.03) * smooth(elapsed / 4.2) : WORLD_METRICS.shipX;
        updatePalette(state);
        hooks.syncExternal?.();
    }

    // Apply saved custom night preset on cold start if the user previously saved one.
    if (customPresets.night)
        applyConfigImmediate(initialNight, { includeScenery: true });

    const api = {
        takeControl,
        noteBackdropOverride(key) { backdropOverrides.add(key); },
        clearBackdropOverrides() { backdropOverrides.clear(); },
        noteEggsOverride() { userEggsOverride = true; },
        saveCurrentPreset() {
            const act = state.director.act;
            customPresets[act] = {
                style: Object.fromEntries(STYLE_KEYS.map(key => [key, targets[key]])),
                weather: Object.fromEntries(WEATHER_KEYS.map(key => [key, weatherTargets[key]])),
                scenery: {
                    ...Object.fromEntries(CLOUD_KEYS.map(key => [key, state.clouds[key]])),
                    ...Object.fromEntries(BACKDROP_KEYS.map(key => [key, state.backdrop[key]]))
                },
                violet: violetTarget,
                eggs: Object.fromEntries(EGG_KEYS.map(key => [key, Boolean(state.easterEggs[key])]))
            };
            persistCustomPresets(customPresets);
            noticeText = `已固定预设 · ${ACT_NAMES[act]}`;
            noticeTimer = 2.0;
            sync(customPresets, noticeText);
            invalidate();
            return act;
        },
        clearCustomPresets() {
            for (const key of Object.keys(customPresets))
                delete customPresets[key];
            persistCustomPresets(customPresets);
            backdropOverrides.clear();
            userVioletOverride = null;
            userEggsOverride = false;
            noticeText = '已恢复初始巡礼预设';
            noticeTimer = 1.8;
            sync(customPresets, noticeText);
        },
        getCustomPresets() { return structuredClone(customPresets); },
        setPreset(key) {
            if (!PRESETS[key])
                throw Error('Unknown finale preset: ' + key);
            takeControl();
            state.director.act = key;
            const custom = customPresets[key];
            if (custom) {
                targets = { ...custom.style };
                weatherTargets = { ...custom.weather };
                for (const k of CLOUD_KEYS)
                    state.clouds[k] = custom.scenery[k];
                for (const k of BACKDROP_KEYS)
                    state.backdrop[k] = custom.scenery[k];
                applyViolet(custom.violet, true);
                applyEggsMap(custom.eggs);
                hooks.syncExternal?.();
            } else {
                targets = { ...PRESETS[key] };
                weatherTargets = { ...WEATHER_PRESETS[key] };
                if (key === 'finale') {
                    const scenery = SCENERY_PRESETS.finale;
                    for (const k of CLOUD_KEYS)
                        state.clouds[k] = scenery[k];
                    for (const k of BACKDROP_KEYS)
                        state.backdrop[k] = scenery[k];
                    applyViolet(1, true);
                    applyEggsMap(true);
                    hooks.syncExternal?.();
                }
            }
            invalidate();
        },
        setStyle(key, value) {
            if (key === 'violet') {
                userVioletOverride = value > 0.5 ? 1 : 0;
                applyViolet(userVioletOverride, true);
                waveAge = 0;
                invalidate();
                return;
            }
            const control = STYLE_CONTROLS.find(item => item.key === key);
            if (!control)
                throw Error('Unknown style control');
            takeControl();
            const values = control.domain === 'weather' ? weatherTargets : targets;
            values[key] = Math.max(0, Math.min(1, value));
            invalidate();
        },
        play() {
            const first = getActConfig('night', customPresets);
            state.director.mode = 'auto';
            state.director.elapsed = 0;
            userVioletOverride = null;
            userEggsOverride = false;
            backdropOverrides.clear();
            applyViolet(first.violet, false);
            applyEggsMap(first.eggs);
            targets = { ...first.style };
            weatherTargets = { ...first.weather };
            state.director.act = 'night';
            state.motion.shipX = -0.03;
            for (const key of CLOUD_KEYS)
                state.clouds[key] = first.scenery[key];
            for (const key of BACKDROP_KEYS)
                state.backdrop[key] = first.scenery[key];
            hooks.syncExternal?.();
            invalidate();
        },
        seekTour(seconds) {
            state.director.mode = 'auto';
            state.director.elapsed = Math.max(0, Number(seconds) || 0);
            userVioletOverride = null;
            userEggsOverride = false;
            backdropOverrides.clear();
            applyTourImmediate(state.director.elapsed);
            invalidate();
        },
        getTargets() { return { ...targets, violet: violetTarget, weather: { ...weatherTargets } }; }
    };

    const container = document.createElement('div');
    container.className = 'director-controls';
    host.append(container);
    const sync = mountDirectorControls(container, api, state);

    function keyboard(event) {
        if (event.code === 'KeyM' && !event.repeat && !event.ctrlKey && !event.metaKey && !(event.target.matches('textarea,input:not([type=range])')))
            api.setStyle('violet', violetTarget ? 0 : 1);
    }
    addEventListener('keydown', keyboard);

    return {
        id: 'director',
        ...api,
        update({ frame }) {
            if (disposed)
                return;
            let tourWave = 0, tourWaveX = 0, tourVioletMix = null;
            const blend = state.motion.reduced ? 1 : 1 - Math.exp(-frame.delta * 5.0);
            if (noticeTimer > 0) {
                noticeTimer = Math.max(0, noticeTimer - frame.delta);
                if (noticeTimer === 0)
                    noticeText = '';
            }
            if (state.director.mode === 'auto') {
                state.director.elapsed += frame.delta;
                const tour = getTourFrame(state.director.elapsed, customPresets);
                targets = tour;
                weatherTargets = tour;
                state.director.act = tour.act;
                tourWave = tour.wave;
                tourWaveX = tour.waveX;
                for (const key of CLOUD_KEYS)
                    state.clouds[key] += (tour.scenery[key] - state.clouds[key]) * blend;
                for (const key of BACKDROP_KEYS)
                    if (!backdropOverrides.has(key))
                        state.backdrop[key] += (tour.scenery[key] - state.backdrop[key]) * blend;
                if (userVioletOverride === null) {
                    applyViolet(tour.violet, false);
                    tourVioletMix = tour.violetMix;
                }
                if (!userEggsOverride)
                    applyEggsMap(tour.eggs);
            }

            for (const key of STYLE_KEYS)
                state.style[key] += (targets[key] - state.style[key]) * blend;
            for (const key of WEATHER_KEYS)
                state.weather[key] += (weatherTargets[key] - state.weather[key]) * blend;
            if (tourVioletMix !== null && !state.motion.reduced)
                state.style.violet = tourVioletMix;
            else
                state.style.violet += (violetTarget - state.style.violet) * (state.motion.reduced ? 1 : 1 - Math.exp(-frame.delta * 3.5));
            const nextTheme = state.style.violet.toFixed(3);
            if (themeValue !== nextTheme) {
                document.body.style.setProperty('--style-mix', nextTheme);
                themeValue = nextTheme;
            }
            waveAge += frame.delta;
            const styleWave = state.motion.reduced ? 0 : Math.sin(Math.PI * Math.min(1, waveAge / 1.1)) * 0.55;
            state.style.wave = Math.max(tourWave, styleWave);
            state.style.waveX = styleWave > tourWave ? Math.min(1, waveAge / 1.1) : tourWaveX;

            const shipTarget = state.director.mode === 'auto' && state.director.elapsed < 4.2
                ? -0.03 + (WORLD_METRICS.shipX + 0.03) * smooth(state.director.elapsed / 4.2)
                : WORLD_METRICS.shipX;
            state.motion.shipX = state.motion.reduced ? WORLD_METRICS.shipX : state.motion.shipX + (shipTarget - state.motion.shipX) * blend;
            updatePalette(state);

            refresh += frame.delta;
            if (refresh > 0.10 || frame.delta === 0) {
                sync(customPresets, noticeText);
                if (state.director.mode === 'auto')
                    hooks.syncExternal?.();
                refresh = 0;
            }
        },
        dispose() {
            disposed = true;
            removeEventListener('keydown', keyboard);
            container.remove();
        }
    };
}
