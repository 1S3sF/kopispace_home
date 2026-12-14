import { BACKDROP_GLSL, createBackdropUniforms } from './finale-backdrop.js';
import { RENDER_BUDGET } from './finale-state.js';
// Sparse clouds taper their geometry before 2D wind erosion and optical transmission.
// Packed cluster R/G replaces 1D coverage; one extra R/G sample supplies horizontal wisps.
// Zero sparsity retains the original dense geometry, alpha and lighting arithmetic.
// Single full-screen triangle, one program, one static packed 512px noise texture, no FBOs. Six perspective cloud bands; two foreground bands live in the transparent stage.
const VERTEX = `#version 300 es
in vec2 position;void main(){gl_Position=vec4(position,0.,1.);}`;
const FRAGMENT = `#version 300 es
precision highp float;
out vec4 fragmentColor;
uniform vec2 resolution;
uniform sampler2D noiseMap;
uniform float travel,time,pointer,height,amplitude,density,sparsity,brush,fog,worldHeight,travelUnit;
uniform vec3 zenith,horizon,light,mid,shadow,accent;
uniform vec4 distantSpeeds,nearSpeeds,atmosphere;
uniform float violet,cloudShift,stars,meteorIntensity,rainLevel;
uniform vec2 paintWave;
uniform vec3 meteor,storm;
vec4 sampleNoiseMap(vec2 p){return textureLod(noiseMap,p,0.);}
float square(float value){return value*value;}
float noise(vec2 p){return sampleNoiseMap((p+.5)/128.).r;}
float fbm(vec2 p){return sampleNoiseMap((p+.5)/128.).g;}
float velocity(float i){if(i<.5)return distantSpeeds.x;if(i<1.5)return distantSpeeds.y;if(i<2.5)return distantSpeeds.z;if(i<3.5)return distantSpeeds.w;if(i<4.5)return nearSpeeds.x;return nearSpeeds.y;}
vec3 paintColor(float tone){
 vec3 ink=mix(shadow*.88,mid,smoothstep(.0,.58,tone));
 return mix(ink,light,smoothstep(.48,1.,tone));
}
vec3 skyColor(vec2 uv,float y){
 vec3 color=mix(zenith,horizon,smoothstep(.03,.66+cloudShift*.5,y));
 if(atmosphere.y>.001){
 vec2 sun=vec2((uv.x-.64)*resolution.x/resolution.y,y-.405);
 float halo=exp(-dot(sun*vec2(2.4,5.8),sun*vec2(2.4,5.8)));
 float core=exp(-dot(sun*vec2(67.,81.),sun*vec2(67.,81.)));
 color+=atmosphere.y*(vec3(.86,.39,.15)*halo+vec3(1.45,1.24,.92)*core);
 float rise=max(0.,.405-y),drift=sin(time*.12)*.008;
 vec4 rays=(uv.x-.64+drift)+rise*vec4(-.95,-.32,.43,1.08);
 vec4 beams=exp(-rays*rays/vec4(.00045,.00018,.00030,.00055));
 float shaft=dot(beams,vec4(.038,.052,.045,.025))*smoothstep(0.,.07,rise)*exp(-rise*4.);
 color+=vec3(1.,.72,.39)*shaft*atmosphere.y;
 }
 if(stars>.01){
 float starPower=stars*(.75+atmosphere.w*.55);
 // Layer 1: dense deep-sky starfield with natural blackbody color temperatures.
 vec2 fieldA=vec2(260.,155.),gridA=uv*fieldA,cellA=floor(gridA);
 float rndA=sampleNoiseMap((cellA+.5)/128.).b;
 if(rndA>=mix(.988,.955,atmosphere.w)){
 vec2 centerA=vec2(.22+rndA*.56,.22+sampleNoiseMap((cellA+vec2(19.5,7.5))/128.).b*.56);
 vec2 dA=fract(gridA)-centerA;
 float ptA=exp(-dot(dA,dA)*46.);
 float twA=.62+.38*sin(time*(.9+fract(rndA*17.)*1.4)+rndA*71.);
 vec3 tintA=mix(vec3(.58,.82,1.),vec3(1.,.86,.64),fract(rndA*37.));
 color+=tintA*ptA*starPower*twA*(.85+atmosphere.w*.55);
 }
 // Layer 2: bright 1st-magnitude hero jewel stars with subtle diffraction cross-glints.
 vec2 fieldB=vec2(68.,40.),gridB=uv*fieldB,cellB=floor(gridB);
 float rndB=sampleNoiseMap((cellB+vec2(41.5,13.5))/128.).b;
 if(rndB>=mix(.991,.968,atmosphere.w)){
 vec2 centerB=vec2(.25+rndB*.50,.25+sampleNoiseMap((cellB+vec2(7.5,53.5))/128.).b*.50);
 vec2 dB=fract(gridB)-centerB;
 float coreB=exp(-dot(dB,dB)*85.);
 float haloB=exp(-dot(dB,dB)*14.)*.34;
 float glintB=(exp(-abs(dB.x)*36.-abs(dB.y)*7.)+exp(-abs(dB.y)*36.-abs(dB.x)*7.))*.42;
 float twB=.72+.28*sin(time*1.6+rndB*97.);
 vec3 tintB=mix(vec3(.66,.88,1.),vec3(1.,.90,.74),fract(rndB*23.));
 color+=tintB*(coreB*1.35+haloB+glintB)*starPower*twB;
 }
 }
 if(atmosphere.w>.01){
 // Sweeping diagonal Milky Way river with luminous star-clouds and dark central cosmic dust rift.
 float mwLine=.36-uv.x*.22+.065*sin(uv.x*3.4+.8);
 float mwDist=y-mwLine;
 float mwBand=exp(-square(mwDist*5.8));
 float mwCore=exp(-square(mwDist*14.5));
 float mwCloud=fbm(uv*vec2(5.5,11.)+vec2(time*.0015,-uv.x*.6));
 float dustLane=smoothstep(.34,.72,fbm(uv*vec2(11.,24.)+vec2(3.7,1.9)))*exp(-square(mwDist*22.));
 float galactic=max(0.,mwBand*(.42+mwCloud*.95)-dustLane*.52);
 vec3 outerMw=mix(vec3(.14,.16,.34),vec3(.30,.12,.42),violet);
 vec3 innerMw=mix(vec3(.38,.44,.68),vec3(.58,.30,.66),violet);
 vec3 warmCore=mix(vec3(.62,.54,.72),vec3(.78,.46,.68),violet);
 color+=(outerMw*galactic*.68+innerMw*mwCore*mwCloud*.46+warmCore*mwCore*pow(mwCloud,2.)*.32)*atmosphere.w;
 }
 if(atmosphere.z>.01&&y<.58){
 // Dual sweeping polar aurora curtains with altitude-driven emerald -> turquoise -> violet -> magenta spectrum.
 float bendA=.34+.062*sin(uv.x*4.4+time*.12)+.030*sin(uv.x*10.5-time*.06);
 float riseA=bendA-y;
 float curtainA=exp(-max(0.,riseA)*5.4)*smoothstep(bendA+.028,bendA-.018,y)*smoothstep(.34,.02,riseA);
 float waveN=noise(vec2(uv.x*4.2+time*.014,y*1.6));
 float raysA=.35+.65*pow(.5+.5*sin(uv.x*78.+waveN*10.5+time*.22),2.4);
 float edgeGlowA=exp(-square((y-bendA+.010)*40.))*(.45+.55*raysA);
 float altA=clamp(riseA/.28,0.,1.);
 vec3 baseEmerald=mix(vec3(.08,.92,.62),vec3(.22,.94,.76),violet*.45);
 vec3 midCyanViolet=mix(vec3(.16,.56,.94),vec3(.54,.30,.98),violet*.72);
 vec3 topMagenta=mix(vec3(.44,.14,.70),vec3(.78,.16,.60),violet*.65);
 vec3 specA=mix(baseEmerald,midCyanViolet,smoothstep(.06,.50,altA));
 specA=mix(specA,topMagenta,smoothstep(.42,.92,altA));
 float driftMaskA=.58+.42*sin(uv.x*4.6-time*.08+1.1);

 float bendB=.23+.052*sin(uv.x*3.6-time*.09+2.2)+.024*sin(uv.x*9.2+time*.05);
 float riseB=bendB-y;
 float curtainB=exp(-max(0.,riseB)*5.8)*smoothstep(bendB+.024,bendB-.015,y)*smoothstep(.28,.02,riseB);
 float raysB=.38+.62*pow(.5+.5*sin(uv.x*56.-waveN*8.5-time*.18),2.2);
 float altB=clamp(riseB/.22,0.,1.);
 vec3 specB=mix(mix(vec3(.14,.84,.72),vec3(.56,.34,1.),violet*.62),topMagenta,smoothstep(.26,.86,altB));
 float driftMaskB=.55+.45*sin(uv.x*4.0+time*.07+2.6);

 color+=(specA*(curtainA*raysA*1.55+edgeGlowA*.24)*driftMaskA+specB*curtainB*raysB*.92*driftMaskB)*atmosphere.z;
 }
 if(rainLevel>.001){
 float slant=uv.x*resolution.x/resolution.y+y*.25;
 float sheetA=.5+.5*sin(slant*5.6+time*.22+noise(vec2(slant*1.9,time*.07))*2.6);
 float sheetB=.5+.5*sin(slant*12.8-time*.16+noise(vec2(slant*4.2,y*1.5))*2.2);
 float curtain=(sheetA*.62+sheetB*.38)*smoothstep(.02,.28,y)*(1.-smoothstep(.76,.99,y));
 float dampBand=exp(-square((y-.71)/.15))*rainLevel;
 vec3 dampTone=mix(vec3(.07,.14,.26),vec3(.17,.10,.30),violet);
 vec3 rainSheen=mix(vec3(.24,.38,.58),vec3(.46,.34,.66),violet);
 color=mix(color,mix(horizon,dampTone,.50),smoothstep(.08,.90,y)*rainLevel*.32);
 color+=rainSheen*(curtain*.105+dampBand*.115)*rainLevel*(1.-atmosphere.y*.55);
 if(storm.z>.001){
 vec2 stormDelta=vec2((uv.x-storm.x)*resolution.x/resolution.y,(y-storm.y)*.9);
 float skyFlash=exp(-dot(stormDelta/vec2(.56,.36),stormDelta/vec2(.56,.36)));
 vec3 bolt=mix(vec3(.26,.46,.82),vec3(.52,.34,.84),violet);
 color+=bolt*skyFlash*storm.z*.48;
 }
 }
 return color;
}
${BACKDROP_GLSL}
void main(){
 vec2 uv=gl_FragCoord.xy/resolution;float y=1.-uv.y,aspect=resolution.x/resolution.y;
 vec3 color=vec3(0.);
 float paint=clamp(violet+paintWave.x*exp(-square((uv.x-paintWave.y)*3.8)),0.,1.);
 float offset=cloudShift-height-(density-1.)*.025;
 float nearest=min(5.,floor(sqrt(max(0.,(y-offset-.43+.016*amplitude)/(.34+sparsity*.05-.056*amplitude)))*5.));
 vec3 cloudColor=vec3(0.);float transmittance=1.;
 if(y>.40+offset-.045*amplitude){
 for(int k=0;k<3;k++){
 float layer=nearest-float(k);if(layer<0.)break;
 float depthIndex=layer*.2;
 float amp=(.008+.028*depthIndex*depthIndex)*amplitude;
 float base=.43+(.34+sparsity*.05)*depthIndex*depthIndex+offset;
 float thickness=(.018+.10*depthIndex)*density*(1.-sparsity*.70);
 // A conservative lower bound skips invisible rear bands before any texture fetch.
 // The margin includes dense feathering, the largest sparse wisp offset and its soft base.
 if(y>base+thickness+amp*.6+(sparsity>0.?.048:.006))continue;
 if(y<base-amp*1.9)continue;
 vec2 p=vec2((uv.x*aspect+travel*velocity(layer)*travelUnit/worldHeight+pointer*velocity(layer)*.003)*(10.-layer*.70)+layer*13.3,time*.009+layer*8.7);
 float warp=noise(p*.57);
 float rolling=fbm(p+vec2(warp*1.3,warp*.3));
 float billow=sqrt(.03+.97*abs(sin(p.x*3.2+warp*3.4)));
 float top=base-(rolling*.88+billow*.16+noise(p*4.7)*.12-.28)*amp*2.2;
 top+=(noise(p*9.)-.5)*max(paint,brush*.45)*.0035;
 float bottom=base+thickness+((rolling-.5)*.5+(warp-.5)*.7)*amp;
 float opticalDensity=1.;
 float alpha=smoothstep(top-.0015,top+.0025,y)*(1.-smoothstep(bottom-.004,bottom+.006,y));
 if(sparsity>0.){
 vec4 clusterField=sampleNoiseMap((vec2(p.x*(.11+layer*.026)+layer*11.9,31.7+layer*5.9+time*.002)+.5)/128.);
 float clusterNoise=clamp((clusterField.r*.58+clusterField.g*.42-.5)*1.9+.5,0.,1.);
 float threshold=.15+sparsity*.48;
 float cluster=smoothstep(threshold-.16,threshold+.12,clusterNoise);
 float separation=smoothstep(0.,.30,sparsity);
 float envelope=mix(1.,cluster,separation);
 float bodyScale=envelope*(1.-smoothstep(.72,1.,sparsity)*.94);
 if(bodyScale<.0001)continue;
 // Both surfaces meet at a drifting spine: there is no vertical coverage eraser.
 float spine=base+thickness*.20+(clusterField.g-.5)*amp*.20*separation;
 top=mix(spine,top,bodyScale);
 bottom=mix(spine,bottom,bodyScale);
 thickness*=bodyScale;
 vec4 strands=sampleNoiseMap((vec2(p.x*.55+warp*.8+layer*3.,(y-base)*180.+time*.011+layer*7.1)+.5)/128.);
 float tail=1.-envelope;
 top+=(strands.r-.5)*amp*.24*sparsity*tail*bodyScale;
 bottom+=(strands.g-.5)*(.005+.013*depthIndex)*sparsity*sqrt(bodyScale);
 float topSoft=.0015+separation*square(1.-bodyScale)*(.005+.003*depthIndex);
 float bottomSoft=.004+separation*(sparsity*.010+tail*.012);
 float relativeHeight=clamp((y-top)/max(.0001,bottom-top),0.,1.);
 float fringe=clamp(tail*.75+smoothstep(.55,.95,relativeHeight)*.45,0.,1.);
 float fibers=smoothstep(.22,.70,strands.r*.4+strands.g*.6);
 float geometricAlpha=smoothstep(top-topSoft,top+topSoft*1.6666667,y)*(1.-smoothstep(bottom-bottomSoft,bottom+bottomSoft*1.5,y));
 opticalDensity=bodyScale*mix(1.,fibers,fringe*sparsity)*sqrt(geometricAlpha);
 // Optically thick cores saturate to opaque, retaining the existing backdrop early-out.
 float transmission=mix(1.,min(1.,(1.-exp(-opticalDensity*opticalDensity*7.))/.99),separation);
 alpha=geometricAlpha*transmission;
 }

 if(alpha>.001){
 float depth=clamp((y-top)/max(thickness,.0001),0.,1.);
 float volume=fbm(vec2(p.x*2.+warp,(y-base)*43.+layer*5.));
 float tone=clamp(.97-depth*.76+(volume-.48)*.55,0.,1.);
 tone=mix(tone,floor(tone*7.)/7.,max(brush*.45,paint*.88));
 vec3 band=mix(shadow,mid,smoothstep(.06,.55,tone));
 band=mix(band,light,smoothstep(.48,.98,tone));
 band+=light*.16*exp(-depth*25.);
 float gold=atmosphere.y*exp(-depth*24.)*exp(-square((uv.x-.64)*2.6));
 band=mix(band,paintColor(tone),paint*.76);
 band+=vec3(1.,.63,.24)*gold*.70;
 band=mix(band,horizon,fog*(.42-layer*.055));
 if(sparsity>0.){
 float thin=sparsity*square(1.-clamp(opticalDensity,0.,1.));
 vec3 skylight=mix(horizon,light,.66)+accent*atmosphere.z*.06;
 band=mix(band,skylight,thin*.88);
 band+=light*thin*.045;
 }
 if(storm.z>.001){
 vec2 stormDistance=vec2((uv.x-storm.x)*aspect,y-storm.y);
 float belly=exp(-dot(stormDistance/vec2(.28,.13),stormDistance/vec2(.28,.13)));
 float core=exp(-dot(stormDistance/vec2(.11,.055),stormDistance/vec2(.11,.055)));
 float pocket=.28+.72*smoothstep(.08,.52,depth);
 vec3 boltColor=mix(vec3(.38,.62,1.),vec3(.70,.48,1.),violet);
 band+=boltColor*(belly*.58+core*.75)*storm.z*(.40+volume*.60)*pocket;
 }
 if(meteorIntensity>.001){
 vec2 distance=vec2((uv.x-meteor.x)*aspect,y-meteor.y);
 float wideScatter=exp(-dot(distance/vec2(.18,.095),distance/vec2(.18,.095)));
 float hotCore=exp(-dot(distance/vec2(.062,.034),distance/vec2(.062,.034)));
 float interior=.32+.68*smoothstep(.015,.26,depth);
 vec3 flash=mix(vec3(.48,.90,1.),vec3(1.,.70,.32),meteor.z);
 vec3 hot=mix(vec3(.86,.97,1.),vec3(1.,.93,.76),meteor.z);
 band+=(flash*wideScatter*.72+hot*hotCore*.95)*meteorIntensity*(.42+volume*.52)*interior;
 }
 cloudColor+=band*alpha*transmittance;transmittance*=1.-alpha;
 if(transmittance<.0001)break;
 }}}
 if(transmittance>.0001){
 color=skyColor(uv,y);
 color=backdropColor(vec3(uv.x,y,paint),color);
 }
 color=cloudColor+color*transmittance;
 if(rainLevel>.001){
 float rainMask=0.;
 for(int r=0;r<2;r++){
 float rf=float(r);
 vec2 st=vec2(uv.x*aspect+y*(.25+rf*.018),y);
 vec2 scale=r==0?vec2(72.,6.6):vec2(44.,4.0);
 float col=floor(st.x*scale.x);
 float colPhase=sampleNoiseMap(vec2((col+13.5+rf*37.)/128.,(5.5+rf*19.)/128.)).r;
 vec2 grid=vec2(st.x*scale.x,st.y*scale.y-time*(2.15+rf*1.25)+colPhase*17.3);
 vec2 cell=floor(grid),local=fract(grid);
 vec4 cellNoise=sampleNoiseMap((cell+vec2(17.5+rf*41.,9.5))/128.);
 float present=step(mix(.92,.54,rainLevel),cellNoise.b);
 float xDist=abs(local.x-.5-(cellNoise.r-.5)*.54);
 float strand=smoothstep(.105-rf*.018,0.,xDist);
 float taper=smoothstep(.10,.92,local.y)*(1.-smoothstep(.92,1.,local.y));
 rainMask+=present*strand*taper*(.22+rf*.18);
 }
 vec3 gpuRain=mix(mix(vec3(.56,.74,.96),vec3(.80,.66,.98),violet*.72),light,.34);
 color+=gpuRain*rainMask*rainLevel*(.44+storm.z*.48);
 }
 float paper=sampleNoiseMap(gl_FragCoord.xy/128.).b-.5;
 color+=paper*(.002+max(paint,brush*.35)*.018);
 fragmentColor=vec4(color,1.);
}
`;
function compileShader(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return shader;
}
function createProgram(gl) {
    const program = gl.createProgram();
    const shaders = [compileShader(gl, gl.VERTEX_SHADER, VERTEX), compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT)];
    for (const shader of shaders)
        gl.attachShader(program, shader);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
        throw Error(shaders.map(shader => gl.getShaderInfoLog(shader)).join('\n') + gl.getProgramInfoLog(program));
    for (const shader of shaders) {
        gl.detachShader(program, shader);
        gl.deleteShader(shader);
    }
    return program;
}
// Packed lookup: R = coherent noise, G = three-octave FBM, B = white paper/stars.
// Four samples per base cell retain the fine octave while removing repeated GPU FBM work.
function createNoisePixels() {
    const cells = 128, scale = 4, size = cells * scale, grid = new Float32Array(cells * cells);
    let seed = 142857;
    for (let i = 0; i < grid.length; i++) {
        seed ^= seed << 13;
        seed ^= seed >>> 17;
        seed ^= seed << 5;
        grid[i] = (seed & 255) / 255;
    }
    function samplePoint(x, y) {
        const ix = Math.floor(x), iy = Math.floor(y);
        let fx = x - ix, fy = y - iy;
        fx = fx * fx * (3 - 2 * fx);
        fy = fy * fy * (3 - 2 * fy);
        const a = grid[(iy & 127) * cells + (ix & 127)], b = grid[(iy & 127) * cells + ((ix + 1) & 127)];
        const c = grid[((iy + 1) & 127) * cells + (ix & 127)], d = grid[((iy + 1) & 127) * cells + ((ix + 1) & 127)];
        return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
    }
    const pixels = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++)
        for (let x = 0; x < size; x++) {
            const px = (x + .5) / scale - .5, py = (y + .5) / scale - .5, index = (y * size + x) * 4;
            const base = samplePoint(px, py), fbm = .57 * base + .28 * samplePoint(px * 2 + 13.1, py * 2 + 13.1) + .15 * samplePoint(px * 4 + 7.7, py * 4 + 7.7);
            pixels[index] = Math.round(base * 255);
            pixels[index + 1] = Math.round(fbm * 255);
            pixels[index + 2] = Math.round(grid[(Math.floor(y / scale) & 127) * cells + (Math.floor(x / scale) & 127)] * 255);
            pixels[index + 3] = 255;
        }
    return { size, pixels };
}
function createNoiseTexture(gl) {
    const { size, pixels } = createNoisePixels(), texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    return { texture, size };
}
// One resource factory owns the GL lifecycle; its returned methods share only that context.
export function createSky(canvas) {
    const started = performance.now();
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'default' });
    if (!gl)
        throw Error('当前设备无法启用 WebGL 云海');
    const contextMs = performance.now() - started, fieldStarted = performance.now();
    const noiseMap = createNoiseTexture(gl), fieldMs = performance.now() - fieldStarted, compileStarted = performance.now();
    const program = createProgram(gl), buffer = gl.createBuffer(), uniforms = new Map();
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const location = gl.getAttribLocation(program, 'position');
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, 2, gl.FLOAT, false, 0, 0);
    for (const key of ['atmosphere', 'violet', 'cloudShift', 'stars', 'paintWave', 'meteor', 'meteorIntensity', 'rainLevel', 'storm', 'resolution', 'worldHeight', 'travelUnit', 'distantSpeeds', 'nearSpeeds', 'travel', 'time', 'pointer', 'height', 'amplitude', 'density', 'sparsity', 'brush', 'fog', 'zenith', 'horizon', 'light', 'mid', 'shadow', 'accent'])
        uniforms.set(key, gl.getUniformLocation(program, key));
    const writeBackdropUniforms=createBackdropUniforms(gl,program);
    const compileMs = performance.now() - compileStarted;
    return {
        contextMs, fieldMs, noiseSize: noiseMap.size, compileMs, firstFrameMs: 0, gl,
        resize(width, height) { const dpr = Math.min(devicePixelRatio, RENDER_BUDGET.skyDprLimit) * RENDER_BUDGET.skyScale; canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr); gl.viewport(0, 0, canvas.width, canvas.height); gl.uniform1f(uniforms.get('worldHeight'), height); },
        render({ state, frame }) {
            gl.uniform2f(uniforms.get('resolution'), canvas.width, canvas.height);
            const speeds=state.motion.layerSpeeds;
            gl.uniform4f(uniforms.get('distantSpeeds'),speeds[0],speeds[1],speeds[2],speeds[3]);
            gl.uniform4f(uniforms.get('nearSpeeds'),speeds[4],speeds[5],speeds[6],speeds[7]);
            gl.uniform1f(uniforms.get('travelUnit'), state.motion.travelUnit);
            for (const key of ['height', 'amplitude', 'density', 'sparsity', 'brush', 'fog'])
                gl.uniform1f(uniforms.get(key), state.clouds[key]);
            gl.uniform1f(uniforms.get('travel'), frame.travel);
            gl.uniform1f(uniforms.get('time'), frame.time);
            gl.uniform1f(uniforms.get('pointer'), state.motion.pointer);
            for (const key of ['zenith', 'horizon', 'light', 'mid', 'shadow', 'accent'])
                gl.uniform3fv(uniforms.get(key), state.palette[key]);
            gl.uniform4f(uniforms.get('atmosphere'), state.style.depth, state.style.dawn, state.style.aurora, state.style.cosmos);
            gl.uniform1f(uniforms.get('violet'), state.style.violet);
            gl.uniform1f(uniforms.get('cloudShift'), state.style.cloudShift);
            gl.uniform1f(uniforms.get('stars'), state.style.stars);
            gl.uniform2f(uniforms.get('paintWave'), state.style.wave, state.style.waveX);
            gl.uniform3fv(uniforms.get('meteor'), state.lighting.meteor);
            gl.uniform1f(uniforms.get('meteorIntensity'), state.lighting.intensity);
            gl.uniform1f(uniforms.get('rainLevel'), state.weather.rain);
            gl.uniform3fv(uniforms.get('storm'), state.lighting.storm);
            writeBackdropUniforms(state);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
            if (!this.firstFrameMs) {
                gl.finish();
                this.firstFrameMs = performance.now() - started;
            }
        },
        dispose() { gl.deleteTexture(noiseMap.texture); gl.deleteBuffer(buffer); gl.deleteProgram(program); gl.getExtension('WEBGL_lose_context')?.loseContext(); }
    };
}
