import {preliminaryChoices,preliminaryResult} from './design-preliminary.js?v=54';
import {fitSpectralDimers} from './design-spectrum-stage.js?v=54';
import {edgeStart} from './design-edge-start.js?v=54';
import {tools} from './design-tools.js?v=54';
import {modes,fitDimers,dimerGapModes} from './design-engine.js?v=54';
import {referenceFor} from './design-reference.js?v=54';
import {runWorkflow} from './design-workflow.js?v=54';
import {classifyDesignModes} from './design-classify.js?v=3';
import {projectedRows} from './projected.js?v=54';

onmessage=({data})=>{
  try {
    if(data.task==='preliminary'){
      const o=data.options,choices=preliminaryChoices(o);
      if(!choices.length)throw Error('No eligible branch was found. Check the wavelength, indices and layer dimensions.');
      const choice=choices.find(c=>c?.order===data.order)??choices[0];
      try{postMessage({choices,choice,result:preliminaryResult(o,choice)});}
      catch(e){postMessage({choices,choice,problem:e.message});}
    } else if (data.task==='fitDimers') {
      const fit=data.options.task==='optimize'?fitDimers:fitSpectralDimers;
      postMessage({candidates:fit(data.options)});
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
