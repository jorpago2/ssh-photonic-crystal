import {period,edges,bisect} from './physics.js';
import {periodicStack,stackFromSpacers,solveStack,fieldStack,overlapFields,nodeCount} from './design-physics.js';
const C=299792458;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const stackLength=stack=>stack.reduce((sum,layer)=>sum+layer.thickness,0);
function modeField(p,stack,lambda,m){return {...m,field:fieldStack(p,stack,lambda,m.neff,{samples:4}).points};}
export function modes(p,stack,lambda){return solveStack(p,stack,lambda).map(m=>modeField(p,stack,lambda,m));}
function pick(p,stack,lambda,reference){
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
 if(Math.abs(p.nc-p.nl)>1e-8)throw Error('This analytical construction requires the cladding and spacer indices to match.');
 const A=target.split(/[\s,;]+/).filter(Boolean).map(Number);
 if(A.length!==n||A.some(x=>!Number.isFinite(x)||x<=0))throw Error(`Enter exactly ${n} positive target amplitudes, one per dimer.`);
 if(!(min>0&&max>=min))throw Error('Spacer limits must be positive and ordered.');
 const cell={...p,d2:source[1].thickness,d3:source[2].thickness};
 const f=period(cell)/lambda,solutions=edges(cell,f).sort((a,b)=>Math.abs(a.x/f-ref.neff)-Math.abs(b.x/f-ref.neff));
 if(!solutions.length)throw Error('No semi-infinite edge solution is available for this dimer and wavelength.');
 const edge=solutions[0],edgeIndex=edge.x/f;
 if(Math.abs(edgeIndex-ref.neff)>.03)throw Error('Choose a finite mode close to a semi-infinite edge solution before designing its envelope.');
 const gamma=2*Math.PI/lambda*Math.sqrt(edgeIndex**2-p.nl**2),factor=Math.abs(edge.factor);
 if(!(gamma>0&&factor>0))throw Error('The reference edge solution must decay in the spacer.');
 // The eigenvector of an identical symmetric dimer is unchanged when only d1 varies.
 // Its signed cell multiplier changes by exp(gamma * delta_d1).
 const ratios=A.slice(1).map((a,i)=>a/A[i]);
 const requested=ratios.map(r=>p.d1+Math.log(r/factor)/gamma);
 // Only internal spacers set successive amplitude ratios. The input format
 // uses full widths for the two half-spacers at the boundaries.
 const spacers=[2*source[0].thickness,...requested.map(x=>clamp(x,min,max)),2*source.at(-1).thickness];
 let j=0;
 const stack=source.map((a,i)=>a.kind==='spacer'&&i>0&&i<source.length-1?{...a,thickness:spacers[++j]}:a);
 const outside=requested.filter(x=>x<min||x>max).length, growing=ratios.filter(r=>r>=1).length;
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
function designBranch(p,stack,lambda,ref,referenceLength){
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
function designDispersion(p,stack,lambda,mode){
 const h=.001*lambda;
 const sides=[-2,-1,1,2].map(j=>designBranch(p,stack,lambda+j*h,mode));
 if(sides.some(m=>!m))return null;
 const [a,b,c,d]=sides.map(m=>m.neff-mode.neff);
 return -lambda*1e13/C*(16*(b+c)-a-d)/(12*h*h);
}

function withDimer(stack,d2,d3){
 return stack.map(a=>a.kind==='film'?{...a,thickness:d2}:a.kind==='dimer gap'?{...a,thickness:d3}:a);
}
export function optimize(p,n,lambda,range2,range3,objective,band,ref,targetD=0,source=periodicStack(p,n)){
 const broadband=objective==='band'||objective==='flat';
 if(!broadband&&objective!=='point'&&objective!=='zero')throw Error('Choose a wavelength or a wavelength band.');
 if(!Number.isFinite(targetD))throw Error('Enter a finite dispersion target.');
 if(!(lambda>0)||!Number.isFinite(lambda))throw Error('Enter a positive centre wavelength.');
 if(broadband&&!(band>0&&band<2*lambda))throw Error('The band must have positive width and positive wavelengths.');
 const searchSamples=broadband?5:1;
 const cache=new Map(),length=stackLength(source);
 function evaluate(d2,d3,count=searchSamples){
  const key=[d2,d3,count].join('/');
  if(cache.has(key))return cache.get(key);
  const q={...p,d2,d3},stack=withDimer(source,d2,d3);
  const base=designBranch(q,stack,lambda,ref,length);
  if(!base)return null;
  const samples=[],mid=(count-1)/2;
  for(let i=0;i<count;i++){
   const l=i===mid?lambda:lambda+band*(i-mid)/(count-1);
   const mode=i===mid?base:designBranch(q,stack,l,base);
   if(!mode)return null;
   const D=designDispersion(q,stack,l,mode);
   if(!Number.isFinite(D))return null;
   samples.push({lambda:l,D});
  }
  const score=Math.hypot(...samples.map(s=>s.D-targetD))/Math.sqrt(count);
  const candidate={d2,d3,neff:base.neff,D:samples[mid].D,targetD,score,samples,searchSamples};
  cache.set(key,candidate);
  return candidate;
 }
 const inside=(x,[lo,hi])=>x>=lo&&x<=hi;
 const d2=source[1].thickness,d3=source[2].thickness;
 const initial=inside(d2,range2)&&inside(d3,range3)?evaluate(d2,d3):null;
 const ranked=()=>Array.from(cache.values()).sort((a,b)=>a.score-b.score);
 let bounds2=range2,bounds3=range3;
 for(let round=0;round<3;round++){
  const step2=(bounds2[1]-bounds2[0])/4,step3=(bounds3[1]-bounds3[0])/4;
  for(let i=0;i<=4;i++)for(let j=0;j<=4;j++)
   evaluate(Math.min(bounds2[1],bounds2[0]+step2*i),Math.min(bounds3[1],bounds3[0]+step3*j));
  const best=ranked()[0];
  if(!best)throw Error('No trackable mode found in the chosen design range.');
  bounds2=[Math.max(range2[0],best.d2-step2),Math.min(range2[1],best.d2+step2)];
  bounds3=[Math.max(range3[0],best.d3-step3),Math.min(range3[1],best.d3+step3)];
 }
 const candidates=ranked();
 if(!broadband){
  // Refine a bracket of the signed target without assuming that a crossing
  // exists or that the mode remains guided between the two designs.
  let a=candidates[0],b=candidates.find(c=>(c.D-targetD)*(a.D-targetD)<0);
  for(let i=0;b&&i<24&&Math.min(a.score,b.score)>1e-7;i++){
   const mid=evaluate((a.d2+b.d2)/2,(a.d3+b.d3)/2);
   if(!mid)break;
   if((mid.D-targetD)*(a.D-targetD)>0)a=mid;
   else b=mid;
  }
  return ranked()[0];
 }
 // Re-rank the leading geometries and the original design on a denser
 // grid, so the reported error always describes the plotted wavelengths.
 let best=initial&&evaluate(initial.d2,initial.d3,17);
 let checked=0;
 for(const candidate of candidates){
  const refined=evaluate(candidate.d2,candidate.d3,17);
  if(!refined)continue;
  if(!best||refined.score<best.score)best=refined;
  if(++checked===3)break;
 }
 if(!best)throw Error('The selected mode could not be tracked across the full band.');
 return best;
}
export function runTask(o){
 const {p,n,lambda,task}=o;
 let stack=o.stack;
 if(!stack){
  if(task==='apodization')stack=stackFromSpacers(p,apodized(p,n,o.kind,o.min,o.max,o.manual));
  else if(task==='interface')stack=o.interfaceKind==='domain'?interfaceStack(p,n,o.cell):defectStack(p,n,o.cell,o.defect);
  else stack=periodicStack(p,n);
 }
 const initial=modes(p,stack,lambda);if(!initial.length)throw Error('No guided modes found for this structure and wavelength.');
 if(!Number.isInteger(o.mode)||o.mode<1||o.mode>initial.length)throw Error('The selected mode is unavailable. Find the modes again for this structure.');
 const selected=initial[o.mode-1];selected.lambda=lambda;
 if(task==='dispersion')return {data:dispersion(p,stack,o.start,o.end,o.points,selected),selected,stack};
 if(task==='cutoff')return {data:cutoff(p,stack,o.start,o.end,o.points,selected,o.feature),selected,stack};
 if(task==='apodization'||task==='interface')return {modes:initial.map(({neff})=>neff),selected,stack};
 if(task==='inverse'){const inv=inverse(p,n,lambda,selected,o.target,o.min,o.max,stack),all=modes(p,inv.stack,lambda);if(!all.length)throw Error('The designed structure has no guided mode at this wavelength.');let mode=all.map(m=>({...m,overlap:overlapFields(selected.field,m.field)})).sort((a,b)=>b.overlap-a.overlap)[0];return {...inv,selected:mode,modes:all.map(m=>m.neff)};}
 if(task==='optimize'){
  const best=optimize(p,n,lambda,[o.d2min,o.d2max],[o.d3min,o.d3max],o.objective,o.band,selected,o.targetD,stack);
  const q={...p,d2:best.d2,d3:best.d3},designed=withDimer(stack,best.d2,best.d3);
  const mode=designBranch(q,designed,lambda,selected,stackLength(stack));
  return {best,selected:mode,stack:designed};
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

