import {repeatingCell} from './design-classify.js?v=3';
import {overlapFields} from './design-physics.js?v=2';

// Keep the solved layers and mode, never the rounded values printed in the UI.
export function completedDesign(o,result){
 const stack=result.stack;
 const reference=result.p??(['optimize','inverse'].includes(o.task)?{...o.p,d2:stack[1].thickness,d3:stack[2].thickness}:o.p);
 const targets=['lambda','targetD','targetIndex','indexScale','dispersionScale','objective','band','d2min','d2max','d3min','d3max'];
 const settings={pol:o.p.pol,...Object.fromEntries(targets.map(k=>[k,o[k]]))};
 let spectral=o.spectral;
 if(o.task==='optimize')spectral=settings;
 // A usable band need not be centred at the operating wavelength.
 if(o.task==='bandwidth'){
  const {low,high,width}=result.final;
  spectral={...settings,objective:width>0?'band':'point',band:width,low,high,
   tolerance:o.tolerance,dispersionScale:o.tolerance};
 }
 if(o.task==='zeros')spectral=o.targets.length===1&&o.targets[0]===o.lambda?
   {...settings,objective:'point',targetD:0,band:0}:undefined;
 if(['indexDesign','groupIndex','family','cutoffDesign'].includes(o.task))spectral=undefined;
 const cell=repeatingCell(reference,stack);
 const feature=result.feature??(o.task==='interface'?{interfaceKind:o.interfaceKind,cell:o.cell}:o.feature);
 // Only expose the three uniform thickness controls if they describe the whole stack.
 const uniform=!!cell && !feature && cell.d1>=10 && cell.d1<=800 && cell.d2>=10 && cell.d2<=600 && cell.d3>=10 && cell.d3<=800;
 const p=uniform?cell:reference;
 const identical=stack.every(a=>a.kind==='spacer'||a.thickness===(a.kind==='film'?p.d2:p.d3));
 return {p,n:result.n??o.n,lambda:result.lambda??o.lambda,stack,mode:result.selected,task:o.task,feature,uniform,identical,spectral:result.spectral??spectral,name:result.name};
}

// A 1D mode supplies the search index only. The finite-height waveguide
// needs its own mode solve, even if the material indices are unchanged.
export function dispersionSeed2D(source){
 const {task,uniform,p,n,lambda,mode,spectral:s}=source;
 if(task!=='optimize'||!uniform||!Number.isFinite(mode?.neff)||!Number.isFinite(s?.targetD))return null;
 const goal={target:s.targetD,band:s.objective==='band'?s.band:0};
 // The optional joint-fit dispersion scale is a weight, not a tolerance.
 if(s.tolerance>0)goal.tolerance=s.tolerance;
 if([s.d2min,s.d2max,s.d3min,s.d3max].every(Number.isFinite))
  goal.bounds={d2:[s.d2min,s.d2max],d3:[s.d3min,s.d3max]};
 return {p:{...p},n,lambda,mode:{neff:mode.neff},goal};
}

export function compatible(source,task,scope){
 if(!source?.stack)return true;
 if(source.stack[0].kind==='coating')return ['dispersion','disorder','overlap','confinement'].includes(task);
 if(scope==='uniform'||task==='interface')return source.uniform;
 if(scope==='identical')return source.identical&&!source.feature;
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
