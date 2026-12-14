import {createRootOpticalMaterial} from './roots-materials.js';
const SMALL_LY_ASSET=new URL('./small-ly.glb',import.meta.url);
const GUIDE_NODE_NAMES=new Set(['112左','112右']);

function createSteelMaterial(THREE){
 return createRootOpticalMaterial({THREE,strength:1.3});
}

function createFeatureModel(model){
 const feature=model.clone(true);
 feature.updateMatrixWorld(true);
 const guides=[];
 feature.traverse(object=>{if(GUIDE_NODE_NAMES.has(object.name))guides.push(object);});
 for(const guide of guides){
  // Some LY strokes are parented to a guide in Blender; retain their local placement.
  for(const child of [...guide.children])guide.parent.attach(child);
  guide.removeFromParent();
 }
 feature.children[0].rotation.y=0;
 feature.children[0].scale.setScalar(1);
 return feature;
}

export async function loadSmallLy({THREE,vendorPath}){
 const {GLTFLoader}=await import(vendorPath+'loaders/GLTFLoader.js');
 const {scene:model,animations}=await new GLTFLoader().loadAsync(SMALL_LY_ASSET.href);
 const unassignedMaterial=createSteelMaterial(THREE);
 model.traverse(object=>{
  if(object.isMesh)object.material=unassignedMaterial;
 });
 const mixer=new THREE.AnimationMixer(model);
 const duration=Math.max(0,...animations.map(clip=>clip.duration));
 for(const clip of animations){
  const action=mixer.clipAction(clip);
  action.setLoop(THREE.LoopOnce,1);
  action.clampWhenFinished=true;
  action.play();
 }
 return {model,feature:createFeatureModel(model),seek:seconds=>mixer.setTime(Math.min(seconds,duration))};
}
