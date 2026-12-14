// 「回望」：星空终章（联系）的曲子，抒情收尾，有告别与回望的感觉。72 BPM，C 大调。
//  · 钢琴：左手分解和弦，右手一句慢旋律，多半级进；
//  · 弦乐垫：三只去谐的锯齿波经慢慢呼吸的低通，像远处的弦乐；
//  · 逐渐展开：八段一个循环，越往后旋律越密、弦乐越满，然后回到开头。
import {PARTIALS,seeded} from './instruments.js';

const BEAT=.833;
const BEATS_PER_SECTION=8;
const SECTION_SEC=BEAT*BEATS_PER_SECTION;
const CHORDS=[
 [36,[52,55,59,64]],   // Cmaj7
 [35,[50,55,59,62]],   // G/B
 [33,[52,55,60,64]],   // Am7
 [40,[50,55,59,64]],   // Em7
 [29,[52,57,60,64]],   // Fmaj7
 [40,[48,55,60,64]],   // C/E
 [38,[53,57,60,64]],   // Dm9
 [43,[50,55,60,62]],   // Gsus4
];
const CYCLE=CHORDS.length;
const LEFT_HAND=[[0,0],[1,1.5],[2,3],[1,4.5],[3,6]];   // [和弦音序号, 拍位]
const MELODY=[67,69,71,72,74,76,77,79,81];            // C 大调，旋律区

export default {
 title:'回望',
 volume:.4,
 reverb:{seconds:3.5,curve:2.8,wet:.5,dry:.75,tone:3400},
 sectionSec:SECTION_SEC,
 create({ctx,inst,dry,send,live}){
  const piano=ctx.createGain();send(piano);
  const strings=ctx.createGain();strings.gain.value=.07;send(strings);
  const filter=inst.breathingFilter({dest:strings,base:1300,depth:450,rate:.05});
  return {
   play(index,at,nominal){
    const [root,notes]=CHORDS[index%CHORDS.length];
    const rnd=seeded(index*19+7);
    const growth=(index%CYCLE)/(CYCLE-1);   // 0 → 1：循环内逐渐展开
    const dur=SECTION_SEC-(at-nominal);
    inst.pad({dest:filter.node,notes,at,dur,detunes:[-9,0,8],level:.1+growth*.1});
    inst.drone({dest:dry,note:root,at,dur,level:.13});
    for(const [i,beat] of LEFT_HAND){
     const when=nominal+beat*BEAT;
     if(live(when))inst.strike({dest:piano,note:i===0?root+12:notes[i],at:when,vel:.5+rnd()*.15,decay:3.4,partials:PARTIALS.piano,level:.14});
    }
    // 右手旋律：越往后越密，长短音交替
    const count=2+Math.round(growth*4);
    let beat=.5+Math.floor(rnd()*2),idx=Math.floor(rnd()*MELODY.length);
    for(let i=0;i<count&&beat<BEATS_PER_SECTION-.5;i++){
     idx=Math.max(0,Math.min(MELODY.length-1,idx+(rnd()<.7?(rnd()<.5?-1:1):(rnd()<.5?-2:2))));
     const when=nominal+beat*BEAT;
     if(live(when))inst.strike({dest:piano,note:MELODY[idx],at:when,vel:.7+rnd()*.25,decay:4,partials:PARTIALS.piano,level:.16});
     beat+=rnd()<.4?2:1;
    }
   },
   dispose(){filter.stop();}
  };
 }
};
