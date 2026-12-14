const NOISE_SIZE=128;
// Periodic lattice interpolation is baked once; both channels tile without a seam.
function sampleLattice(x,y,period,seed){
 const ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy;
 const blend=value=>value*value*(3-2*value);
 const hash=(a,b)=>{let value=Math.imul((a%period)+seed,374761393)^Math.imul((b%period)+seed*7,668265263);value=Math.imul(value^(value>>>13),1274126177);return ((value^(value>>>16))>>>0)/4294967296;};
 const u=blend(fx),v=blend(fy);
 return (hash(ix,iy)*(1-u)+hash(ix+1,iy)*u)*(1-v)+(hash(ix,iy+1)*(1-u)+hash(ix+1,iy+1)*u)*v;
}
export function createPanelNoise(THREE){
 const pixels=new Uint8Array(NOISE_SIZE*NOISE_SIZE*4);
 for(let y=0;y<NOISE_SIZE;y++)for(let x=0;x<NOISE_SIZE;x++){
  const offset=(y*NOISE_SIZE+x)*4;
  for(let channel=0;channel<2;channel++){
   let noise=0;
   for(let octave=0;octave<3;octave++){
    const period=4*2**octave;
    noise+=sampleLattice(x/NOISE_SIZE*period,y/NOISE_SIZE*period,period,23+channel*113)*[.58,.28,.14][octave];
   }
   pixels[offset+channel]=Math.round(noise*255);
  }
  pixels[offset+2]=128;pixels[offset+3]=255;
 }
 const texture=new THREE.DataTexture(pixels,NOISE_SIZE,NOISE_SIZE,THREE.RGBAFormat);
 texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.minFilter=texture.magFilter=THREE.LinearFilter;
 texture.generateMipmaps=false;texture.needsUpdate=true;
 return texture;
}
