import * as T from './worlds/vendor/three.module.js';
import {STYLES} from './valley-theme.js';

// 时刻与降雪：每个预设是一组“目标值”，切换时所有数值按真实时间平滑过渡（像延时摄影），
// 每帧在画风流变（雪夜 ↔ 紫绘）之后应用；紫绘时再按画风混合比例拉向紫绘的颜色。

export const TIME_IDS=['dawn','noon','dusk','night'];
export const SNOW_IDS=['none','light','heavy','blizzard'];

export const TIME_META={
 dawn:{name:'晨曦',time:'06:12',temp:-9,caption:'第一缕光，先落在最高的山顶。',toast:'晨曦，第一缕光落在山顶。'},
 noon:{name:'正午',time:'12:10',temp:-3,caption:'雪光很亮，风把松枝上的雪轻轻抖落。',toast:'正午，雪光很亮。'},
 dusk:{name:'暮色',time:'17:05',temp:-10,caption:'山谷一点点变蓝，木屋的灯先亮了。',toast:'暮色，木屋的灯先亮了。'},
 night:{name:'雪夜',time:'23:40',temp:-12,caption:'极光在山脊上流动，雪谷亮起一盏暖灯。',toast:'雪夜，极光在山脊上流动。'}
};
export const SNOW_META={
 none:{name:'停雪',wind:.6,visibility:'12.0 km',toast:'雪停了，山谷很安静。'},
 light:{name:'细雪',wind:1.7,visibility:'5.8 km',toast:'细雪，慢慢落下来。'},
 heavy:{name:'大雪',wind:3.2,visibility:'2.1 km',chill:-1,toast:'大雪，远山渐渐看不清。'},
 blizzard:{name:'风雪',wind:9.8,visibility:'0.5 km',chill:-3,toast:'风雪，整片山谷被雪帘遮住。'}
};

// 颜色用十六进制；倍数类（地面/林木受光）可以大于 1，用 [r,g,b]。
const TIMES={
 night:{sky:0x111a29,haze:0x36435a,fog:.0058,mist:1,hemiSky:0xa6b8d6,hemiGround:0x3a3e52,hemi:1.1,
  sun:0xb8c6e0,sunPower:2.55,sunPos:[-75,65,-40],exposure:.9,aurora:1.05,stars:.75,
  ground:[1,1,1],forest:[1,1,1],mistLow:0x56627a,mistHigh:0x323d52,grade:[1,1,1]},
 dawn:{sky:0xb7a5b9,haze:0xa999ae,fog:.0036,mist:.62,hemiSky:0xf0d6de,hemiGround:0x6a5a70,hemi:1.5,
  sun:0xffc4a2,sunPower:2.4,sunPos:[95,24,-30],exposure:1,aurora:0,stars:0,
  ground:[2.05,1.82,1.94],forest:[1.9,1.7,1.8],mistLow:0xc6b2c0,mistHigh:0x9f95b2,grade:[1.06,.97,1.02]},
 noon:{sky:0x8ea6c3,haze:0xaab8ca,fog:.003,mist:.5,hemiSky:0xdfe9f5,hemiGround:0x5b6577,hemi:1.8,
  sun:0xfff6ea,sunPower:3.2,sunPos:[30,120,40],exposure:1,aurora:0,stars:0,
  ground:[2.55,2.65,2.8],forest:[2.2,2.3,2.45],mistLow:0xc4cedb,mistHigh:0x9aaac1,grade:[.98,1,1.04]},
 dusk:{sky:0x4c4266,haze:0x6e6082,fog:.005,mist:.85,hemiSky:0xc9a9cf,hemiGround:0x4a3c56,hemi:1.3,
  sun:0xffa77a,sunPower:1.6,sunPos:[-95,15,20],exposure:.95,aurora:.45,stars:.35,
  ground:[1.55,1.36,1.62],forest:[1.42,1.26,1.5],mistLow:0x8d7ba1,mistHigh:0x5b4f79,grade:[1.05,.96,1.04]}
};
// density：三层雪（远、中、近景景深）各自显示的比例；fall：下落速度倍数；wind：横向风速；fogMul/mistMul：能见度
const SNOWS={
 // storm：后期里斜向飞掠的雪帘强度（单颗雪花无法表现拉丝，用屏幕空间的条纹补上）
 none:{density:[.03,.03,0],fall:1,wind:.1,fogMul:.72,mistMul:.78,opacity:1,storm:0},
 light:{density:[.55,.55,.6],fall:1,wind:.35,fogMul:1,mistMul:1,opacity:1,storm:0},
 heavy:{density:[1,1,1],fall:1.3,wind:.9,fogMul:1.55,mistMul:1.3,opacity:1.1,storm:.3},
 blizzard:{density:[1,1,1],fall:2,wind:7.5,fogMul:2.4,mistMul:1.7,opacity:1.35,storm:1}
};

function makeState(time,snow){
 const t=TIMES[time],s=SNOWS[snow],c=hex=>new T.Color(hex),v=a=>new T.Vector3(...a);
 return {sky:c(t.sky),haze:c(t.haze),fog:t.fog,mist:t.mist,storm:s.storm,hemiSky:c(t.hemiSky),hemiGround:c(t.hemiGround),hemi:t.hemi,
  sun:c(t.sun),sunPower:t.sunPower,sunPos:v(t.sunPos),exposure:t.exposure,aurora:t.aurora,stars:t.stars,
  ground:v(t.ground),forest:v(t.forest),mistLow:c(t.mistLow),mistHigh:c(t.mistHigh),grade:v(t.grade),
  density:v(s.density),fall:s.fall,wind:s.wind,fogMul:s.fogMul,mistMul:s.mistMul,opacity:s.opacity};
}
function lerpState(a,b,k){
 for(const key of Object.keys(a)){
  if(typeof a[key]==='number')a[key]+=(b[key]-a[key])*k;
  else a[key].lerp(b[key],k);
 }
}

// handles：场景中需要随时刻 / 降雪变化的对象（由 createValley 传入）
export function createAtmosphere(handles,{time='night',snow='light'}={}){
 const violet=STYLES.violet;
 const violetColors={sky:new T.Color(violet.sky),haze:new T.Color(violet.haze),hemiSky:new T.Color(violet.skyLight),hemiGround:new T.Color(violet.groundLight),sun:new T.Color(violet.moon)};
 let timeId=time,snowId=snow,target=makeState(time,snow);
 const current=makeState(time,snow);
 const scratch=new T.Color();
 let fall=0,wind=0,lastTime=null,gust=0;
 return {
  get time(){return timeId;},get snow(){return snowId;},
  setTime(id,immediate=false){timeId=id;target=makeState(timeId,snowId);if(immediate)lerpState(current,target,1);},
  // 阵风：划过画面时累积，约 1.3 秒衰减；正负号是风向
  gust(strength,dt){gust=Math.max(-3.2,Math.min(3.2,gust+strength*Math.min(.05,dt)*14));},
  setSnow(id,immediate=false){snowId=id;target=makeState(timeId,snowId);if(immediate)lerpState(current,target,1);},
  // styleMix：0 写实 / 1 紫绘
  update(seconds,styleMix){
   const dt=lastTime===null?0:Math.min(.1,Math.max(0,seconds-lastTime));lastTime=seconds;
   lerpState(current,target,1-Math.exp(-dt/.85));
   const c=current,m=styleMix,{scene,hemi,sun,renderer,aurora,stars,ground,forest,snowLayers,post}=handles;
   scene.background.copy(c.sky).lerp(violetColors.sky,m);
   scene.fog.color.copy(c.haze).lerp(violetColors.haze,m);
   scene.fog.density=(c.fog+(violet.fog-c.fog)*m)*mixNum(c.fogMul,1,m*.5);
   hemi.color.copy(c.hemiSky).lerp(violetColors.hemiSky,m);hemi.groundColor.copy(c.hemiGround).lerp(violetColors.hemiGround,m);
   hemi.intensity=c.hemi+(1.1-c.hemi)*m;
   sun.color.copy(c.sun).lerp(violetColors.sun,m);sun.intensity=c.sunPower+(2.55-c.sunPower)*m;sun.position.copy(c.sunPos);
   ground.moonDirection.value.copy(c.sunPos).normalize();
   ground.lightTint.value.set(mixNum(c.ground.x,1,m),mixNum(c.ground.y,1,m),mixNum(c.ground.z,1,m));
   forest.color.setRGB(mixNum(c.forest.x,1,m),mixNum(c.forest.y,1,m),mixNum(c.forest.z,1,m));
   renderer.toneMappingExposure=mixNum(c.exposure,1,m);
   for(const material of aurora)material.uniforms.strength.value=mixNum(c.aurora,.9,m);
   stars.opacity=mixNum(c.stars,.75,m);
   // 降雪：累积下落量与风的位移，改变速度时雪花不会跳动
   gust*=Math.exp(-dt/1.3);
   const gustWind=gust*4.5,gustPower=Math.min(1,Math.abs(gust)/2.2);
   fall+=dt*c.fall*(1+gustPower*.6);wind+=dt*(c.wind+gustWind);
   snowLayers.forEach((layer,i)=>{
    const u=layer.uniforms;u.fallTime.value=fall;u.windOffset.value=wind;u.density.value=c.density.getComponent(i);u.windTilt.value=c.wind+gustWind;
    layer.material.opacity=layer.baseOpacity*Math.min(1.4,c.opacity);
   });
   // 风雪时白天的雾也要很浓，所以时刻的雾系数随风雪强度回升到 1
   const timeMist=c.mist+(1-c.mist)*c.storm;
   post.setAtmosphere({mistLow:c.mistLow,mistHigh:c.mistHigh,mistMul:c.mistMul*mixNum(timeMist,1,m),grade:c.grade,storm:Math.min(1,c.storm+gustPower*.55)*(1-m*.2),wind:wind});
  },
  telemetry(){
   const meta=TIME_META[timeId],snowMeta=SNOW_META[snowId];
   return {temp:meta.temp+(snowMeta.chill||0),wind:snowMeta.wind,visibility:snowMeta.visibility};
  }
 };
}
const mixNum=(a,b,m)=>a+(b-a)*m;
