import {runTask} from './design-engine.js?v=54';
import {fieldStack} from './design-physics.js?v=2';
import {predictEnvelope,measuredEnvelope,refineEnvelope} from './design-envelope.js?v=37';
import {recoverSpectrum} from './design-joint.js?v=54';
import {referenceSweep,sensitivities,isolatedEdges} from './design-reference.js?v=54';

// The mode picker has already solved the reference problem and identified
// the gap of the selected finite mode. Keep that branch throughout the run.
export function runWorkflow(o){
 const {reference,estimate,lambda,task}=o;
 const edge=reference.type==='edge'&&estimate;
 const workflow={};
 if(edge&&['dispersion','cutoff'].includes(task)){
  const wavelengths=Array.from({length:o.points},(_,i)=>o.start+i*(o.end-o.start)/(o.points-1));
  workflow.sweep=referenceSweep(reference.p,lambda,edge.order,wavelengths);
 }
 if(edge&&task==='disorder'&&reference.periodic){
  workflow.slopes=sensitivities(reference.p,lambda,edge.order,o.disorderKind);
 }
 const seed=o.preliminary?.data?.variants?.[0];
 if(seed&&['apodization','inverse'].includes(task)){
  workflow.predicted=seed.predicted;
 }else if(edge&&reference.matched&&task==='apodization'){
  workflow.predicted=predictEnvelope(reference.p,lambda,o.stack,edge);
 }
 let result=runTask({...o,edgeOrder:edge?.order});
 if(task==='inverse'){
  if(!seed){
   const e=isolatedEdges(o.p,lambda).find(x=>Math.abs(x.neff-result.edgeIndex)<1e-9);
   workflow.predicted=predictEnvelope(o.p,lambda,result.stack,e);
  }
  const field=fieldStack(o.p,result.stack,lambda,result.selected.neff,{samples:64,tailSamples:160});
  workflow.initialEnvelope=measuredEnvelope(field.points,result.stack);
  workflow.initialIndex=result.selected.neff;
  workflow.initialSpacers=result.spacers.slice(1,-1);
  if(o.refine)result=refineEnvelope(o,result);
  if(o.spectral)result=recoverSpectrum(o,result);
 }
 return {...result,workflow};
}
