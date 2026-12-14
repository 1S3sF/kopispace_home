const ART_WIDTH=1586;
const ART_HEIGHT=992;
const LANDMARKS={
 notes:{height:475,objects:[
  {title:'聚光观测台',point:[1274,296],crop:[1078,145,490,285]},
  {title:'湖畔图书馆',point:[383,315],crop:[0,477,726,515]}
 ]},
 reading:{height:495,objects:[
  {title:'罗盘亭',point:[371,316],crop:[153,164,418,281]},
  {title:'砂岩档案柜',point:[803,329],crop:[0,498,696,494]},
  {title:'地形实验台',point:[1264,332],crop:[1044,212,465,245]}
 ]},
 thinking:{height:487,objects:[
  {title:'勘测台',point:[282,282],crop:[104,183,348,196]},
  {title:'写作工坊',point:[621,336],crop:[0,490,709,502]},
  {title:'流程机台',point:[988,328],crop:[807,245,353,187]},
  {title:'圆桌平台',point:[1348,363],crop:[1172,278,379,169]}
 ]}
};

function setView(svg,id,bounds){
 svg.setAttribute('viewBox',bounds.join(' '));
 const image=svg.querySelector('image');
 image.setAttribute('width',ART_WIDTH);
 image.setAttribute('height',ART_HEIGHT);
 image.setAttribute('href',`knowledge-landmarks-${id}.webp`);
}

export function renderLandmarkScene(scene,id){
 const layout=LANDMARKS[id];
 setView(scene,id,[0,0,ART_WIDTH,layout.height]);
 scene.parentElement.style.setProperty('--landscape-ratio',`${ART_WIDTH} / ${layout.height}`);
 return layout.objects.map(({title,point:[x,y]})=>({title,x:x/ART_WIDTH*100,y:y/layout.height*100}));
}

export function renderLandmarkPortrait(reader,id,index){
 const {title,crop}=LANDMARKS[id].objects[index];
 setView(reader.querySelector('.landmark-portrait'),id,crop);
 reader.querySelector('.landmark-caption').textContent=title;
}
