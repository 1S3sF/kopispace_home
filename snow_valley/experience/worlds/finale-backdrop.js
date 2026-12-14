import { createRangeControl } from './finale-controls.js';

/**
 * Backdrop contract: normalized screen coordinates, y measured from the top.
 * Owns defaults, UI and one vec4 uniform; borrows the sky's noise and palette.
 * The host calls backdropColor only behind transmissive clouds. No GPU resources.
 * parallax has a maximum spatial velocity of .0072, below the .08 far-cloud rate.
 */
export const BACKDROP_DEFAULTS = Object.freeze({ mist: 0, peak: 1, reflection: .75, parallax: .30 });
const CONTROLS = Object.freeze([
    { key: 'mist', label: '背景雾化', min: 0, max: 1 },
    { key: 'peak', label: '雪山峰高', min: .60, max: 1.25 },
    { key: 'reflection', label: '湖面映照', min: 0, max: 1 },
    { key: 'parallax', label: '远景视差', min: 0, max: 1 }
]);
export function createBackdropState() { return { ...BACKDROP_DEFAULTS }; }
export function resetBackdrop(state) { Object.assign(state.backdrop, BACKDROP_DEFAULTS); }

export function createBackdrop(state, { host, invalidate, onUserChange }) {
    const controls = new Map(), container = document.createElement('div');
    container.className = 'backdrop-controls';
    function syncUI() {
        for (const [key, range] of controls)
            range.sync(state.backdrop[key]);
    }
    function setParameter(key, value) {
        const control = CONTROLS.find(item => item.key === key);
        if (!control) throw Error('Unknown backdrop parameter: ' + key);
        state.backdrop[key] = Math.max(control.min, Math.min(control.max, value));
        controls.get(key).sync(state.backdrop[key]);
        onUserChange?.(key);
        invalidate();
    }
    for (const control of CONTROLS) {
        const range = createRangeControl({ ...control, key: 'backdrop-' + control.key, step: .01,
            value: state.backdrop[control.key], onInput: value => setParameter(control.key, value) });
        controls.set(control.key, range);
        container.append(range.element);
    }
    host.append(container);
    return { id: 'backdrop', setParameter, syncUI,
        reset() { resetBackdrop(state); syncUI(); },
        inspect() { return { ...state.backdrop, resources: { canvases: 0, textures: 0, framebuffers: 0 }, maxParallaxSpeed: .0072 }; },
        dispose() { container.remove(); controls.clear(); }
    };
}

export function createBackdropUniforms(gl, program) {
    const location = gl.getUniformLocation(program, 'backdropParams');
    return state => {
        const backdrop = state.backdrop;
        gl.uniform4f(location, backdrop.mist, backdrop.peak, backdrop.reflection, backdrop.parallax);
    };
}

// Analytic knife ridges + packed ridged noise: no ray march, octave loop or extra texture.
export const BACKDROP_GLSL = `
uniform vec4 backdropParams;
float knifePeak(float x,float center,float span){
 float wedge=max(0.,1.-abs(x-center)/span);
 return wedge*wedge*sqrt(wedge);
}
float primaryRidge(float x){
 if(x<.045)return mix(.075,.14,clamp(x/.045,0.,1.));
 if(x<.10)return mix(.14,.23,(x-.045)/.055);
 if(x<.155)return mix(.23,.34,(x-.10)/.055);
 if(x<.19)return mix(.34,.405,(x-.155)/.035);
 if(x<.214)return mix(.405,.335,(x-.19)/.024);
 if(x<.248)return mix(.335,.31,(x-.214)/.034);
 if(x<.287)return mix(.31,.175,(x-.248)/.039);
 if(x<.316)return mix(.175,.205,(x-.287)/.029);
 if(x<.39)return mix(.205,.095,(x-.316)/.074);
 return .095*clamp((.51-x)/.12,0.,1.);
}
vec4 lofotenMass(vec2 p,float paint){
 if(p.x>.565)return vec4(0.);
 vec4 contour=sampleNoiseMap(vec2(p.x*87.+19.,23.5)/128.);
 float ridge=1.-abs(contour.r*2.-1.);
 float height=max(primaryRidge(p.x),.265*knifePeak(p.x,.335,.225));
 height+=smoothstep(0.,.04,height)*(.010*ridge+.006*(1.-abs(contour.g*2.-1.)));
 float top=.565-height*backdropParams.y;
 float farHeight=.235*knifePeak(p.x,.335,.22);
 float distant=.557-(farHeight+.010*ridge*smoothstep(0.,.03,farHeight))*backdropParams.y;
 float edge=1.4/resolution.y;
 if(p.y<min(top,distant)-edge)return vec4(0.);
 float mainMask=smoothstep(top-edge,top+edge,p.y);
 float farMask=smoothstep(distant-edge,distant+edge,p.y);
 vec4 field=sampleNoiseMap((vec2(p.x*238.+p.y*53.+contour.g*7.,p.y*17.-p.x*8.)+29.)/128.);
 float crag=1.-abs(field.r*2.-1.);
 vec3 normal=normalize(vec3((p.x-.19)*8.+(field.r-.5)*.7,-.7,1.));
 float facing=smoothstep(.17,.38,p.x)*(.48+.52*max(0.,dot(normal,normalize(vec3(.75,-.3,.7)))));
 float altitude=clamp((.565-p.y)/max(.025,.565-top),0.,1.);
 float snow=smoothstep(.35,.87,altitude*.65+crag*.43+facing*.23);
 snow*=.20+.80*facing;
 vec3 rock=mix(shadow*.66,mid*.52,.20+field.g*.45);
 vec3 ice=mix(light,vec3(.57,.71,.87),.24*(1.-atmosphere.y));
 ice=mix(ice,vec3(1.,.77,.52),atmosphere.y*facing*.72);
 ice+=mix(vec3(.08,.36,.26),vec3(.34,.20,.46),violet*.55)*atmosphere.z*facing;
 vec3 surface=mix(rock,ice,snow);
 surface+=light*facing*pow(crag,7.)*.13;
 if(storm.z>.001)surface+=mix(vec3(.34,.58,.96),vec3(.66,.46,1.),violet)*facing*(.22+snow*.48)*storm.z*.45;
 surface=mix(surface,paintColor(clamp(.10+snow*.64+field.g*.12,0.,1.))*.77,paint*.56);
 // Keep the title's left-facing wall quiet; sunlit snow belongs on the right-facing blade.
 float quiet=(1.-smoothstep(.28,.43,p.x))*(1.-smoothstep(.43,.51,p.y));
 surface*=1.-quiet*.48;
 vec3 farColor=mix(mid*.48,light*.68,snow*.55);
 vec3 color=mix(farColor,surface,mainMask);
 float frontHeight=.155*knifePeak(p.x,.045,.44);
 float frontTop=.57-frontHeight-ridge*.012*smoothstep(0.,.04,frontHeight);
 float front=smoothstep(frontTop-edge,frontTop+edge,p.y);
 color=mix(color,mix(shadow*.55,mid*.27,field.g),front*.83);
 return vec4(color,max(mainMask,farMask));
}
vec4 fjordCoast(vec2 p,float paint){
 if(p.x<.72||p.y<.47||p.y>.72)return vec4(0.);
 float bank=smoothstep(.72,1.,p.x);
 vec4 field=sampleNoiseMap(vec2(p.x*49.+8.,54.7)/128.);
 float ridge=1.-abs(field.r*2.-1.);
 float top=.563-bank*.060-ridge*.012*bank;
 float bottom=.568+bank*bank*.115;
 float edge=1.5/resolution.y;
 float mask=smoothstep(top-edge,top+edge,p.y)*(1.-smoothstep(bottom-edge,bottom+edge,p.y));
 float snow=exp(-max(0.,p.y-top)*62.)*(.35+ridge*.55);
 vec3 color=mix(shadow*.75,mix(light,accent,atmosphere.y*.24),snow*.74);
 color=mix(color,paintColor(.15+snow*.60)*.72,paint*.55);
 return vec4(color,mask);
}
// The mirror samples the same analytic environment at its reflected direction.
// Omit the sky's subpixel paper/ray detail under the water's roughness footprint.
vec3 reflectedSky(vec2 p,vec4 field){
 vec3 color=mix(zenith,horizon,smoothstep(.03,.66+cloudShift*.5,p.y));
 vec2 sun=vec2((p.x-.64)*resolution.x/resolution.y,p.y-.405);
 float halo=exp(-dot(sun*vec2(2.4,5.8),sun*vec2(2.4,5.8)));
 float core=exp(-dot(sun*vec2(67.,81.),sun*vec2(67.,81.)));
 color+=atmosphere.y*(vec3(.86,.39,.15)*halo+vec3(1.45,1.24,.92)*core);
 if(atmosphere.z>.01){
 float bendA=.34+.062*sin(p.x*4.4+time*.12)+.030*sin(p.x*10.5-time*.06);
 float riseA=bendA-p.y;
 float curtainA=exp(-max(0.,riseA)*5.4)*smoothstep(bendA+.030,bendA-.018,p.y)*smoothstep(.34,.02,riseA);
 float curtainNoise=noise(vec2(p.x*4.2+time*.014,p.y*1.6));
 float raysA=.35+.65*pow(.5+.5*sin(p.x*78.+curtainNoise*10.5+time*.22),2.4);
 float altA=clamp(riseA/.26,0.,1.);
 vec3 specA=mix(mix(vec3(.08,.94,.62),vec3(.24,.96,.78),violet*.45),mix(vec3(.16,.58,.92),vec3(.52,.30,.96),violet*.72),smoothstep(.08,.55,altA));
 specA=mix(specA,mix(vec3(.44,.14,.68),vec3(.76,.16,.58),violet*.65),smoothstep(.48,.95,altA));
 float bendB=.24+.052*sin(p.x*3.6-time*.09+2.2)+.024*sin(p.x*9.2+time*.05);
 float riseB=bendB-p.y;
 float curtainB=exp(-max(0.,riseB)*6.2)*smoothstep(bendB+.025,bendB-.015,p.y)*smoothstep(.26,.02,riseB);
 float raysB=.38+.62*pow(.5+.5*sin(p.x*56.-curtainNoise*8.5-time*.18),2.2);
 color+=(specA*curtainA*raysA*1.35+mix(vec3(.14,.84,.72),vec3(.64,.28,.96),violet*.65)*curtainB*raysB*.78)*atmosphere.z;
 }
 if(atmosphere.w>.01){
 float mwLine=.36-p.x*.22+.065*sin(p.x*3.4+.8);
 float mwBand=exp(-square((p.y-mwLine)*6.2));
 vec3 mwCol=mix(vec3(.20,.24,.46),vec3(.44,.18,.56),violet);
 color+=mwCol*mwBand*(.45+field.g*.75)*atmosphere.w*.68;
 }
 float waterSparkle=pow(max(0.,field.r*field.g),4.5)*smoothstep(.70,.98,sin(p.x*140.+field.r*12.)*.5+.5);
 color+=mix(light,vec3(.90,.96,1.),.55)*waterSparkle*stars*(.55+atmosphere.w*.65);
 return color;
}
vec3 fjordWater(vec3 view){
 float depth=max(0.,view.y-.56),amount=backdropParams.z;
 vec4 field=sampleNoiseMap(vec2(view.x*83.+time*.018,9./(depth+.08)-time*.15)/128.);
 float ripple=sin(34./(depth+.07)+field.r*.85-time*.38);
 float distortion=ripple*(.0003+depth*.002)*amount;
 vec2 mirror=vec2(view.x+distortion,.56-depth*.94+distortion*.35);
 vec3 reflected=reflectedSky(mirror,field);
 if(mirror.x<.565){
 vec4 contour=sampleNoiseMap(vec2(mirror.x*87.+19.,23.5)/128.);
 float ridge=1.-abs(contour.r*2.-1.);
 float height=max(primaryRidge(mirror.x),.265*knifePeak(mirror.x,.335,.225));
 height+=smoothstep(0.,.04,height)*(.010*ridge+.006*(1.-abs(contour.g*2.-1.)));
 float top=.565-height*backdropParams.y;
 float snow=clamp((.565-mirror.y)/max(.02,height)*.55+ridge*.15,0.,1.)*smoothstep(.17,.38,mirror.x);
 vec3 reflectedRock=mix(shadow*.65,light,snow*.64);
 reflected=mix(reflected,reflectedRock,smoothstep(top-.002,top+.002,mirror.y)*.9);
 }
 vec4 coast=fjordCoast(mirror,view.z);reflected=mix(reflected,coast.rgb,coast.a*.88);
 float fresnel=.57+.31*exp(-depth*5.);
 vec3 water=mix(mix(shadow*.55,mid*.35,.16),reflected,amount*fresnel);
 float trail=exp(-square((view.x-.64)/(.022+depth*.13)));
 float glitter=smoothstep(.91,.999,ripple*.5+.5)*(.35+field.g*.65)*trail;
 water+=mix(vec3(.32,.61,.62),vec3(1.,.66,.29),atmosphere.y)*glitter*amount*(.035+atmosphere.y*.31+atmosphere.z*.08);
 if(rainLevel>.001){
 vec2 cellUv=vec2(view.x*34.,(depth+.04)*96.);
 vec2 cell=floor(cellUv),local=fract(cellUv)-.5;
 float rnd=sampleNoiseMap((cell+17.5)/128.).b;
 float cycle=fract(time*(.75+rnd*.65)+rnd*11.);
 float radius=cycle*.46;
 float ring=exp(-square((length(vec2(local.x,local.y*2.4))-radius)*16.))*(1.-cycle)*step(.62,rnd);
 water+=mix(light,vec3(.78,.88,1.),.5)*ring*rainLevel*amount*.28;
 }
 if(storm.z>.001){
 float stormTrail=exp(-square((view.x-storm.x)/(.11+depth*.26)));
 water+=mix(vec3(.30,.54,.92),vec3(.62,.42,.95),violet)*stormTrail*storm.z*(.14+.16*(ripple*.5+.5))*amount;
 }
 if(meteorIntensity>.001){
 float meteorTrail=exp(-square((view.x-meteor.x)/(.038+depth*.16)));
 vec3 meteorGlow=mix(vec3(.46,.88,1.),vec3(1.,.72,.34),meteor.z);
 water+=meteorGlow*meteorTrail*meteorIntensity*(.24+.28*(ripple*.5+.5))*amount;
 }
 water+=light*(field.g-.5)*.035*amount;
 return mix(water,mix(water,paintColor(clamp(dot(water,vec3(.3)),0.,1.))*.58,.18),view.z);
}

vec3 backdropColor(vec3 view,vec3 sky){
 float mist=backdropParams.x;
 if(mist>=.995)return sky;
 float aspect=resolution.x/resolution.y;
 float slide=(sin(travel*travelUnit/worldHeight*.12)*.06+pointer*.004)*backdropParams.w/aspect;
 vec2 p=vec2(view.x+slide,view.y);
 vec3 color=sky;
 vec4 mountain=lofotenMass(p,view.z);
 color=mix(color,mountain.rgb,mountain.a);
 float shore=.56;
 float lake=smoothstep(shore-.0015,shore+.0025,p.y)*smoothstep(.44-(p.y-shore)*.12,.445-(p.y-shore)*.12,p.x);
 if(lake>.001)color=mix(color,fjordWater(vec3(p,view.z)),lake);
 vec4 coast=fjordCoast(p,view.z);
 color=mix(color,coast.rgb,coast.a);
 float ground=smoothstep(.20,.63,view.y);
 float visibility=(1.-mist)*(1.-smoothstep(.12,.96,mist)*ground*.82);
 return mix(sky,color,visibility);
}
`;
