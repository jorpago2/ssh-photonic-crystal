import {repeatingCell} from './design-classify.js?v=3';
import {overlapFields} from './design-physics.js?v=2';

// Keep the solved layers and mode, never the rounded values printed in the UI.
export function completedDesign(o,result){
 const stack=result.stack;
 const reference=['optimize','inverse'].includes(o.task)?{...o.p,d2:stack[1].thickness,d3:stack[2].thickness}:o.p;
 const targets=['lambda','targetD','targetIndex','indexScale','dispersionScale','objective','band','d2min','d2max','d3min','d3max'];
 const spectral=o.task==='optimize'?{pol:o.p.pol,...Object.fromEntries(targets.map(k=>[k,o[k]]))}:o.spectral;
 const cell=repeatingCell(reference,stack);
 const feature=o.task==='interface'?{interfaceKind:o.interfaceKind,cell:o.cell}:o.feature;
 // Only expose the three uniform thickness controls if they describe the whole stack.
 const uniform=!!cell && !feature && cell.d1>=10 && cell.d1<=800;
 const p=uniform?cell:reference;
 const identical=stack.every(a=>a.kind==='spacer'||a.thickness===(a.kind==='film'?p.d2:p.d3));
 return {p,n:o.n,lambda:o.lambda,stack,mode:result.selected,task:o.task,feature,uniform,identical,spectral};
}

export function compatible(source,task){
 if(!source?.stack)return true;
 if(task==='interface')return source.uniform;
 if(['apodization','inverse','optimize'].includes(task))return source.identical&&!source.feature;
 return true;
}

export function spacerInputs(stack){
 const widths=stack.filter(a=>a.kind==='spacer').map(a=>a.thickness);
 // The manual profile specifies full spacer widths even at the two terminations.
 return widths.map((d,i)=>i===0||i===widths.length-1?2*d:d);
}

export function matchMode(list,reference){
 if(!reference)return -1;
 // Resolve close doublets by their mode order when the same solution is available.
 const same=list.findIndex(m=>m.level===reference.level&&Math.abs(m.neff-reference.neff)<1e-10);
 if(same>=0)return same;
 const scores=list.map(m=>overlapFields(reference.field,m.field));
 const best=Math.max(...scores);
 return best>=.5?scores.indexOf(best):-1;
}
