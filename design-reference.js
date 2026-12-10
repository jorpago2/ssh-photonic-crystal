import {sampleIndices} from './design-materials.js?v=54';
import {edges,period,spectrum} from './physics.js?v=9';
import {repeatingCell} from './design-classify.js?v=3';
import {interfaceEstimates} from './design-interface.js?v=1';

export function isolatedEdges(p,lambda){
 p=sampleIndices(p,lambda);
 const f=period(p)/lambda;
 return edges(p,f).map(e=>({neff:e.x/f,factor:e.factor,order:e.order,
   low:e.gap.l.x/f,high:e.gap.h.x/f}));
}

// Establish the reference from the geometry before solving for the finite modes.
export function referenceFor(o){
 const feature=o.feature||(o.task==='interface'?o:null);
 const cell=repeatingCell(o.p,o.stack);
 const p=cell||o.p,matched=Math.abs(p.nc-p.nl)<=1e-8;
 if(feature){
  const f=period(p)/o.lambda,spec=spectrum(p,f);
  const input={...feature,defect:o.stack[4*(feature.cell-1)+2].thickness};
  const list=interfaceEstimates(p,o.lambda,input).map(e=>{
   const gap=spec.gaps.find(g=>e.neff*f>g.l.x&&e.neff*f<g.h.x);
   return {...e,low:gap?.l.x/f,high:gap?.h.x/f};
  });
  return {type:'junction',list,p,matched,domain:feature.interfaceKind==='domain'};
 }
 return {type:'edge',p,matched,periodic:!!cell,list:isolatedEdges(p,o.lambda)};
}

// A common gap makes a comparison meaningful. It does not establish mode identity.
export function sameGap(reference,mode){
 const candidates=reference.list.filter(e=>mode.neff>e.low&&mode.neff<e.high&&e.neff>reference.p.nc);
 return candidates.sort((a,b)=>Math.abs(a.neff-mode.neff)-Math.abs(b.neff-mode.neff))[0]||null;
}

export function referenceSweep(p,lambda,order,wavelengths){
 const rows=wavelengths.map(l=>({lambda:l,neff:null,ng:null,D:null,ratio:null}));
 const step=wavelengths[1]-wavelengths[0];
 const mid=Math.max(0,Math.min(rows.length-1,Math.round((lambda-wavelengths[0])/step)));
 for(const direction of [1,-1]){
  for(let i=mid;i>=0&&i<rows.length;i+=direction){
   const r=rows[i],e=isolatedEdges(p,r.lambda).find(e=>e.order===order);
   if(!e)break;
   r.neff=e.neff;r.ratio=Math.abs(e.factor);
  }
 }
 for(let i=2;i<rows.length-2;i++){
  const r=rows[i],n=rows.slice(i-2,i+3).map(v=>v.neff);
  if(!n.every(Number.isFinite))continue;
  const [a,b,,c,d]=n.map(x=>x-r.neff);
  r.ng=r.neff-r.lambda*(a-8*b+8*c-d)/(12*step);
  r.D=-r.lambda*1e13/299792458*(16*(b+c)-a-d)/(12*step*step);
 }
 return rows;
}

// Systematic changes preserve periodicity. Independent layer errors do not.
export function sensitivities(p,lambda,order,kind){
 // Perturb the actual index here, holding the exterior fixed.
 p={...sampleIndices(p,lambda),materials:undefined};
 const keys=kind==='index'?['nh','nl']:['d1','d2','d3'];
 const h=1e-4;
 return keys.map(key=>{
  const index=sign=>isolatedEdges({...p,[key]:p[key]*(1+sign*h)},lambda).find(e=>e.order===order)?.neff;
  const a=index(-1),b=index(1);
  let shift=Number.isFinite(a)&&Number.isFinite(b)?(b-a)*.01/(2*h):null;
  if(shift!==null&&key==='d1'&&p.nc===p.nl)shift=0;
  return {key,shift};
 });
}
