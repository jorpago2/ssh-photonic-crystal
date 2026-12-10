import {edgeStart} from './design-edge-start.js?v=35';
import {tools} from './design-tools.js?v=35';
import {modes,fitDimers,dimerGapModes} from './design-engine.js?v=36';
import {referenceFor} from './design-reference.js?v=1';
import {runWorkflow} from './design-workflow.js?v=36';
import {classifyDesignModes} from './design-classify.js?v=3';
import {projectedRows} from './projected.js?v=1';

onmessage=({data})=>{
  try {
    if (data.task==='fitDimers') {
      postMessage({candidates:fitDimers(data.options)});
    } else if (data.task==='edgeList') {
      postMessage(edgeStart(data.options));
    } else if (data.task==='list') {
      const {p,stack,lambda}=data;
      const modelReference=stack[0].kind==='coating'
        ?{type:'coated',list:[],p,matched:false,periodic:false}
        :referenceFor({...data,task:data.originalTask});
      const list=data.dimer?dimerGapModes(p,stack,lambda,data.dimer):modes(p,stack,lambda);
      const result=classifyDesignModes(p,stack,lambda,list);
      const max=Math.max(.9,1.15*result.f);
      const rows=result.list.length ? projectedRows(result.cell,max) : [];
      postMessage({...result,max,rows,modelReference});
    } else {
      postMessage({result:tools[data.task]?tools[data.task].run(data):runWorkflow(data)});
    }
  } catch (e) {
    postMessage({error:e.message||String(e)});
  }
};
