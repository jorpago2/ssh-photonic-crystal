import {describeLibrary} from './materials-2d.js?v=54';
import {plan2D} from './design2d-fit.js?v=54';
import {matchGeometry} from './design2d-match.js?v=49';
import {fieldSvg,dominantComponent,meshSize} from './finite2d-common.js?v=48';
import {classifyLocalization} from './finite2d-classify.js?v=47';
import {formatResult as fmt,readParameter,setParameter} from './parameter-input.js?v=2';

const dimensions={d2:'Film d<sub>2</sub>',d3:'Gap d<sub>3</sub>',d1:'Spacer d<sub>1</sub>',height:'Height'};
const keys=Object.keys(dimensions);
const units='fs/(nm cm)';
const methodName=m=>m==='vector'?'Full vector':'EIM';
const input=(key,label,min='',step='any')=>`<label>${label}<input type="number" required id="sw-${key}" min="${min}" step="${step}"></label>`;
const targetForm=`
  <h2>Dispersion target</h2>
  <div class="sw-grid">
    ${input('desired','Target D ['+units+']')}
    ${input('tol','Allowed error ['+units+']',0)}
    <label>Apply the target at<select id="sw-objective"><option value="point">Centre wavelength</option><option value="band">Wavelength band</option></select></label>
    ${input('band','Full bandwidth (nm)',.000001)}
    ${input('delta','Wavelength step (nm)',.000001)}
  </div>
  <p>Positive D gives anomalous dispersion. For normal dispersion we use a negative value. A target of zero minimizes |D|. Check the spectrum for a sign change if you need a zero crossing.</p>`;
const boundsForm=`
  <div><h2>Dimensions to adjust</h2>
  <div class="sw-bounds">
    <strong>Vary</strong><strong>Min (nm)</strong><strong>Max (nm)</strong>
    ${keys.map(k=>`<label class="sw-check"><input id="sw-vary-${k}" type="checkbox"><span>${dimensions[k]}</span></label>
      ${['lo','hi'].map(side=>`<input id="sw-${side}-${k}" type="number" step="any" required min="${k==='height'?50:10}" max="${k==='height'?1e6:10000}" aria-label="${side==='lo'?'Minimum':'Maximum'} ${k} (nm)">`).join('')}`).join('')}
  </div>
  <p>We start with the dimer dimensions. In a finite 2D waveguide the spacer and height can also shift D. Unchecked dimensions stay at their starting values.</p></div>
  <div><h2>Search settings</h2>
  <div class="sw-grid">
    <label>Calculation<select id="sw-action"><option value="fit">Adjust dimensions</option><option value="check">Evaluate only</option></select></label>
    ${input('budget','Maximum designs to test',2,1)}
  </div>
  <p id="sw-cost"></p>
  <details><summary>How the search works</summary>
    <p>For each geometry we identify the mode by field overlap and follow it in wavelength. We estimate D from five neighbouring effective indices. Two additional wavelengths on each side keep every derivative in the target range centred.</p>
    <p>Across a band we minimize the largest absolute error at the sampled wavelengths. A missing branch invalidates that trial. The local search stops when the target is met, the search ends or the calculation limit is reached.</p>
  </details></div>`;

// Keep manual bounds when revisiting a step. Only untouched defaults follow
// changes to the starting dimensions.
export function designControls($,saved,seed){
  $('targetControls').innerHTML=targetForm;
  $('boundsControls').innerHTML=boundsForm;
  $('objective').value=saved?.band>0?'band':'point';
  const set=(k,x)=>setParameter($(k),x);
  set('desired',Number.isFinite(saved?.target)?saved.target:0);
  set('tol',saved?.tolerance??.1);
  set('band',saved?.band||40);
  set('delta',saved?.step??5);
  for(const k of keys){
    const bounds=saved?.bounds?.[k];
    $('vary-'+k).checked=saved?.bounds?!!bounds&&bounds[0]<bounds[1]:['d2','d3'].includes(k);
    if(bounds&&bounds[0]<bounds[1]){
      set('lo-'+k,bounds[0]);set('hi-'+k,bounds[1]);
      $('vary-'+k).dataset.custom='1';
    }
  }
  let settings,solver;
  const n=k=>readParameter($(k));
  function goal(){
    const check=$('action').value==='check';
    const bounds={};
    for(const k of keys)if($('vary-'+k).checked)bounds[k]=[n('lo-'+k),n('hi-'+k)];
    return {target:n('desired'),tolerance:n('tol'),band:$('objective').value==='band'?n('band'):0,
      step:n('delta'),budget:check?1:n('budget'),bounds};
  }
  function update(){
    const point=$('objective').value==='point',check=$('action').value==='check';
    $('band').closest('label').hidden=$('band').disabled=point;
    $('budget').disabled=check;
    for(const k of keys){
      $('vary-'+k).disabled=check;
      for(const side of ['lo','hi'])$(side+'-'+k).disabled=check||!$('vary-'+k).checked;
    }
    $('next').textContent=check?'Evaluate design':'Fit dispersion';
    try{
      const g=goal(),plan=plan2D(g),l=1000*settings.lambda;
      const where=point?fmt(l)+' nm':`${plan.inBandPoints} wavelengths from ${fmt(l-g.band/2)} to ${fmt(l+g.band/2)} nm`;
      $('cost').textContent=`We test the target at ${where}. Each design needs ${plan.points} wavelengths spaced by ${fmt(plan.step)} nm, including the extra samples for differentiation.`+
        (solver==='vector'?' Full-vector searches can take several minutes per design. Evaluate only checks the starting geometry.':'');
    }catch(error){$('cost').textContent=error.message;}
  }
  for(const key of ['targetControls','boundsControls'])$(key).oninput=e=>{
    const id=e.target.id.slice(3);
    if(id==='budget')$('budget').dataset.custom='1';
    const k=id.split('-')[1];
    if(keys.includes(k))$('vary-'+k).dataset.custom='1';
    update();
  };
  function configure(v,method){
    settings=v;
    if(solver!==method&&!$('budget').dataset.custom)set('budget',method==='vector'?5:25);
    solver=method;
    for(const k of keys)if(!$('vary-'+k).dataset.custom){
      const size=1000*v[k];
      set('lo-'+k,Math.max(k==='height'?50:10,size*.8));
      set('hi-'+k,Math.min(k==='height'?1e6:10000,size*1.2));
    }
    update();
  }
  function suggest(result){
    if(!seed)return 0;
    const match=matchGeometry(seed.centre,seed.index,result);
    const previous=seed.centre.modes[seed.index];
    $('previous').hidden=false;
    $('previousField').replaceChildren(fieldSvg(seed.v,seed.centre,seed.index,dominantComponent(previous)));
    $('previousSummary').textContent=`${methodName(seed.method)} reference at ${fmt(seed.v.lambda*1000)} nm, ${previous.polarization}, effective index ${fmt(previous.neff)}. D = ${fmt(seed.D)} ${units}.`;
    $('match').textContent=match.index<0?
      'No reliable automatic match. '+match.reason+' Compare the fields and select a mode explicitly, or go back and change the search index or candidate count.':
      `Mode ${match.index+1} is the closest field match (squared overlap ${fmt(match.overlap)}). Check its polarization and field pattern before continuing. The overall field sign is arbitrary.`;
    return match.index;
  }
  return {configure,goal,suggest};
}

function locationOf(r){
  const m=r.centre.modes[r.index],v=r.v;
  return classifyLocalization(m,r.centre.xEdgesUm,r.centre.yEdgesUm,v.n*(v.d1+2*v.d2+v.d3),v.height,v.n).kind;
}
const comparison=(label,before,after)=>`<tr><th scope="row">${label}</th><td>${before}</td><td>${after}</td></tr>`;
const legend=`<p class="sw-fit-legend"><span>Starting design</span><span>Best design</span><span>Target</span></p>`;
export function designReport({$,output,method,material,linked,goal,seed,observer,downloadRows,continue2D}){
  const {initial,best,met,history}=output,v=best.v,mode=best.centre.modes[best.index];
  const checked=goal.budget===1,point=!goal.band;
  const l=1000*v.lambda,range=point?fmt(l)+' nm':fmt(l-goal.band/2)+'–'+fmt(l+goal.band/2)+' nm';
  const heading=met?(point?'Target met at the centre wavelength':'Target met at every sampled wavelength'):
    (checked?'Starting design outside tolerance':'Best design outside tolerance');
  const rejected=history.filter(r=>!Number.isFinite(r.score)).length;
  const imported=seed&&seed.method!==method;
  $('results').innerHTML=`
    <section>
      <h2>${heading}</h2>
      <div class="sw-values"><span>Target D = ${fmt(goal.target)} ± ${fmt(goal.tolerance)} ${units}</span><span>${range}</span></div>
      <p>${methodName(method)} gave ${point?'an absolute error':'a maximum sampled error'} of <strong>${fmt(best.score)} ${units}</strong>. ${checked?'We evaluated the supplied geometry without changing it.':`We tested ${history.length} geometries and rejected ${rejected}.${met?'':' A local search can miss other solutions.'}`}</p>
      ${imported?`<p>The earlier ${methodName(seed.method)} design gave D = ${fmt(seed.D)} ${units} at ${fmt(seed.v.lambda*1000)} nm. The results below use ${methodName(method)} throughout.</p>`:''}
      <p id="sw-fitWarnings"></p>
    </section>
    <div class="sw-split sw-fit-results">
      <section>
        <h2>${methodName(method)} at ${fmt(l)} nm</h2>
        <table><thead><tr><th>Quantity</th><th>Start</th><th>${checked?'Evaluated':'Best'}</th></tr></thead><tbody>
          ${keys.map(k=>comparison(dimensions[k]+' (nm)',fmt(1000*initial.v[k]),fmt(1000*v[k]))).join('')}
          ${comparison('n<sub>eff</sub>',fmt(initial.neff),fmt(best.neff))}
          ${comparison('D ['+units+']',fmt(initial.D),fmt(best.D))}
          ${comparison('Max. error ['+units+']',fmt(initial.score),fmt(best.score))}
          ${comparison('Localization',locationOf(initial),locationOf(best))}
        </tbody></table>
        <p>${v.n} cells. <span id="sw-fitMaterials"></span> ${method==='vector'?`The final mesh has ${meshSize(v).nz} × ${meshSize(v).nx} cells. Check mesh and wavelength spacing before interpreting small changes in D.`:'EIM retains the fundamental vertical order. The vector solution can shift the dispersion and mix polarizations.'}</p>
      </section>
      <section>
        <h2>${mode.polarization} field at ${fmt(l)} nm</h2>
        <div class="sw-map" id="sw-designedField"></div>
        <p class="sw-scale">Normalized ${dominantComponent(mode)[0]}<sub>${dominantComponent(mode)[1]}</sub> field. Blue −1, white 0, red +1.</p>
      </section>
      <section><h2>Dispersion</h2><div id="sw-fitCurve" class="sw-plot"></div>${legend}
        <p>${point?'Only the centre point enters the objective. The four surrounding samples provide the curvature. Their own D estimates use shifted differentiation windows.':'We test the error at the plotted wavelengths. A finer sweep can reveal deviations between samples.'}</p>
      </section>
      <section><h2>Continue with this geometry</h2>
        ${method==='eim'?' <p>We can now solve the same cross-section with the full-vector method. We compare the field with the EIM estimate before adjusting the dimensions.</p><button id="sw-vector">Continue with full vector</button>':''}
        <p>We can also inspect the full spectrum or use this design as the starting point for another fit.</p>
        <button id="sw-spectrum">Calculate mode dispersion</button>
        <button id="sw-again">Refine this design</button>
        <details><summary>Search history</summary><div class="sw-log"><table><thead><tr><th>Trial</th><th>D at centre</th><th>Max. error</th></tr></thead><tbody id="sw-trials"></tbody></table></div><button id="sw-logCSV">Download search history</button></details>
      </section>
    </div>`;
  $('fitMaterials').textContent=material==='library'?describeLibrary(v.materials,linked):
    material==='constant'?'Fixed material indices.':'Sellmeier dispersion for the films and spacers.';
  const limited=Object.entries(goal.bounds).filter(([k,range])=>range.some(x=>Math.abs(best.v[k]*1000-x)<1e-6)).map(([k])=>k);
  $('fitWarnings').textContent=[!checked&&limited.length?'The best design reached a search limit for '+limited.join(', ')+'.':'',...best.warnings].filter(Boolean).join(' ');
  $('designedField').replaceChildren(fieldSvg(v,best.centre,best.index,dominantComponent(mode)));
  const points=r=>r.rows.filter(row=>point||row.inBand).map(row=>[row.lambda,row.D]);
  const data=points(best),lo=data[0][0],hi=data.at(-1)[0];
  const chart=$('fitCurve');
  chart.chart={title:'Starting and fitted dispersion',xlabel:'Wavelength (nm)',ylabel:'D ('+units+')',series:[
    {data:points(initial),color:'#0072b2',dash:true,continuous:true,xDomain:[lo,hi]},
    {data,color:'#b45309',dots:true,continuous:true},
    {data:point?[[l,goal.target]]:[[lo,goal.target],[hi,goal.target]],color:'#664695',dash:true,dots:true,continuous:true}
  ]};
  observer.observe(chart);
  for(const h of history){
    const tr=$('trials').insertRow();
    for(const x of [h.trial,fmt(h.D),Number.isFinite(h.score)?fmt(h.score):h.reason||'Rejected'])tr.insertCell().textContent=x;
  }
  const context={solver:method,material,linked_cladding:linked,cells:v.n,centre_nm:l,target_D:goal.target,
    tolerance:goal.tolerance,band_nm:goal.band,step_nm:plan2D(goal).step,
    target_met:met,max_error:best.score,polarization:mode.polarization,units:'fs/(nm cm)',padding_nm:v.padding*1000,
    dx_max_nm:method==='vector'?v.dx*1000:null,dz_max_nm:method==='vector'?v.dz*1000:null};
  const trials=history.map(r=>({...context,...r}));
  const rows=best.rows.map((r,i)=>({
    ...context,...Object.fromEntries(keys.map(k=>[k+'_nm',1000*v[k]])),wavelength_nm:r.lambda,in_target:r.inBand,
    start_D:initial.rows[i].D,D:r.D,error:r.inBand?Math.abs(r.D-goal.target):null,neff:r.neff,ng:r.ng,
    nh:r.nh,nl:r.nl,nc:r.nc,search_target:r.target,overlap:r.overlap,residual:r.residual,derivative:r.derivativeNote
  }));
  $('logCSV').onclick=()=>downloadRows('dispersion-design-trials.csv',trials);
  $('next').onclick=()=>downloadRows('dispersion-design-'+method+'.csv',rows);
  const next={v,method,material,linked,result:best.centre,index:best.index,component:dominantComponent(mode)};
  $('spectrum').onclick=()=>continue2D(next,false);
  $('again').onclick=()=>continue2D({...next,goal},true);
  if(method==='eim')$('vector').onclick=()=>continue2D({
    v:{...v,target:mode.neff,count:Math.max(v.count,12)},method:'vector',material,linked,goal,
    seed:{v,method,centre:best.centre,index:best.index,D:best.D}
  },true);
  return {rows,trials};
}
