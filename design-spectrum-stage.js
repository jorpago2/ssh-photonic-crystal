import {sampleIndices,dispersionNote,plotWavelengths} from './design-materials.js?v=54';
import {dimerRoot,dimerRoots} from './design-dimer.js?v=54';
import {period,spectrum} from './physics.js?v=9';
import {fieldStack,periodicStack} from './design-physics.js?v=2';
import {guidedRange} from './design-boundary-field.js?v=34';
import {evaluate,finiteModel,searchDimer,spectralPoint,verifyZeros} from './design-spectrum-core.js?v=54';
import {dimerSketch} from './design-dimer-report.js?v=54';
import {fmt,table} from './design-toolkit.js?v=34';

const isIndex=o=>o.task==='indexDesign'||o.task==='groupIndex';
const indexKey=o=>o.task==='indexDesign'?'neff':'ng';

function commonGap(p,lambda,a,b){
  p=sampleIndices(p,lambda);
  const f=period(p)/lambda,x=a*f,y=b*f;
  return spectrum(p,f).gaps.find(g=>g.l.parity&&g.h.parity&&g.l.x<Math.min(x,y)&&g.h.x>Math.max(x,y));
}

function validate(o){
  const {p,lambda,d2min,d2max,d3min,d3max}=o;
  if(!(p.nh>p.nl&&p.nl>0&&p.nc===p.nl&&lambda>0))throw Error('Use matched cladding, a higher film index and a positive wavelength.');
  if(!(10<=d2min&&d2min<=d2max&&d2max<=600&&10<=d3min&&d3min<=d3max&&d3max<=800))
    throw Error('Order the film and gap thickness limits. Equal limits fix a dimension.');
  if(isIndex(o)){
    if(!(Number.isFinite(o.target)&&o.target>0))throw Error('Choose a positive index target.');
    if(o.task==='indexDesign'&&!(p.nc<o.target&&o.target<p.nh))throw Error('The effective index must lie between the cladding and film indices.');
  }else if(o.task==='bandwidth'){
    if(!(Number.isFinite(o.targetD)&&o.tolerance>0&&o.window>0&&o.window<2*lambda))
      throw Error('Choose a dispersion target, a positive tolerance and a window with positive wavelengths.');
  }else if(o.task==='zeros'){
    if(!(o.targets?.length>=1&&o.targets.length<=3&&o.window>0&&
      o.targets.every((l,i)=>Number.isFinite(l)&&l>(i?o.targets[i-1]:o.window))))
      throw Error('Use increasing target wavelengths and a positive radius smaller than the first wavelength.');
  }else throw Error('Unknown spectral design objective.');
}

// Keep the resonance order throughout each wavelength stencil. In the
// finite guide, finiteModel also checks the level and the signed field
// overlap. Both indices must remain in the same internal gap.
function branch(o,p,order,finite){
  if(!(p.d3>10)||finite&&!(p.d1<p.d3))return null;
  const model=finite&&finiteModel(o,p);
  if(finite&&!model)return null;
  const cache=new Map();
  function at(lambda){
    if(cache.has(lambda))return cache.get(lambda);
    cache.set(lambda,null);
    const root=dimerRoot(p,lambda,order);
    if(!root)return null;
    let neff=root.neff;
    if(finite){
      const m=model.at(lambda);
      if(!m)return null;
      neff=m.neff;
      if(!commonGap(p,lambda,neff,root.neff))return null;
    }
    const point={neff,root};
    cache.set(lambda,point);
    return point;
  }
  return at(o.lambda)?at:null;
}

// A point index target does not require curvature at every wavelength in
// the illustrative sweep. Only export samples with a resolved stencil.
function measure(o,p,order,finite,dense){
  const at=branch(o,p,order,finite);
  if(!at)return null;
  const metrics=evaluate(o,at,dense);
  if(!metrics||!dense)return metrics;
  if(o.task==='zeros'){
    Object.assign(metrics,verifyZeros(o,at));
    if(o.targets.some(l=>!Number.isFinite(metrics.rows.find(r=>r.lambda===l)?.value)))return null;
  }
  if(isIndex(o)){
    metrics.rows=plotWavelengths(p,o.lambda,.05,31,.002).map(lambda=>{
      return {lambda,value:spectralPoint(at,lambda,indexKey(o))};
    });
  }
  const samples=metrics.rows.filter(r=>Number.isFinite(r.value)).map(({lambda})=>({
    lambda,...at(lambda),ng:spectralPoint(at,lambda,'ng'),D:spectralPoint(at,lambda,'D')
  })).filter(s=>Number.isFinite(s.D)&&Number.isFinite(s.ng));
  const centre=samples.find(s=>s.lambda===o.lambda);
  if(!centre)return null;
  // Rank crossings first by how many distinct sign changes were confirmed,
  // then by the RMS dispersion at the requested wavelengths.
  const loss=o.task==='zeros'
    ?metrics.found.filter(x=>x==null).length+2*Math.atan(metrics.error)/Math.PI
    :metrics.error;
  return {...metrics,...centre,p,d2:p.d2,d3:p.d3,order,limit:centre.root.limit,loss,samples};
}

// Restrict the final solve to the requested gap, as in the mode picker.
// The full spectrum of a large stack can exceed the all-mode display limit.
function finiteDesign(o,c){
  const {p,lambda}=c,f=period(p)/lambda,stack=periodicStack(p,o.n);
  const gap=commonGap(p,lambda,c.neff,c.root.neff);
  if(!gap)return null;
  const pair=guidedRange(p,stack,lambda,gap.l.x/f,gap.h.x/f);
  if(pair.some((m,i)=>i&&Math.abs(pair[i-1].neff-m.neff)<1e-12))return null;
  const mode=pair.find(m=>m.level===o.selected.level);
  if(!mode)return null;
  const field=fieldStack(p,stack,lambda,mode.neff,{samples:64});
  if(!(field.quality>.99999))return null;
  return {p:{...p,f},n:o.n,stack,selected:{...mode,lambda,field:field.points}};
}

function bestFit(o,order,finite,seed=null){
  const bounds={...o};
  if(seed){
    for(const key of ['d2','d3']){
      const lo=key+'min',hi=key+'max',radius=(o[hi]-o[lo])/4;
      bounds[lo]=Math.max(o[lo],seed[key]-radius);
      bounds[hi]=Math.min(o[hi],seed[key]+radius);
    }
  }
  const ranked=searchDimer(bounds,p=>measure(o,p,order,finite,false),seed);
  let best=seed,checked=0;
  for(const {p} of ranked){
    const c=measure(o,p,order,finite,true);
    if(!c||finite&&!finiteDesign(o,c))continue;
    if(!best||c.loss<best.loss)best=c;
    if(++checked===4)break;
  }
  return best;
}

export function fitSpectralDimers(o){
  validate(o);
  // Omit all inherited dimensions. At fixed wavelength the largest film
  // and gap admit every guided order accessible inside the search box.
  const {pol,nh,nl,materials}=o.p,p={pol,nh,nl,nc:nl,...(materials?{materials,linked:true}:{})};
  return dimerRoots({...p,d2:o.d2max,d3:o.d3max},o.lambda)
    .map(({order})=>bestFit({...o,p},order,false)).filter(Boolean).sort((a,b)=>a.loss-b.loss);
}

export function runSpectralFinite(o){
  validate(o);
  const {p,dimer,selected}=o;
  if(!dimer||p.d2!==dimer.d2||p.d3!==dimer.d3||p.pol!==dimer.p.pol||p.nl!==dimer.p.nl||p.nh!==dimer.p.nh||
     o.lambda!==dimer.lambda||!(p.d1>=10&&p.d1<=800&&p.d1<dimer.limit))
    throw Error('Build the matched finite waveguide from the selected dimer and an admissible spacer.');
  const expected=periodicStack(p,o.n);
  if(o.stack?.length!==expected.length||o.stack.some((a,i)=>a.index!==expected[i].index||a.thickness!==expected[i].thickness))
    throw Error('Use the periodic stack of the selected dimer.');
  if(!selected?.field||!Number.isInteger(selected.level))throw Error('Select a finite mode in the same gap.');
  const seed=measure(o,p,dimer.order,true,true);
  const design=seed&&finiteDesign(o,seed);
  if(!design)throw Error('The finite mode could not be resolved in the selected gap at the required wavelengths. Try the other branch, change the cell count or adjust the spacer.');
  const final=o.refineFinite?bestFit(o,dimer.order,true,seed):seed;
  return {...(final===seed?design:finiteDesign(o,final)),semi:dimer,seed,final,staged:true,refined:!!o.refineFinite};
}

const units='fs/(nm cm)',wave='Wavelength λ (nm)',blue='#0072b2',orange='#b95200';
const index='n<sub>eff</sub>';
const crossings=c=>c.found.filter(Number.isFinite).length;
function response(o,c,plot){
  const rows=c.rows,curve={color:blue,data:rows.map(r=>[r.lambda,r.value])};
  const line=y=>({color:orange,dash:true,data:[[rows[0].lambda,y],[rows.at(-1).lambda,y]]});
  const dots=data=>({color:orange,pointsOnly:true,continuous:true,data});
  if(isIndex(o)){
    const group=o.task==='groupIndex',name=group?'group index':'effective index';
    const meaning=group?'The corresponding delay is '+fmt(c.value/.299792458)+' ps/mm.':
      'The propagation constant is '+fmt(2000*Math.PI*c.value/o.lambda)+' rad/µm.';
    return `<h3>Calculated ${name} of ${fmt(c.value)}</h3>
      <p>The target is ${fmt(o.target)} at ${fmt(o.lambda)} nm. The absolute difference is ${fmt(c.error)}. ${meaning}</p>
      ${plot('Calculated '+name,wave,group?'n_g':'n_eff',[curve,dots([[o.lambda,o.target]])])}
      <p>The dot marks the requested index. Only the operating wavelength enters the fit.</p>`;
  }
  if(o.task==='bandwidth'){
    const clipped=c.low===rows[0].lambda||c.high===rows.at(-1).lambda;
    return `<h3>${c.width>0?fmt(c.width)+' nm of usable bandwidth':'No usable interval found'}</h3>
      <p>${c.width>0?'The interval containing the operating wavelength runs from '+fmt(c.low)+' to '+fmt(c.high)+' nm. ':''}
      At ${fmt(o.lambda)} nm, D = ${fmt(c.centre)} ${units}.</p>
      ${plot('Dispersion tolerance',wave,'D ('+units+')',[curve,line(o.targetD-o.tolerance),line(o.targetD+o.tolerance)])}
      <p>The dashed lines bound the accepted range of ${fmt(o.targetD)} ± ${fmt(o.tolerance)} ${units}.
      We sample 65 wavelengths and interpolate the first threshold crossing on each side. Missing modes end the interval. Narrow excursions between samples can be missed.
      ${clipped?'The interval reaches the search window boundary. A wider window may reveal additional bandwidth.':''}</p>`;
  }
  const hits=o.targets.map((l,i)=>[fmt(l),fmt(c.vector[i]),c.found[i]==null?'Not found':fmt(c.found[i]),c.found[i]==null?'—':fmt(c.found[i]-l)]);
  return `<h3>${crossings(c)} of ${o.targets.length} requested zero crossings found</h3>
    ${table(['Target (nm)','D at target ['+units+']','Crossing (nm)','Offset (nm)'],hits)}
    ${plot('Zero-dispersion wavelengths',wave,'D ('+units+')',[curve,line(0),dots(c.found.filter(Number.isFinite).map(l=>[l,0]))])}
    <p>Each marker denotes a sign change within ±${fmt(o.window)} nm of its nearest target. We count each crossing once.
    A small value of D alone does not establish a crossing. Two sign changes between samples can go undetected.</p>`;
}

export function spectralDimerReport(o,c,plot){
  return `<section class="target-result"><h2>Dimer for gap ${c.order}</h2>
    <div class="model-report">
      <div>${dimerSketch(o.p,c)}</div>
      <div><h3>${o.p.pol} polarization at ${fmt(o.lambda)} nm</h3>
        ${table(['Quantity','Calculated'],[[index,fmt(c.neff)],['Group index',fmt(c.ng)],['D ['+units+']',fmt(c.D)]])}
        <p>With matched cladding, these dimensions set the spectrum. For the mode to decay into the semi-infinite crystal, the spacer must be thinner than ${fmt(c.limit)} nm.</p>
      </div>
    </div>
    ${response(o,c,plot)}
    <p class="hint">We show the best fit found within the thickness limits for this branch. ${dispersionNote(o.p)}</p>
  </section>`;
}

export function stagedFiniteReport(r,o,plot){
  const extra=isIndex(o)?[o.task==='groupIndex'?'Group index':'Effective index']:
    o.task==='bandwidth'?['Bandwidth (nm)']:['Crossings','RMS of D ['+units+']'];
  const row=(name,c)=>[name,fmt(c.d2),fmt(c.d3),...(isIndex(o)?[fmt(c.value)]:
    o.task==='bandwidth'?[fmt(c.width)]:[crossings(c)+' of '+o.targets.length,fmt(c.error)])];
  const rows=[row('Isolated edge',r.semi),row('Finite, same dimer',r.seed)];
  if(r.refined)rows.push(row('After finite refinement',r.final));
  const method=r.refined?'We tested nearby dimer dimensions while keeping the spacer and the selected mode branch.':
    'We kept the dimer dimensions and added the second boundary.';
  return `<section><h2>Finite waveguide in gap ${r.final.order}</h2>
    <p>${method} The waveguide has ${r.n} cells and a spacer thickness of ${fmt(r.p.d1)} nm.
    At ${fmt(o.lambda)} nm, the ${r.selected.level%2?'symmetric':'antisymmetric'} mode has ${index} = ${fmt(r.final.neff)}.</p>
    ${table(['Model','d₂ (nm)','d₃ (nm)',...extra],rows)}
    ${response(o,r.final,plot)}
    <p class="hint">We follow the selected finite mode within the same gap. ${dispersionNote(o.p)}</p>
  </section>`;
}
