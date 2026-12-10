import {modes} from './design-engine.js?v=6';
import {referenceFor} from './design-reference.js?v=1';
import {runWorkflow} from './design-workflow.js?v=1';
import {classifyDesignModes} from './design-classify.js?v=3';
import {projectedRows} from './projected.js?v=1';

onmessage=({data})=>{
  try {
    if (data.task==='list') {
      const {p,stack,lambda}=data;
      const modelReference=referenceFor({...data,task:data.originalTask});
      const result=classifyDesignModes(p,stack,lambda,modes(p,stack,lambda));
      const max=Math.max(.9,1.15*result.f);
      const rows=result.list.length ? projectedRows(result.cell,max) : [];
      postMessage({...result,max,rows,modelReference});
    } else {
      postMessage({result:runWorkflow(data)});
    }
  } catch (e) {
    postMessage({error:e.message||String(e)});
  }
};
