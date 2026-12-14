/**
 * Read-only contact source: ../../content.json resolves to root or dist correctly.
 * Empty fields hide their button; no placeholder addresses are invented.
 */
export function getContactPaths(pathname) {
    return { content: '../../content.json', normal: /\/hub_preview\//.test(pathname) ? '../../dist/contact.html' : '../../contact.html' };
}
function resolvePublicUrl(value, base) {
    if (!value)
        return '';
    const url = new URL(value, base);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
}
// 没有填写的资料不显示按钮。
function updateContactButtons(root, values, base) {
    root.querySelector('[data-contact=email]').hidden = !values.email;
    for (const key of ['resume', 'homepage']) {
        const link = root.querySelector('[data-contact=' + key + ']'), href = resolvePublicUrl(values[key], base);
        link.href = href || '#';
        link.hidden = !href;
    }
}
export function createContact(state, options) {
    const { root, spawnMeteor, invalidate } = options, hero = root.closest('main'), feedback = root.querySelector('[role=status]'), abort = new AbortController();
    const paths = getContactPaths(location.pathname), source = new URL(paths.content, location.href), normal = root.querySelector('[data-contact=normal]');
    normal.href = new URL(paths.normal, location.href).href;
    let disposed = false;
    function signal(message, action) {
        state.contact.pulse = 1;
        state.contact.signals++;
        state.contact.lastAction = action;
        state.contact.lastMeteorSpawned = spawnMeteor();
        feedback.textContent = message;
        invalidate();
    }
    async function activate(event) {
        const button = event.target.closest('[data-contact]');
        if (!button)
            return;
        event.stopPropagation();
        const action = button.dataset.contact;
        if (action === 'email') {
            event.preventDefault();
            try {
                await navigator.clipboard.writeText(state.contact.email);
                signal('已复制 · 信号已发出', action);
            }
            catch (error) {
                state.contact.copyError = error.message;
                signal('复制未完成 · ' + state.contact.email + ' · 已发出信号', action);
            }
            return;
        }
        signal('信号已发出 · ' + (action === 'normal' ? '普通版联系已打开' : '资料已打开'), action);
    }
    root.addEventListener('click', activate);
    async function loadContact() {
        try {
            const response = await fetch(source, { signal: abort.signal });
            if (!response.ok)
                throw Error('Contact source HTTP ' + response.status);
            const values = await response.json();
            for (const key of ['email', 'resume', 'homepage'])
                state.contact[key] = typeof values[key] === 'string' ? values[key].trim() : '';
            state.contact.loaded = true;
            state.contact.source = source.pathname;
            state.contact.normal = normal.pathname;
            updateContactButtons(root, state.contact, source);
            if (!disposed)
                invalidate();
        }
        catch (error) {
            if (error.name === 'AbortError')
                return;
            state.contact.error = error.message;
            feedback.textContent = '联系资料暂未加载 · 可查看普通版联系';
        }
    }
    void loadContact();
    return { id: 'contact',
        update({ frame }) {
            const visible = state.motion.reduced || state.director.mode === 'manual' || state.director.elapsed >= 4;
            if(hero.dataset.visible!==String(visible)) {
                hero.dataset.visible=String(visible);
                hero.inert=!visible;
            }
            state.contact.visible = visible;
            state.contact.pulse *= Math.exp(-frame.delta * 2.5);
        },
        inspect() { return { ...state.contact }; },
        dispose() { disposed = true; abort.abort(); root.removeEventListener('click', activate); }
    };
}
