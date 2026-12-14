// 「沙盘」：全景中枢（3D 实时沙盘）的曲子，科技模拟感。100 BPM，A 小调。
//  · 琶音音序器：16 分音符方波琶音，经一只慢慢扫开扫合的共振低通，再过一条回声延迟；
//  · 脉冲低音：每拍一下三角波根音；
//  · 底垫：很轻的锯齿和声垫，只铺底色；
//  · 数据滴答：零星的高频噪声颗粒，像仪器在读数；
//  · 定位音：每四段一声玻璃质感的高音。
import {PARTIALS,seeded} from './instruments.js';

const BEAT=.6;
const STEP=BEAT/4;                     // 16 分音符
const STEPS_PER_SECTION=32;            // 两小节一个和弦
const SECTION_SEC=STEP*STEPS_PER_SECTION;
const CHORDS=[
 [45,[57,60,64,67,71]],   // Am9
 [41,[57,60,64,65,69]],   // Fmaj7
 [48,[55,60,64,67,72]],   // C
 [40,[55,59,62,64,67]],   // Em7
];
const ARP_ORDER=[0,1,2,3,4,3,2,1];     // 上行再下行
const ARP_SKIP_CHANCE=.14;             // 琶音偶尔空一拍，避免机械
const ECHO_SEC=STEP*3;                 // 附点八分的回声
const ECHO_FEEDBACK=.34;

export default {
 title:'沙盘',
 volume:1.2,
 reverb:{seconds:2.5,curve:3,wet:.35,dry:.8,tone:4200},
 sectionSec:SECTION_SEC,
 create({ctx,inst,dry,send,live}){
  const arpOut=ctx.createGain();arpOut.gain.value=.9;send(arpOut);
  const echo=ctx.createDelay(1),feedback=ctx.createGain(),echoTone=ctx.createBiquadFilter();
  echo.delayTime.value=ECHO_SEC;feedback.gain.value=ECHO_FEEDBACK;echoTone.type='lowpass';echoTone.frequency.value=2400;
  echo.connect(echoTone).connect(feedback).connect(echo);echoTone.connect(arpOut);
  const sweep=inst.breathingFilter({dest:arpOut,base:1300,depth:900,rate:.033,q:6});
  sweep.node.connect(echo);
  const pads=ctx.createGain();pads.gain.value=.06;send(pads);
  const padTone=ctx.createBiquadFilter();padTone.type='lowpass';padTone.frequency.value=1100;padTone.connect(pads);
  const sparks=ctx.createGain();send(sparks);
  return {
   play(index,at,nominal){
    const [root,notes]=CHORDS[index%CHORDS.length];
    const rnd=seeded(index*7+3);
    inst.pad({dest:padTone,notes,at,dur:SECTION_SEC-(at-nominal),detunes:[-6,5]});
    for(let s=0;s<STEPS_PER_SECTION;s++){
     const when=nominal+s*STEP;
     if(!live(when))continue;
     if(s%4===0)inst.blip({dest:dry,note:root,at:when,dur:.32,type:'triangle',level:.2});
     if(rnd()<ARP_SKIP_CHANCE)continue;
     const octave=s>=STEPS_PER_SECTION/2?12:0;   // 后一小节高八度，形成起伏
     inst.blip({dest:sweep.node,note:notes[ARP_ORDER[s%ARP_ORDER.length]]+octave,at:when,dur:.13,level:s%4===0?.055:.038});
    }
    // 数据滴答
    const ticks=3+Math.floor(rnd()*4);
    for(let i=0;i<ticks;i++){
     const when=nominal+Math.floor(rnd()*STEPS_PER_SECTION)*STEP;
     if(live(when))inst.grain({dest:sparks,at:when,freq:5200+rnd()*4000,q:9,dur:.025,level:.05});
    }
    if(index%4===0){const when=nominal+STEP*2;if(live(when))inst.strike({dest:sparks,note:notes[2]+24,at:when,vel:.4,decay:3,partials:PARTIALS.glass});}
   },
   dispose(){sweep.stop();}
  };
 }
};
