import {builtins} from './material-laws.js?v=54';
import {hasLibrary,describeLibrary,lockedIndex} from './materials-2d.js?v=54';
import {fit2D} from './design2d-fit.js?v=54';
import {designControls,designReport} from './design2d-view.js?v=54';
import {rowsCSV,sharedCell} from './design-project.js?v=54';
import {period,spectrum,finiteModes,classifyFiniteMode} from './physics.js?v=9';
import {formatResult as fmt,readParameter,setParameter} from './parameter-input.js?v=2';
import {structureSvg,fieldSvg,fieldFromPng,meshSize,vectorConfig,dominantComponent} from './finite2d-common.js?v=53';
import {classifyLocalization} from './finite2d-classify.js?v=47';
import {makeSession,atLambda,sweep} from './dispersion2d-run.js?v=54';
import {minOverlap,minMargin,maxResidual} from './dispersion2d-physics.js?v=48';

const names={eim:'Effective index method (EIM)',vector:'Full-vector calculation'};
const lengths=['lambda','height','padding','d1','d2','d3','dx','dz'];
const parameters=[...lengths,'n','nh','nl','nc','target','count'];
const nitridePair={
  nh:builtins.find(m=>m.id==='nitride'),
  nl:builtins.find(m=>m.id==='silica')
};
function initial({p,n,lambda,mode}){
  let target=mode?.neff;
  if(!Number.isFinite(target)&&Number.isFinite(lambda)&&lambda>0&&p.nh>p.nl&&Number.isInteger(n)&&n>=1&&n<=40&&[p.d1,p.d2,p.d3].every(x=>x>0)){
    const f=period(p)/lambda,spec=spectrum(p,f);
    const edge=finiteModes(p,f,n).find(m=>classifyFiniteMode(p,f,n,m,spec).kind==='edge-localized');
    target=edge?.x/f;
  }
  return {n,lambda:lambda/1000,d1:p.d1/1000,d2:p.d2/1000,d3:p.d3/1000,
    materials:p.materials,nh:p.nh,nl:p.nl,nc:p.nc,height:.8,padding:1,dx:.02,dz:.02,count:4,
    target:Number.isFinite(target)?target:(p.nh+p.nl)/2,family:'both'};
}
const number=(key,label,min,max,step='any')=>`<label><span>${label}</span>
  <input id="sw-${key}" type="number" required min="${min}" max="${max}" step="${step}"></label>`;
const axis=c=>c[0]+'<sub>'+c[1]+'</sub>';
const layout=`
  <button id="sw-exit" class="sw-link">All design tools</button>
  <h1 id="sw-title" tabindex="-1">Calculate mode dispersion</h1>
  <ol class="sw-steps"><li>1. Waveguide</li><li>2. Mode and sweep</li><li>3. Dispersion</li></ol>
  <p id="sw-origin" hidden></p>
  <fieldset id="sw-inputs">
    <div id="sw-setup" class="sw-split">
      <section>
        <div class="sw-grid">
          <label>Starting model<select id="sw-model"><option value="matched">1D semi-infinite edge</option><option value="finite">1D finite waveguide</option><option selected value="2d">2D finite waveguide</option></select></label>
          <label>Mode solver<select id="sw-method"><option value="eim">${names.eim}</option><option value="vector">${names.vector}</option></select></label>
        </div>
        <p id="sw-methodHint"></p>
        <h2>Cross-section</h2>
        <div class="sw-grid sw-three">
          ${number('lambda','Centre λ (nm)',200,1e6)}
          ${number('n','Cells N',1,40,1)}
          ${number('height','Height (nm)',50,1e6)}
          ${number('d1','Spacer d<sub>1</sub> (nm)',10,10000)}
          ${number('d2','Film d<sub>2</sub> (nm)',10,10000)}
          ${number('d3','Gap d<sub>3</sub> (nm)',10,10000)}
        </div>
        <h2>Materials</h2>
        <label>Refractive indices<select id="sw-material"><option value="constant">Constant across the sweep</option><option value="nitride">Si₃N₄ films and SiO₂ spacers (Sellmeier)</option></select></label>
        <div class="sw-grid sw-three">
          ${number('nh','Film index',1,4.2)}${number('nl','Spacer index',1,4.2)}${number('nc','Cladding index',1,4.2)}
        </div>
        <label class="sw-check"><input id="sw-linked" type="checkbox"> Use the spacer material for the cladding</label>
        <p id="sw-materialHint"></p>
      </section>
      <section>
        <h2>Finite waveguide</h2>
        <div id="sw-structure" class="sw-map"></div>
        <div class="sw-legend"><span>Film</span><span>Spacer</span><span>Cladding</span></div>
        <h2>Mode search at the centre wavelength</h2>
        <div class="sw-grid">
          ${number('target','Target n<sub>eff</sub>',1,4.2)}
          ${number('count','Candidate modes',1,20,1)}
          <label id="sw-familyLabel">Polarization<select id="sw-family"><option value="both">Both families</option><option>quasi-TE</option><option>quasi-TM</option></select></label>
          ${number('padding','Cladding padding (nm)',200,1e5)}
          ${number('dz','Lateral Δz (nm)',.1,1e6)}
          ${number('dx','Vertical Δx (nm)',.1,1e6)}
        </div>
        <p id="sw-mesh"></p>
        <p>The target centres the search. We select the mode from its field profile in the next step. Include nearby modes so that we can distinguish branches during the sweep.</p>
      </section>
    </div>
    <div id="sw-select" class="sw-split" hidden>
      <section>
        <h2 id="sw-reference"></h2>
        <label>Reference mode<select id="sw-mode"></select></label>
        <p id="sw-local"></p><p id="sw-match"></p>
        <div id="sw-targetControls"></div>
        <div id="sw-sweepControls"><h2>Wavelength sweep</h2>
        <div class="sw-grid">${number('span','Full span (nm)',.000001,1e6)}${number('points','Samples (odd)',5,201,2)}</div>
        <p id="sw-range"></p>
        <p>We start at the centre and follow the field towards shorter and longer wavelengths. If the overlap becomes too small or two modes are hard to distinguish, we stop in that direction.</p>
        </div>
        <details><summary>How we track the mode</summary><p>We search near the predicted effective index and compare each candidate with the previous field. We require a squared normalized overlap of at least ${minOverlap} and a lead of at least ${minMargin} over the next candidate.</p><p>EIM keeps the polarization and lateral parity fixed. The vector solver compares all three complex electric field components. A close crossing can still be missed if the wavelength step is too large or a nearby mode is absent.</p></details>
      </section>
      <section><h2 id="sw-mapTitle"></h2><div id="sw-field" class="sw-map"></div><p class="sw-scale">Blue −1 &nbsp; White 0 &nbsp; Red +1</p><p id="sw-conditions"></p><p id="sw-warnings"></p>
        <div id="sw-previous" hidden><h2>Field from the preceding design</h2>
          <div class="sw-map" id="sw-previousField"></div><p id="sw-previousSummary"></p></div>
      </section>
      <section id="sw-boundsControls" class="sw-split" hidden></section>
    </div>
  </fieldset>
  <div id="sw-results" hidden></div>
  <div class="design-actions"><button id="sw-back">Back</button><div class="sw-status"><span id="sw-status" role="status"></span><progress id="sw-progress" hidden></progress></div><button id="sw-cancel" hidden>Cancel</button><button id="sw-next" class="primary"></button></div>`;

export function mountDispersion2D(host,{guide,transfer,design=false,continue2D,chartSvg,downloadRows,onExit,on1D,saved}){
  host.innerHTML=layout;
  const $=k=>host.querySelector('#sw-'+k),num=k=>readParameter($(k));
  const from1D=design&&!transfer&&guide.mode&&guide.goal;
  const seed=transfer?.seed;
  let method=transfer?.method||(!from1D&&new URL(location.href).searchParams.get('solver')==='vector'?'vector':'eim');
  const fit=design?designControls($,transfer?.goal??guide.goal,seed):null;
  if(design){
    $('title').textContent='Design for a target dispersion';
    host.querySelectorAll('.sw-steps li')[1].textContent='2. Mode and target';
    host.querySelectorAll('.sw-steps li')[2].textContent='3. Design';
    $('sweepControls').hidden=true;
    $('boundsControls').hidden=false;
    $('span').disabled=$('points').disabled=true;
    $('origin').textContent=seed?'We have kept the fitted dimensions and dispersion target. Choose the mesh, then check which vector mode corresponds to the EIM field.':
      from1D?'We have kept the finite 1D dimensions and dispersion target. The 1D effective index centres the search. Choose the height and identify the corresponding 2D mode from its field.':
      'We can fit the geometry with EIM first and then refine it with the full-vector solver. Both methods also work independently.';
  }
  const start=transfer?.v??initial(guide);
  const importedField=transfer?.component,importedIndex=transfer?.index;
  let imported=!!transfer?.result;
  let centre=transfer?.result,index=transfer?.index??0,step=0,session=null,revision=0,component;
  let library=saved?.library??start.materials??guide.p.materials;
  let v=start,material=transfer?.material??(hasLibrary(library)?'library':'constant'),
    linked=transfer?.linked??(transfer?start.nl===start.nc:!!guide.p.linked);
  const assigned=()=>material==='library'?library:material==='nitride'?nitridePair:undefined;
  function materialOptions(){
    $('material').querySelector('[value="library"]')?.remove();
    if(hasLibrary(library))$('material').add(new Option('Assigned library materials','library'),0);
    $('material').value=material;
  }
  const maps=new Map();
  let report=null,files={};
  const observer=new ResizeObserver(entries=>{
    for(const {target,contentRect:{width}} of entries)if(width&&target.isConnected)
      target.innerHTML=chartSvg(target.chart,width,260);
  });
  const status=(text='',error=false)=>{
    $('status').textContent=text;
    $('status').classList.toggle('sw-error',error);
  };
  function busy(value){
    $('inputs').disabled=value;
    $('next').hidden=value;
    $('cancel').hidden=$('progress').hidden=!value;
    $('progress').removeAttribute('value');
  }
  function stop(){
    revision++;
    session?.stop();
    session=null;
    busy(false);
    status();
  }
  function navigate(next){
    stop();
    step=next;
    observer.disconnect();
    if(step!==2){maps.clear();report=null;files={};$('results').replaceChildren();}
    ['setup','select','results'].forEach((id,i)=>{
      $(id).hidden=i!==step;
      host.querySelectorAll('.sw-steps li')[i].setAttribute('aria-current',step===i?'step':'false');
    });
    $('next').disabled=false;
    $('inputs').hidden=step===2;
    $('origin').hidden=!design||step!==0;
    $('next').textContent=['Find modes','Calculate dispersion','Download CSV'][step];
    if(step===1)showModes();
    $('title').focus({preventScroll:true});
    host.scrollIntoView({block:'start'});
  }
  function updateUrl(){
    const url=new URL(location.href);
    for(const [key,value] of Object.entries({tool:design?'optimize':'dispersion',model:'2d',solver:method}))url.searchParams.set(key,value);
    history.replaceState(null,'',url);
  }
  const scale=k=>lengths.includes(k)?1000:1;
  for(const k of parameters)setParameter($(k),start[k]*scale(k));
  $('method').value=method;
  materialOptions();
  $('family').value=from1D?'quasi-'+guide.p.pol:start.family||'both';
  $('linked').checked=linked;
  $('span').value=40;
  $('points').value=method==='vector'?9:41;
  let manualIndices=['nh','nl','nc'].map(num);
  function rawInputs(){
    const raw=Object.fromEntries(parameters.map(k=>[k,num(k)/scale(k)]));
    raw.family=$('family').value;
    if(material==='library')raw.materials=library;
    return raw;
  }
  function settings(){
    return atLambda(rawInputs(),num('lambda'),material,linked);
  }
  function preview(){
    const eim=method==='eim',sell=material==='nitride';
    $('familyLabel').hidden=!eim;
    for(const k of ['dx','dz']){
      $(k).closest('label').hidden=eim;
      $(k).disabled=eim;
    }
    const managed=[];
    for(const k of ['nh','nl','nc']){
      $(k).disabled=lockedIndex(k,assigned(),linked);
      if($(k).disabled)managed.push(k);
    }
    $('methodHint').textContent=eim?'We solve the fundamental vertical slab mode and use its effective index in the lateral waveguide. This gives a fast estimate for each polarization.':'We solve the vector modes of the entire cross-section on the same mesh at every wavelength. This includes polarization mixing and higher vertical orders.';
    $('materialHint').textContent=material==='library'?
      describeLibrary(library,linked)+' We show the centre indices here and evaluate each material at every sampled wavelength.':
      sell?'The values shown are for the centre wavelength. We update the material indices at each wavelength from 310 to 3700 nm.'+(linked?'':' The independent cladding index stays constant.'):'With fixed material indices, D measures waveguide dispersion alone.';
    $('structure').replaceChildren();
    $('mesh').textContent='';
    status();
    try{
      const s=settings();
      for(const k of managed)setParameter($(k),s[k]);
      if(s.target<=s.nc||s.target>=s.nh)status('For a guided mode, choose a target index between '+fmt(s.nc)+' and '+fmt(s.nh)+'.',true);
      $('structure').replaceChildren(structureSvg(s));
      host.querySelector('.sw-legend span:nth-child(2)').hidden=s.nl===s.nc;
      if(eim){
        $('mesh').textContent='Padding sets the field of view. The slab solutions use open cladding.';
        if(s.nl<s.nc)throw Error('Use the full-vector solver when the cladding index exceeds the spacer index.');
      }else{
        const m=meshSize(s);
        $('mesh').textContent=`${m.nz} × ${m.nx} cells. The outer boundary is closed. Allow enough cladding for the field to decay before it reaches the boundary.`;
        vectorConfig(s);
      }
    }catch(error){
      if(!$('structure').firstChild)for(const k of managed)setParameter($(k),NaN);
      status(error.message,true);
    }
  }
  $('setup').oninput=e=>{
    centre=null;
    imported=false;
    const k=e.target.id.slice(3);
    if(k==='method'){
      method=$('method').value;
      updateUrl();
      if(!$('points').dataset.edited)$('points').value=method==='vector'?9:41;
    }
    if(k==='material'){
      material=$('material').value;
      for(const [i,key] of ['nh','nl','nc'].entries())setParameter($(key),manualIndices[i]);
    }
    if(k==='linked'){
      linked=$('linked').checked;
      if(!linked)setParameter($('nc'),manualIndices[2]);
    }
    const i=['nh','nl','nc'].indexOf(k);
    if(i>=0)manualIndices[i]=num(k);
    preview();
  };
  $('model').onchange=()=>{
    const first=$('model').value==='matched';
    $('model').value='2d';
    try{
      const s=settings(),p={...guide.p,materials:assigned(),linked,nh:s.nh,nl:s.nl,nc:s.nc,d1:num('d1'),d2:num('d2'),d3:num('d3')};
      p.f=period(p)/num('lambda');
      on1D({p,n:s.n,lambda:num('lambda'),uniform:true},first);
    }catch(error){status(error.message,true);}
  };
  function range(){
    const span=num('span'),count=num('points'),l=1000*v.lambda;
    $('range').textContent=span>0&&count>=5?
      `${fmt(l-span/2)} to ${fmt(l+span/2)} nm in steps of ${fmt(span/(count-1))} nm.`+
      (method==='vector'?` This requires ${count-1} additional vector solves and may take several minutes.`:''):'Choose a positive span and an odd sample count of at least five.';
  }
  $('points').oninput=()=>{$('points').dataset.edited='true';range();};
  $('span').oninput=range;
  const conditions=()=>names[method]+', '+v.n+' cells, '+fmt(1000*v.height)+' nm high. '+
    (material==='library'?describeLibrary(library,linked):material==='constant'?'Fixed material indices.':'Sellmeier dispersion for the films and spacers.'+(linked?' The cladding follows the spacer.':' Fixed cladding index.'))+
    (method==='vector'?` Mesh of ${meshSize(v).nz} × ${meshSize(v).nx} cells.`:' Fundamental vertical order.');
  function showModes(){
    $('reference').textContent='Modes at '+fmt(1000*v.lambda)+' nm';
    $('mode').replaceChildren();
    centre.modes.forEach((m,i)=>{
      m.localization??=classifyLocalization(m,centre.xEdgesUm,centre.yEdgesUm,v.n*period(v),v.height,v.n);
      const label=[m.polarization,m.parity,m.localization.kind].filter(Boolean).join(', ');
      $('mode').add(new Option(`${i+1}. ${fmt(m.neff)} (${label})`,i));
    });
    if(index<0)$('mode').add(new Option('Select the corresponding mode','-1'),0);
    $('mode').value=String(index);
    fit?.configure(v,method);
    $('conditions').textContent=conditions();
    $('warnings').textContent=[...(centre.warnings||[]),v.count===1?'Only one mode was requested. Increase the candidate count to check for competing modes.':''].join(' ');
    showField();
    range();
  }
  function showField(){
    if(index<0){
      $('mapTitle').textContent='Candidate field';
      $('field').textContent='Choose a reference mode to inspect its field.';
      $('local').textContent='';
      $('next').disabled=true;
      return;
    }
    $('next').disabled=false;
    const m=centre.modes[index];
    component=imported&&index===importedIndex&&importedField&&method==='vector'
      ?importedField:dominantComponent(m);
    $('mapTitle').innerHTML='Normalized '+axis(component)+' field';
    $('field').replaceChildren(fieldSvg(v,centre,index,component));
    $('local').textContent='Effective index '+fmt(m.neff)+'. '+m.localization.reason+
      (Number.isFinite(m.residual)?' Vector residual '+fmt(m.residual)+'.':'');
  }
  $('mode').onchange=()=>{index=Number($('mode').value);showField();status();};

  function results({rows,zeros,warnings}){
    const mid=rows[(rows.length-1)/2],valid=rows.filter(r=>Number.isFinite(r.neff));
    const estimates=rows.filter(r=>Number.isFinite(r.D));
    $('results').innerHTML=`
      <section>
        <h2>Mode ${index+1} at ${fmt(mid.lambda)} nm</h2>
        <p id="sw-summary"></p>
        <div class="sw-values"><span>n<sub>eff</sub> = ${fmt(mid.neff)}</span><span>n<sub>g</sub> = ${fmt(mid.ng)}</span><span>D = ${fmt(mid.D)} fs/(nm cm)</span></div>
        <p id="sw-zeros"></p><p id="sw-notices"></p>
      </section>
      <div class="sw-charts"></div>
      <section class="sw-split">
        <div><h2>Field along the branch</h2><label>Wavelength (nm)<select id="sw-sample"></select></label>
        <p id="sw-sampleInfo"></p><p>Each map shows the real part of ${axis(component)}, normalized to its peak magnitude. The overall sign can change between solves.</p></div>
        <div><div class="sw-map" id="sw-sampleField"></div><p class="sw-scale">Blue −1 &nbsp; White 0 &nbsp; Red +1</p></div>
      </section>
      <details class="sw-notes"><summary>How we calculate dispersion and interpret the curves</summary>
        <p>We differentiate the unrounded effective indices with respect to the vacuum wavelength. The group index is n<sub>g</sub> = n<sub>eff</sub> − λ dn<sub>eff</sub>/dλ. The dispersion parameter is D = −(λ/c) d²n<sub>eff</sub>/dλ². Positive D corresponds to anomalous dispersion.</p>
        <p>Each derivative uses five consecutive samples. Near either end we shift the window, so the first and last estimates are more sensitive to numerical error. We interpolate zero crossings only between adjacent resolved values.</p>
        <p>Overlap compares each field with its neighbour towards the centre. The reference itself has no overlap value. A high overlap helps identify the mode but cannot establish the accuracy of the second derivative.</p>
        <p>${method==='vector'?'Check the mesh, cladding padding and wavelength spacing before interpreting small values of D. We exclude vector modes with a residual above '+fmt(maxResidual)+'.':'The vertical slab approximation omits higher vertical orders and polarization mixing. Near a crossing or cutoff, check the branch with the full-vector solver.'}</p>
      </details>`;
    $('summary').textContent=[mid.polarization,mid.parity,centre.modes[index].localization.kind].filter(Boolean).join(', ')+'. '+conditions();
    $('zeros').textContent=!estimates.length?'We need five consecutive resolved indices to calculate dispersion.':
      zeros.length?'Estimated zero-dispersion wavelength'+(zeros.length>1?'s are ':' is ')+zeros.map(x=>fmt(x)+' nm').join(', ')+'.':
      'No isolated zero of D was resolved in the sampled range.';
    $('notices').textContent=`Tracked ${valid.length} of ${rows.length} wavelengths. `+warnings.join(' ');
    $('notices').classList.toggle('sw-error',valid.length<rows.length);
    const domain=[rows[0].lambda,rows.at(-1).lambda];
    for(const [key,title,ylabel,color] of [
      ['neff','Effective index','n_eff','#0072b2'],['D','Dispersion','D (fs/(nm cm))','#b45309'],
      ['ng','Group index','n_g','#0072b2'],['overlap','Mode tracking','Squared field overlap','#745195']
    ]){
      const panel=document.createElement('section');
      panel.innerHTML='<h2>'+title+'</h2><div class="sw-plot"></div>';
      const node=panel.lastChild;
      node.chart={title,xlabel:'Wavelength (nm)',ylabel,series:[{color,continuous:true,dots:true,xDomain:domain,
        data:rows.map(r=>[r.lambda,r.index<0?null:r[key]])}]};
      host.querySelector('.sw-charts').append(panel);
      if(key==='overlap'&&valid.length>1){
        node.chart.series.unshift({color:'#667788',dash:true,continuous:true,data:domain.map(x=>[x,minOverlap])});
        panel.insertAdjacentHTML('beforeend','<p>Each point compares neighbouring fields. The dashed line marks the minimum accepted overlap. The centre wavelength is the reference.</p>');
      }
      observer.observe(node);
    }
    for(const r of valid)$('sample').add(new Option(fmt(r.lambda),String(r.lambda)));
    $('sample').value=String(mid.lambda);
    $('sample').onchange=()=>{
      const r=valid.find(r=>r.lambda===Number($('sample').value));
      $('sampleField').replaceChildren(maps.get(r.lambda));
      $('sampleInfo').innerHTML=`n<sub>eff</sub> = ${fmt(r.neff)}, n<sub>g</sub> = ${fmt(r.ng)}, D = ${fmt(r.D)} fs/(nm cm). ${r.derivativeNote}`;
    };
    $('sample').onchange();
    files.rows=rows.map(({lambda,D,index,target,...r})=>({
      wavelength_nm:lambda,neff:r.neff,ng:r.ng,D_fs_per_nm_cm:D,mode_number:index<0?null:index+1,
      ...r,search_target:target,solver:method,material,linked_cladding:linked,cells:v.n,
      ...Object.fromEntries(lengths.slice(1).filter(k=>method==='vector'||!['dx','dz'].includes(k)).map(k=>[k+'_nm',1000*v[k]])),
      requested_modes:v.count,reference_nm:mid.lambda,reference_mode:mid.index+1
    }));
    $('next').onclick=()=>downloadRows('dispersion-2d-'+method+'.csv',files.rows);
  }

  function displayReport(output,goal){
    report={output,goal};
    if(design)files=designReport({$,output,method,material,linked,goal,seed,observer,downloadRows,continue2D});
    else results(output);
  }

  async function run(){
    const panel=step===0?$('setup'):$('select');
    for(const el of panel.querySelectorAll('input'))if(!el.reportValidity())return;
    if(!step&&centre){navigate(1);return;}
    let current=++revision;
    try{
      busy(true);
      session=makeSession(method);
      if(!step){
        v=settings();
        if(!(v.target>v.nc&&v.target<v.nh))throw Error('Choose a target index between the cladding and film indices.');
        structureSvg(v);
        status('Solving the modes at '+fmt(v.lambda*1000)+' nm…');
        const result=await session.solve(v);
        if(current!==revision)return;
        if(!result.modes.length)throw Error('No guided modes were found. Try a different target index or search for more candidates. '+(result.warnings||[]).join(' '));
        centre=result;
        index=fit?.suggest(result)??0;
        navigate(1);
      }else if(design){
        const goal=fit.goal();
        const output=await fit2D({session,method,v,material,linked,centre,index,goal,
          onProgress:({trial,budget,lambda,done,total,bestScore})=>{
            $('progress').max=budget*total;
            $('progress').value=(trial-1)*total+done;
            status('Design '+trial+' of up to '+budget+'. '+done+' of '+total+' wavelengths processed ('+fmt(lambda)+' nm).'+
              (Number.isFinite(bestScore)?' Best error so far '+fmt(bestScore)+' fs/(nm cm).':''));
          }
        });
        if(current!==revision)return;
        navigate(2);
        current=revision;
        displayReport(output,goal);
      }else{
        const span=num('span'),points=num('points');
        if(1000*v.lambda-span/2<200||1000*v.lambda+span/2>1e6)throw Error('Keep the entire sweep between 200 and 1,000,000 nm.');
        maps.clear();
        const output=await sweep({session,method,v,material,linked,centre,index,span,points,
          onProgress:({done,total,lambda})=>{
            $('progress').max=total;
            $('progress').value=done;
            status(`Processed ${done} of ${total} wavelengths. Last sample at ${fmt(lambda)} nm.`);
          },
          // Keep the rendered maps, never a full vector eigensystem per wavelength.
          onMode:({lambda,v,result,index})=>maps.set(lambda,fieldSvg(v,result,index,component))
        });
        if(current!==revision)return;
        navigate(2);
        current=revision;
        displayReport(output);
      }
    }catch(error){
      if(current!==revision)return;
      if(step===2)navigate(1);
      else stop();
      maps.clear();
      status(error.message,true);
    }
  }
  $('cancel').onclick=()=>{stop();maps.clear();status('Calculation cancelled.');};
  $('exit').onclick=onExit;
  $('back').onclick=()=>{
    if(!step)return onExit();
    navigate(step-1);
    $('next').onclick=run;
    if(!step)preview();
  };
  $('next').onclick=run;
  transfer=null;
  updateUrl();
  navigate(centre&&saved?.step!==0?1:0);
  preview();
  if(saved){
    manualIndices=saved.manualIndices;
    for(const el of $('select').querySelectorAll('input[id],select[id]')){
      const item=saved.inputs[el.id];
      if(!item)continue;
      if(el.type==='checkbox')el.checked=item.value;
      else if(el.type==='number')setParameter(el,item.value);
      else el.value=item.value;
      if(item.custom)el.dataset.custom=item.custom;
      if(item.edited)el.dataset.edited=item.edited;
    }
    if(step===1){
      fit?.configure(v,method);
      range();
      if(seed)fit?.suggest(centre);
    }
    if(saved.report){
      navigate(2);
      for(const {lambda,png,label} of saved.maps)maps.set(lambda,fieldFromPng(v,png,label));
      displayReport(saved.report.output,saved.report.goal);
      if(!design&&saved.sample){$('sample').value=saved.sample;$('sample').onchange();}
    }
  }
  const dispose=()=>{stop();observer.disconnect();maps.clear();host.replaceChildren();};
  dispose.currentGuide=()=>{
    const best=report?.output.best;
    let cell=best?.v??v;
    if(!step){
      try{cell=settings();}
      catch(error){
        // The user can open Materials to replace an out-of-range model.
        // Keep the requested wavelength and use manual indices only as a
        // starting point for the assignment dialog. Saving still calls settings().
        if(!assigned())throw error;
        cell=rawInputs();
        for(const [i,k] of ['nh','nl','nc'].entries())if(!Number.isFinite(cell[k]))cell[k]=manualIndices[i];
        if(linked)cell.nc=cell.nl;
      }
    }
    const mode=best?best.centre.modes[best.index]:centre?.modes[index];
    const family=mode?.polarization||cell.family;
    const pol=family==='quasi-TE'?'TE':family==='quasi-TM'?'TM':guide.p.pol;
    const p={nh:cell.nh,nl:cell.nl,nc:cell.nc,linked,pol,materials:assigned(),d1:1000*cell.d1,d2:1000*cell.d2,d3:1000*cell.d3};
    return sharedCell({p,n:cell.n,lambda:1000*cell.lambda});
  };
  dispose.applyMaterials=next=>{
    const {p,n,lambda}=next,best=report?.output.best?.v;
    guide=next;
    library=p.materials;
    material=hasLibrary(library)?'library':'constant';
    linked=!!p.linked;
    manualIndices=[p.nh,p.nl,p.nc];
    if(best)setParameter($('height'),1000*best.height);
    for(const [k,x] of Object.entries({n,lambda,d1:p.d1,d2:p.d2,d3:p.d3,nh:p.nh,nl:p.nl,nc:p.nc}))
      setParameter($(k),x);
    if(!(num('target')>p.nc&&num('target')<p.nh))
      setParameter($('target'),(p.nh+Math.max(p.nc,p.nl))/2);
    $('linked').checked=linked;
    materialOptions();
    imported=false;
    centre=null;
    index=0;
    navigate(0);
    $('next').onclick=run;
    preview();
  };
  dispose.capture=()=>{
    if(session)throw Error('Wait for the 2D calculation to finish or cancel it before saving.');
    const start=step?v:settings(),shared=dispose.currentGuide();
    const inputs={};
    for(const el of $('select').querySelectorAll('input[id],select[id]')){
      const value=el.type==='checkbox'?el.checked:el.type==='number'?readParameter(el):el.value;
      inputs[el.id]={value,custom:el.dataset.custom,edited:el.dataset.edited};
    }
    const savedMaps=report?[...maps].map(([lambda,svg])=>({
      lambda,png:svg.querySelector('image').getAttribute('href'),label:svg.getAttribute('aria-label')
    })):[];
    const transfer={v:start,material,linked,method,result:centre,index,component,seed};
    return {
      guide:shared,
      settings:{sweep:{guide,design,transfer,step,manualIndices,inputs,report,maps:savedMaps,library,sample:$('sample')?.value}},
      csv:Object.entries(files).map(([name,rows])=>({name:'dispersion-2d-'+name+'.csv',text:rowsCSV(rows)})),
      note:(design?'2D dispersion design':'2D dispersion')+' with '+names[method]+'. '+
        (assigned()?describeLibrary(assigned(),linked):'Fixed material indices.')+' The project keeps the height and solver settings.'
    };
  };
  return dispose;
}
