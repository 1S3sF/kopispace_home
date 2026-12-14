const BACKDROP_HEIGHT=1080;
const DUST_COUNT=48;
const GOLDEN_RATIO=.61803398875;

function paintGlow(context,{x,y,radius,color}){
 const glow=context.createRadialGradient(x,y,0,x,y,radius);
 glow.addColorStop(0,color);
 glow.addColorStop(1,'transparent');
 context.fillStyle=glow;
 context.fillRect(x-radius,y-radius,radius*2,radius*2);
}

function paintDust(context,{width,height}){
 for(let index=1;index<=DUST_COUNT;index++){
  const x=width*((index*GOLDEN_RATIO)%1);
  const y=height*((index*GOLDEN_RATIO**2+Math.sin(index)*.11+1)%1);
  const radius=.35+(index%5)*.14;
  if(index%11===0){
   paintGlow(context,{x,y,radius:2.8,color:'rgba(144,185,230,.22)'});
   continue;
  }
  context.fillStyle='rgba(155,195,234,'+(.10+(index%7)*.025)+')';
  context.beginPath();
  context.arc(x,y,radius,0,Math.PI*2);
  context.fill();
 }
}

export function createIntroAtmosphere(THREE){
 const canvas=document.createElement('canvas');
 const context=canvas.getContext('2d');
 const texture=new THREE.CanvasTexture(canvas);
 texture.colorSpace=THREE.SRGBColorSpace;
 return {
  texture,
  resize(aspect){
   const width=canvas.width=Math.max(1,Math.round(BACKDROP_HEIGHT*aspect));
   const height=canvas.height=BACKDROP_HEIGHT;
   context.fillStyle='#04080b';
   context.fillRect(0,0,width,height);
   // 左上角一束大范围青色体积光，其余区域压到近黑，留出徽标的高光反差。
   paintGlow(context,{x:width*.02,y:-height*.12,radius:height*1.25,color:'#1d5c5f'});
   paintGlow(context,{x:width*.10,y:height*.02,radius:height*.6,color:'#2f7d79'});
   paintGlow(context,{x:width*.48,y:height*.55,radius:height*.58,color:'#0c1c24'});
   paintGlow(context,{x:width*.86,y:height*.92,radius:height*.42,color:'#0b1218'});
   paintDust(context,{width,height});
   const pixels=context.getImageData(0,0,width,height);
   for(let i=0;i<pixels.data.length;i+=4){
    let hash=Math.imul(i/4+1,1597334677);hash^=hash>>>13;
    const noise=((Math.imul(hash,1274126177)>>>28)%3)-1;
    for(let channel=0;channel<3;channel++)pixels.data[i+channel]+=noise;
   }
   context.putImageData(pixels,0,0);texture.needsUpdate=true;
  }
 };
}


