// 「初雪」：雪谷首页与普通页面的默认曲。雪夜氛围，75 BPM，D 大调。
//  · 和声垫：两只轻微去谐的锯齿波经低通，八个和弦缓慢轮转（D → Bm → G → A → D → F#m → Em → A），滤波截止频率缓慢呼吸；
//  · 低音：每个和弦的根音，柔和的正弦波；
//  · 旋律：八音盒一样的铃声，从和弦音和五声音阶里取音，节奏稀疏；
//  · 雪光：偶尔一两声很高很轻的铃，像雪粒反光。
import {PARTIALS,seeded} from './instruments.js';

const BEAT=.8;
const BEATS_PER_CHORD=12;
const SECTION_SEC=BEAT*BEATS_PER_CHORD;
// [根音, 和声垫音高...]（MIDI）
const CHORDS=[
 [38,[57,61,64,66]],   // Dmaj9
 [35,[54,57,62,64]],   // Bm11
 [31,[54,57,59,62]],   // Gmaj9
 [33,[52,57,59,64]],   // Asus2
 [38,[54,57,61,64]],   // Dmaj7
 [30,[52,57,61,64]],   // F#m7
 [28,[55,59,62,66]],   // Em9
 [33,[55,57,61,64]],   // A7sus
];
const SCALE=[74,76,78,81,83,86,88];    // D 大调五声音阶，旋律区

export default {
 title:'初雪',
 volume:.34,
 reverb:{seconds:4,curve:3.2,wet:.55,dry:.7,tone:3200},
 sectionSec:SECTION_SEC,
 create({ctx,inst,dry,send,live}){
  const pads=ctx.createGain();pads.gain.value=.1;send(pads);
  const filter=inst.breathingFilter({dest:pads,base:820,depth:320,rate:.045});
  const bells=ctx.createGain();send(bells);
  return {
   play(index,at,nominal){
    const [root,notes]=CHORDS[index%CHORDS.length];
    const dur=SECTION_SEC-(at-nominal);
    inst.pad({dest:filter.node,notes,at,dur});
    inst.drone({dest:dry,note:root+12,at,dur});
    const rnd=seeded(index+1);
    const pool=[...notes.map(n=>n+12).filter(n=>n>=69&&n<=90),...SCALE];
    const count=3+Math.floor(rnd()*4);
    let beat=1+Math.floor(rnd()*2),last=pool[Math.floor(rnd()*pool.length)];
    for(let i=0;i<count&&beat<BEATS_PER_CHORD-1;i++){
     // 旋律多半级进：在上一个音附近挑
     const near=pool.filter(n=>Math.abs(n-last)<=5&&n!==last);
     const note=near.length&&rnd()<.75?near[Math.floor(rnd()*near.length)]:pool[Math.floor(rnd()*pool.length)];
     const when=nominal+beat*BEAT+(rnd()-.5)*.04;
     if(live(when))inst.strike({dest:bells,note,at:when,vel:.75+rnd()*.35,partials:PARTIALS.bell});
     last=note;beat+=1+Math.floor(rnd()*3)+(rnd()<.3?.5:0);
    }
    // 雪光
    if(rnd()<.6){const when=nominal+(2+rnd()*8)*BEAT;if(live(when))inst.strike({dest:bells,note:SCALE[5+Math.floor(rnd()*2)]+12,at:when,vel:.35,decay:4.5});}
   },
   dispose(){filter.stop();}
  };
 }
};
