export function parseKnowledgeRoute(hash,groups){
 if(hash==='#explore')return {sectionId:null,entryId:null,map:true};
 const parameters=new URLSearchParams(hash.replace(/^#/,''));
 const group=groups.find(item=>item.id===parameters.get('section'));
 if(!group)return {sectionId:null,entryId:null};
 const entry=group.entries.find(item=>item.slug===parameters.get('entry'));
 return {sectionId:group.id,entryId:entry?.slug||null};
}
export function buildKnowledgeHash(route){
 if(route.map)return '#explore';
 if(!route.sectionId)return '';
 const parameters=new URLSearchParams({section:route.sectionId});
 if(route.entryId)parameters.set('entry',route.entryId);
 return '#'+parameters.toString();
}
