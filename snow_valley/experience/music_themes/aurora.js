// 「极光」：星空树（知识树）的曲子，空灵、空间感大。很慢，每个和弦 12 秒，E 利底亚。
//  · 极光垫：正弦与三角波的宽去谐和声垫，低通极慢地呼吸；
//  · 深低音：根音低八度的正弦，压在最底；
//  · 星光：稀疏的玻璃质高音，左右随机散开，像星星一颗颗亮起；
//  · 偶尔一对八度齐鸣，作为“流星”。
import {PARTIALS,seeded} from './instruments.js';

const SECTION_SEC=12;
const CHORDS=[
 [40,[56,59,63,66,70]],   // Emaj9(#11)
 [37,[56,59,61,64,68]],   // C#m11
 [33,[56,61,63,64,68]],   // Amaj7(#11)
 [35,[54,59,61,63,66]],   // Bsus
];
const STARS=[80,83,85,87,88,90,92,95];   // E 利底亚高音区
const METEOR_CHANCE=.35;

export default {
 title:'极光',
 volume:.58,
 reverb:{seconds:6,curve:2.4,wet:.75,dry:.5,tone:4600},
 sectionSec:SECTION_SEC,
 create({ctx,inst,dry,send,live}){
  const pads=ctx.createGain();pads.gain.value=.12;send(pads);
  const filter=inst.breathingFilter({dest:pads,base:900,depth:500,rate:.028});
  const sky=ctx.createGain();send(sky);
  return {
   play(index,at,nominal){
    const [root,notes]=CHORDS[index%CHORDS.length];
    const rnd=seeded(index*17+1);
    const dur=SECTION_SEC-(at-nominal);
    inst.pad({dest:filter.node,notes,at,dur,type:'triangle',detunes:[-9,9]});
    inst.pad({dest:filter.node,notes:notes.slice(0,3).map(n=>n+12),at,dur,type:'sine',detunes:[0],level:.1});
    inst.drone({dest:dry,note:root,at,dur,level:.14});
    const count=6+Math.floor(rnd()*5);
    for(let i=0;i<count;i++){
     const when=nominal+.8+rnd()*(SECTION_SEC-1.6);
     if(!live(when))continue;
     inst.strike({dest:inst.panned(sky,rnd()*1.6-.8),note:STARS[Math.floor(rnd()*STARS.length)],at:when,vel:.25+rnd()*.35,decay:4,partials:PARTIALS.glass,level:.14});
    }
    if(rnd()<METEOR_CHANCE){
     const when=nominal+2+rnd()*7,note=STARS[Math.floor(rnd()*4)];
     if(live(when))for(const n of [note-12,note])inst.strike({dest:sky,note:n,at:when,vel:.5,decay:6,partials:PARTIALS.bell,level:.12});
    }
   },
   dispose(){filter.stop();}
  };
 }
};
