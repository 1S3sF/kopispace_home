// One shared 256px studio capture serves the opening and the project scene.
const STUDIO_BANDS=[
 {color:0xdce5ef,power:6.2,position:[-6,2,6],scale:[4.5,12,.8]},
 {color:0xe8f4ff,power:4.8,position:[-7,5,4],scale:[.65,13,3.4]},
 {color:0x63d9ee,power:3.2,position:[6,1,-4],scale:[.48,16,2.0]},
 {color:0x7860b9,power:2.7,position:[-4,-3,-8],scale:[2.8,11,.5]},
 {color:0xc8b694,power:1.45,position:[4,-5,7],scale:[.36,10,1.8]},
 {color:0xb3c7f3,power:3.9,position:[1,9,-1],scale:[8,.28,2.8]}
];
export function createRootEnvironment({THREE,renderer}){
 const studio=new THREE.Scene();
 studio.background=new THREE.Color(0x020408);
 const geometry=new THREE.BoxGeometry(1,1,1),materials=[];
 for(const band of STUDIO_BANDS){
  const material=new THREE.MeshBasicMaterial({color:new THREE.Color(band.color).multiplyScalar(band.power)});
  const mesh=new THREE.Mesh(geometry,material);
  mesh.position.set(...band.position);mesh.scale.set(...band.scale);
  studio.add(mesh);materials.push(material);
 }
 const generator=new THREE.PMREMGenerator(renderer);
 let target;
 try{
  target=generator.fromScene(studio,.025,.1,45,{size:256});
 }finally{
  generator.dispose();geometry.dispose();
  for(const material of materials)material.dispose();
  studio.clear();
 }
 return {texture:target.texture,dispose(){target.dispose();}};
}
