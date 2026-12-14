/**
 * Shared range control for the atmosphere console and cloud-detail drawer.
 * The caller owns state; sync displays the current rendered value.
 */
export function createRangeControl(options) {
    const element = document.createElement('label'), caption = document.createElement('span');
    const name = document.createElement('span'), output = document.createElement('output'), input = document.createElement('input');
    name.textContent = options.label;
    Object.assign(input, { id: options.key, type: 'range', min: options.min, max: options.max, step: options.step, value: options.value });
    element.htmlFor = input.id;
    output.htmlFor = input.id;
    caption.append(name, output);
    element.append(caption, input);
    function sync(value) {
        const label=Number(value).toFixed(2);
        if (document.activeElement !== input && input.value !== String(Number(label)))
            input.value = label;
        if(output.value!==label)output.value=label;
    }
    input.addEventListener('input', () => { output.value = Number(input.value).toFixed(2); options.onInput(Number(input.value)); });
    sync(options.value);
    return { element, input, sync };
}
