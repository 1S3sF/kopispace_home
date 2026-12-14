import {PANEL_SCALE,getRootPath} from './roots-panels.js';
export function getRootCameraPose(options){
 const {progress,aspect,fieldOfView,narrow}=options;
 const anchor=getRootPath(progress);
 // 当前卡约占 40% 画宽：镜头退远后，上一张（上方）、当前、下一张（右下）三张同时在画面里。
 const widthRatio=(narrow?.72:.40)*PANEL_SCALE;
 const frontDistance=anchor.width/(widthRatio*2*Math.tan(fieldOfView*Math.PI/360)*aspect);
 const distance=anchor.radius+frontDistance;
 // 恢复角度调整前的相机位置与根骨注视点。
 return {
  angle:anchor.angle,height:anchor.y,
  position:{x:Math.sin(anchor.angle)*distance,y:anchor.y+1.05,z:Math.cos(anchor.angle)*distance},
  target:{x:0,y:anchor.y-.1,z:0},
 };
}

// Orbit the eye around the existing target so every scene layer shares real perspective.
export function offsetRootCameraPose(pose,offset={yaw:0,pitch:0,orbit:0}){
 const dx=pose.position.x-pose.target.x,dy=pose.position.y-pose.target.y,dz=pose.position.z-pose.target.z;
 const radius=Math.hypot(dx,dy,dz),azimuth=Math.atan2(dx,dz)+(offset.yaw??0)+(offset.orbit??0);
 const elevation=Math.atan2(dy,Math.hypot(dx,dz))+(offset.pitch??0);
 const horizontal=radius*Math.cos(elevation);
 return {...pose,position:{x:pose.target.x+horizontal*Math.sin(azimuth),y:pose.target.y+radius*Math.sin(elevation),z:pose.target.z+horizontal*Math.cos(azimuth)}};
}
