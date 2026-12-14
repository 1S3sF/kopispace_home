import { createBackdropState } from './finale-backdrop.js';
/**
 * Finale contract v5. CSS pixels / seconds / normalized RGB; one world clock.
 * Six GPU cloud bands + two cached foreground bands. Motion uses CSS px/s.
 * Modules: {id,layer:'backdrop'|'atmosphere'|'overlay' or layers:[...],update?,render?,dispose?}.
 * update runs before GPU uniforms; atmosphere renders before foreground occlusion.
 * finale:inspect exposes snapshot, registerModule, invalidate, setPreset, play,
 * setStyle and spawnMeteor for integrations. #module-slot owns director controls.
 * Weather leaves/snow/rain are bounded precipitation; weather also drives distant sub-cloud storm light.
 * Contact values are read-only JSON fields; pulse is a bounded visual signal, not an outgoing message.
 * Cloud edges use front-to-back transmittance across at most three neighbors; opaque coverage exits early.
 * Foreground uses cached outer contours; snow mass whitens its gradient without extra clipping.
 * RAF presentation is limited to 60 rendered frames per second; inspection intervals count rendered frames.
 * sparsity controls finite cloud bottoms and horizontal coverage; rain is bounded precipitation.
 * UI theme interpolation shares the world clock to avoid independent high-refresh CSS animations.
 * Global violet style preserves director mode and blends the four per-act violet palettes.
 * Backdrop owns mist/peak/reflection/parallax; its controls preserve the automatic director.
 * GPU backdrop is evaluated only behind transmissive clouds and skipped entirely at mist >= .995.
 * finale:inspect also exposes backdrop state and setBackdrop(key,value).
 * User atmosphere/cloud input stops automatic direction; reduced motion freezes the world clock.
 */
export const CONTROLS = Object.freeze([
    { key: 'sparsity', label: '云层稀疏度', min: 0, max: 1, step: .01, value: 0 },
    { key: 'height', label: '云海高度', min: -.30, max: .15, step: .01, value: 0 },
    { key: 'amplitude', label: '云顶起伏', min: .25, max: 1.8, step: .01, value: 1.8 },
    { key: 'density', label: '云层疏密', min: .5, max: 1.5, step: .01, value: 1.35 },
    { key: 'brush', label: '笔触质感', min: 0, max: 1, step: .01, value: .18 },
    { key: 'speed', label: '航行速度', min: 0, max: 2, step: .01, value: 1 },
    { key: 'fog', label: '层间雾气', min: 0, max: 1, step: .01, value: .28 }
]);
export const STYLE_CONTROLS = Object.freeze([
    { key: 'depth', label: '黑夜深空' }, { key: 'dawn', label: '破晓微光' },
    { key: 'aurora', label: '极光渲染' }, { key: 'meteors', label: '星光砸落' }, { key: 'leaves', label: '红杉飘叶', domain: 'weather' }, { key: 'snow', label: '风雪与积雪', domain: 'weather' }, { key: 'rain', label: '夜雨细丝', domain: 'weather' }
]);
export const LAYER_SPEEDS = Object.freeze([.08, .20, .30, .42, .52, .60, 1.20, 1.65]);
// Soft cloud fields expose an explicit raster budget; Canvas 2D and HUD remain native DPR.
export const RENDER_BUDGET = Object.freeze({ skyScale: .6, skyDprLimit: 1.5 });
export const WORLD_METRICS = Object.freeze({ travelUnit: 32, bridgeSpeed: .85, deckHeight: .75, shipX: .255, shipRadius: .024 });
export const PALETTES = Object.freeze({
    night: { zenith: [.012, .018, .055], horizon: [.075, .10, .20], light: [.27, .37, .56], mid: [.105, .14, .28], shadow: [.025, .038, .10], accent: [1, .71, .37] },
    dawn: { zenith: [.055, .115, .24], horizon: [.98, .71, .49], light: [1, .875, .72], mid: [.76, .61, .68], shadow: [.26, .28, .43], accent: [1, .81, .49] },
    aurora: { zenith: [.008, .025, .085], horizon: [.075, .17, .29], light: [.56, .86, .90], mid: [.22, .39, .56], shadow: [.045, .09, .22], accent: [.44, 1, .84] },
    cosmos: { zenith: [.003, .006, .024], horizon: [.022, .043, .105], light: [.35, .53, .74], mid: [.095, .15, .29], shadow: [.014, .026, .078], accent: [.59, .91, 1] }
});
export const VIOLET_PALETTES = Object.freeze({
    night: { zenith:[.014,.006,.032], horizon:[.12,.055,.19], light:[.44,.35,.60], mid:[.20,.085,.29], shadow:[.048,.022,.085], accent:[.74,.69,.94] },
    dawn: { zenith:[.085,.025,.17], horizon:[.88,.28,.39], light:[1,.79,.66], mid:[.64,.30,.53], shadow:[.19,.09,.29], accent:[1,.77,.46] },
    aurora: { zenith:[.025,.008,.09], horizon:[.12,.075,.25], light:[.78,.80,1], mid:[.34,.23,.56], shadow:[.075,.038,.20], accent:[.57,1,.85] },
    cosmos: { zenith:[.008,.003,.023], horizon:[.058,.022,.13], light:[.55,.48,.78], mid:[.22,.10,.34], shadow:[.036,.014,.075], accent:[.67,.91,1] }
});
export function mixColor(first, second, amount) { return first.map((channel, index) => channel + (second[index] - channel) * amount); }
export function cssColor(color, alpha = 1) { return 'rgba(' + color.map(channel => Math.round(Math.max(0, Math.min(1, channel)) * 255)).join(',') + ',' + alpha + ')'; }
export function createWorldState() {
    return { version: 4, backdrop: createBackdropState(), clouds: Object.fromEntries(CONTROLS.map(control => [control.key, control.value])),
        palette: structuredClone(PALETTES.night), style: { depth: 1, dawn: 0, aurora: 0, violet: 0, meteors: 0, cosmos: 0, wave: 0, waveX: 0, cloudShift: 0, stars: .45 },
        director: { mode: 'auto', act: 'night', elapsed: 0 }, particles: { enabled: true, intensity: 0 },
        lighting: { meteor: [0, 0, 0], intensity: 0, storm: [0, 0, 0] }, weather: { leaves: 0, snow: 0, rain: .95, snowPile: 0 }, easterEggs: { cabin: false, redtree: false, cards: false, crystals: false },
        eggPresence: { cabin: 0, redtree: 0, cards: 0, crystals: 0 },
        contact: { email: '', resume: '', homepage: '', loaded: false, visible: false, pulse: 0, signals: 0, lastAction: '', source: '', normal: '' },
        motion: { reduced: false, pointer: 0, shipX: -.03, layerSpeeds: [...LAYER_SPEEDS], bridgeSpeed: WORLD_METRICS.bridgeSpeed, travelUnit: WORLD_METRICS.travelUnit } };
}
export function resetClouds(state) {
    for (const control of CONTROLS)
        state.clouds[control.key] = control.value;
}
export function getCloudHorizon(state) { return .43 + state.style.cloudShift - state.clouds.height - .009 * state.clouds.amplitude; }
export function createModuleRegistry() {
    const modules = new Map();
    return {
        register(module) {
            if (!module.id || modules.has(module.id))
                throw Error('Module needs unique id');
            modules.set(module.id, module);
            return () => { module.dispose?.(); modules.delete(module.id); };
        },
        update(payload) {
            for (const module of modules.values())
                module.update?.(payload);
        },
        render(payload, layer = 'overlay') {
            for (const module of modules.values())
                if (module.layers ? module.layers.includes(layer) : (module.layer || 'overlay') === layer)
                    module.render?.(payload, layer);
        },
        inspect() { return [...modules.keys()]; },
        dispose() {
            for (const module of modules.values())
                module.dispose?.();
            modules.clear();
        }
    };
}
