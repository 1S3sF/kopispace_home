import { WORLD_METRICS, cssColor, mixColor } from './finale-state.js';
// Native-DPR transparent stage. Base render order: bridge, wake, pod, foreground.
function strokePath(ctx, draw, { color, width = 1 }) {
    ctx.beginPath();
    draw();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
}
// One bridge illustration batches deck, piers, cables and hangers into shared paths.
function drawBridge(ctx, { frame, state }) {
    const { width: w, height: h, travel } = frame, deck = h * WORLD_METRICS.deckHeight, span = h * .44;
    const ink = cssColor(mixColor(state.palette.shadow, state.palette.light, .25), .85), glint = cssColor(mixColor(state.palette.accent,[1,.81,.45],state.style.dawn*.55), .7 + state.style.dawn*.23);
    const shift = (travel * state.motion.travelUnit * state.motion.bridgeSpeed) % span;
    strokePath(ctx, () => { ctx.moveTo(0, deck); ctx.lineTo(w, deck); }, { color: ink, width: 1.8 });
    strokePath(ctx, () => { ctx.moveTo(0, deck - 3); ctx.lineTo(w, deck - 3); }, { color: glint, width: .7 });
    strokePath(ctx, () => {
        for (let x = -span - shift; x < w + span; x += span) {
            ctx.moveTo(x, deck + h * .18);
            ctx.lineTo(x, deck - h * .083);
            ctx.lineTo(x + 3, deck - h * .083);
            ctx.lineTo(x + 3, deck + h * .18);
        }
    }, { color: ink, width: 1 });
    strokePath(ctx, () => {
        for (let x = -span - shift; x < w + span; x += span) {
            ctx.moveTo(x, deck - h * .08);
            ctx.quadraticCurveTo(x + span * .5, deck + .014 * h, x + span, deck - h * .08);
        }
    }, { color: ink, width: .9 });
    strokePath(ctx, () => {
        for (let x = -span - shift; x < w + span; x += span) {
            for (let k = 1; k < 12; k++) {
                const t = k / 12, top = deck - h * .08 + 4 * h * .047 * t * (1 - t);
                ctx.moveTo(x + span * t, top);
                ctx.lineTo(x + span * t, deck);
            }
        }
    }, { color: ink, width: .55 });
    ctx.fillStyle = glint;
    ctx.beginPath();
    for (let x = -(travel * state.motion.travelUnit * state.motion.bridgeSpeed) % 26; x < w; x += 26)
        ctx.rect(x, deck - 2, 1.3, 1.3);
    ctx.fill();
}
function drawWake(ctx, frame, state) {
    const { width: w, height: h, time } = frame, x = w * state.motion.shipX, y = h * WORLD_METRICS.deckHeight - h * .027;
    const length = h * (.12 + state.clouds.speed * .10);
    const gradient = ctx.createLinearGradient(x - length, 0, x, 0);
    gradient.addColorStop(0, cssColor(state.palette.light, 0));
    gradient.addColorStop(.75, cssColor(state.palette.light, .24));
    gradient.addColorStop(1, cssColor(state.palette.accent, .65));
    for (let k = 0; k < 4; k++) {
        strokePath(ctx, () => {
            ctx.moveTo(x - h * .021, y);
            ctx.bezierCurveTo(x - length * .35, y - h * .018, x - length * .65, y - h * .016 + Math.sin(time * .6 + k) * h * .012, x - length, y - h * .028);
        }, { color: gradient, width: 1.5 + k * 1.7 });
    }
}
// A single pod illustration keeps its hull, glazing and antenna in one local transform.
function drawBridgeSnow(ctx, { frame, state }) {
    const pile = state.weather.snowPile;
    if (pile <= 0)
        return;
    const deck = frame.height * WORLD_METRICS.deckHeight, span = frame.height * .44, shift = (frame.travel * state.motion.travelUnit * state.motion.bridgeSpeed) % span;
    ctx.save();
    ctx.strokeStyle = cssColor(mixColor(state.palette.light, [.95, .98, 1], .88), Math.min(1, pile * 1.5));
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, deck - 3 - pile);
    ctx.lineTo(frame.width, deck - 3 - pile);
    ctx.lineWidth = .8 + pile * 4;
    ctx.stroke();
    ctx.beginPath();
    for (let x = -span - shift; x < frame.width + span; x += span) {
        ctx.moveTo(x, deck - frame.height * .08 - pile);
        ctx.quadraticCurveTo(x + span * .5, deck + frame.height * .014 - pile, x + span, deck - frame.height * .08 - pile);
    }
    ctx.lineWidth = .5 + pile * 2.8;
    ctx.stroke();
    ctx.restore();
}
function drawPodSnow(ctx, { radius, pile, light }) {
    if (pile <= 0)
        return;
    const r = radius, gradient = ctx.createLinearGradient(0, -r * 1.08, 0, -r * .1);
    gradient.addColorStop(0, cssColor(mixColor(light, [1, 1, 1], .92), Math.min(1, pile * 1.7)));
    gradient.addColorStop(1, cssColor(mixColor(light, [.80, .91, 1], .65), Math.min(1, pile * 1.7)));
    ctx.beginPath();
    ctx.moveTo(-r * .95, -r * .30);
    ctx.quadraticCurveTo(-r * .7, -r * 1.12, 0, -r * 1.04);
    ctx.quadraticCurveTo(r * .75, -r * 1.1, r * .96, -r * .28);
    const edge = -r * (.72 - pile * .40);
    ctx.bezierCurveTo(r * .55, edge - r * .12, r * .22, edge + r * .1, 0, edge);
    ctx.bezierCurveTo(-r * .35, edge + r * .10, -r * .65, edge - r * .14, -r * .95, -r * .30);
    ctx.closePath();
    ctx.fillStyle = gradient;
    ctx.fill();
}
function drawContactSignal(ctx, { frame, state }) {
    const pulse = state.contact.pulse;
    if (pulse < .01)
        return;
    const x = frame.width * state.motion.shipX + frame.height * .026, y = frame.height * (WORLD_METRICS.deckHeight - .026);
    const length = frame.height * (.05 + (1 - pulse) * .17), gradient = ctx.createLinearGradient(x, y, x + length, y - 8);
    gradient.addColorStop(0, cssColor(state.palette.accent, pulse * .85));
    gradient.addColorStop(.65, cssColor(state.palette.light, pulse * .5));
    gradient.addColorStop(1, cssColor(state.palette.light, 0));
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + length * .45, y - 9, x + length, y - 6);
    ctx.strokeStyle = gradient;
    ctx.lineWidth = 2.2;
    ctx.stroke();
}
function drawPod(ctx, { frame, state }) {
    const { width: w, height: h, time } = frame, r = h * WORLD_METRICS.shipRadius;
    ctx.save();
    ctx.translate(w * state.motion.shipX, h * WORLD_METRICS.deckHeight - r - 3 + Math.sin(time * 1.1) * h * .002);
    const hull = ctx.createRadialGradient(-r * .4, -r * .5, 0, 0, 0, r * 1.2);
    hull.addColorStop(0, cssColor(mixColor([.79, .59, .96], state.palette.light, .62)));
    hull.addColorStop(.5, cssColor(mixColor([.62, .36, .81], state.palette.mid, .40)));
    hull.addColorStop(1, cssColor(mixColor([.30, .17, .45], state.palette.shadow, .60)));
    ctx.fillStyle = hull;
    ctx.strokeStyle = cssColor(mixColor(state.palette.shadow, [.16, .09, .24], .5));
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(r * .48, -r * .12, r * .38, r * .58, -.1, 0, Math.PI * 2);
    ctx.fillStyle = cssColor(mixColor(state.palette.shadow, [.20, .06, .30], .35));
    ctx.fill();
    ctx.strokeStyle = cssColor(state.palette.light, .7);
    ctx.stroke();
    strokePath(ctx, () => { ctx.ellipse(r * .55, -r * .20, r * .19, r * .38, -.1, Math.PI * .95, Math.PI * 1.7); }, { color: cssColor(state.palette.accent, .7), width: 1.2 });
    strokePath(ctx, () => { ctx.moveTo(-r * .18, -r * .98); ctx.lineTo(-r * .26, -r * 1.27); }, { color: cssColor(state.palette.light, .6), width: 1 });
    const podWarmth = state.eggPresence ? state.eggPresence.cabin : (state.easterEggs.cabin ? 1 : 0);
    if (podWarmth > 0.01) {
        ctx.save();ctx.globalAlpha*=podWarmth*podWarmth*(3-2*podWarmth);ctx.beginPath();ctx.ellipse(r*.48,-r*.12,r*.38,r*.58,-.1,0,Math.PI*2);ctx.clip();
        const warmth=ctx.createRadialGradient(r*.53,-r*.12,0,r*.53,-r*.12,r*.65);
        warmth.addColorStop(0,'rgba(255,180,85,.8)');warmth.addColorStop(1,'rgba(255,130,40,0)');
        ctx.fillStyle=warmth;ctx.fill();ctx.restore();
    }
    ctx.fillStyle = cssColor(state.palette.accent);
    ctx.beginPath();
    ctx.arc(-r * .26, -r * 1.27, 1.2, 0, 7);
    ctx.fill();
    strokePath(ctx,()=>{ctx.arc(0,0,r*.98,Math.PI*1.12,Math.PI*1.90);},{color:cssColor([1,.81,.49],state.style.dawn*.85),width:1.5});
    strokePath(ctx, () => { ctx.ellipse(-r * .05, r * .12, r * .86, r * .57, 0, .45, 2.7); }, { color: cssColor(state.palette.shadow, .4), width: .65 });
    ctx.fillStyle = cssColor(state.palette.shadow);
    ctx.fillRect(-r * .35, r * .91, r * .7, r * .13);
    drawPodSnow(ctx, { radius: r, pile: state.weather.snowPile, light: state.palette.light });
    ctx.restore();
}
// Cache only vector geometry: no offscreen-canvas producer/consumer synchronization.
// Cache the outer ellipse union as a compact smooth contour, without internal seams.
function createCloudShape(layer) {
 const caps=[];
 const random=i=>{const n=Math.sin(((i%20+20)%20)*127.1+layer*43.7)*43758.5453;return n-Math.floor(n);};
 for(let i=-2;i<23;i++){
 const x=i*1024/20,y=118+Math.sin(i*Math.PI/10+layer*2)*21+Math.sin(i*Math.PI/5+1.3)*8+random(i+30)*12,r=33+random(i+7)*30;
 caps.push({x,y,rx:r*1.2,ry:r*.79},{x:x+r*.55,y:y-r*.38,rx:r*.46,ry:r*.46*.88});
 }
 const points=[];
 for(let x=0;x<=1024;x+=16){let y=119;for(const cap of caps){const u=(x-cap.x)/cap.rx;if(Math.abs(u)<1)y=Math.min(y,cap.y-cap.ry*Math.sqrt(1-u*u));}points.push({x,y});}
 const body=new Path2D();body.moveTo(0,points[0].y);
 for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i];body.quadraticCurveTo(a.x,a.y,(a.x+b.x)/2,(a.y+b.y)/2);}
 body.lineTo(1024,points[64].y);body.lineTo(1024,375);body.lineTo(0,375);body.closePath();return {body,puffs:25};
}
function createCloudGradient(ctx,state){
 const palette=state.palette,gradient=ctx.createLinearGradient(0,30,0,250);
 gradient.addColorStop(0,cssColor(mixColor(mixColor(mixColor(palette.light,palette.mid,.20),[1,.83,.58],state.style.dawn*.28),[.96,.99,1],state.weather.snowPile*.9)));
 gradient.addColorStop(.30,cssColor(mixColor(palette.mid,palette.light,.20)));
 gradient.addColorStop(.72,cssColor(palette.shadow));
 gradient.addColorStop(1,cssColor(mixColor(palette.shadow,palette.zenith,.62)));
 return gradient;
}
function drawCloudCopies(ctx, options) {
    const { shape, frame, state, tileWidth, tileHeight, y, shift, gradient } = options;
    for (let x = -shift; x < frame.width; x += tileWidth) {
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(tileWidth / 1024, tileHeight / 256);
        ctx.fillStyle = gradient;
        ctx.globalAlpha=1-state.clouds.sparsity*.85;
        ctx.fill(shape.body);
        ctx.restore();
    }
}
function drawForeground(ctx, payload, shapes) {
    const { state, frame } = payload;
    for (let layer = 0; layer < shapes.length; layer++) {
        const tileWidth = frame.height * 1.5, tileHeight = frame.height * .30 * state.clouds.amplitude;
        const speed = state.motion.layerSpeeds[layer + 6];
        const shift = (frame.travel * state.motion.travelUnit * speed + state.motion.pointer * 4 * speed) % tileWidth;
        const y = frame.height * (state.clouds.sparsity * (.12 + layer*.045) + (layer ? .915 : .775) + state.style.cloudShift * .35 - state.clouds.height * .6 - (state.clouds.density - 1) * .03) + Math.sin(frame.time * .13 + layer) * 1.2;
        if (y >= frame.height)
            continue;
        const gradient = createCloudGradient(ctx,state);
        drawCloudCopies(ctx, { shape: shapes[layer], frame, state, tileWidth, tileHeight, y, shift, gradient });
        if (y + tileHeight < frame.height) {
            ctx.fillStyle = cssColor(mixColor(state.palette.shadow, state.palette.zenith, .62));
            ctx.fillRect(0, y + tileHeight, frame.width, frame.height - y - tileHeight);
        }
    }
}
export function createStage(canvas) {
    const context = canvas.getContext('2d', { alpha: true }), shapes = [createCloudShape(0), createCloudShape(1)];
    return { context,
        resize(width, height) { canvas.width = Math.round(width * devicePixelRatio); canvas.height = Math.round(height * devicePixelRatio); context.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0); },
        clear(frame) { context.clearRect(0, 0, frame.width, frame.height); },
        renderObjects(payload) { drawBridge(context, payload); drawBridgeSnow(context, payload); drawWake(context, payload.frame, payload.state); drawPod(context, payload); drawContactSignal(context, payload); },
        renderForeground(payload) { drawForeground(context, payload, shapes); },
        inspect() { return { cachedCloudPaths: shapes.length, cloudPuffs: shapes.map(shape => shape.puffs), perFramePatterns: 0, offscreenImages: 0 }; },
        dispose() { context.clearRect(0, 0, canvas.width, canvas.height); shapes.length = 0; }
    };
}
