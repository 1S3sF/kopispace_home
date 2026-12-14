const TURN_DURATION_MS=620;
const TURN_EASING='cubic-bezier(.42,.06,.24,1)';

function copyLeaf(notebook,wideSelector){
 const source=matchMedia('(max-width: 700px)').matches?notebook:notebook.querySelector(wideSelector);
 const face=source.cloneNode(true);
 face.removeAttribute('tabindex');
 for(const node of face.querySelectorAll('[id]'))node.removeAttribute('id');
 return face;
}

export function createPageTurn(book){
 const notebook=book.querySelector('.notebook');
 const leaf=book.querySelector('.turn-leaf');
 let animation;

 function cancel(){
  animation?.cancel();
  animation=null;
  leaf.hidden=true;
  leaf.replaceChildren();
 }

 function turn(direction,render){
  cancel();
  const oldScroll=notebook.scrollTop;
  const forward=direction>0;
  const animate=!matchMedia('(prefers-reduced-motion: reduce)').matches;
  const front=animate?copyLeaf(notebook,forward?'.page-right':'.page-left'):null;
  render();
  notebook.scrollTop=0;
  if(!front)return;

  const back=copyLeaf(notebook,forward?'.page-left':'.page-right');
  front.classList.add('turn-face','turn-front');
  back.classList.add('turn-face','turn-back');
  leaf.replaceChildren(front,back);
  leaf.dataset.direction=forward?'next':'previous';
  leaf.hidden=false;
  front.scrollTop=oldScroll;
  const endAngle=forward?-180:180;
  animation=leaf.animate(
   [{transform:'rotateY(0deg)'},{transform:`rotateY(${endAngle}deg)`}],
   {duration:TURN_DURATION_MS,easing:TURN_EASING}
  );
  animation.addEventListener('finish',cancel,{once:true});
 }

 return {turn,cancel};
}
