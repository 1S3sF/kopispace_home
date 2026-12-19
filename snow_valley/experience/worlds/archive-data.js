export const treeForms={
 withered:{name:'枯木',grade:'COMMON',description:'沉静 · 古旧'},
 sapling:{name:'嫩木',grade:'ORIGIN',description:'萌芽 · 生长'},
 redwood:{name:'红衫古树',grade:'ANCIENT',description:'沉淀 · 扎根'},
 golden:{name:'金木',grade:'RARE',description:'珍稀 · 光泽'},
 cosmic:{name:'星空树',grade:'LEGENDARY',description:'传说级'},
};
const INTEREST_FORMS=['withered','withered','withered','sapling','sapling','sapling','redwood','redwood','golden','golden','cosmic','cosmic'];
export const archiveContent={
 profile:{role:'AI 训练师',direction:'多模态数据与模型评测',intro:'3 年 AI 训练师经验，从视频标注、模型评测做到参考生视频数据构建。擅长从 Badcase 里找原因，并把经验写成规则、流程和工具。',resumeUrl:''},
 resumeSections:[
  {title:"R2V 多模态数据构建 · 2026.01–2026.11",text:"担任参考生视频（R2V）数据项目负责人，带领团队完成从清洗、解耦、预标到四级质检的全流程。5 个月累计交付成对数据约 5 万条；质检通过率由 43% 提升至 89%，算法验收合格率 95%；经算法团队评测，模型照抄首帧问题减少 10%，主体相似率达 95%，综合效果较上一版提升 15%；单条标注由 5 分钟缩短至 2 分钟；沉淀 4 套 SOP 与 52 种常见 Badcase。以上为团队成果。"},
  {title:"T2V 视频模型评测 · 2025.07–2025.12",text:"担任文生视频（T2V）评测组长，后晋升为 T2V 项目负责人，负责从评测标准、Benchmark 到报告输出的流程。构建覆盖 4 大场景、15 个细分维度的 800 条评测集（黄金集 500 条、边缘集 200 条、风险集 100 条）；交付评测报告 80 份，报告置信度由 75% 提升至 95%；两周内帮助 3 名成员的评测准确率由 76% 提升至 91%；借助 workflow 与评测插件，结果汇总由半天缩短至 1 小时。"},
  {title:"T2V 视频数据标注 · 2024.06–2025.06",text:"参与文生视频训练数据的清洗筛选、多维打标与 Caption 改写，并协助带教新人。累计筛选原始视频 8000 余条，交付 Caption 5000 余条，连续 3 个月抽检准确率在 93% 以上；沉淀错例笔记 92 条，协助带教 3 名新人，达标周期由 5 天缩短至 2–3 天，首周通过率 90%。"},
  {title:'影像基础',text:'曾任摄影社社长，熟悉构图、光影、景别与运镜，能把画面审美转化为可执行的标注维度与评测标准。'},
  {title:'教育背景',text:'全日制本科。'},
 ],
 projects:[
  {id:"eval-studio",title:"序衡 EvalStudio",summary:"把数据生成、模型作答、裁判打分和评测报告串成一条自动化流程的评测工作台。"},
  {id:"cyber-fortune",title:"赛博天机阁",summary:"基于 Doubao-Seed-2.0-mini 微调的玄学人设对话模型，并附完整的评测报告。"},
  {id:"guantou-lounge",title:"罐头小馆",summary:"小猫咖啡馆主题的聊天助手，三个角色有各自的性格、配色和话题。"},
 ],
 chapters:[
  {id:'skills',label:'技能',title:'把能力放进具体工作里。',intro:'四项最常用的能力，以及它们用在了哪里。',entries:[
   {title:'数据构建',text:'把模型目标拆成标注规则与交付标准，负责过从清洗、解耦、预标到质检的完整流程。'},
   {title:'模型评测',text:'搭建评测集与评分标尺，按目标选用 GSB、Rubric 或二值判断，并输出评测报告。'},
   {title:'Badcase 归因',text:'从规则、预标、人工执行三个层面定位问题，推动规则与提示词修订。'},
   {title:'团队带领',text:'带领过 R2V 标注团队与 12 人评测小组，负责培训、质检和交付。'},
  ],photos:[{src:'media/annotation_workbench.webp',caption:'自制的数据标注工作台'}]},
  {id:'tools',label:'工具',title:'工具，是实践的延伸。',intro:'工作和个人项目里实际用到的工具。',entries:[
   {title:'影像与三维',text:'PR、AE、Blender，用于理解和制作画面。'},
   {title:'工作流与模型平台',text:'Dify、火山方舟，用于搭建评测流程和微调小模型。'},
   {title:'AI 辅助开发',text:'用 AI 编程工具把标注、评测和聊天的想法做成可用的网页。'},
  ],photos:[{src:'media/eval_studio.webp',caption:'序衡 EvalStudio 的评测报告（示例数据）'}]},
 ],
 interests:INTEREST_FORMS.map((tree,index)=>({id:`interest-${String(index+1).padStart(2,'0')}`,number:index+1,tree,title:`第 ${index+1} 枚年轮`,summary:treeForms[tree].description,text:'五种树形，从沉静、萌芽到扎根，代表成长的不同阶段。每包翻开五张，集齐十二枚即可点亮全图鉴印记。',photos:[]})),
};
