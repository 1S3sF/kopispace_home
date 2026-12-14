export const PACK_SIZE=5;
export function drawInterestPack(cards,random=Math.random){
 const pool=[...cards];
 for(let index=pool.length-1;index>0;index--){
  const swapIndex=Math.floor(random()*(index+1));
  [pool[index],pool[swapIndex]]=[pool[swapIndex],pool[index]];
 }
 return pool.slice(0,PACK_SIZE);
}
