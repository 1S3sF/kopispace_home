import { createBackdrop } from './finale-backdrop.js';
import { runFinaleArrival } from './finale-gate.js';
runFinaleArrival();
import { createWeather } from './finale-weather.js';
import { createEggs } from './finale-eggs.js';
import { createContact } from './finale-contact.js';
import { createRangeControl } from './finale-controls.js';
import { RENDER_BUDGET, CONTROLS, createWorldState, resetClouds, createModuleRegistry } from './finale-state.js';
import { createSky } from './finale-sky.js';
import { createStage } from './finale-stage.js';
import { createDirector } from './finale-director.js';
import { createMeteors } from './finale-meteors.js';
function mountControls(state, onChange, onReset, onSavePreset) {
    const host = document.querySelector('#controls'), controls = [];
    for (const control of CONTROLS) {
        const range = createRangeControl({ ...control, value: state.clouds[control.key],
            onInput(value) { state.clouds[control.key] = value; onChange(); } });
        host.append(range.element);
        controls.push({ key: control.key, range });
    }
    function syncUI() {
        for (const { key, range } of controls)
            range.sync(state.clouds[key]);
    }
    document.querySelector('#reset').addEventListener('click', () => {
        resetClouds(state);
        onReset();
        syncUI();
        onChange();
    });
    const saveButton = document.querySelector('#save-preset');
    let saveFlash = 0;
    saveButton?.addEventListener('click', () => {
        onSavePreset?.();
        saveButton.dataset.saved = 'true';
        saveButton.textContent = '已固定 ✓';
        clearTimeout(saveFlash);
        saveFlash = setTimeout(() => {
            saveButton.dataset.saved = 'false';
            saveButton.textContent = '保存预设';
        }, 1500);
    });
    return { syncUI };
}
function mountPanel() {
    const panel = document.querySelector('#panel'), expand = document.querySelector('#expand'), collapse = document.querySelector('#collapse');
    function setCollapsed(value) { panel.hidden = value; expand.hidden = !value; expand.setAttribute('aria-expanded', String(!value)); collapse.setAttribute('aria-expanded', String(!value)); (value ? expand : collapse).focus(); }
    collapse.addEventListener('click', () => setCollapsed(true));
    expand.addEventListener('click', () => setCollapsed(false));
}
// One resource owner coordinates the explicit GPU / objects / atmosphere / foreground / overlay stack.
function createWorldRuntime() {
    const state = createWorldState(), modules = createModuleRegistry(), sky = createSky(document.querySelector('#sky')), stage = createStage(document.querySelector('#stage'));
    const frame = { width: innerWidth, height: innerHeight, time: 0, travel: 0, delta: 0 };
    let frames = 0, animationFrames = 0;
    const payload = {state,frame,context:stage.context};
    function render(delta = 0) {
        frame.delta = delta;
        frame.time += delta;
        frame.travel += delta * state.clouds.speed;
        modules.update(payload);
        sky.render(payload);
        stage.clear(frame);
        modules.render(payload, 'backdrop');
        stage.renderObjects(payload);
        modules.render(payload, 'atmosphere');
        stage.renderForeground(payload);
        modules.render(payload);
        frames++;
        if(delta>0)animationFrames++;
        frame.delta = 0;
    }
    let syncCloudUI = () => {};
    const director = createDirector(state, document.querySelector('#module-slot'), () => render(), {
        syncExternal() {
            syncCloudUI();
            backdrop.syncUI?.();
            eggs.syncUI?.();
        }
    });
    const backdrop = createBackdrop(state, {
        host: document.querySelector('#backdrop-slot'),
        invalidate: () => render(),
        onUserChange: key => director.noteBackdropOverride(key)
    });
    const meteors = createMeteors(state);
    const weather = createWeather(state);
    const eggs = createEggs(state, document.querySelector('#egg-slot'), () => render(), () => director.noteEggsOverride());
    const contact = createContact(state, { root: document.querySelector('[data-contact-terminal]'), spawnMeteor: meteors.spawnMeteor, invalidate: () => render() });
    modules.register(director);
    modules.register(backdrop);
    modules.register(weather);
    modules.register(meteors);
    modules.register(eggs);
    modules.register(contact);
    return { state, frame, director, render,
        setCloudSync(fn) { syncCloudUI = fn; },
        resetBackdrop() { director.clearCustomPresets(); backdrop.reset(); },
        resize() { frame.width = innerWidth; frame.height = innerHeight; sky.resize(frame.width, frame.height); stage.resize(frame.width, frame.height); render(); },
        inspect(detail, intervals) {
            detail.snapshot = { state: structuredClone(state), frame: { ...frame }, webgl: !sky.gl.isContextLost(), drawCalls: 1, programs: 1, triangles: 1, layers: 8, gpuLayers: 6, foregroundLayers: 2,
                renderBudget: RENDER_BUDGET, renderSize: [sky.gl.drawingBufferWidth, sky.gl.drawingBufferHeight], fieldMs: sky.fieldMs, noiseTextureSize: sky.noiseSize, contextMs: sky.contextMs, compileMs: sky.compileMs, firstFrameMs: sky.firstFrameMs, frames, animationFrames, intervals: [...intervals], renderOrder: ['sky', 'clear', 'backdrop', 'objects', 'atmosphere', 'foreground', 'overlay'], backdrop: backdrop.inspect(), weather: weather.inspect(), eggs: eggs.inspect(), contact: contact.inspect(), modules: modules.inspect(), stage: stage.inspect(), meteors: meteors.inspect(), targets: director.getTargets(), customPresets: director.getCustomPresets() };
            detail.registerModule = module => modules.register(module);
            detail.invalidate = () => render();
            detail.setBackdrop = backdrop.setParameter;
            detail.setPreset = director.setPreset;
            detail.savePreset = director.saveCurrentPreset;
            detail.clearCustomPresets = director.clearCustomPresets;
            detail.play = director.play;
            detail.seekTour = director.seekTour;
            detail.setStyle = director.setStyle;
            detail.spawnMeteor = meteors.spawnMeteor;
        },
        dispose() { modules.dispose(); stage.dispose(); sky.dispose(); }
    };
}
function connectLifecycle(runtime, callbacks) {
    const events = new AbortController(), options = { signal: events.signal };
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    function motion() { runtime.state.motion.reduced = media.matches; runtime.state.motion.pointer = 0; callbacks.schedule(); }
    media.addEventListener('change', motion, options);
    document.addEventListener('visibilitychange', () => callbacks.setActive(!document.hidden), options);
    addEventListener('resize', () => runtime.resize(), options);
    addEventListener('pointermove', event => callbacks.setPointer(event.clientX / innerWidth * 2 - 1), options);
    document.addEventListener('finale:inspect', event => runtime.inspect(event.detail, callbacks.intervals), options);
    addEventListener('pagehide', event => {
        if (event.persisted)
            callbacks.setActive(false);
        else {
            events.abort();
            callbacks.stop();
            runtime.dispose();
        }
    }, options);
    addEventListener('pageshow', event => {
        if (event.persisted)
            callbacks.setActive(true);
    }, options);
    const canvas = document.querySelector('#sky');
    canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); callbacks.setActive(false); document.body.dataset.ready = 'lost'; }, options);
    canvas.addEventListener('webglcontextrestored', () => location.reload(), options);
    motion();
}
function startPage() {
    const runtime = createWorldRuntime(), intervals = [];
    let request = 0, last = 0, nextFrame = 0, active = true, targetPointer = 0;
    // A half-frame-per-second margin prevents display-tick quantization exceeding the 60 fps ceiling.
    const FRAME_MS = 1000 / 59.5, FRAME_LEAD_MS = 3.5, MIN_RENDER_GAP_MS = 10;
    // Choose the nearest display tick and avoid short catch-up frames after a late GPU submission.
    function tick(now) {
        if (!active || runtime.state.motion.reduced)
            return;
        if (now + FRAME_LEAD_MS < nextFrame || (last && now-last < MIN_RENDER_GAP_MS)) {request=requestAnimationFrame(tick);return;}
        nextFrame = Math.max(nextFrame + FRAME_MS, now);
        const delta = last ? Math.min((now - last) / 1000, .10) : 0;
        if (last) {
            intervals.push(now - last);
            if (intervals.length > 900)
                intervals.shift();
        }
        last = now;
        runtime.state.motion.pointer += (targetPointer - runtime.state.motion.pointer) * Math.min(1, delta * 3);
        runtime.render(delta);
        request = requestAnimationFrame(tick);
    }
    function stop() { cancelAnimationFrame(request); last = 0; nextFrame = 0; }
    function schedule() {
        stop();
        if (active && !runtime.state.motion.reduced)
            request = requestAnimationFrame(tick);
        else if (active)
            runtime.render();
    }
    const cloudUI = mountControls(runtime.state, () => { runtime.director.takeControl(); runtime.render(); }, runtime.resetBackdrop, runtime.director.saveCurrentPreset);
    runtime.setCloudSync(cloudUI.syncUI);
    mountPanel();
    runtime.resize();
    connectLifecycle(runtime, { intervals, stop, schedule, setActive(value) { active = value; schedule(); }, setPointer(value) { targetPointer = runtime.state.motion.reduced ? 0 : value; } });
    document.body.dataset.ready = 'true';
}
try {
    startPage();
}
catch (error) {
    document.body.dataset.ready = 'failed';
    const status = document.querySelector('#status');
    status.hidden = false;
    status.textContent = error.message;
    console.error(error);
}
