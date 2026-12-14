const ROOT_SHAPE = {
  strands: 12, scale: .88, top: 5,
  samples: 140, tubeSegments: 240, tubeSides: 10,
  turn: 8, waveRate: 13, waveAmplitude: .52,
  radiusWaveRate: 19, radiusWaveAmplitude: .22,
  radiusRippleRate: 43, radiusRippleAmplitude: .07,
  swellRate: 3.7, swellAmplitude: .09, rippleRate: 11, rippleAmplitude: .035,
  baseRadius: 1.1, radiusStep: .045, baseThickness: .23, thicknessStep: .025,
  glassPeriod: 6, filamentPhaseStep: .7, filamentRadius: 1.52,
  filamentThickness: .011, filamentThicknessStep: .003, filamentPeriod: 3,
};
const ROOT_FILAMENT = {
  warm: 0xcd9678, cool: 0xa3c2f3, crestRate: 41,
  phaseRate: 2, power: 5, strength: .54, variation: .46, variationRate: 18,
};
const ROOT_BRANCH = {
  spacing: 2.1, phase: 2.39996, top: 4, samples: 12,
  bend: 1.35, baseRadius: .93, radiusPower: 1.3,
  bulge: 1.78, bulgeStep: .19, period: 3, drop: 2.7,
  segments: 32, thickness: .095, thicknessStep: .021, sides: 7,
  edgeScale: 1.045, edgeThickness: .012, edgeSides: 5,
};
function colorRootFilament({THREE, geometry, phase}) {
  const uv = geometry.attributes.uv;
  const colors = new Float32Array(uv.count * 3);
  const tint = new THREE.Color(),nextTint=new THREE.Color();
  const palette=[ROOT_FILAMENT.cool,ROOT_FILAMENT.warm,0xa5b9e5];
  for (let index = 0; index < uv.count; index++) {
    const depth = uv.getX(index);
    const y=geometry.attributes.position.getY(index);
    const section=Math.max(0,Math.min(2,(-y-2)/5));
    const group=Math.floor(section);
    tint.setHex(palette[group]).lerp(nextTint.setHex(palette[Math.min(2,group+1)]),section-group);
    const crest = .5 + .5 * Math.cos(depth * ROOT_FILAMENT.crestRate + phase * ROOT_FILAMENT.phaseRate);
    const variation = Math.sin(depth * ROOT_FILAMENT.variationRate - phase) ** 2;
    const pulse = crest ** ROOT_FILAMENT.power * (ROOT_FILAMENT.strength + ROOT_FILAMENT.variation * variation);
    colors.set([tint.r * pulse, tint.g * pulse, tint.b * pulse], index * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

function createBranchCurve({THREE, height, turn, index}) {
  const points = [];
  for (let step = 0; step <= ROOT_BRANCH.samples; step++) {
    const fraction = step / ROOT_BRANCH.samples;
    const angle = turn + fraction * (index % 2 === 0 ? ROOT_BRANCH.bend : -ROOT_BRANCH.bend);
    const bulge = ROOT_BRANCH.bulge + index % ROOT_BRANCH.period * ROOT_BRANCH.bulgeStep;
    const radius = ROOT_BRANCH.baseRadius + Math.sin(Math.PI * fraction) ** ROOT_BRANCH.radiusPower * bulge;
    points.push(new THREE.Vector3(
      Math.cos(angle) * radius,
      height - fraction * ROOT_BRANCH.drop,
      Math.sin(angle) * radius,
    ));
  }
  return new THREE.CatmullRomCurve3(points);
}

function addRootOffshoots({THREE, root, rootHeight}, {wood, glass, gleam}) {
  for (let index = 0; index < Math.floor(rootHeight / ROOT_BRANCH.spacing); index++) {
    const turn = index * ROOT_BRANCH.phase;
    const height = ROOT_BRANCH.top - index * ROOT_BRANCH.spacing;
    const curve = createBranchCurve({THREE, height, turn, index});
    const thickness = ROOT_BRANCH.thickness + index % ROOT_BRANCH.period * ROOT_BRANCH.thicknessStep;
    const branch = new THREE.TubeGeometry(curve, ROOT_BRANCH.segments, thickness, ROOT_BRANCH.sides, false);
    root.add(new THREE.Mesh(branch, index % ROOT_BRANCH.period === 0 ? glass : wood));
    const edge = curve.clone();
    const scale = new THREE.Vector3(ROOT_BRANCH.edgeScale, 1, ROOT_BRANCH.edgeScale);
    for (const point of edge.points) point.multiply(scale);
    edge.updateArcLengths();
    const split = new THREE.TubeGeometry(edge, ROOT_BRANCH.segments, ROOT_BRANCH.edgeThickness, ROOT_BRANCH.edgeSides, false);
    colorRootFilament({THREE, geometry: split, phase: turn});
    root.add(new THREE.Mesh(split, gleam));
  }
}

function createStrandCurve({THREE, rootHeight}, options) {
  const points = [];
  for (let step = 0; step <= ROOT_SHAPE.samples; step++) {
    const depth = step / ROOT_SHAPE.samples;
    const wave = Math.sin(depth * ROOT_SHAPE.waveRate + options.phase) * ROOT_SHAPE.waveAmplitude;
    const angle = options.phase + depth * ROOT_SHAPE.turn + wave;
    const radius = options.radius * (
      1 + ROOT_SHAPE.radiusWaveAmplitude * Math.sin(depth * ROOT_SHAPE.radiusWaveRate + options.phase)
      + ROOT_SHAPE.radiusRippleAmplitude * Math.cos(depth * ROOT_SHAPE.radiusRippleRate - options.phase)
    );
    points.push(new THREE.Vector3(Math.cos(angle) * radius+Math.sin(depth*9+options.phase*.15)*.30, ROOT_SHAPE.top - depth * rootHeight, Math.sin(angle) * radius+Math.sin(depth*7)*.26));
  }
  return new THREE.CatmullRomCurve3(points);
}

function createRootStrand({THREE, rootHeight}, options) {
  const curve = createStrandCurve({THREE, rootHeight}, options);
  const geometry = new THREE.TubeGeometry(curve, ROOT_SHAPE.tubeSegments, options.thickness, ROOT_SHAPE.tubeSides, false);
  const vertices = geometry.attributes.position;
  for (let index = 0; index < vertices.count; index++) {
    const point = new THREE.Vector3().fromBufferAttribute(vertices, index);
    const depth = Math.min(1, Math.floor(index / (ROOT_SHAPE.tubeSides + 1)) / ROOT_SHAPE.tubeSegments);
    const center = curve.getPointAt(depth);
    const swell = 1 + ROOT_SHAPE.swellAmplitude * Math.sin(point.y * ROOT_SHAPE.swellRate + options.phase)
      + ROOT_SHAPE.rippleAmplitude * Math.sin(point.y * ROOT_SHAPE.rippleRate);
    point.sub(center).multiplyScalar(swell);
    const angle=Math.atan2(point.z,point.x);
    const edge=1+.16*Math.cos(angle*3+center.y*.17+options.phase)+.045*Math.sin(angle*5-center.y*.31+options.phase*.7);
    point.multiplyScalar(edge);
    if(!options.filament){point.x*=1.13;point.z*=.91;}
    point.add(center);
    vertices.setXYZ(index, point.x, point.y, point.z);
  }
  geometry.computeVertexNormals();
  if (options.filament) colorRootFilament({THREE, geometry, phase: options.phase});
  return new THREE.Mesh(geometry, options.material);
}

// Bake static local transforms once, retaining the same triangles and root-column bounds.
function batchRootMaterials(THREE,root){
 const groups=new Map();
 for(const mesh of root.children){
  if(!groups.has(mesh.material))groups.set(mesh.material,[]);
  groups.get(mesh.material).push(mesh);
 }
 for(const [material,meshes] of groups){
  const parts=meshes.map(mesh=>{
   mesh.updateMatrix();
   return mesh.geometry.clone().applyMatrix4(mesh.matrix);
  });
  const vertices=parts.reduce((sum,part)=>sum+part.attributes.position.count,0);
  const indices=[];
  const merged=new THREE.BufferGeometry();
  for(const name of Object.keys(parts[0].attributes)){
   const size=parts[0].attributes[name].itemSize,values=new Float32Array(vertices*size);
   let offset=0;
   for(const part of parts){values.set(part.attributes[name].array,offset);offset+=part.attributes[name].array.length;}
   merged.setAttribute(name,new THREE.BufferAttribute(values,size));
  }
  let vertexOffset=0;
  for(const part of parts){
   const count=part.index?.count??part.attributes.position.count;
   for(let index=0;index<count;index++)indices.push(vertexOffset+(part.index?part.index.getX(index):index));
   vertexOffset+=part.attributes.position.count;part.dispose();
  }
  merged.setIndex(indices);
  for(const mesh of meshes){mesh.geometry.dispose();root.remove(mesh);}
  root.add(new THREE.Mesh(merged,material));
 }
}

export function createRootGeometry({THREE, rootHeight, materials}) {
  const root = new THREE.Group();
  root.scale.set(ROOT_SHAPE.scale, 1, ROOT_SHAPE.scale);
  for (let index = 0; index < ROOT_SHAPE.strands; index++) {
    root.add(createRootStrand({THREE, rootHeight}, {
      phase: index * Math.PI * 2 / ROOT_SHAPE.strands,
      radius: ROOT_SHAPE.baseRadius + index * ROOT_SHAPE.radiusStep,
      thickness: index<5?.31+index*.027:.11+(index-5)*.013,
      material: index % ROOT_SHAPE.glassPeriod === 0 ? materials.glass : materials.wood,
    }));
    root.add(createRootStrand({THREE, rootHeight}, {
      phase: index * Math.PI * 2 / ROOT_SHAPE.strands, radius: ROOT_SHAPE.baseRadius + index * ROOT_SHAPE.radiusStep + (ROOT_SHAPE.baseThickness+index*ROOT_SHAPE.thicknessStep)*.78,
      thickness: ROOT_SHAPE.filamentThickness + index % ROOT_SHAPE.filamentPeriod * ROOT_SHAPE.filamentThicknessStep,
      material: materials.gleam, filament: true,
    }));
  }
  addRootOffshoots({THREE, root, rootHeight}, materials);
  batchRootMaterials(THREE,root);
  return root;
}
