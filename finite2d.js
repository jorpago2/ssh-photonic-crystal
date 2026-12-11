import {defaults,period,spectrum,finiteModes,classifyFiniteMode} from './physics.js?v=7';
import {vectorConfig,meshSize,structureSvg,fieldSvg,dominantComponent,normalizedField,materialColors} from './finite2d-common.js?v=53';
import {classifyLocalization} from './finite2d-classify.js?v=47';
import {formatResult as fmt,readParameter,setParameter} from './parameter-input.js?v=2';
import {indicesAt} from './material-laws.js?v=54';
import {mountPlotViewer} from './plot-viewer.js?v=64';
import {mountResultTabs,setResultSummary} from './result-tabs.js?v=72';
import {info as topicButton,installHelp,setExample} from './context-help.js?v=66';
import {checkIndices,describeLibrary,hasLibrary,lockedIndex} from './materials-2d.js?v=54';
import {mountScan} from './scan-view.js?v=75';
import {downloadFile} from './workspace-export.js?v=53';
const $=id=>document.getElementById(id);
if(!$('modelNav'))installHelp();
for(const slot of document.querySelectorAll('.two-d [data-info2d]')){
 slot.outerHTML=topicButton(slot.dataset.info2d);
}
const selectResult=mountResultTabs(true);
const updateScan=mountScan($('vectorScan'),applyScan2D);
mountPlotViewer(true);
let worker=null, solved=null, result=null;
let method=new URLSearchParams(location.search).get('solver')==='eim'?'eim':'vector';
let sourcePol=defaults.pol,sourceLinked=defaults.linked;
let materials=null,lastIndices=null;
const cache=new Map();
const isEIM=()=>method==='eim';
function emptyField(message){
 setResultSummary(true,'');
 updateScan(null);
 setExample(document.querySelector('.two-d'),'localization2d','');
 $('fieldTitle2d').textContent=isEIM()?'Estimated mode field':'Mode field';
 $('localization2d').hidden=true;
 $('dispersion2d').hidden=true;
 $('mode2d').replaceChildren(new Option('No mode selected',''));
 $('mode2d').disabled=true;
 $('map2d').className='map-placeholder';
 $('map2d').textContent=message;
}
function materialKey(v){
 const materials=[['Film',v.nh,materialColors.film]];
 if(Math.abs(v.nl-v.nc)<1e-10)materials.push(['Spacer and cladding',v.nc,materialColors.cladding]);
 else materials.push(['Spacer',v.nl,materialColors.spacer],['Cladding',v.nc,materialColors.cladding]);
 $('materialKey').replaceChildren(...materials.map(([name,index,color])=>{
   const label=document.createElement('span'),chip=document.createElement('i');
   chip.style.background=color;
   label.append(chip,name+' ('+fmt(index)+')');
   return label;
 }));
}
export function setSource(hash, resetExtras=false){
 const q=new URLSearchParams((hash||'').replace(/^#/,''));
 const get=(key,fallback)=>{const a=Number(q.get(key));return q.has(key)&&Number.isFinite(a)?a:fallback};
 let one={...defaults};for(const k of ['d1','d2','d3','nh','nl','nc','f'])one[k]=get(k,one[k]);
 one.pol=q.get('pol')==='TE'?'TE':'TM';one.linked=q.get('linked')!=='false';if(one.linked)one.nc=one.nl;
 materials=q.has('materials')?JSON.parse(q.get('materials')):null;
 if(!hasLibrary(materials))materials=null;
 lastIndices=one;
 sourcePol=one.pol;sourceLinked=one.linked;
 const initialN=Math.min(40,Math.max(1,Math.trunc(get('cells',9))));
 for(const k of ['nh','nl','nc'])setParameter($(k),one[k]);
 for(const k of ['d1','d2','d3'])setParameter($(k),one[k]/1000);
 $('n').value=initialN;setParameter($('lambda'),period(one)/one.f/1000);
 const spec=spectrum(one,one.f), edges=finiteModes(one,one.f,initialN).map(m=>classifyFiniteMode(one,one.f,initialN,m,spec)).filter(m=>m.kind==='edge-localized');
 const modeIndex=Math.min(edges.length-1,Math.max(0,parseInt(q.get('mode'))||0));
 setParameter($('target'),edges[modeIndex]?.x/one.f || (one.nl+one.nh)/2);
 $('oneDReference').textContent=edges.length
  ? 'Initial 1D edge indices for '+initialN+' cells: '+edges.map(m=>fmt(m.x/one.f)+' ('+m.parity+')').join(', ')+'. The 2D search starts near the selected 1D index. The resulting mode can have a different field profile.'
  : 'No 1D edge mode was identified for the initial design. The search target starts between the film and spacer indices.';
 if(resetExtras){method='vector';$('eimFamily').value='both';writeMethod();for(const [id,value] of Object.entries({height:.8,padding:1,dz:.02,dx:.02,count:2}))$(id).value=value;$('component').value='Ex';$('modeFilter').value='all';$('polarizationFilter').value='all';}
 cache.clear();
 // The standalone page can pass the exact settings in the fragment. The
 // potentially large field arrays stay in the page where they were solved.
 const imported=!resetExtras&&q.has('from2d');
 if(imported){
  for(const key of fields)if(q.has('v-'+key))setParameter($(key),get('v-'+key,NaN));
  for(const id of ['eimFamily','component']){
   const value=q.get(id);
   if(Array.from($(id).options).some(o=>o.value===value))$(id).value=value;
  }
  $('oneDReference').textContent='The search target was copied from the standalone 2D waveguide.';
 }
 updateMethod();
 if(imported)$('status2d').textContent='Settings copied. Solve modes, select mode '+get('from2d',1)+' and choose Calculate mode dispersion.';
 if($('back'))$('back').href='index.html'+(hash||'#view=finite');
}
$('reset2d').onclick=()=>{
 if($('back'))history.replaceState(null,'',location.pathname+location.search);
 setSource('',true);
};
const fields=['n','height','lambda','padding','d1','d2','d3','nh','nl','nc','dz','dx','count','target'];
for (const id of fields) {
  $(id).required = true;
  if (!['n','count'].includes(id)) $(id).step='any';
}
const vals=()=>({...Object.fromEntries(fields.map(k=>[k,readParameter($(k))])),family:$('eimFamily').value,
 ...(materials?{materials}:{})});
function updateIndices(){
 const hint=$('materials2d');
 hint.hidden=!materials;
 hint.textContent=materials?describeLibrary(materials,sourceLinked):'';
 const managed=[];
 for(const k of ['nh','nl','nc']){
   $(k).disabled=!!materials&&lockedIndex(k,materials,sourceLinked);
   if($(k).disabled)managed.push(k);
 }
 if(!materials)return;
 try{
   const v=vals(),p=indicesAt({...v,linked:sourceLinked},1000*v.lambda);
   for(const k of managed)setParameter($(k),p[k]);
   lastIndices=p;
 }catch(error){
   for(const k of managed)setParameter($(k),NaN);
   throw error;
 }
}
// Compare saved inputs in form order even if a project file reordered its keys.
const settingsKey=v=>JSON.stringify([
 ...fields.map(k=>isEIM()&&(k==='dx'||k==='dz')?null:v[k]),isEIM()?v.family:null
]);
function validateForm(v){
 for(const k of fields){
   if(isEIM()&&['dx','dz'].includes(k))continue;
   const el=$(k), label=el.labels[0]?.textContent.trim() || k;
   if(el.value.trim()==='' || !Number.isFinite(v[k])) throw Error(label+' requires a number.');
   if(!el.checkValidity()) throw Error(label+' must be between '+el.min+' and '+el.max+(el.step==='1'?' and must be an integer.':'.'));
 }
}

// Keep native 2D lengths in µm for a lossless return to this solver. Other
// views consume the same geometry in nm and the selected polarization family.
function projectInputs(){
 updateIndices();
 const v=vals();
 validateForm(v);
 checkIndices(v);
 return v;
}
function selectedIndex(v){
 if(!result||!solved||settingsKey(v)!==settingsKey(solved)||$('mode2d').value==='')return null;
 const i=Number($('mode2d').value);
 return result.modes[i]?i:null;
}
function guideFor(v,index){
 const family=[result?.modes[index]?.polarization,$('polarizationFilter').value,isEIM()?v.family:null]
   .find(x=>x==='quasi-TE'||x==='quasi-TM');
 const lambda=v.lambda*1000;
 const p={d1:v.d1*1000,d2:v.d2*1000,d3:v.d3*1000,nh:v.nh,nl:v.nl,nc:v.nc,
   linked:sourceLinked&&v.nl===v.nc,pol:family?family.slice(6):sourcePol,...(materials?{materials}:{})};
 p.f=period(p)/lambda;
 return {p,n:v.n,lambda};
}
export function currentGuide2D({allowInvalidMaterials=false}={}){
 let v;
 try{v=projectInputs();}
 catch(error){
   if(!allowInvalidMaterials||!materials)throw error;
   v=vals();
   for(const k of ['nh','nl','nc'])if(!Number.isFinite(v[k]))v[k]=lastIndices[k];
 }
 return guideFor(v,selectedIndex(v));
}
export function hasField2D(settings){
 return !!settings?.result?.modes?.[settings.selected];
}
export function fieldCSV2D(settings){
 if(!hasField2D(settings))return null;
 const {result:r,selected}=settings,m=r.modes[selected],eim=settings.method==='eim';
 const component=eim?dominantComponent(m):settings.component;
 const sample=normalizedField(m,component);
 // One row per x and one column per z avoids duplicating the coordinates
 // millions of times on a fine mesh. Values reproduce the signed map.
 const centres=edges=>Array.from({length:edges.length-1},(_,i)=>(edges[i]+edges[i+1])/2);
 const z=centres(r.xEdgesUm),x=centres(r.yEdgesUm);
 const lines=[['x_um / z_um',...z].join(',')];
 for(let j=0;j<x.length;j++){
   const row=z.map((_,i)=>sample(i,j));
   lines.push([x[j],...row].join(','));
 }
 return {name:'mode-'+(selected+1)+'-'+component+'-normalized-real.csv',text:lines.join('\n')+'\n'};
}
export function captureProject2D({includeFields=true}={}){
 const v=projectInputs(),selected=selectedIndex(v);
 const active=solved&&settingsKey(v)===settingsKey(solved)?result:null;
 const settings={method,v,selected,result:active,sourcePol,sourceLinked,
   component:$('component').value,modeFilter:$('modeFilter').value,polarizationFilter:$('polarizationFilter').value};
 const csv=[];
 if(active){
   const rows=[['method','wavelength_um','height_um','cells','d1_um','d2_um','d3_um','n_h','n_l','n_c',
     'mode','neff_real','neff_imag','polarization','localization','outer_quarters_fraction','peak_cells','lateral_parity','residual']];
   active.modes.forEach((m,i)=>rows.push([method,v.lambda,v.height,v.n,v.d1,v.d2,v.d3,v.nh,v.nl,v.nc,
     i+1,m.neff,m.imaginary,m.polarization,m.localization.kind,m.localization.fraction,m.localization.peaks.join(' '),m.parity,m.residual]));
   csv.push({name:'finite-2d-modes.csv',text:rows.map(row=>row.join(',')).join('\n')+'\n'});
   if(includeFields&&selected!==null)csv.push(fieldCSV2D(settings));
 }
 const count=active?.modes.length;
 const status=active?count+' calculated mode'+(count===1?'':'s')+(selected===null?'':', mode '+(selected+1)+' selected'):
   worker?'Inputs only. The calculation is still running':'Inputs only. No saved modes';
 return {guide:guideFor(v,selected),settings,csv,note:(isEIM()?'Effective index method':'Full-vector method')+
   ', height '+fmt(v.height)+' µm. '+status+'.'+(materials?' '+describeLibrary(materials,sourceLinked):'')};
}
export function restoreProject2D(settings){
 const {method:savedMethod,v,result:saved,selected}=settings;
 if(!['eim','vector'].includes(savedMethod)||!v||saved&&!Array.isArray(saved.modes))throw Error('Invalid 2D project.');
 for(const [id,value] of Object.entries({eimFamily:v.family,component:settings.component,modeFilter:settings.modeFilter,polarizationFilter:settings.polarizationFilter})){
   if(!Array.from($(id).options).some(o=>o.value===value))throw Error('Unsupported 2D option for '+id+'.');
 }
 sourcePol=settings.sourcePol==='TE'?'TE':'TM';
 sourceLinked=settings.sourceLinked!==false;
 materials=v.materials??null;
 lastIndices=v;
 method=savedMethod;
 for(const id of fields)setParameter($(id),v[id]);
 $('eimFamily').value=v.family;
 $('component').value=settings.component;
 cache.clear();
 if(saved)cache.set(method,{v,key:settingsKey(v),result:saved,selected:selected==null?'':String(selected)});
 $('oneDReference').textContent='The geometry and search target come from the saved 2D project.';
 writeMethod();
 updateMethod(settings);
}
function geometry(){
 try{
  const v=projectInputs();
  const svg=structureSvg(v);
  $('geometry2d').replaceChildren(svg);
  materialKey(v);
  if(isEIM()){
   $('limits').textContent=v.nl<v.nc?'The spacer index is below the cladding index, so the spacer slab has no guided mode. Use the full-vector calculation.':'';
   return;
  }
  const {nz,nx,dz,dx}=meshSize(v);
  $('limits').textContent=(nz>2048||nx>2048)?'The requested mesh exceeds 2048 cells per direction. Increase Δz or Δx before solving.':(nz*nx>65536?'This mesh may take a long time to solve or exceed the available memory.':'');
  $('meshPreview').textContent='Mesh: '+nz+' × '+nx+' cells. Actual Δz = '+fmt(dz)+' µm and Δx = '+fmt(dx)+' µm.';
 }catch(e){
  $('materialKey').replaceChildren();
  $('geometry2d').textContent='Check the parameters to display the cross-section.';
  $('limits').textContent=e.message;
  $('meshPreview').textContent='';
 }
}
function show(){
 if(!result?.modes.length || $('mode2d').value==='')return;
 const index=Number($('mode2d').value),m=result.modes[index];
 const c=isEIM()?dominantComponent(m):$('component').value;
 $('fieldTitle2d').innerHTML=(isEIM()?'Estimated ':'')+c[0]+'<sub>'+c[1]+'</sub> field';
 cache.get(method).selected=$('mode2d').value;
 const svg=fieldSvg(solved,result,Number($('mode2d').value),c);
 if($('back'))$('dispersion2d').textContent='Open these settings in the main app for dispersion';
 $('dispersion2d').hidden=false;
 $('map2d').className='';$('map2d').replaceChildren(svg);
 const loc=m.localization,split=$('modeSplit2d');
 setResultSummary(true,`Mode ${index+1} · ${m.polarization} · ${loc.kind} · n_eff = ${fmt(m.neff)}`);
 $('localization2d').hidden=false;
 $('selectedIndex2d').textContent=fmt(m.neff);
 setExample($('localization2d'),'neff',`At λ = ${fmt(1000*solved.lambda)} nm, this mode accumulates 2π of phase over ${fmt(1000*solved.lambda/m.neff)} nm along y.`);
 setExample(document.querySelector('.two-d'),'localization2d',Number.isFinite(loc.fraction)?
   `For this mode, the outer quarters contain ${fmt(100*loc.fraction)}% of the integrated squared field inside the stack.`:'');
 $('modeDescription2d').textContent=[m.polarization,isEIM()?m.parity:null,loc.kind].filter(Boolean).join(', ');
 $('modeReason2d').textContent=loc.reason;
 split.hidden=true;
 if(isEIM()){
  const other=result.modes.filter(t=>t!==m&&t.polarization===m.polarization&&fmt(t.neff)===fmt(m.neff))
    .sort((a,b)=>Math.abs(a.neff-m.neff)-Math.abs(b.neff-m.neff))[0];
  if(other){
   const delta=Math.abs(m.neff-other.neff),number=result.modes.indexOf(other)+1;
   split.hidden=false;
   if(delta<1e-12)split.textContent='The index splitting from mode '+number+' is below numerical resolution.';
   else{
    const [mantissa,exponent]=delta.toExponential(3).split('e');
    split.innerHTML='|Δn<sub>eff</sub>| = '+mantissa+' × 10<sup>'+exponent.replace('-','−')+'</sup> relative to mode '+number;
   }
  }
 }
 for(const row of $('results2d').querySelectorAll('[data-mode-index]')){
   row.classList.toggle('selected',row.dataset.modeIndex===$('mode2d').value);
 }
 updateScan({view:'2d',v:solved,method,result,index,linked:sourceLinked&&solved.nl===solved.nc});
}
$('dispersion2d').onclick=()=>{
 if(!solved||!result||$('mode2d').value==='')return;
 const index=Number($('mode2d').value);
 const component=isEIM()?dominantComponent(result.modes[index]):$('component').value;
 if($('back')){
  const q=new URLSearchParams({view:'2d',from2d:index+1,eimFamily:solved.family,component,linked:sourceLinked,pol:sourcePol});
  if(materials)q.set('materials',JSON.stringify(materials));
  for(const key of fields)if(Number.isFinite(solved[key]))q.set('v-'+key,solved[key]);
  location.href='index.html?solver='+method+'#'+q;
  return;
 }
 window.dispatchEvent(new CustomEvent('dispersion2d',{detail:{v:solved,method,result,index,component,
   linked:sourceLinked&&solved.nl===solved.nc,material:materials?'library':'constant'}}));
};
function updateModeOptions(){
 if(!result)return;
 const filter=$('modeFilter').value, polarization=$('polarizationFilter').value, modes=result.modes;
 const previous=$('mode2d').value||cache.get(method)?.selected;
 $('mode2d').innerHTML='';
 for(let i=0;i<modes.length;i++){
  const m=modes[i],matches=(filter==='all'||m.localization.kind===filter)&&(polarization==='all'||m.polarization===polarization);
  const row=$('results2d').querySelector('[data-mode-index="'+i+'"]');if(row)row.hidden=!matches;
  if(!matches)continue;
  const opt=document.createElement('option');opt.value=i;opt.textContent=`${i+1} · ${m.polarization} · ${m.localization.kind} · ${fmt(m.neff)}`;$('mode2d').append(opt);
 }
 const options=Array.from($('mode2d').options);
 if(options.some(o=>o.value===previous))$('mode2d').value=previous;
 else if(options.length){
   // Start with an edge candidate when possible. Keep the original mode numbers.
   const score=opt=>{
     const loc=modes[Number(opt.value)].localization;
     return (loc.kind==='edge-localized'?2:0)+(isEIM()?0:(loc.fraction??-1));
   };
   $('mode2d').value=options.reduce((a,b)=>score(b)>score(a)?b:a).value;
 }
 const count=$('mode2d').options.length, summary=$('filterSummary');
 if(summary)summary.textContent=`Showing ${count} of ${modes.length} calculated modes.`+
   (modes.some(m=>m.localization.kind==='edge-localized')?'':' None of the calculated modes meets the edge-localization criteria.');
 $('mode2d').disabled=!$('mode2d').options.length;
 if($('mode2d').disabled){emptyField('No modes match both filters. Change the filters or request more modes.');return;}
 show();
}
function showSlabIndices(){
 const info=document.createElement('div');
 info.className='eim-steps';
 const heading=document.createElement('strong');
 heading.textContent='Vertical slab indices used in the lateral calculation';
 info.append(heading);
 for(const s of result.slabs)info.append(document.createElement('br'),s.polarization+' ('+(s.polarization==='quasi-TE'?'TE₀':'TM₀')+'): film '+fmt(s.film)+', spacer '+fmt(s.spacer));
 if(solved.nl===solved.nc)info.append(document.createElement('br'),'The spacer is uniform cladding, so its index stays at '+fmt(solved.nc)+'.');
 $('results2d').append(info);
}
function showResults(){
 if(!isEIM())$('solvedMesh').textContent=`The ${result.backend} solver used a ${result.nx} × ${result.ny} mesh with Δz = ${fmt(result.dxUm)} µm and Δx = ${fmt(result.dyUm)} µm.`;
 $('solvedMesh').hidden=isEIM();
 const modes=result.modes,width=solved.n*(solved.d1+2*solved.d2+solved.d3);
 $('columnHelp2d').hidden=!modes.length;
 for(const m of modes)m.localization=classifyLocalization(m,result.xEdgesUm,result.yEdgesUm,width,solved.height,solved.n);
 const table=document.createElement('table'),head=table.createTHead().insertRow(),body=table.createTBody();
 const labels=['Mode','Effective index','Polarization','Localization','Outer quarters','Peak cell',isEIM()?'Lateral parity':'Residual'];
 for(const label of labels){
   const th=document.createElement('th');
   th.scope='col';th.textContent=label;head.append(th);
 }
 modes.forEach((m,i)=>{
   const tr=body.insertRow(),{kind,fraction,peaks}=m.localization;
   tr.dataset.modeIndex=i;
   const peak=peaks.length===solved.n&&solved.n>1?'All':peaks.join(', ')||'—';
   const share=fraction==null?'—':fmt(100*fraction)+'%';
   [i+1,fmt(m.neff),m.polarization,kind,share,peak,isEIM()?m.parity:m.residual.toExponential(2)].forEach((value,k)=>{
     const td=tr.insertCell();td.dataset.label=labels[k];td.textContent=value;
   });
 });
 const scroller=document.createElement('div');scroller.className='table-scroll';scroller.append(table);$('results2d').replaceChildren(scroller);
 if(isEIM())showSlabIndices();
 const summary=document.createElement('p');summary.id='filterSummary';summary.className='hint';$('results2d').append(summary);
 const note=document.createElement('div');
 note.innerHTML=`<p>${isEIM()?'We integrate the squared magnitude of the reconstructed dominant electric field over the rectangular stack.':'We integrate |E|² over the rectangular stack, using all three complex electric field components.'} The outer quarters together occupy half the stack width. Their percentage measures field concentration within the stack. ${isEIM()?'The classification is approximate because the vertical and lateral profiles are separated.':'It is independent of the component displayed on the map.'} We number the cells from left to right and report where the cell integral is largest.</p>
   <p>To follow the envelope towards the centre, we average the integrals of cells at equal distances from the nearest end. For odd N, we use the central cell on its own.</p>
   <ul><li><b>Edge-localized.</b> Only end cells attain the maximum, the mean profile never rises inwards and the outer quarters contain at least two thirds of the integrated intensity.</li>
   <li><b>Bulk-like.</b> The outer quarters contain at most half the intensity and the peak is not restricted to the end cells.</li>
   <li><b>Ambiguous.</b> The tests disagree or fewer than five cells are available to assess the decay.</li>
   <li><b>Undetermined.</b> The field or the unit cells could not be resolved.</li></ul>
   <p>These thresholds are practical choices for comparing field profiles. Establishing a bandgap or a topological origin requires a separate analysis of the periodic structure and its termination.</p>`;
 const pol=document.createElement('p');
 pol.innerHTML=isEIM()?'The polarization is imposed by the slab family. Lateral parity describes the dominant electric field about the centre of the stack.':'The polarization labels are approximate. In the coordinates shown here, the dominant electric field component is E<sub>z</sub> for quasi-TE modes and E<sub>x</sub> for quasi-TM modes.';
 const info=document.createElement('details');info.className='parameter-help';const label=document.createElement('summary');label.textContent='How modes are classified';info.append(label,note,pol);$('results2d').append(info);
 const warnings=[...result.warnings],cellsAcross=Math.min(solved.d1,solved.d2,solved.d3)/result.dxUm;
 if(!isEIM()&&cellsAcross<4)warnings.push('The narrowest layer spans fewer than 4 horizontal grid cells. Treat the field and effective indices as qualitative.');
 if(isEIM())warnings.push('The two methods can return different modes near the same target index. Compare polarization, parity and field profiles before assigning a correspondence.');
 $('warnings2d').textContent=warnings.join('\n');
 if(modes.length)updateModeOptions();else emptyField('No guided modes found. Check the geometry, wavelength and search settings.');
}
function writeMethod(){
 const url=new URL(location.href);
 if(isEIM())url.searchParams.set('solver','eim');
 else url.searchParams.delete('solver');
 history.replaceState(null,'',url);
}
function stop(){
 worker?.terminate();
 worker=null;
 $('solve2d').disabled=false;
 $('cancel2d').disabled=true;
}
function clearResult(message='Ready to solve.'){
 stop();
 $('json2d').disabled=true;
 result=solved=null;
 $('status2d').textContent=message;
 $('solvedMesh').hidden=true;
 $('columnHelp2d').hidden=true;
 $('warnings2d').textContent='';
 $('results2d').textContent='No calculation yet.';
 emptyField('Run the solver to display the mode field.');
}
function displaySolution(entry){
 solved=entry.v;
 result=entry.result;
 $('status2d').textContent=isEIM()?'Effective index estimate at '+fmt(solved.lambda)+' µm.':
   'Solved on a '+result.nx+' × '+result.ny+' mesh.';
 showResults();
 $('json2d').disabled=false;
}
async function applyScan2D(options,row,signal,commit,prepared){
 const {resolveScan2D}=await import('./scan-2d.js?v=60');
 const point=prepared??await resolveScan2D(options,row,signal);
 signal.throwIfAborted();
 commit(()=>{
   const {v,result:next,index}=point,m=next.modes[index];
   stop();
   sourceLinked=!!v.linked;
   materials=hasLibrary(v.materials)?v.materials:null;
   if(!materials)delete v.materials;
   lastIndices=v;
   if(['quasi-TE','quasi-TM'].includes(m.polarization))sourcePol=m.polarization.slice(6);
   for(const id of fields)setParameter($(id),v[id]);
   $('eimFamily').value=v.family;
   $('component').value=dominantComponent(m);
   $('modeFilter').value=$('polarizationFilter').value='all';
   $('mode2d').replaceChildren();
   $('oneDReference').textContent='The geometry and search target come from the selected sweep point.';
   const entry={v,key:settingsKey(v),result:next,selected:String(index)};
   cache.clear();
   cache.set(method,entry);
   geometry();
   displaySolution(entry);
 });
}
function refresh(){
 clearResult();
 geometry();
 const entry=cache.get(method);
 if(entry&&entry.key===settingsKey(vals()))displaySolution(entry);
}
function updateMethod(filters={}){
 $('vectorMethod').setAttribute('aria-pressed',String(!isEIM()));
 $('eimMethod').setAttribute('aria-pressed',String(isEIM()));
 for(const el of document.querySelectorAll('.two-d [data-vector]'))el.hidden=isEIM();
 for(const el of document.querySelectorAll('.two-d [data-eim]'))el.hidden=!isEIM();
 $('paddingLabel').textContent=isEIM()?'Display padding':'Cladding padding';
 $('modesTitle2d').textContent=isEIM()?'Estimated modes':'Calculated modes';
 $('component').closest('.field-controls').classList.toggle('eim-controls',isEIM());
 $('modeFilter').value=filters.modeFilter||'all';
 $('polarizationFilter').value=filters.polarizationFilter||'all';
 refresh();
}
for(const next of ['vector','eim'])$(next+'Method').onclick=()=>{
 if(method===next)return;
 method=next;
 writeMethod();
 updateMethod();
};
function failure(message){
 clearResult('Calculation failed.');
 selectResult('Results');
 $('warnings2d').textContent=message;
 $('results2d').textContent='No result.';
 $('map2d').textContent='No field available.';
}
$('solve2d').onclick=()=>{
 let v,config;
 try{v=projectInputs();config=isEIM()?{...v,materials:undefined}:vectorConfig(v);}catch(e){$('limits').textContent=e.message;return;}
 clearResult(isEIM()?'Calculating the effective-index modes. You can cancel.':'Calculating full-vector modes. You can cancel.');
 $('limits').textContent='';
 $('results2d').textContent='Calculating…';
 emptyField('Calculating the field…');
 $('solve2d').disabled=true;
 $('cancel2d').disabled=false;
 cache.delete(method);
 try{
  const active=worker=new Worker(isEIM()?'finite2d-eim-worker.js?v=47':'finite2d-worker.js?v=7',{type:'module'});
  active.onmessage=({data})=>{
   if(worker!==active)return;
   stop();
   if(data.error)return failure(data.error);
   const entry={v,key:settingsKey(v),result:data.result};
   cache.set(method,entry);
   if(entry.key===settingsKey(vals())){
     displaySolution(entry);
     selectResult('Field');
   }
   else refresh();
  };
  active.onerror=e=>{if(worker===active)failure(e.message||'The solver could not be loaded.');};
  active.postMessage(config);
 }catch(e){failure(e.message);}
};
$('cancel2d').onclick=()=>clearResult('Calculation cancelled.');
$('open2dParams').onclick=()=>{document.body.classList.add('editing2d');window.scrollTo(0,0);$('reset2d').focus();};
$('apply2dParams').onclick=()=>{document.body.classList.remove('editing2d');window.scrollTo(0,0);$('open2dParams').focus();};
$('solve2dMain').onclick=()=>$('solve2d').click();
$('cancel2dMain').onclick=()=>$('cancel2d').click();
const syncMobileActions=()=>{
 $('solve2dMain').disabled=$('solve2d').disabled;
 $('cancel2dMain').disabled=$('cancel2d').disabled;
 $('status2dMain').textContent=$('status2d').textContent;
 $('status2dMain').className=$('status2d').className;
 $('mobile2dError').textContent=$('limits').textContent;
};
const actionObserver=new MutationObserver(syncMobileActions);
for(const id of ['solve2d','cancel2d','status2d','limits'])actionObserver.observe($(id),{attributes:true,childList:true,subtree:true,characterData:true});
syncMobileActions();
for(const id of fields)$(id).addEventListener('input',refresh);
$('eimFamily').onchange=()=>{
 $('polarizationFilter').value='all';
 refresh();
};
$('mode2d').onchange=show;$('modeFilter').onchange=updateModeOptions;$('polarizationFilter').onchange=updateModeOptions;$('component').onchange=show;setSource(location.hash);

export function agentResults2D(){
 if(!result||!solved)throw Error('Solve the 2D modes first.');
 return {schema:'ssh-modes-v1',model:'2d',method,settings:solved,units:{length:'µm',neff:'dimensionless',fraction:'fraction'},
   selected:$('mode2d').value===''?null:Number($('mode2d').value),warnings:[$('warnings2d').textContent].filter(Boolean),
   modes:result.modes.map((m,i)=>({index:i,neff:m.neff,polarization:m.polarization,parity:m.parity??null,residual:m.residual??null,localization:m.localization}))};
}
export function agentConfigure2D(input){
 const allowed=new Set([...fields,'family']);
 for(const [key,value] of Object.entries(input)){
  if(!allowed.has(key))throw Error('Unsupported 2D parameter '+key+'.');
  if(key==='family'?!['both','quasi-TE','quasi-TM'].includes(value):!Number.isFinite(value))
   throw Error('Invalid 2D parameter '+key+'.');
  if(['nh','nl','nc'].includes(key)&&materials?.[key])throw Error('Remove the assigned material before changing '+key+' directly.');
 }
 const before=Object.fromEntries(fields.map(k=>[k,readParameter($(k))]));
 const oldFamily=$('eimFamily').value;
 try{
  for(const [key,value] of Object.entries(input)){
   if(key==='family')$('eimFamily').value=value;else setParameter($(key),value,true);
  }
  const v=projectInputs();
  refresh();
  return {model:'2d',method,settings:v,units:{length:'µm'}};
 }catch(error){
  for(const [key,value] of Object.entries(before))setParameter($(key),value,true);
  $('eimFamily').value=oldFamily;
  throw error;
 }
}
export function agentSolve2D(){
 if(worker)throw Error('A calculation is already running.');
 return new Promise((resolve,reject)=>{
  const button=$('solve2d');
  const observer=new MutationObserver(()=>{
   if(button.disabled)return;
   observer.disconnect();
   try{resolve(agentResults2D());}catch(error){reject(Error($('limits').textContent||$('warnings2d').textContent||error.message));}
  });
  observer.observe(button,{attributes:true,attributeFilter:['disabled']});
  button.click();
  if(!button.disabled){observer.disconnect();reject(Error($('limits').textContent||'Could not start the calculation.'));}
 });
}
export const agentScan2D=updateScan;
$('json2d').onclick=()=>downloadFile('ssh-2d-modes.json',JSON.stringify(agentResults2D(),null,2),'application/json');


