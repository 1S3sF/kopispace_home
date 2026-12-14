import {ROOT_MARK} from './roots-mark.js';
export const SCROLL_STEP=720;
const MAX_FRAME_MS=50;
const QUEUE_FOLLOW=.09;
const SETTLE_STEP=1/SCROLL_STEP;
const CAMERA_MAX_OFFSET=.12;
const CAMERA_SPEED_RESPONSE=.022;
const CAMERA_PEAK_WINDOW_MS=70;
const CAMERA_SLOW_SPEED=.8;
const CAMERA_FAST_SPEED=4.2;
const CAMERA_START_SLOW_MS=42;
const CAMERA_START_FAST_MS=22;
const CAMERA_RELEASE_SLOW_MS=42;
const CAMERA_RELEASE_FAST_MS=130;
const CAMERA_REST_OFFSET=.00001;

export function followManualCamera({motion,speed,elapsed}){
 const {offset=0,peak=0,filtered=0,release=CAMERA_RELEASE_SLOW_MS}=motion??{};
 const retained=Math.exp(-elapsed/CAMERA_PEAK_WINDOW_MS);
 const nextFiltered=filtered*retained+speed*(1-retained);
 const nextPeak=Math.max(Math.abs(nextFiltered),peak*retained);
 if(speed===0){
  const next=offset*Math.exp(-elapsed/release);
  return Math.abs(next)<CAMERA_REST_OFFSET?undefined:{offset:next,peak:nextPeak,filtered:nextFiltered,release};
 }
 const pace=Math.min(1,Math.max(0,(nextPeak-CAMERA_SLOW_SPEED)/(CAMERA_FAST_SPEED-CAMERA_SLOW_SPEED)));
 const start=CAMERA_START_SLOW_MS+(CAMERA_START_FAST_MS-CAMERA_START_SLOW_MS)*pace;
 const drive=Math.max(nextPeak,Math.abs(speed)*.12);
 const target=-Math.sign(speed)*CAMERA_MAX_OFFSET*Math.tanh(drive*CAMERA_SPEED_RESPONSE/CAMERA_MAX_OFFSET);
 const blend=-Math.expm1(-Math.min(elapsed,MAX_FRAME_MS)/start);
 return {offset:offset+(target-offset)*blend,peak:nextPeak,filtered:nextFiltered,
  release:CAMERA_RELEASE_SLOW_MS+(CAMERA_RELEASE_FAST_MS-CAMERA_RELEASE_SLOW_MS)*pace};
}
export function applyManualCameraOffset({progress,offset,last}){
 const room=Math.max(0,Math.min(progress,last-progress));
 return progress+offset*Math.min(1,room/CAMERA_MAX_OFFSET);
}

// Large input steps reveal the existing path without changing logical scroll progress.
const CAMERA_TRAVEL_TRIGGER=.34;
const CAMERA_TRAVEL_MS=520;
const CAMERA_TRAVEL_FRAME_MS=1000/30;

export function advanceManualTravel({travel,previous,target,cameraProgress,elapsed}){
 const changed=target!==previous;
 if(changed&&(travel||Math.abs(target-previous)>=CAMERA_TRAVEL_TRIGGER)){
  travel={from:cameraProgress,to:target,elapsed:0};
 }
 if(!travel)return undefined;
 const time=Math.min(CAMERA_TRAVEL_MS,travel.elapsed+Math.min(elapsed,CAMERA_TRAVEL_FRAME_MS));
 if(time===CAMERA_TRAVEL_MS)return undefined;
 const t=time/CAMERA_TRAVEL_MS;
 const eased=t*t*(3-2*t);
 return {...travel,elapsed:time,progress:travel.from+(travel.to-travel.from)*eased};
}

export function advanceNavigationProgress({progress,target,elapsed}){
 if(progress>=0&&(target>=0||progress>0)){
  const distance=target-progress;
  return Math.abs(distance)<=SETTLE_STEP?target:Math.max(0,progress+distance*QUEUE_FOLLOW);
 }
 const introTarget=Math.min(0,target);
 const maxStep=ROOT_MARK.introSteps*Math.min(elapsed,MAX_FRAME_MS)/ROOT_MARK.duration;
 const distance=introTarget-progress;
 return Math.abs(distance)<=maxStep?introTarget:progress+Math.sign(distance)*maxStep;
}
// 停手吸附：按真实时间推进，起止速度都为零（smootherstep），与帧率无关。
// 时长随距离增长：微调约 0.7s，半张卡约 2.4s，接近 Active Theory 的慢速归位。
const SNAP_MIN_MS=700,SNAP_MAX_MS=2400;
export function createSnap({from,to}){
 const distance=Math.abs(to-from);
 return {snap:true,from,target:to,progress:from,elapsed:0,duration:SNAP_MIN_MS+(SNAP_MAX_MS-SNAP_MIN_MS)*Math.min(1,distance/.5)};
}
export function advanceSnap(snap,elapsed){
 snap.elapsed=Math.min(snap.duration,snap.elapsed+Math.min(elapsed,MAX_FRAME_MS));
 const t=snap.elapsed/snap.duration,eased=t*t*t*(t*(t*6-15)+10);
 return t>=1?snap.target:snap.from+(snap.target-snap.from)*eased;
}
export function getRootScroll(progress){return (progress+ROOT_MARK.introSteps)*SCROLL_STEP;}
export function getScrollProgress({scroll,count}){return Math.max(-ROOT_MARK.introSteps,Math.min(count-1,scroll/SCROLL_STEP-ROOT_MARK.introSteps));}
