export const rootGroups=[
 {id:'prism',title:'虹彩 · 起点',accent:'#8fcfd3',light:0x7dcbd2,slots:['r2v-data','t2v-evaluation','video-annotation']},
 {id:'timber',title:'木质 · 沉淀',accent:'#d4a375',light:0xbd663d,slots:['eval-studio','cyber-fortune','guantou-lounge']},
 {id:'stellar',title:'星点 · 延伸',accent:'#b2bfec',light:0x8f9ee2,slots:['visual-atlas','annotation-workbench','video-clip-sop']},
];
export function createRootPanels(projects){
 return rootGroups.flatMap((group,groupIndex)=>group.slots.map(id=>{
  const project=projects.find(item=>item.slug===id);
  if(!project)throw new Error(`展位 ${id} 在 content.json 中没有对应项目`);
  return {id,groupIndex,group,...project};
 }));
}
export function readRootRoute(panels){
 const query=new URLSearchParams(location.search);
 const hash=new URLSearchParams(location.hash.slice(1));
 const id=hash.get('panel')||query.get('project');
 const index=panels.findIndex(panel=>panel.id===id);
 return {intro:!id,index:Math.max(0,index),open:index>=0&&(hash.get('open')==='1'||query.has('project')&&!hash.has('panel'))};
}
