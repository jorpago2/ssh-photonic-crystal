import {input,value,visible,$,fmt,table} from './design-toolkit.js?v=34';
import {designBranch,designDispersion,withDimer} from './design-engine.js?v=34';
import {fieldStack,overlapFields,nodeCount} from './design-physics.js?v=2';
import {guidedLevel,resolvedMode} from './design-boundary-field.js?v=34';
import {edgeAt,grid} from './design-pair.js?v=34';

const length=s=>s.reduce((sum,a)=>sum+a.thickness,0);
const normalized=(field,L)=>field.map(([z,y])=>[z/L,y]);
const overlap=(o,stack,m)=>overlapFields(normalized(o.selected.field,length(o.stack)),normalized(m.field,length(stack)));
const scaleStack=(stack,k)=>stack.map(a=>a.kind==='spacer'?{...a,thickness:k*a.thickness}:a);
const overlapField=input('shapeFloor','Minimum field overlap',.5,1,.6);
const branchHint='We follow the selected finite mode by its order and signed field profile. The overlap is the absolute normalized field integral after rescaling the two stack widths.';
function reliable(p,stack,lambda,m){
 if(!m||m.neff-p.nc<=1e-12)return null;
 // A merged doublet can pass an overlap test even though its eigenfield
 // is indeterminate. Require exactly one Sturm level in this interval.
 const count=n=>nodeCount(p,stack,lambda,n);
 if(count(m.neff-1e-12)!==m.level||count(m.neff+1e-12)!==m.level-1)return null;
 const field=fieldStack(p,stack,lambda,m.neff,{samples:12});
 return field.quality>.99999?{...m,field:field.points}:resolvedMode(p,stack,lambda,m);
}
function neighbor(p,stack,lambda,m){
 const adjacent=[m.level-1,m.level+1].filter(k=>k>=1).map(k=>guidedLevel(p,stack,lambda,k)).filter(Boolean);
 const near=adjacent.sort((a,b)=>Math.abs(a.neff-m.neff)-Math.abs(b.neff-m.neff))[0];
 if(!near)return null;
 const separation=Math.abs(near.neff-m.neff);
 return separation>1e-12?{near:near.neff,level:near.level,separation}:null;
}
function isolate(o){
 const L=length(o.stack),tested=new Map();
 function test(factor){
  if(tested.has(factor))return tested.get(factor);
  const p={...o.p,d1:o.p.d1*factor},stack=scaleStack(o.stack,factor);
  if(p.d1<10||p.d1>800)return null;
  const mode=designBranch(p,stack,o.lambda,o.selected,L);
  if(!mode||mode.overlap<o.floor)return null;
  const n=neighbor(p,stack,o.lambda,mode);
  if(!n)return null;
  if(o.keepGap){
   const e=edgeAt(p,o.lambda,o.estimate.order);
   if(!e||mode.neff<=e.low||mode.neff>=e.high)return null;
  }
  const v={...n,factor,index:mode.neff,overlap:mode.overlap};
  tested.set(factor,v);
  return v;
 }
 if(o.keepGap&&!o.estimate)throw Error('Choose a mode with a single-edge reference or clear the gap constraint.');
 const best=()=>Array.from(tested.values()).sort((a,b)=>b.separation-a.separation)[0];
 const [a,b]=o.range;
 if(a<=1&&b>=1)test(1);
 for(const x of grid(a,b,33))test(x);
 for(let j=0;j<10&&best();j++){
  const x=best().factor,h=(b-a)/64/2**j;
  test(Math.max(a,x-h));test(Math.min(b,x+h));
 }
 const final=best();
 if(!final)return {noDesign:true};
 const p={...o.p,d1:o.p.d1*final.factor},stack=scaleStack(o.stack,final.factor);
 return {p,n:o.n,stack,selected:designBranch(p,stack,o.lambda,o.selected,L),final,
   initial:neighbor(o.p,o.stack,o.lambda,o.selected),rows:[...tested.values()].sort((a,b)=>a.factor-b.factor)};
}
const isolation={
 scope:'identical',title:'Maximize modal isolation',step:'Mode separation',next:'disorder',
 description:'Increase the index separation from the nearest guided mode while retaining the selected field profile.',
 hint:'The scale factor multiplies all spacers, including the two half-spacers. The dimer dimensions stay fixed.',
 mode:branchHint,
 method:['In the reference gap the opposite edge often supplies the nearest mode. The isolated edge alone cannot predict its splitting.',
 'We scale the spacers and calculate the adjacent guided modes above and below the selected branch. The smaller index difference limits isolation.',
 'We refine the scale factor while enforcing your overlap limit. Optionally we also require the mode to stay in the corresponding gap of the periodic reference.'],
 fields:input('isoMin','Minimum spacer scale',.01,10,.65)+input('isoMax','Maximum spacer scale',.01,10,1.9)+overlapField+
 '<label class="wide design-check"><input id="isoGap" type="checkbox" checked>Keep the mode in its reference gap</label>',
 read(){const range=[value('isoMin'),value('isoMax')];if(range[0]>range[1])throw Error('The minimum scale must not exceed the maximum.');return {range,floor:value('shapeFloor'),keepGap:$('isoGap').checked};},
 run:isolate,
 report(r,o,plot){
  if(r.noDesign)return '<section><h2>No resolved neighbour met the constraints</h2><p>Try a wider scale range or a lower overlap limit. An unresolved pair or a single guided mode cannot provide a finite separation here.</p></section>';
  const v=r.final;
  return `<section><h2>Nearest mode separated by ${fmt(v.separation)}</h2>
   <p>The best tested spacer scale is <strong>${fmt(v.factor)}</strong>. The field overlap is ${fmt(v.overlap)}. The nearest guided neighbour is mode ${v.level}, with effective index ${fmt(v.near)}.</p>
   ${table(['Stack','Selected index','Nearest index','Separation'],[['Original',fmt(o.selected.neff),fmt(r.initial?.near),fmt(r.initial?.separation)],['Adjusted',fmt(v.index),fmt(v.near),fmt(v.separation)]])}
   ${plot('Separation from nearest guided mode','Spacer scale','Index separation',[{data:r.rows.map(x=>[x.factor,x.separation]),color:'#0072b2',dots:true,continuous:true,pointsOnly:true}])}
   <p>Only admissible samples with a resolved neighbour are shown. The cladding radiation continuum is excluded.</p></section>`;
 }
};

// Each candidate sees the same layer errors. Independent draws are reserved
// for the final comparison to reduce selection bias.
function errors(count,layers,seed){
 let state=seed>>>0;
 const draw=()=>{state=(1664525*state+1013904223)>>>0;return state/2147483648-1;};
 return Array.from({length:count},()=>Array.from({length:layers},()=>[draw(),draw()]));
}
function robust(o){
 const {lambda,stack}=o,L=length(stack),selected=reliable(o.p,stack,lambda,o.selected);
 if(!selected)return {noDesign:true,reason:'The starting mode is unresolved or its boundary fields do not agree. Use fewer cells or select a different branch.'};
 const initialD=o.fitD?designDispersion(o.p,stack,lambda,selected):null;
 const targetN=o.goalN??selected.neff,targetD=o.goalD??initialD;
 if(o.fitD&&!Number.isFinite(targetD))throw Error('The starting dispersion is unavailable. Enter a target or remove the dispersion constraint.');
 const train=errors(o.draws,stack.length,o.seed),check=errors(o.draws*2,stack.length,o.seed^0x9e3779b9);
 function metrics(p,s,m){
  m=reliable(p,s,lambda,m);
  if(!m||overlap({...o,selected},s,m)+1e-12<o.floor)return null;
  const D=o.fitD?designDispersion(p,s,lambda,m):null;
  if(o.fitD&&!Number.isFinite(D))return null;
  const loss=Math.max(Math.abs(m.neff-targetN)/o.tolN,o.fitD?Math.abs(D-targetD)/o.tolD:0);
  return {neff:m.neff,D,loss};
 }
 function assess(p,s,ref,draws){
  const nominal=metrics(p,s,ref);
  if(!nominal)return null;
  const rows=draws.map(sample=>{
   const layers=s.map((a,i)=>({...a,thickness:a.thickness*(1+sample[i][0]*o.dt/100),index:a.index*(1+sample[i][1]*o.di/100)}));
   // Index disorder can raise the maximum film index above the nominal one.
   const q={...p,nh:Math.max(...layers.map(a=>a.index))};
   const m=designBranch(q,layers,lambda,ref,length(s));
   return metrics(q,layers,m);
  });
  const pass=rows.filter(x=>x&&x.loss<=1).length;
  const lost=rows.filter(x=>!x).length;
  const avg=rows.reduce((s,x)=>s+(x?Math.min(x.loss,100):100),0)/rows.length;
  return {nominal,rows,pass,lost,avg};
 }
 const before=assess(o.p,stack,selected,check);
 const tried=new Set();
 let best=null,closest=null;
 function trial(x){
  const key=x.join('/');
  if(tried.has(key))return;
  tried.add(key);
  const [a,b,c]=x.map(t=>1+t*o.radius/100);
  const p={...o.p,d1:o.p.d1*a,d2:o.p.d2*b,d3:o.p.d3*c};
  if(p.d1<10||p.d1>800||p.d2<10||p.d2>600||p.d3<10||p.d3>800)return;
  const s=scaleStack(withDimer(stack,p.d2,p.d3),a);
  const m=designBranch(p,s,lambda,selected,L),nominal=metrics(p,s,m);
  if(!nominal)return;
  if(!closest||nominal.loss<closest.loss)closest={x,loss:nominal.loss};
  if(nominal.loss>1)return;
  const score=assess(p,s,m,train);
  if(!best||score.pass>best.score.pass||(score.pass===best.score.pass&&score.avg<best.score.avg))
   best={p,stack:s,selected:reliable(p,s,lambda,m),x,score};
 }
 trial([0,0,0]);
 for(const a of [-1,0,1])for(const b of [-1,0,1])for(const c of [-1,0,1])trial([a,b,c]);
 for(const step of [.5,.25,.125,.0625]){
  const centre=(best||closest)?.x;
  if(!centre)break;
  for(let i=0;i<3;i++)for(const sign of [-1,1]){
   const x=centre.slice();x[i]+=step*sign;if(Math.abs(x[i])<=1)trial(x);
  }
 }
 if(!best)return {noDesign:true,closest,targetN,targetD};
 return {...best,n:o.n,before,after:assess(best.p,best.stack,best.selected,check),targetN,targetD,tested:tried.size};
}
const robustTool={
 scope:'identical',title:'Design for fabrication tolerances',step:'Fabrication limits',next:'disorder',
 description:'Search for dimensions that keep more perturbed devices within the optical tolerances.',
 hint:'Set the acceptable index error and optionally the dispersion error at the operating wavelength. We keep the cladding fixed.',
 mode:branchHint,
 method:['We start from the current design. The target can be its finite response or a value you specify. We vary the film thickness, dimer gap and a common spacer scale.',
 'Only nominal designs meeting the optical limits enter the fabrication test. We apply the same independent, uniform layer errors to each candidate and count how often all limits hold.',
 'We refine the best candidates and compare the starting and chosen designs with a second set of random errors. A lost branch or insufficient field overlap counts as a failure.'],
 fields:'<label class="wide">Index target<select id="robN"><option value="keep">Keep the starting index</option><option value="set">Specify an index</option></select></label>'+
 input('robIndex','Target index',1,5,2.62)+input('robTol','Maximum |Δn<sub>eff</sub>|',1e-9,1,.003)+
 '<label class="wide">Dispersion target<select id="robD"><option value="none">No dispersion constraint</option><option value="keep">Keep the starting dispersion</option><option value="set">Specify dispersion</option></select></label>'+
 input('robValue','Target D [fs/(nm cm)]',null,null,0)+input('robDTol','Maximum |ΔD| [fs/(nm cm)]',1e-6,null,1)+
 overlapField+input('robRadius','Design search range (±%)',.01,40,5)+
 input('robThick','Layer thickness error (±%)',0,20,.25)+input('robMaterial','Layer index error (±%)',0,10,0)+
 input('robCount','Trials per candidate',4,100,12,1)+input('robSeed','Random seed',0,4294967295,23,1),
 defaults:({spectral})=>spectral?{robValue:spectral.targetD,robIndex:spectral.targetIndex??2.62}:{},
 refresh(){visible('robIndex',$('robN').value==='set');visible('robValue',$('robD').value==='set');visible('robDTol',$('robD').value!=='none');},
 read(){const dt=value('robThick'),di=value('robMaterial');if(!dt&&!di)throw Error('Specify at least one source of fabrication error.');
  return {dt,di,seed:value('robSeed'),draws:value('robCount'),radius:value('robRadius'),floor:value('shapeFloor'),tolN:value('robTol'),tolD:value('robDTol'),goalN:$('robN').value==='set'?value('robIndex'):null,fitD:$('robD').value!=='none',goalD:$('robD').value==='set'?value('robValue'):null};
 },
 run:robust,
 report(r,o,plot){
  if(r.noDesign&&r.reason)return '<section><h2>Unresolved starting mode</h2><p>'+r.reason+'</p></section>';
  if(r.noDesign)return '<section><h2>No nominal design met the limits</h2><p>Try a larger design range or relax a tolerance. We do not rank fabrication sensitivity for a design that already misses a nominal target.</p></section>';
  const row=(name,p,m)=>[name,fmt(p.d2),fmt(p.d3),fmt(m?.nominal.neff),...(o.fitD?[fmt(m?.nominal.D)]:[]),m?m.pass+'/'+m.rows.length:'—',m?.lost??'—'];
  const series=[r.before,r.after].map((m,i)=>({data:m?.rows.map((x,j)=>[j+1,x?x.neff-r.targetN:null])||[],pointsOnly:true,color:i?'#0072b2':'#b95200'}));

  return `<section><h2>${r.after.pass} of ${r.after.rows.length} independent trials meet the limits</h2>
   <p>Target index ${fmt(r.targetN)} ± ${fmt(o.tolN)}${o.fitD?', with D = '+fmt(r.targetD)+' ± '+fmt(o.tolD)+' fs/(nm cm)':''}. We tested ${r.tested} nominal candidates. The chosen design scales the spacers by ${fmt(r.p.d1/o.p.d1)}.</p>
   ${table(['Design','Film (nm)','Gap (nm)','Index',...(o.fitD?['D']:[]),'Pass','Untracked'],[row('Original',o.p,r.before),row('Chosen',r.p,r.after)])}
   ${plot('Independent fabrication trials','Trial','Δn_eff',[...series,...[-1,1].map(s=>({color:'#657580',dash:true,data:[[1,s*o.tolN],[r.after.rows.length,s*o.tolN]]}))])}
   <p>Orange points show the original design and blue points the chosen design. The dashed lines mark the index limits. Overlapping points can coincide. Untracked trials count as failures.</p>
   <p class="hint">The search used ${o.draws} samples per candidate. For equal pass counts we preferred smaller mean errors relative to tolerance, capped at 100 with that penalty for missing modes. The independent counts above estimate performance under the stated error model. They can favour the original device and are not a manufacturing guarantee.</p></section>`;
 }
};
export const tools={isolation,robust:robustTool};
