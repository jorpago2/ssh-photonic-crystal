import {sampleIndices,sampleStack} from './design-materials.js?v=54';
import {guidedRange,resolvedMode} from './design-boundary-field.js?v=34';
import {envelopeLevels} from './design-envelope.js?v=37';
import {period,edges,bisect,spectrum} from './physics.js';
import {dimerRoot,dimerRoots} from './design-dimer.js?v=54';
import {periodicStack,stackFromSpacers,solveStack,fieldStack,overlapFields,nodeCount} from './design-physics.js';
const C=299792458;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const stackLength=stack=>stack.reduce((sum,layer)=>sum+layer.thickness,0);
function modeField(p,stack,lambda,m){
 // A coating can localize the mode far from the midpoint. Match the two
 // solutions where their boundary states agree best in that case.
 if(stack[0].kind==='coating'){
  const joined=resolvedMode(p,stack,lambda,m);
  if(joined)return {...m,field:joined.field};
 }
 return {...m,field:fieldStack(p,stack,lambda,m.neff,{samples:4}).points};
}
export function modes(p,stack,lambda){[p,stack]=sampleStack(p,stack,lambda);return solveStack(p,stack,lambda).map(m=>modeField(p,stack,lambda,m));}
// Only solve the gap selected by the dimer. A thick stack can have many
// unrelated guided modes above it. Keep the actual Sturm level for parity.
export function dimerGapModes(p,stack,lambda,dimer){
 [p,stack]=sampleStack(p,stack,lambda);
 const f=period(p)/lambda,x=dimer.neff*f;
 const gap=spectrum(p,f).gaps.find(g=>g.l.parity&&g.h.parity&&g.l.x<x&&x<g.h.x);
 if(!gap)return [];
 const pair=guidedRange(p,stack,lambda,gap.l.x/f,gap.h.x/f);
 if(pair.some((m,i)=>i&&Math.abs(m.neff-pair[i-1].neff)<1e-12))
  throw Error('The finite splitting is too small to resolve the two field symmetries reliably. Try fewer cells or a longer penetration depth. The semi-infinite design remains available.');
 return pair.map(m=>modeField(p,stack,lambda,m));
}
function pick(p,stack,lambda,reference){
 [p,stack]=sampleStack(p,stack,lambda);
 const all=solveStack(p,stack,lambda);if(!all.length)return null;
 const candidates=all.sort((a,b)=>Math.abs(a.neff-reference.neff)-Math.abs(b.neff-reference.neff)).slice(0,8);
 let best=null;for(const m of candidates){const item=modeField(p,stack,lambda,m),overlap=overlapFields(reference.field,item.field);if(!best||overlap>best.overlap)best={...item,overlap};}
 return best&&best.overlap>=0.5?best:null;
}
function sample(p,stack,start,end,count,ref){
 const mid=clamp(Math.round((ref.lambda-start)/(end-start)*(count-1)),0,count-1),data=Array(count).fill(null), step=(end-start)/(count-1);
 let initial=pick(p,stack,start+mid*step,ref);if(!initial)throw Error('The selected mode could not be tracked at the starting wavelength.');
 data[mid]={...initial,lambda:start+mid*step};
 for(const direction of [-1,1]){let prev=initial;for(let i=mid+direction;i>=0&&i<count;i+=direction){const lambda=start+i*step,next=pick(p,stack,lambda,prev);if(!next)break;data[i]={...next,lambda};prev=next;}}
 return data;
}
export function dispersion(p,stack,start,end,count,ref){
 if(!(start>0&&end>start&&count>=5))throw Error('Use a positive wavelength range with at least five points.');
 const data=sample(p,stack,start,end,count,ref),h=(end-start)/(count-1);
 return data.map((m,i)=>{if(!m)return {lambda:start+i*h,neff:null,ng:null,D:null};let ng=null,D=null;
  if(i>=2&&i<count-2&&data[i-2]&&data[i-1]&&data[i+1]&&data[i+2]){
   const n=j=>data[i+j].neff,first=(n(-2)-8*n(-1)+8*n(1)-n(2))/(12*h),second=(-n(2)+16*n(1)-30*n(0)+16*n(-1)-n(-2))/(12*h*h);
   ng=m.neff-m.lambda*first;D=-m.lambda*1e13/C*second;
  }return {lambda:m.lambda,neff:m.neff,ng,D};
 });
}
export function apodized(p,n,kind,min,max,manual){
 if((kind==='linear'||kind==='gaussian')&&!(min>0&&max>=min))throw Error('Spacer limits must be positive and ordered.');
 if(kind==='manual') {const a=manual.split(/[\s,;]+/).filter(Boolean).map(Number);if(a.length!==n+1||a.some(x=>!Number.isFinite(x)||x<=0))throw Error(`Enter exactly ${n+1} positive spacer values, including the two boundary spacers.`);return a;}
 return Array.from({length:n+1},(_,i)=>{const x=i/n;if(kind==='linear')return min+(max-min)*x;if(kind==='gaussian')return min+(max-min)*Math.exp(-(((x-.5)/.25)**2));return p.d1;});
}
export function inverse(p,n,lambda,ref,target,min,max,source=periodicStack(p,n)){
 const cell={...p,d2:source[1].thickness,d3:source[2].thickness};
 const f=period(cell)/lambda,solutions=edges(cell,f).filter(e=>ref.neff*f>e.gap.l.x&&ref.neff*f<e.gap.h.x).sort((a,b)=>Math.abs(a.x/f-ref.neff)-Math.abs(b.x/f-ref.neff));
 if(!solutions.length)throw Error('Choose a finite mode in the same reference gap as a semi-infinite edge solution.');
 const edge=solutions[0];
 return inverseFromEdge(p,n,lambda,{...edge,neff:edge.x/f},target,min,max,source);
}
export function inverseFromEdge(p,n,lambda,edge,target,min,max,source){
 if(Math.abs(p.nc-p.nl)>1e-8)throw Error('This analytical construction requires the cladding and spacer indices to match.');
 const A=target.split(/[\s,;]+/).filter(Boolean).map(Number);
 if(A.length!==n||A.some(x=>!Number.isFinite(x)||x<=0))throw Error(`Enter exactly ${n} positive target amplitudes, one per dimer.`);
 if(!(min>0&&max>=min))throw Error('Spacer limits must be positive and ordered.');
 const edgeIndex=edge.neff;
 const gamma=2*Math.PI/lambda*Math.sqrt(edgeIndex**2-p.nl**2),factor=Math.abs(edge.factor);
 if(!(gamma>0&&factor>0))throw Error('The reference edge solution must decay in the spacer.');
 // The eigenvector of an identical symmetric dimer is unchanged when only d1 varies.
 // Its signed cell multiplier changes by exp(gamma * delta_d1).
 const ratios=A.slice(1).map((a,i)=>Math.log(a)-Math.log(A[i]));
 const requested=ratios.map(logRatio=>p.d1+(logRatio-Math.log(factor))/gamma);
 // Only internal spacers set successive amplitude ratios. The input format
 // uses full widths for the two half-spacers at the boundaries.
 const spacers=[2*source[0].thickness,...requested.map(x=>clamp(x,min,max)),2*source.at(-1).thickness];
 let j=0;
 const stack=source.map((a,i)=>a.kind==='spacer'&&i>0&&i<source.length-1?{...a,thickness:spacers[++j]}:a);
 const outside=requested.filter(x=>x<min||x>max).length, growing=ratios.filter(r=>r>=0).length;
 return {stack,spacers,requested,outside,growing,target:A,edgeIndex};
}
export function interfaceStack(p,n,cut){
 const stack=[];const add=(thickness,index,kind)=>stack.push({thickness,index,kind});
 // The two periodic domains exchange intracell and intercell gaps.
 add(p.d1/2,p.nl,'spacer');
 for(let i=0;i<n;i++){const right=i>=cut;add(p.d2,p.nh,'film');add(right?p.d1:p.d3,p.nl,'dimer gap');add(p.d2,p.nh,'film');add(i===n-1?p.d3/2:(i===cut-1?(p.d1+p.d3)/2:(right?p.d3:p.d1)),p.nl,'spacer');}
 return stack;
}
export function defectStack(p,n,index,thickness){const a=periodicStack(p,n).map(x=>({...x})),g=a.filter(x=>x.kind==='dimer gap');if(!(thickness>0))throw Error('Defect gap must be positive.');g[clamp(index-1,0,n-1)].thickness=thickness;return a;}
function seededRandom(seed){
 let state=seed>>>0;
 return ()=>{state=(1664525*state+1013904223)>>>0;return state/4294967296;};
}
function perturbStack(stack,percent,rand,indices){
 return stack.map(a=>({...a,...(indices?{index:a.index*(1+(2*rand()-1)*percent/100)}:{thickness:a.thickness*(1+(2*rand()-1)*percent/100)})}));
}
export function randomStack(stack,percent,seed,indices){
 return perturbStack(stack,percent,seededRandom(seed),indices);
}
function edgeRegions(stack,p,feature){
 // At a domain wall the adjoining cells contribute different half-spacers.
 const centres=[];
 let z=0;
 for(const a of stack){
  if(a.kind==='spacer'){
   const wall=feature?.interfaceKind==='domain'&&centres.length===feature.cell;
   centres.push(z+(wall?p.d1:a.thickness)/2);
  }
  z+=a.thickness;
 }
 return centres.length<=5?[[0,z]]:[[0,centres[2]],[centres.at(-3),z]];
}
function edgeFraction(field,regions){
 let whole=0,edge=0;
 for(let i=1;i<field.length;i++){
  const [x0,y0]=field[i-1],[x1,y1]=field[i];
  if(x1<=x0)continue;
  const a=y0*y0,b=y1*y1;
  whole+=(a+b)*(x1-x0)/2; // Include the sampled cladding tails.
  for(const [left,right] of regions){
   const lo=Math.max(left,x0),hi=Math.min(right,x1);
   if(hi<=lo)continue;
   // Integrate the same linear interpolation of intensity at a cell cut.
   const mid=(lo+hi)/2;
   edge+=(hi-lo)*(a+(b-a)*(mid-x0)/(x1-x0));
  }
 }
 return whole?edge/whole:0;
}
export function cutoff(p,stack,start,end,count,ref,feature){
 const data=sample(p,stack,start,end,count,ref),regions=edgeRegions(stack,p,feature);
 return data.map((m,i)=>({lambda:start+i*(end-start)/(count-1),neff:m?.neff??null,edge:m?edgeFraction(m.field,regions):null}));
}
// The Sturm level fixes the node count even without mirror symmetry.
// Compare the fields on the centred coordinate z/L−½.
export function designBranch(p,stack,lambda,ref,referenceLength){
 [p,stack]=sampleStack(p,stack,lambda);
 // Only the requested Sturm level is needed at each wavelength. Its node
 // count changes at the same effective index found by solveStack.
 const level=ref.level,lo=p.nc+Math.max(1e-9,Math.abs(p.nc)*1e-10),hi=p.nh-1e-10;
 const side=x=>nodeCount(p,stack,lambda,x)>=level ? 1 : -1;
 if(lo>=hi||side(lo)<0||side(hi)>0)return null;
 const mode={level,neff:bisect(side,lo,hi,1)};
 const candidate=modeField(p,stack,lambda,mode);
 const length=stackLength(stack);
 const normalized=(field,L)=>field.map(([z,a])=>[z/L-.5,a]);
 const overlap=overlapFields(normalized(ref.field,referenceLength??length),normalized(candidate.field,length));
 return overlap>=.5?{...candidate,overlap}:null;
}
// Five-point curvature in nm. The differentiation step depends on the
// local wavelength, independently of the requested design bandwidth.
function branchDispersion(modeAt,lambda,mode){
 const h=.001*lambda;
 const sides=[-2,-1,1,2].map(j=>modeAt(lambda+j*h,mode));
 if(sides.some(m=>!m))return null;
 const [a,b,c,d]=sides.map(m=>m.neff-mode.neff);
 return -lambda*1e13/C*(16*(b+c)-a-d)/(12*h*h);
}

export function designDispersion(p,stack,lambda,mode){
 return branchDispersion((l,ref)=>designBranch(p,stack,l,ref),lambda,mode);
}
export function withDimer(stack,d2,d3){
 return stack.map(a=>a.kind==='film'?{...a,thickness:d2}:a.kind==='dimer gap'?{...a,thickness:d3}:a);
}
function edgeBranch(p,lambda,order){
 p=sampleIndices(p,lambda);
 const f=period(p)/lambda;
 const edge=edges(p,f).find(m=>m.order===order&&m.x>p.nc*f&&Math.abs(m.factor)<1);
 return edge?{neff:edge.x/f}:null;
}
const around=(range,x,radius)=>[Math.max(range[0],x-radius),Math.min(range[1],x+radius)];
const span=range=>range[1]-range[0];
const inside=(x,range)=>x>=range[0]&&x<=range[1];

// With two targets, matching D alone can move the index away from its target.
// Use the local sensitivities of both residuals, accepting only improvements.
function refineJoint(evaluate,residuals,start,range2,range3){
 let best=start;
 const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
 for(let i=0;i<6&&best.loss>1e-6;i++){
  const r=residuals(best);
  function slope(key,range){
   const h=Math.min(.01,span(range)/2);
   if(!h)return r.map(()=>0);
   for(const step of [h,-h]){
    const x=best[key]+step;
    if(!inside(x,range))continue;
    const c=key==='d2'?evaluate(x,best.d3):evaluate(best.d2,x);
    if(c)return residuals(c).map((v,j)=>(v-r[j])/step);
   }
   return r.map(()=>0);
  }
  const u=slope('d2',range2),v=slope('d3',range3);
  const a=dot(u,u),b=dot(u,v),c=dot(v,v),du=dot(u,r),dv=dot(v,r),det=a*c-b*b;
  const independent=det>1e-12*a*c;
  const dx=independent?(b*dv-c*du)/det:(a?-du/a:0);
  const dy=independent?(b*du-a*dv)/det:(!a&&c?-dv/c:0);
  let next=null;
  for(let t=1;t>=1/32;t/=2){
   const trial=evaluate(clamp(best.d2+t*dx,...range2),clamp(best.d3+t*dy,...range3));
   if(trial&&trial.loss<best.loss){next=trial;break;}
  }
  if(!next)break;
  best=next;
 }
}

// A matched dimer is defined without a period, cell count or finite mode.
// Search each accessible resonance separately and rank on the reporting grid.
export function fitDimers(o){
 const {p,lambda,d2min,d2max,d3min,d3max}=o;
 if(!(p.nh>p.nl&&p.nl>0&&p.nc===p.nl))throw Error('Use a film index above the matched spacer and cladding indices.');
 if(![d2min,d2max,d3min,d3max].every(Number.isFinite)||!(d2min>0&&d3min>0&&d2min<=d2max&&d3min<=d3max))
  throw Error('Use positive, ordered thickness limits. Equal limits fix a dimension.');
 if(o.targetIndex!=null&&!(o.targetIndex>p.nl&&o.targetIndex<p.nh))
  throw Error('The target effective index must lie between the spacer and film indices.');
 return spectralDesign(o,null,null);
}

function spectralDesign(o,ref,source){
 const {p,lambda,objective,band,targetD=0,targetIndex=null,indexScale=.001,dispersionScale=1,edgeOrder}=o;
 const range2=[o.d2min,o.d2max],range3=[o.d3min,o.d3max];
 const broadband=objective==='band'||objective==='flat';
 if(!broadband&&objective!=='point'&&objective!=='zero')throw Error('Choose a wavelength or a wavelength band.');
 if(!Number.isFinite(targetD))throw Error('Enter a finite dispersion target.');
 if(targetIndex!==null&&!(Number.isFinite(targetIndex)&&targetIndex>0))throw Error('Enter a positive effective index target.');
 if(![indexScale,dispersionScale].every(x=>Number.isFinite(x)&&x>0))throw Error('Both error scales must be positive finite numbers.');
 if(!(lambda>0)||!Number.isFinite(lambda))throw Error('Enter a positive centre wavelength.');
 if(broadband&&!(band>0&&band<2*lambda))throw Error('The band must have positive width and positive wavelengths.');
 const searchSamples=broadband?5:1,reportSamples=broadband?17:1;
 const initial=source&&{d2:source[1].thickness,d3:source[2].thickness};
 const includeInitial=initial&&inside(initial.d2,range2)&&inside(initial.d3,range3);
 const length=source&&stackLength(source);
 function residuals(candidate){
  const scale=dispersionScale*Math.sqrt(candidate.samples.length);
  const r=candidate.samples.map(s=>(s.D-targetD)/scale);
  if(targetIndex!==null)r.push((candidate.neff-targetIndex)/indexScale);
  return r;
 }

 // All stages use the same wavelength grid, differentiation and objective.
 // The legacy finite-first path uses an already specified periodic stack.
 function evaluator(model,order=o.dimer?.order){
  const cache=new Map();
  return function evaluate(d2,d3,count=searchSamples){
   const key=[d2,d3,count].join('/');
   if(cache.has(key))return cache.get(key);
   cache.set(key,null);
   const q={...p,d2,d3},stack=model==='finite'?withDimer(source,d2,d3):null;
   let limit=Infinity;
   function modeAt(l,prev){
    if(model==='edge')return edgeBranch(q,l,edgeOrder);
    if(model==='finite'&&!o.dimer)return designBranch(q,stack,l,prev??ref,prev?undefined:length);
    // Include all differentiation wavelengths when determining the open
    // upper spacer bound. No particular spacer enters the dimer search.
    const root=dimerRoot(q,l,order);
    if(!root||!(root.limit>10))return null;
    limit=Math.min(limit,root.limit);
    if(model==='dimer')return {neff:root.neff,root};
    if(!(q.d1<root.limit))return null;
    const mode=designBranch(q,stack,l,prev??ref,prev?undefined:length);
    if(!mode)return null;
    const f=period(q)/l,spec=spectrum(sampleIndices(q,l),f),x=mode.neff*f,y=root.neff*f;
    // The Sturm level preserves parity. Both indices must stay inside the
    // same internal gap even for short stacks with weak localization.
    if(!spec.gaps.some(g=>g.l.parity&&g.h.parity&&g.l.x<Math.min(x,y)&&g.h.x>Math.max(x,y)))return null;
    return {...mode,root};
   }
   const base=modeAt(lambda);
   if(!base)return null;
   const samples=[],mid=(count-1)/2;
   for(let i=0;i<count;i++){
    const l=i===mid?lambda:lambda+band*(i-mid)/(count-1);
    const mode=i===mid?base:modeAt(l,base);
    if(!mode)return null;
    const D=branchDispersion(modeAt,l,mode);
    if(!Number.isFinite(D))return null;
    samples.push(mode.root?{lambda:l,D,neff:mode.neff,root:mode.root}:{lambda:l,D});
   }
   const score=Math.hypot(...samples.map(s=>s.D-targetD))/Math.sqrt(count);
   const candidate={d2,d3,neff:base.neff,D:samples[mid].D,targetD,targetIndex,score,samples,searchSamples};
   if(base.root)Object.assign(candidate,{order,root:base.root,limit});
   candidate.loss=Math.hypot(...residuals(candidate));
   cache.set(key,candidate);
   return candidate;
  };
 }

 function search(evaluate,seed=null){
  // A finite seed starts a local search. In its absence scan the full box.
  const box2=seed?around(range2,seed.d2,span(range2)/4):range2;
  const box3=seed?around(range3,seed.d3,span(range3)/4):range3;
  const seen=new Set();
  function trial(d2,d3){
   const c=evaluate(d2,d3);
   if(c)seen.add(c);
   return c;
  }
  if(seed)trial(seed.d2,seed.d3);
  if(includeInitial&&inside(initial.d2,box2)&&inside(initial.d3,box3))trial(initial.d2,initial.d3);
  const ranked=()=>Array.from(seen).sort((a,b)=>a.loss-b.loss);
  let bounds2=box2,bounds3=box3;
  for(let round=0;round<3;round++){
   const step2=span(bounds2)/4,step3=span(bounds3)/4;
   for(let i=0;i<=4;i++)for(let j=0;j<=4;j++)
    trial(Math.min(bounds2[1],bounds2[0]+step2*i),Math.min(bounds3[1],bounds3[0]+step3*j));
   const best=ranked()[0];
   if(!best)return null;
   bounds2=around(box2,best.d2,step2);
   bounds3=around(box3,best.d3,step3);
  }
  const candidates=ranked();
  if(targetIndex!==null)refineJoint(trial,residuals,candidates[0],box2,box3);
  else if(!broadband){
   let a=candidates[0],b=candidates.find(c=>(c.D-targetD)*(a.D-targetD)<0);
   for(let i=0;b&&i<24&&Math.min(a.score,b.score)>1e-7;i++){
    const mid=trial((a.d2+b.d2)/2,(a.d3+b.d3)/2);
    if(!mid)break;
    if((mid.D-targetD)*(a.D-targetD)>0)a=mid;
    else b=mid;
   }
  }

  // Compare the seed, input and leading designs on the same reporting grid.
  let best=seed;
  if(includeInitial){
   const input=evaluate(initial.d2,initial.d3,reportSamples);
   if(input&&(!best||input.loss<best.loss))best=input;
  }
  let checked=0;
  for(const c of ranked()){
   const result=evaluate(c.d2,c.d3,reportSamples);
   if(!result)continue;
   if(!best||result.loss<best.loss)best=result;
   if(++checked===3||!broadband)break;
  }
  return best;
 }

 if(!source){
  // At the cladding light line the upper phase q d2 grows with d2,
  // while the threshold phase decreases with d3. The upper corner thus
  // contains every order that can exist at the centre wavelength.
  return dimerRoots({...p,d2:range2[1],d3:range3[1]},lambda)
   .map(({order})=>search(evaluator('dimer',order))).filter(Boolean).sort((a,b)=>a.loss-b.loss);
 }
 const finite=evaluator('finite'),stages={semi:null,finite:null,reason:null};
 if(o.dimer){
  const {d2,d3,limit}=o.dimer;
  const expected=periodicStack({...p,d2,d3},o.n);
  if(p.nc!==p.nl||p.d2!==d2||p.d3!==d3||!inside(d2,range2)||!inside(d3,range3)||
     source.length!==expected.length||source.some((a,i)=>a.index!==expected[i].index||a.thickness!==expected[i].thickness))
   throw Error('Build the matched periodic waveguide from the selected dimer before testing the finite mode.');
  if(!(p.d1>=10&&p.d1<=800&&p.d1<limit))throw Error('Choose a spacer inside the localization interval of this dimer.');
  stages.semi=o.dimer;
  stages.finite=finite(d2,d3,reportSamples);
  if(!stages.finite)throw Error('The selected finite mode could not be followed in the same gap at every sampled wavelength. Try the other branch, more cells, stronger confinement or a narrower band.');
  const best=o.refineFinite?search(finite,stages.finite):stages.finite;
  return {best,stages};
 }
 if(Math.abs(p.nc-p.nl)>1e-8)stages.reason='The cladding and spacer indices differ.';
 else if(!Number.isInteger(edgeOrder)||edgeOrder<1)stages.reason='The selected mode has no matching semi-infinite edge reference.';
 else {
  stages.semi=search(evaluator('edge'));
  if(!stages.semi)stages.reason='No design retained the decaying edge mode in the requested gap at all sampled wavelengths.';
  else {
   const {d2,d3}=stages.semi;
   stages.finite=finite(d2,d3,reportSamples);
   if(!stages.finite)stages.reason='The selected finite mode could not be tracked at the semi-infinite design.';
  }
 }
 const best=search(finite,stages.finite);
 if(!best)throw Error('No trackable mode found in the chosen design range at all sampled wavelengths.');
 return {best,stages};
}

// Keep the original programmatic entry point for finite-only designs.
export function optimize(p,n,lambda,range2,range3,objective,band,ref,targetD=0,source=periodicStack(p,n)){
 const [d2min,d2max]=range2,[d3min,d3max]=range3;
 return spectralDesign({p,lambda,d2min,d2max,d3min,d3max,objective,band,targetD},ref,source).best;
}
export function runTask(o){
 const {p,n,lambda,task}=o;
 if(task==='inverse'&&o.preliminary){
  const seed=o.preliminary.data.variants[0],all=modes(p,seed.stack,lambda);
  const selected=all.find(m=>m.level===o.selected?.level&&seed.levels.includes(m.level));
  if(!selected)throw Error('Choose a guided branch on the predicted spacer sequence.');
  selected.lambda=lambda;
  return {...seed,selected,modes:all.map(m=>m.neff)};
 }
 let stack=o.stack;
 if(!stack){
  if(task==='apodization')stack=stackFromSpacers(p,apodized(p,n,o.kind,o.min,o.max,o.manual));
  else if(task==='interface')stack=o.interfaceKind==='domain'?interfaceStack(p,n,o.cell):defectStack(p,n,o.cell,o.defect);
  else stack=periodicStack(p,n);
 }
 const staged=task==='optimize'&&o.dimer;
 if(staged&&!(p.d1<o.dimer.limit))throw Error('Choose a spacer inside the localization interval of this dimer.');
 const initial=staged?dimerGapModes(p,stack,lambda,o.dimer):modes(p,stack,lambda);
 if(!initial.length)throw Error('No guided modes found for this structure and wavelength.');
 const selected=staged?initial.find(m=>m.level===o.mode):
  task==='apodization'&&o.preliminary?initial.find(m=>m.level===o.selected?.level):initial[o.mode-1];
 if(!Number.isInteger(o.mode)||!selected)throw Error(staged?'Choose a finite mode in the same gap as the dimer resonance.':'The selected mode is unavailable. Find the modes again for this structure.');
 selected.lambda=lambda;
 if(task==='dispersion')return {data:dispersion(p,stack,o.start,o.end,o.points,selected),selected,stack};
 if(task==='cutoff')return {data:cutoff(p,stack,o.start,o.end,o.points,selected,o.feature),selected,stack};
 if(task==='apodization'||task==='interface')return {modes:initial.map(({neff})=>neff),selected,stack};
 if(task==='inverse'){
  const inv=inverse(p,n,lambda,selected,o.target,o.min,o.max,stack),all=modes(p,inv.stack,lambda);
  const levels=envelopeLevels(p,lambda,inv.stack,inv.edgeIndex);
  const pair=all.filter(m=>levels.includes(m.level));
  if(!pair.length)throw Error('Neither branch near the isolated edge solution could be resolved as a guided mode. Try a different envelope or spacing range.');
  const mode=pair.map(m=>({...m,overlap:overlapFields(selected.field,m.field)})).sort((a,b)=>b.overlap-a.overlap)[0];
  return {...inv,selected:mode,modes:all.map(m=>m.neff)};
 }
 if(task==='optimize'){
  const {best,stages}=spectralDesign(o,selected,stack);
  const q={...p,d2:best.d2,d3:best.d3},designed=withDimer(stack,best.d2,best.d3);
  const mode=designBranch(q,designed,lambda,selected,stackLength(stack));
  return {best,stages,selected:mode,stack:designed};
 }
 if(task==='disorder'){
  // Restarting the generator with consecutive seeds correlates the first layers.
  const data=[],rand=seededRandom(o.seed);
  for(let i=0;i<o.realizations;i++){
   const perturbed=perturbStack(stack,o.amount,rand,o.disorderKind==='index'),m=pick(p,perturbed,lambda,selected);
   data.push({sample:i+1,neff:m?.neff??null});
  }
  return {data,selected,stack};
 }
 throw Error('Unknown design tool.');
}

