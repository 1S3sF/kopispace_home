import * as THREE from './vendor/three.module.js';

const TEXTURE_SIZE=1024;
const ROCK_ROWS=13;
const ROCK_COLUMNS=11;
const ROCK_COLORS=['#3b3932','#48453b','#575044','#544e43','#62594a','#403f37'];

function rockRandom(seed){
 let state=seed;
 return ()=>{
  state=(Math.imul(1664525,state)+1013904223)>>>0;
  return state/4294967296;
 };
}

function paintStone(ctx,points,random){
 ctx.beginPath();
 points.forEach(([x,y],index)=>{
  const [nextX,nextY]=points[(index+1)%points.length];
  if(index===0)ctx.moveTo(x,y);
  const direction=x===nextX?Math.sign(nextY-y):Math.sign(nextX-x);
  const fracture=direction*Math.sin((x+nextX+y+nextY)*.03)*.14;
  ctx.lineTo((x+nextX)*.5+(nextY-y)*fracture,(y+nextY)*.5+(x-nextX)*fracture);
  ctx.lineTo(nextX,nextY);
 });
 ctx.closePath();
 ctx.fillStyle=ROCK_COLORS[Math.floor(random()*ROCK_COLORS.length)];
 ctx.fill();
 ctx.save();
 ctx.clip();
 const [left,top]=points[0];
 const [right,bottom]=points[2];
 const wash=ctx.createLinearGradient(left,top,right,bottom);
 wash.addColorStop(0,'#c4b49b29');
 wash.addColorStop(.42,'#80736408');
 wash.addColorStop(1,'#161a174f');
 ctx.fillStyle=wash;
 ctx.fillRect(left-40,top-40,right-left+80,bottom-top+80);
 for(let i=0;i<310;i++){
  const x=left-30+random()*(right-left+60);
  const y=top-30+random()*(bottom-top+60);
  ctx.fillStyle=i%3?'#d8ccb815':'#11171124';
  ctx.fillRect(x,y,1+random()*6,.5+random()*5);
 }
 ctx.restore();
 ctx.strokeStyle='#191d1960';
 ctx.lineWidth=2;
 ctx.stroke();
}

function createRockTexture(){
 const canvas=document.createElement('canvas');
 canvas.width=canvas.height=TEXTURE_SIZE;
 const ctx=canvas.getContext('2d');
 const random=rockRandom(38);
 const grid=Array.from({length:ROCK_ROWS+1},(_,row)=>
  Array.from({length:ROCK_COLUMNS+1},(_,column)=>[
   column*TEXTURE_SIZE/ROCK_COLUMNS+(random()-.5)*70,
   row*TEXTURE_SIZE/ROCK_ROWS+(random()-.5)*61
  ]));
 for(let row=0;row<ROCK_ROWS;row++){
  for(let column=0;column<ROCK_COLUMNS;column++){
   paintStone(ctx,[grid[row][column],grid[row][column+1],grid[row+1][column+1],grid[row+1][column]],random);
  }
 }
 ctx.globalCompositeOperation='destination-in';
 ctx.translate(TEXTURE_SIZE*.5,TEXTURE_SIZE*.5);
 ctx.scale(1,.83);
 const edge=ctx.createRadialGradient(0,0,TEXTURE_SIZE*.29,0,0,TEXTURE_SIZE*.50);
 edge.addColorStop(0,'#ffffffed');
 edge.addColorStop(.72,'#ffffffa0');
 edge.addColorStop(1,'#ffffff00');
 ctx.fillStyle=edge;
 ctx.fillRect(-TEXTURE_SIZE,-TEXTURE_SIZE,TEXTURE_SIZE*2,TEXTURE_SIZE*2);
 const texture=new THREE.CanvasTexture(canvas);
 texture.colorSpace=THREE.SRGBColorSpace;
 texture.anisotropy=4;
 return texture;
}

export function buildRockBank(scene){
 const bank=new THREE.Mesh(
  new THREE.PlaneGeometry(8.8,6.7),
  new THREE.MeshStandardMaterial({map:createRockTexture(),roughness:1,transparent:true,depthWrite:false})
 );
 bank.rotation.x=-Math.PI/2;
 bank.position.set(-.48,-.005,.1);
 bank.receiveShadow=true;
 scene.add(bank);

 const canvas=document.createElement('canvas');
 canvas.width=canvas.height=64;
 const ctx=canvas.getContext('2d');
 const edge=ctx.createRadialGradient(32,32,3,32,32,32);
 edge.addColorStop(0,'#10100ded');
 edge.addColorStop(.43,'#10100d88');
 edge.addColorStop(1,'#10100d00');
 ctx.fillStyle=edge;
 ctx.fillRect(0,0,64,64);
 const material=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(canvas),transparent:true,depthWrite:false});
 const geometry=new THREE.PlaneGeometry(.54,.48);
 for(const x of [-1.4,1.4])for(const z of [-.72,.72]){
  const contact=new THREE.Mesh(geometry,material);
  contact.rotation.x=-Math.PI/2;
  contact.position.set(x,.002,z);
  contact.renderOrder=1;
  scene.add(contact);
 }
}
