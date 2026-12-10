import {input,value,visible,$,fmt,table} from './design-toolkit.js?v=34';
import {edgePair,pairedDesign,edgeAt,edgeStencil,curvature,grid,clamp} from './design-pair.js?v=34';
import {period} from './physics.js?v=9';
import {measuredEnvelope} from './design-envelope.js?v=37';

const blue='#0072b2',orange='#b95200';
const mode='Choose either member of the edge pair. We use its reference gap and retain its field symmetry for the next tool.';
const common={scope:'uniform',mode};
const counts=input('minCells','Minimum N',1,40,2,1)+input('maxCells','Maximum N',1,40,12,1);
const widths=input('minSpace','Minimum spacer (nm)',10,800,40)+input('maxSpace','Maximum spacer (nm)',10,800,185);
const range=(min,max)=>{if(min>max)throw Error('Each minimum must be at most its maximum.');return [min,max];};
const N=()=>range(value('minCells'),value('maxCells'));
const spacers=()=>range(value('minSpace'),value('maxSpace'));
const limits=({p})=>({minSpace:Math.max(10,p.d1*.4),maxSpace:Math.min(800,Math.max(p.d1*1.6,p.d3*.94))});
const requireEdge=o=>{
 if(!o.estimate)throw Error('Select a gap with an isolated edge mode. Check the spacer and cladding indices if none is available.');
 return o.estimate.order;
};
const useEvenMode=o=>o.even??(o.selected.level%2===1);
const carry=(o,p,n,pair)=>pairedDesign(p,o.lambda,n,pair,useEvenMode(o))??{noDesign:true};
const pairTable=r=>table(['Mode','Effective index','Shift from one edge'],[
 ['Isolated edge',fmt(r.isolated),'—'],['Symmetric',fmt(r.S),fmt(r.S-r.isolated)],['Antisymmetric',fmt(r.A),fmt(r.A-r.isolated)]]);
const absent='<section><h2>No resolved edge pair</h2><p>Both guided branches must remain in the reference gap. Try a different cell count, spacing range or wavelength. Splittings at or below 10⁻¹² cannot be used to calculate a coupling length here.</p></section>';
const parityNote='<p class="hint">S and A refer to even and odd symmetry of the plotted field about the centre. Either branch can have the higher index.</p>';
const shortest={
 ...common,title:'Minimum number of cells',step:'Allowed deviation',next:'coupling',
 description:'Find the shortest stack that approximates an isolated edge in index and, optionally, dispersion.',
 hint:'Both edge modes must meet the specified limits at the operating wavelength.',
 method:['We solve the isolated edge at the chosen wavelength. Its cell factor indicates how quickly the two ends decouple.',
 'For every integer N we match the symmetric and antisymmetric fields to the two claddings. Both branches must lie in the same gap.',
 'We compare both indices with the isolated value. Optionally we also compare dispersion using the same five wavelengths in both models.'],
 fields:counts+input('tolN','Maximum |Δn<sub>eff</sub>|',1e-11,1,.0001)+
 '<label class="wide design-check"><input type="checkbox" id="checkD">Also constrain dispersion</label>'+input('tolD','Maximum |ΔD| [fs/(nm cm)]',1e-6,null,.1),
 defaults:({n})=>({minCells:1,maxCells:Math.min(40,Math.max(n,16))}),
 refresh(){visible('tolD',$('checkD').checked);},
 read:(_,isolated=false)=>({counts:isolated?undefined:N(),tolN:value('tolN'),tolD:$('checkD').checked?value('tolD'):null}),
 run(o){
  const order=requireEdge(o),{p,lambda,tolN,tolD}=o;
  const stencil=tolD?edgeStencil(p,lambda,order):[{lambda,e:o.estimate}];
  const D=tolD?curvature(lambda,stencil.map(x=>x.e?.neff)):null;
  const rows=[];
  for(let n=o.counts[0];n<=o.counts[1];n++){
   const pairs=stencil.map(x=>edgePair(p,x.lambda,n,x.e)),pair=pairs[tolD?2:0];
   const error=key=>pair?Math.abs(pair[key]-pair.isolated):null;
   const ds=key=>tolD?curvature(lambda,pairs.map(x=>x?.[key])):null;
   const S=error('S'),A=error('A'),Ds=ds('S'),Da=ds('A');
   const dError=[D,Ds,Da].every(Number.isFinite)?Math.max(Math.abs(Ds-D),Math.abs(Da-D)):null;
   const pass=!!pair&&Math.max(S,A)<=tolN&&(!tolD||(dError!=null&&dError<=tolD));
   rows.push({n,pair,S,A,Ds,Da,dError,pass});
  }
  const first=rows.find(x=>x.pass);
  return {...(first?carry(o,p,first.n,first.pair):{noDesign:true}),first,rows,D};
 },
 report(r,o,plot){
  const a=r.first;
  const points=k=>r.rows.map(x=>[x.n,x[k]>0?Math.log10(x[k]):null]);
  return `<section><h2>${a?'Minimum N = '+a.n:'No cell count met all limits'}</h2>
   <p>We tested every integer from ${o.counts.join(' to ')}. Both branches must stay within ${fmt(o.tolN)} of the isolated index${o.tolD?' and within '+fmt(o.tolD)+' fs/(nm cm) of its dispersion':''}.</p>
   ${a?pairTable(a.pair):''}${a&&o.tolD?'<p>Isolated, symmetric and antisymmetric dispersion values are '+[r.D,a.Ds,a.Da].map(fmt).join(', ')+' fs/(nm cm), respectively.</p>':''}
   ${plot('Index error versus cell count','Number of cells N','log₁₀ |Δn_eff|',[
    {data:points('S'),color:blue,dots:true},{data:points('A'),color:orange,dash:true},
    {data:r.rows.map(x=>[x.n,Math.log10(o.tolN)]),color:'#566674',dash:true}])}
   <p>Blue points show S, the orange dashed line shows A and the grey line marks the tolerance. Coincident curves can overlap. Exact numerical zeros are omitted on the logarithmic axis.</p>
   ${parityNote}<details class="mode-criteria"><summary>Errors for every cell count</summary>${table(['N','|Δn| S','|Δn| A',...(o.tolD?['Max |ΔD|']:[]),'Within limits'],r.rows.map(x=>[x.n,fmt(x.S),fmt(x.A),...(o.tolD?[fmt(x.dError)]:[]),x.pass?'Yes':'No']))}</details>
   <p class="hint">A dash means a required branch was unavailable. Below the numerical resolution the two indices can coincide.${a&&r.noDesign?' We cannot export a distinct mode for this pair.':''}</p></section>`;
 }
};

// Search the same gap for all integer counts. Each trial is an exact
// two-boundary solution. Re-evaluate the best broadband candidates more densely.
function coupling(o){
 const order=requireEdge(o),band=o.task==='couplingBand',cache=new Map();
 const waves=count=>band?grid(o.lambda-o.width/2,o.lambda+o.width/2,count):[o.lambda];
 function evaluate(d,n,count){
  const key=d+'/'+count;
  const p={...o.p,d1:d};
  if(!cache.has(key))cache.set(key,waves(count).map(l=>({l,e:edgeAt(p,l,order)})));
  const samples=[];
  for(const {l,e} of cache.get(key)){
   const pair=edgePair(p,l,n,e);
   if(!pair?.L)return null;
   samples.push({l,...pair});
  }
  const pair=samples[(samples.length-1)/2];
  const target=o.metric==='split'?o.aim:o.aim||pair.L;
  const loss=Math.max(...samples.map(x=>Math.abs(x[o.metric]/target-1)));
  return {d,n,pair,target,samples,loss};
 }
 const [a,b]=o.widths,results=[];
 for(let n=o.counts[0];n<=o.counts[1];n++){
  let best=null,step=(b-a)/14;
  function tryAt(d){
   const t=evaluate(d,n,5);
   if(t&&(!best||t.loss<best.loss))best=t;
  }
  for(const d of new Set([...grid(a,b,15),clamp(o.p.d1,a,b)]))tryAt(d);
  for(let j=0;best&&j<(band?9:19)&&step>0;j++){
   const d=best.d;step/=2;
   tryAt(Math.max(a,d-step));tryAt(Math.min(b,d+step));
  }
  if(best)results.push(best);
 }
 const ranked=results.sort((a,b)=>a.loss-b.loss);
 const checked=band?ranked.map(t=>evaluate(t.d,t.n,17)).filter(Boolean).sort((a,b)=>a.loss-b.loss):ranked;
 const best=checked[0];
 if(!best)return {noDesign:true};
 const p={...o.p,d1:best.d};
 return {...carry(o,p,best.n,best.pair),best,options:checked.map(t=>[t.n,t.d,t.pair.L,t.pair.split,t.loss])};
}
function couplingReport(r,o,plot){
 if(!r.best)return absent;
 const {n,d,pair,target,samples,loss}=r.best,band=samples.length>1;
 const curve=band?plot('Coupling length over the band','Wavelength (nm)','Coupling length (µm)',[
  {data:samples.map(x=>[x.l,target]),color:orange,dash:true},
  {data:samples.map(x=>[x.l,x.L]),color:blue,dots:true,continuous:true}]):'';
 return `<section><h2>${n} cells with ${fmt(d)} nm spacers</h2>
 <p class="result-line">The index splitting is <strong>${fmt(pair.split)}</strong>, giving a coupling length of <strong>${fmt(pair.L)} µm</strong> at ${fmt(o.lambda)} nm.</p>
 <p>${band?'The largest relative deviation at 17 wavelengths':'The relative error'} from ${o.metric==='L'?'a coupling length of '+fmt(target)+' µm':'a splitting of '+fmt(target)} is ${fmt(100*loss)}%.</p>
 ${pairTable(pair)}${curve}${band?'<p>Blue points show the finite pair. The dashed line marks the reference length. We used five wavelengths during the search and checked the best spacing for each N at 17 wavelengths.</p>':''}
 <p>For equal excitation of the two supermodes, a relative phase of π transfers the field to its mirror image. The corresponding distance is L<sub>c</sub> = λ/(2|n<sub>S</sub> − n<sub>A</sub>|). Complete transfer between distinct edges also requires a localized input superposition.</p>
 ${parityNote}<details class="mode-criteria"><summary>Best resolved pair for each tested N</summary>${table(['N','Spacer (nm)','Length (µm)','Splitting','Error (%)'],r.options.map(([n,d,l,s,e])=>[n,fmt(d),fmt(l),fmt(s),fmt(100*e)]))}</details>
 <p class="hint">We keep the dimer fixed and search the specified spacing range. Both modes must remain in the gap. A splitting below numerical resolution is excluded.</p></section>`;
}
const pairSettings={...common,defaults:limits,run:coupling,report:couplingReport,step:'Coupling target',
 method:['We keep the dimer fixed. The isolated edge gives the bandgap and the decay per cell. Stronger decay usually reduces the splitting between the two edge modes.',
 'For each spacing and integer cell count we match the even and odd fields to both claddings. Their index difference gives the coupling length.',
 'We refine the spacing near the best result for each cell count and retain the pair with the smallest relative error.']};
const single={...pairSettings,title:'Design edge coupling',next:'couplingBand',
 description:'Set the coupling length or index splitting by adjusting the spacers and the number of cells.',
 hint:'Use equal bounds to keep the cell count or spacer thickness fixed.',
 fields:'<label>Target quantity<select id="pairMetric"><option value="L">Coupling length</option><option value="split">Index splitting</option></select></label>'+
 input('lengthAim','Coupling length (µm)',1e-9,null,100)+input('splitAim','|n<sub>S</sub> − n<sub>A</sub>|',1e-12,null,.001)+counts+widths,
 refresh(){const length=$('pairMetric').value==='L';visible('lengthAim',length);visible('splitAim',!length);},
 read(_,isolated=false){const metric=$('pairMetric').value;return {metric,aim:value(metric==='L'?'lengthAim':'splitAim'),counts:isolated?undefined:N(),widths:spacers()};}
};
const broadband={...pairSettings,title:'Flatten the coupling length',next:'dispersion',
 description:'Minimize the largest variation of the coupling length over a wavelength band.',
 hint:'We centre the band on the wavelength from step 1. You can set a length or minimize variation relative to the centre value of each candidate.',
 fields:input('couplingWidth','Full bandwidth (nm)',.001,null,50)+'<label>Reference length<select id="pairRef"><option value="target">Specified length</option><option value="centre">Value at band centre</option></select></label>'+input('lengthAim','Target length (µm)',1e-9,null,100)+counts+widths,
 refresh(){visible('lengthAim',$('pairRef').value==='target');},
 read({lambda},isolated=false){const width=value('couplingWidth');if(width>=2*lambda)throw Error('The band must contain only positive wavelengths.');
  return {width,metric:'L',aim:$('pairRef').value==='target'?value('lengthAim'):null,counts:isolated?undefined:N(),widths:spacers()};}
};

function depth(p,ratio,units){
 const cells=-1/Math.log(ratio);
 return units==='cells'?cells:cells*period(p)/1000;
}
export function penetration(o,isolatedOnly=false){
 const order=requireEdge(o),[a,b]=o.widths,even=useEvenMode(o);
 if(!isolatedOnly&&o.n<4)throw Error('Use at least four cells to measure decay from the first two dimers before the centre.');
 function trial(d,finite){
  const p={...o.p,d1:d},e=edgeAt(p,o.lambda,order);
  if(!e)return null;
  const ideal=depth(p,Math.abs(e.factor),o.units);
  let length=ideal,pair,design,ratio;
  if(finite){
   pair=edgePair(p,o.lambda,o.n,e);
   if(!pair)return null;
   design=pairedDesign(p,o.lambda,o.n,pair,even);
   if(!design)return null;
   const A=measuredEnvelope(design.selected.field,design.stack);
   ratio=A[1]/A[0];
   if(!(ratio>0&&ratio<1))return null;
   length=depth(p,ratio,o.units);
  }
  return {d,ideal,length,index:e.neff,factor:Math.abs(e.factor),ratio,design,error:Math.abs(length-o.depth)};
 }
 function search(finite,seed){
  let best=null,step=(b-a)/32;
  const check=d=>{const t=trial(d,finite);if(t&&(!best||t.error<best.error))best=t;};
  for(const d of new Set([...grid(a,b,33),seed]))check(d);
  for(let i=0;best&&i<17&&step>0;i++){const d=best.d;step/=2;check(Math.max(a,d-step));check(Math.min(b,d+step));}
  return best;
 }
 const ideal=o.preliminary?.data?.ideal??search(false,clamp(o.p.d1,a,b));
 if(isolatedOnly)return ideal;
 if(!ideal)return {noDesign:true};
 const initial=trial(ideal.d,true),final=o.refine?search(true,ideal.d):initial;
 if(!final)return {noDesign:true,ideal};
 const {design,...last}=final;
 return {...design,ideal,initial:initial&&{...initial,neff:initial.design.selected.neff,design:undefined},last};
}
const penetrationTool={...common,title:'Set the penetration depth',step:'Field decay',next:'minimum',
 description:'Choose the 1/e amplitude decay length in micrometres or periods. Keep the dimer fixed.',
 hint:'Use at least four cells. The finite estimate uses the first two dimer peaks on the selected branch.',
 method:['A single edge changes the field amplitude by |ζ| per period. Its 1/e length in periods is −1/ln|ζ|. Multiplying by the period gives a physical distance.',
 'We vary the spacer until the isolated length approaches your target. With matched cladding the isolated index stays fixed while this edge mode exists.',
 'We solve the finite pair and measure the first amplitude ratio. Optionally we readjust the spacer for that ratio, since the far edge can affect it.'],
 fields:'<label>Length unit<select id="depthUnit"><option value="cells">Periods</option><option value="um">µm</option></select></label>'+input('depthAim','Target 1/e length',1e-6,null,1)+widths+'<label class="wide design-check"><input type="checkbox" checked id="depthFit">Refine the spacer for the finite mode</label>',
 defaults:limits,read:()=>({units:$('depthUnit').value,depth:value('depthAim'),widths:spacers(),refine:$('depthFit').checked}),
 run:penetration,report(r,o){
  const u=o.units==='cells'?(o.depth===1?'period':'periods'):'µm';
  if(!r.ideal)return absent;
  const rows=[['Isolated edge',fmt(r.ideal.d),fmt(r.ideal.index),fmt(r.ideal.factor),fmt(r.ideal.ideal)]];
  if(r.initial)rows.push(['Finite, same spacing',fmt(r.initial.d),fmt(r.initial.neff),fmt(r.initial.ratio),fmt(r.initial.length)]);
  if(r.last)rows.push(['Final finite mode',fmt(r.last.d),fmt(r.selected.neff),fmt(r.last.ratio),fmt(r.last.length)]);
  return `<section><h2>Target decay length of ${fmt(o.depth)} ${u}</h2>${table(['Design','Spacer (nm)','Effective index','Amplitude ratio','Length ('+u+')'],rows)}
   <p>${r.last?'The final length differs from the target by '+fmt(r.last.error)+' '+u+'.':'No resolved pair with a decreasing first amplitude ratio was available for the requested finite calculation.'} In the finite stack we infer a local length from the first two peaks. The full profile need not follow one exponential.</p></section>`;
 }
};
export const tools={penetration:penetrationTool,minimum:shortest,coupling:single,couplingBand:broadband};
