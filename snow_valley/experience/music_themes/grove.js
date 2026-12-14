// 「林间」：兴趣页（12 棵树）的曲子，轻快、好奇。96 BPM，F 利底亚（明亮、带一点漂浮感）。
//  · 马林巴旋律：八分音符网格上的切分短句，强拍偏向和弦音；
//  · 木琴低音：每小节第一拍和第三拍后半拍各一下根音，带跳跃感；
//  · 底垫：很轻的正弦和声垫；
//  · 鸟鸣：偶尔两三声向上滑的短鸣。
import {PARTIALS,seeded} from './instruments.js';

const BEAT=.625;
const EIGHTH=BEAT/2;
const BEATS_PER_SECTION=8;
const SECTION_SEC=BEAT*BEATS_PER_SECTION;
const CHORDS=[
 [41,[57,60,64,67]],   // Fmaj7
 [43,[55,59,62,64]],   // G6
 [40,[55,59,62,67]],   // Em7
 [45,[55,60,64,71]],   // Am9
];
const SCALE=[72,74,76,77,79,81,83,84,86];   // F 利底亚（含 B 还原），旋律区
const BASS_EIGHTHS=[0,5,8,13];              // 两小节内的低音位置（八分音符序号）
const CHIRP_CHANCE=.45;

export default {
 title:'林间',
 volume:.9,
 reverb:{seconds:2.2,curve:3,wet:.35,dry:.8,tone:3800},
 sectionSec:SECTION_SEC,
 create({ctx,inst,dry,send,live}){
  const mallets=ctx.createGain();send(mallets);
  const pads=ctx.createGain();pads.gain.value=.05;send(pads);
  const birds=ctx.createGain();birds.gain.value=.5;send(birds);
  // 鸟鸣：正弦波快速上滑，短促衰减
  function chirp(at,pan){
   const o=ctx.createOscillator(),g=ctx.createGain();
   o.frequency.setValueAtTime(2400,at);o.frequency.exponentialRampToValueAtTime(3900,at+.07);
   g.gain.setValueAtTime(0,at);g.gain.linearRampToValueAtTime(.05,at+.01);g.gain.exponentialRampToValueAtTime(.0001,at+.11);
   o.connect(g).connect(inst.panned(birds,pan));o.start(at);o.stop(at+.13);
  }
  return {
   play(index,at,nominal){
    const [root,notes]=CHORDS[index%CHORDS.length];
    const rnd=seeded(index*11+9);
    inst.pad({dest:pads,notes,at,dur:SECTION_SEC-(at-nominal),type:'sine',detunes:[-4,4]});
    for(const e of BASS_EIGHTHS){
     const when=nominal+e*EIGHTH;
     if(live(when))inst.strike({dest:dry,note:root+12,at:when,vel:.9,decay:1.1,partials:PARTIALS.marimba,level:.22});
    }
    // 旋律短句：在八分音符网格上随机落点，强拍取和弦音，弱拍走音阶
    const chordTones=notes.map(n=>n+12).filter(n=>n>=72&&n<=86);
    let pos=Math.floor(rnd()*2),last=chordTones[0];
    while(pos<BEATS_PER_SECTION*2-1){
     const strong=pos%2===0;
     const pool=strong&&chordTones.length?chordTones:SCALE.filter(n=>Math.abs(n-last)<=4&&n!==last);
     const note=pool.length?pool[Math.floor(rnd()*pool.length)]:last;
     const when=nominal+pos*EIGHTH;
     if(live(when))inst.strike({dest:mallets,note,at:when,vel:strong?.9:.65,decay:.9,partials:PARTIALS.marimba,level:.16});
     last=note;pos+=1+Math.floor(rnd()*3);
    }
    if(rnd()<CHIRP_CHANCE){
     const start=nominal+(1+rnd()*5)*BEAT,pan=rnd()*1.4-.7,count=2+Math.floor(rnd()*2);
     for(let i=0;i<count;i++){const when=start+i*.16;if(live(when))chirp(when,pan);}
    }
   }
  };
 }
};
