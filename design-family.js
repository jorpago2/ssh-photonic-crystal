import {dispersionNote} from './design-materials.js?v=54';
import {balance} from './design-balanced-fit.js?v=34';
import {input,value,visible,$,fmt,table} from './design-toolkit.js?v=34';
import {runProfile,centers,targetAt,length} from './design-profile-physics.js?v=54';
import {dimerRoot} from './design-dimer.js?v=54';
import {measuredEnvelope,envelopeRms,envelopeLevels} from './design-envelope.js?v=37';
import {designBranch,designDispersion,withDimer,modes} from './design-engine.js?v=54';
import {fieldStack} from './design-physics.js?v=2';
import {edgeAt,curvature,edgeStencil,grid,clamp} from './design-pair.js?v=54';

const colors=['#0072b2','#b95200','#8050a0','#167a7b','#4a5560'];
const shapes={edge:'Edge',inside:'Interior',gaussian:'Gaussian',super:'Super-Gaussian'};
function read({lambda}){
 const profiles=$('familyList').value.trim().split(/\n+/).map((line,i)=>{
  const parts=line.trim().toLowerCase().split(/[ ,]+/),[kind,z,w]=parts;
  if(parts.length!==3||!Object.hasOwn(shapes,kind)||!(+z>=0&&+w>0&&Number.isFinite(+w+ +z)))
   throw Error('Check profile '+(i+1)+'. Enter a shape, peak position and positive amplitude width.');
  return {kind,shape:['edge','inside'].includes(kind)?'exponential':kind,center:+z,width:+w,order:4};
 });
 if(profiles.length<2||profiles.length>5)throw Error('Use two to five profile rows.');
 const band=value('familyBand'),min=value('familyMin'),max=value('familyMax');
 if(band>=2*lambda||min>max)throw Error('Check the bandwidth and spacer bounds.');
 return {profiles,band,min,max,referenceType:$('familyRef').value,goalN:value('familyN'),goalD:value('familyD'),
  tolN:value('familyTolN'),tolD:value('familyTolD'),tolA:value('familyTolA'),radius:value('familyRadius')};
}
function spectrum(p,stack,mode,waves){
 const rows=[];
 for(const lambda of waves){
  const m=designBranch(p,stack,lambda,mode);
  if(!m)return null;
  const D=designDispersion(p,stack,lambda,m);
  if(!Number.isFinite(D))return null;
  rows.push({lambda,neff:m.neff,D});
 }
 return rows;
}
export function dimerSpectrum(p,order,waves){
 return waves.map(lambda=>{
  const indices=[-2,-1,0,1,2].map(j=>dimerRoot(p,lambda+j*.001*lambda,order)?.neff);
  return {lambda,neff:indices[2]??null,D:curvature(lambda,indices)};
 });
}
function targets(o,waves){
 if(o.referenceType==='specified')return waves.map(lambda=>({lambda,neff:o.goalN,D:o.goalD}));
 if(o.referenceType==='finite')return spectrum(o.p,o.stack,o.selected,waves);
 if(o.preliminary)return dimerSpectrum(o.preliminary.data.p,o.preliminary.data.order,waves);
 return waves.map(lambda=>{
  const st=edgeStencil(o.p,lambda,o.estimate.order);
  return {lambda,neff:st[2].e?.neff,D:curvature(lambda,st.map(x=>x.e?.neff))};
 });
}
const distance=(a,b,key)=>Math.max(...a.map((v,i)=>Math.abs(v[key]-b[i][key])));
function fit(o,profile,reference,profileIndex){
 const options={...o,...profile,refine:true,spectral:undefined};
 const seed=runProfile(options,profileIndex);
 if(seed.noDesign)return null;
 const waves=reference.map(v=>v.lambda);
 let anchor=seed;
 function evaluate(p,stack){
  const m=designBranch(p,stack,o.lambda,anchor.selected,length(anchor.stack));
  if(!m)return null;
  const {quality,points}=fieldStack(p,stack,o.lambda,m.neff,{samples:64,tailSamples:160});
  if(!(quality>.99999))return null;
  const rows=spectrum(p,stack,m,waves);
  if(!rows)return null;
  const x=centers(stack),actual=measuredEnvelope(points,stack),target=targetAt(options,x);
  const amplitude=envelopeRms(actual,target),dn=distance(rows,reference,'neff'),dD=distance(rows,reference,'D');
  const loss=Math.hypot(amplitude/o.tolA,dn/o.tolN,dD/o.tolD);
  return {p,stack,n:o.n,selected:{...m,field:points,lambda:o.lambda},x,target,actual,rows,amplitude,dn,dD,loss};
 }
 let best=evaluate(o.p,seed.stack);
 const before={dn:best?.dn,dD:best?.dD,amplitude:best?.amplitude};
 // The two members of a doublet can have similar peak amplitudes but
 // opposite curvature shifts. Test both before following one branch.
 const starts=[];
 const levels=seed.seed.levels??envelopeLevels(o.p,o.lambda,o.stack,o.estimate.neff);
 for(const stack of [seed.stack,seed.seed.stack]){
  for(const selected of modes(o.p,stack,o.lambda).filter(m=>levels.includes(m.level))){
   anchor={stack,selected};
   const v=evaluate(o.p,stack);
   if(v)starts.push(v);
  }
 }
 if(!starts.length)return null;
 const seeds=new Map();
 for(const start of starts){
  best=start;
  anchor=start;
  if(o.radius)for(const a of [-.25,0,.25])for(const b of [-1,-.5,.5,1]){
   const p={...o.p,d2:clamp(o.p.d2*(1+a*o.radius/100),10,600),d3:clamp(o.p.d3*(1+b*o.radius/100),10,800)};
   const v=evaluate(p,withDimer(start.stack,p.d2,p.d3));
   if(v&&v.loss<best.loss)best=v;
  }
  const key=start.stack===seed.stack;
  if(!seeds.has(key)||seeds.get(key).loss>best.loss)seeds.set(key,best);
 }
 // A common change in dimer dimensions adjusts the spectrum. Independent
 // changes in successive spacers control the envelope. For long stacks
 // group adjacent spacers to bound the number of numerical derivatives.
 const groups=Math.min(10,o.n-1);
 function move(current,delta){
  const q={...current.p};
  for(const [j,key] of ['d2','d3'].entries()){
   const span=o.p[key]*o.radius/100;
   q[key]=clamp(q[key]+span*delta[j],Math.max(10,o.p[key]-span),Math.min(key==='d2'?600:800,o.p[key]+span));
  }
  const s=withDimer(current.stack,q.d2,q.d3).map((a,i)=>{
   if(!i||i===current.stack.length-1||a.kind!=='spacer')return a;
   const group=Math.floor((i/4-1)*groups/(o.n-1));
   return {...a,thickness:clamp(a.thickness+delta[2+group]*o.p.d1*.4,o.min,o.max)};
  });
  return evaluate(q,s);
 }
 function residuals(v){
  const a=v.actual.map((x,i)=>(x-v.target[i])/o.tolA/Math.sqrt(o.n));
  for(const key of ['neff','D']){
   const scale=key==='neff'?o.tolN:o.tolD;
   const errors=v.rows.map((row,i)=>(row[key]-reference[i][key])/scale);
   a.push(...errors.map(x=>x/Math.sqrt(errors.length)));
  }
  return a;
 }
 best=null;
 for(const start of seeds.values()){
  anchor=start;
  const v=balance(start,2+groups,move,residuals);
  if(!best||v.loss<best.loss)best=v;
 }
 const inside=profile.center>=0&&profile.center<=length(best.stack)/1000;
 return {...best,before,profile,inside};
}
export function family(o){
 if(!o.preliminary&&(!o.estimate||!o.reference.matched))throw Error('Use matched cladding and choose a branch in the isolated edge gap.');
 const waves=o.band?grid(o.lambda-o.band/2,o.lambda+o.band/2,9):[o.lambda];
 const reference=targets(o,waves);
 if(!reference||reference.some(x=>![x.neff,x.D].every(Number.isFinite)))throw Error('The reference branch could not be followed over the requested band. Reduce the bandwidth.');
 const variants=[],missing=[];
 for(const [i,profile] of o.profiles.entries()){
  const v=fit(o,profile,reference,i);
  if(v)variants.push({...v,name:(i+1)+'. '+shapes[profile.kind]});
  else missing.push(i+1);
 }
 if(!variants.length)return {noDesign:true,missing};
 return {...variants[0],variants,reference,missing,...compareFamily(o,variants,missing)};
}
export function compareFamily(o,variants,missing=[]){
 const pairs=[];
 for(let i=0;i<variants.length;i++)for(let j=0;j<i;j++){
  const a=variants[j],b=variants[i];
  const different=a.x.some((x,k)=>Math.abs(x-b.x[k])>1e-8||Math.abs(a.actual[k]-b.actual[k])>1e-8);
  pairs.push({different,a:a.name,b:b.name,dn:distance(a.rows,b.rows,'neff'),dD:distance(a.rows,b.rows,'D')});
 }
 const met=!missing.length&&pairs.every(x=>x.different&&x.dn<=o.tolN&&x.dD<=o.tolD)&&
  variants.every(x=>x.inside&&x.dn<=o.tolN&&x.dD<=o.tolD&&x.amplitude<=o.tolA);
 return {pairs,met};
}
function report(r,o,plot){
 if(r.noDesign)return '<section><h2>No trackable finite profiles</h2><p>Try wider envelopes, a shorter band or a different edge pair.</p></section>';
 const {variants,reference}=r,mid=Math.floor(reference.length/2);
 const spectral=(key,title)=>plot(title,'Wavelength (nm)',title,[
  {data:reference.map(v=>[v.lambda,v[key]]),color:'#555',dash:true},
  ...variants.map((v,i)=>({data:v.rows.map(x=>[x.lambda,x[key]]),color:colors[i],dots:true,continuous:true,dash:i%2}))]);
 const profiles=variants.map((v,i)=>{
  const curves=[{data:v.x.map((x,j)=>[x,v.target[j]]),color:'#647381',dash:true},
    {data:v.x.map((x,j)=>[x,v.actual[j]]),color:colors[i],dots:true,continuous:true}];
  return `<div><h3>${v.name}</h3>${plot(v.name,'Dimer centre z (µm)','Peak amplitude',curves)}
   <p>Requested peak at ${fmt(v.profile.center)} µm. ${v.inside?'':'This position is outside the final waveguide. '}The largest sampled peak is at ${fmt(v.x[v.actual.indexOf(Math.max(...v.actual))])} µm.</p></div>`;
 }).join('');
 const rows=variants.map(v=>[v.name,fmt(v.p.d2),fmt(v.p.d3),fmt(v.selected.neff),fmt(v.rows[mid].D),fmt(v.amplitude)]);
 return `<section><h2>${r.met?'All sampled tolerances are met':'Some design targets remain unmet'}</h2>
  <p>At ${fmt(o.lambda)} nm the shared target is n<sub>eff</sub> = ${fmt(reference[mid].neff)} and D = ${fmt(reference[mid].D)} fs/(nm cm). We check the largest index and dispersion differences against the reference and between every pair${o.band?' at nine wavelengths':' at this wavelength'}. Each profile also has an amplitude tolerance.</p>
  ${r.missing.length?'<p class="target-warning">No trackable finite solution for rows '+r.missing.join(', ')+'.</p>':''}
  ${table(['Profile','Film (nm)','Gap (nm)','Effective index','D','Amplitude RMS error'],rows)}
  <div class="plot-grid">${profiles}</div><p>Dashed grey curves show the requested amplitudes. Points show the peak field magnitude in each dimer, normalized separately. The actual field oscillates within the envelope.</p>
  <h3>Spectral differences</h3>
  ${r.pairs.some(x=>!x.different)?'<p class="target-warning">At least two designs give the same sampled envelope at the same positions to numerical precision. They do not provide distinct profiles.</p>':''}
  <p>Limits are ${fmt(o.tolN)} in index, ${fmt(o.tolD)} fs/(nm cm) in dispersion and ${fmt(o.tolA)} in normalized amplitude RMS error.</p>
  ${table(['Comparison','Max |Δn|','Max |ΔD|'],[...variants.map(v=>[v.name+' vs target',fmt(v.dn),fmt(v.dD)]),...r.pairs.map(v=>[v.a+' vs '+v.b,fmt(v.dn),fmt(v.dD)])])}
  ${o.band?'<div class="legend">'+variants.map((v,i)=>'<span style="border-bottom:3px solid '+colors[i]+'">'+v.name+'</span>').join('')+'<span>Grey dashed reference</span></div><div class="plot-grid">'+spectral('neff','Effective index')+spectral('D','D [fs/(nm cm)]')+'</div>':''}
  <details class="mode-criteria"><summary>Before balancing spectrum and envelope</summary>${table(['Profile','Max |Δn|','Max |ΔD|','Amplitude RMS error'],variants.map(v=>[v.name,fmt(v.before.dn),fmt(v.before.dD),fmt(v.before.amplitude)]))}
  <p>We try to reduce the root sum of squares of the three errors divided by their tolerances, separately for each guide. Pairwise agreement is checked afterwards. The search is local. ${dispersionNote(o.p)}</p></details>
  ${o.band&&o.referenceType==='specified'?'<p>Constant targets are tolerance levels at the sampled wavelengths. A perfectly constant effective index would imply zero dispersion.</p>':''}
  <p>Each resolved guide is saved separately. Choose a profile above to inspect its field and continue with its exact layer sequence.</p></section>`;
}
export const tools={family:{
 title:'Same dispersion, different fields',description:'Design two to five field profiles with shared index and dispersion targets. Check every pair and continue with any design.',
 scope:'identical',next:'robust',step:'Shared targets',mode:'Select a finite branch in the isolated edge gap. Each profile may use either member of the resulting pair.',
 hint:'Use matched cladding. Enter one row per guide with its shape, peak position and full amplitude width at half maximum in µm. Positions are measured from the left boundary.',
 method:['With matched cladding we use the same isolated dimer solution for all profiles. We infer the internal spacings from successive target amplitudes.',
 'We solve each finite stack and test both branches of the edge pair. Coupling to the second edge can change both the index and dispersion.',
 'We adjust each dimer and its internal spacings to balance spectral and field errors. We check the resulting guides against the target and against each other.'],
 fields:'<label class="wide">Reference response<select id="familyRef"><option value="isolated">Isolated edge of the starting dimer</option><option value="finite">Selected starting finite mode</option><option value="specified">Specified constant targets</option></select></label>'+
 input('familyN','Target effective index',1,5,2.62)+input('familyD','Target D [fs/(nm cm)]',null,null,-17)+input('familyBand','Full bandwidth (nm), zero for one wavelength',0,null,0)+
 '<label class="wide">Profiles<textarea id="familyList" rows="4" required></textarea></label><p id="familyHelp" class="wide hint">Use edge or inside for an exponential peak, gaussian for a rounded peak, or super for a fourth-order super-Gaussian. At a boundary the structure contains just one side of the requested peak.</p>'+
 input('familyMin','Minimum spacer (nm)',.01,null,10)+input('familyMax','Maximum spacer (nm)',.01,null,800)+
 input('familyRadius','Allowed dimer adjustment (±%)',0,40,35)+input('familyTolA','Amplitude RMS tolerance',1e-6,1,.12)+
 input('familyTolN','Index tolerance',1e-9,1,.005)+input('familyTolD','D tolerance [fs/(nm cm)]',1e-6,null,2),
 defaults({p,n,spectral}){const centre=n*(p.d1+2*p.d2+p.d3)/2000;return {familyList:'edge 0 2.5\ninside '+centre.toFixed(2)+' 1\ngaussian '+centre.toFixed(2)+' 2',familyN:spectral?.targetIndex??2.62,familyD:spectral?.targetD??-17};},
 refresh(){for(const id of ['familyN','familyD'])visible(id,$('familyRef').value==='specified');},
 read,run:family,report
}};
