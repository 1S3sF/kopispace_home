const DURATION=1.6, RADIUS=380;
const quart=t=>t<.5?8*t**4:1-8*(1-t)**4;
export function createStyleMorph(apply){
 let mix=0,desired='snow',destination='snow',active=false,start=0,clock=0,from=0;
 function begin(){
  destination=desired;from=mix;start=clock;active=true;
 }
 function publish(progress){
  apply({mix,from,to:destination==='violet'?1:0,radius:progress*(RADIUS+48)-24,active});
 }
 return {
  setStyle(id,immediate=false){
   desired=id;
   if(immediate){
    destination=id;mix=id==='violet'?1:0;from=mix;active=false;publish(1);
   }else if(!active&&destination!==desired){begin();publish(0);}
  },
  update(time){
   clock=time;
   if(!active)return;
   const progress=Math.min(1,Math.max(0,(time-start)/DURATION));
   const weight=quart(progress),to=destination==='violet'?1:0;
   mix=from+(to-from)*weight;
   if(progress===1)active=false;
   publish(weight);
   if(!active&&destination!==desired){begin();publish(0);}
  },
  getState(){return {id:desired,mix,active};}
 };
}
