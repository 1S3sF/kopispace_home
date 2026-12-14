// 「炉边」：谷底木屋（个人档案）的曲子，温暖、像翻看旧相册。66 BPM，G 大调。
//  · 拨弦：像木吉他的分解和弦，八分音符指弹型，力度和时值略有起伏；
//  · 暖垫：三角波和声垫经低通，只铺一层暖色；
//  · 低音：每个和弦的根音；
//  · 旋律：偶尔几个柔和的钢琴音，从五声音阶里取；
//  · 柴火：零星的噼啪声。
import {PARTIALS,seeded} from './instruments.js';

const BEAT=.91;
const EIGHTH=BEAT/2;
const BEATS_PER_SECTION=8;             // 两小节一个和弦
const SECTION_SEC=BEAT*BEATS_PER_SECTION;
const CHORDS=[
 [43,[55,59,62,66,71]],   // Gmaj7
 [40,[55,59,62,64,67]],   // Em7
 [36,[55,59,62,64,67]],   // Cmaj9
 [38,[55,57,62,66,69]],   // Dsus4 → D
];
const PICKING=[0,2,1,3,2,4,3,1];       // 每小节八个八分音符的指弹顺序（和弦音序号）
const MELODY=[74,76,79,81,83,86];      // G 大调五声音阶，旋律区
const HUMANIZE_SEC=.018;

export default {
 title:'炉边',
 volume:.34,
 reverb:{seconds:2.8,curve:2.8,wet:.4,dry:.8,tone:2600},
 sectionSec:SECTION_SEC,
 create({ctx,inst,dry,send,live}){
  const strings=ctx.createGain();send(strings);
  const pads=ctx.createGain();pads.gain.value=.08;send(pads);
  const padTone=ctx.createBiquadFilter();padTone.type='lowpass';padTone.frequency.value=900;padTone.connect(pads);
  const keys=ctx.createGain();send(keys);
  const fire=ctx.createGain();fire.connect(dry);
  return {
   play(index,at,nominal){
    const [root,notes]=CHORDS[index%CHORDS.length];
    const rnd=seeded(index*13+5);
    const dur=SECTION_SEC-(at-nominal);
    inst.pad({dest:padTone,notes,at,dur,type:'triangle',detunes:[-5,5]});
    inst.drone({dest:dry,note:root,at,dur,level:.16});
    for(let e=0;e<BEATS_PER_SECTION*2;e++){
     const when=nominal+e*EIGHTH+(rnd()-.5)*HUMANIZE_SEC;
     if(!live(when))continue;
     const downbeat=e%8===0;
     const note=downbeat?root+12:notes[PICKING[e%PICKING.length]];
     inst.pluck({dest:strings,note,at:when,vel:(downbeat?1:.65)+rnd()*.25,decay:downbeat?2.2:1.5,bright:downbeat?2000:2800});
    }
    // 旋律：每段零到三个音，落在拍点上
    const count=Math.floor(rnd()*4);
    for(let i=0;i<count;i++){
     const when=nominal+(1+Math.floor(rnd()*(BEATS_PER_SECTION-2)))*BEAT;
     if(live(when))inst.strike({dest:keys,note:MELODY[Math.floor(rnd()*MELODY.length)],at:when,vel:.55+rnd()*.25,decay:3.2,partials:PARTIALS.piano,level:.12});
    }
    // 柴火噼啪
    const crackles=4+Math.floor(rnd()*7);
    for(let i=0;i<crackles;i++){
     const when=nominal+rnd()*SECTION_SEC;
     if(live(when))inst.grain({dest:fire,at:when,freq:1400+rnd()*2200,q:1.2,dur:.012+rnd()*.03,level:.025+rnd()*.035});
    }
   }
  };
 }
};
