import {routes} from './design-routes.js?v=36';

const $=id=>document.getElementById(id);

// Move each control once. Keeping the same input nodes preserves exact
// parameter values, conditional visibility and edits when navigating back.
export function mountSteps(task,route=routes[task]){
  const host=$('stageFields'),guide=$('guideFields'),tool=$('designTool');
  const groups=new Map([...guide.children].map(node=>[node.dataset.part,node]));
  const steps=route.map(({title,hint,parts,kind:custom})=>{
    const kind=custom||(parts.includes('mode')?'mode':parts.includes('edge')?'edge':'settings');
    const panel=document.createElement('div');
    host.append(panel);
    const options=new Set();
    for(const part of parts){
      if(part==='mode'||part==='edge')continue;
      if(part==='dimer'){
        $('labD1').closest('label').hidden=true;
        $('uniformLayers').querySelector('.design-controls').classList.add('dimer-only');
        panel.append(groups.get('layers'));
      }else if(groups.has(part)){
        panel.append(groups.get(part));
      }else if(part==='all'){
        for(const node of tool.children)options.add(node);
      }else{
        const input=$(part.slice(1));
        const node=[...tool.children].find(el=>el.contains(input));
        if(!node)throw Error('Missing input for '+task+' / '+part);
        options.add(node);
      }
    }
    if(options.size){
      const block=document.createElement('div');
      block.className='design-tool';
      block.append(...[...tool.children].filter(node=>options.has(node)));
      panel.append(block);
    }
    return {title,hint,parts,kind,panel};
  });
  if(tool.children.length)throw Error('Unassigned controls for '+task);
  return [...steps,{title:'Results',hint:'',kind:'results',parts:[]}];
}
