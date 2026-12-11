import {parameters,keysFor,currentValue,sampleValues,suggestedRange,compatibleAxes} from './scan-input.js?v=59';
import {scanPlot} from './scan-plot.js?v=58';
import {scanMap} from './scan-map.js?v=67';
import {mountContours} from './contour-controls.js?v=67';
import {mountRefiner,nearestMode} from './scan-refine.js?v=67';
import {formatResult as fmt,readParameter,setParameter} from './parameter-input.js?v=2';
import {downloadFile} from './workspace-export.js?v=53';
import {rowsCSV} from './design-project.js?v=54';
import {info} from './context-help.js?v=66';
import {showFieldTab} from './result-tabs.js?v=72';
import {enlargePlot} from './plot-viewer.js?v=64';

const metrics={
 neff:'Effective index',beta:'Propagation constant β (µm⁻¹)',ng:'Group index',
 D:'Dispersion D [fs/(nm cm)]',factor:'Cell amplitude ratio ζ',depth:'Penetration depth (µm)',
 fraction:'Outer quarters (%)',overlap:'Field overlap',lambda:'Wavelength λ (nm)',f:'Normalized frequency Λ/λ'
};
const names={bulk:'band edge',edge:'edge mode',finite:'guided mode','2d':'2D mode'};
const lengths=new Set(['d1','d2','d3','height','lambda']);
const csvNames={lambda:'lambda_nm',d1:'d1_nm',d2:'d2_nm',d3:'d3_nm',height:'height_nm',
 beta:'beta_per_um',depth:'amplitude_depth_um',D:'D_fs_per_nm_cm',fraction:'outer_quarters_fraction',f:'period_over_lambda'};
function planarWorker(options,progress,signal){
 return new Promise((resolve,reject)=>{
   const worker=new Worker(new URL('./scan-worker.js?v=59',import.meta.url),{type:'module'});
   const stop=()=>{worker.terminate();signal.removeEventListener('abort',cancel);};
   const cancel=()=>{stop();reject(new DOMException('Sweep cancelled.','AbortError'));};
   signal.addEventListener('abort',cancel,{once:true});
   worker.onerror=e=>{stop();reject(Error(e.message||'The sweep could not start.'));};
   worker.onmessage=({data})=>{
     if(data.progress!=null){progress(data.progress);return;}
     stop();
     if(data.error)reject(Error(data.error));else resolve(data.rows);
   };
   worker.postMessage(options);
 });
}

function modeLabel(o,m,i){
 const n=o.v?m.neff:m.x/o.p.f;
 const label=o.v?'Mode '+(i+1)+', '+m.polarization:o.view==='bulk'?'Band '+m.band+', '+m.parity+', KΛ/π = '+m.k:
   o.view==='finite'?'Mode '+m.number+', '+m.parity+', '+m.kind:'Gap '+m.order;
 return label+', effective index '+fmt(n);
}
const variesPeriod=keys=>keys.some(k=>['d1','d2','d3'].includes(k));
const spectral=keys=>keys.includes('lambda')||keys.includes('f');
function description(o){
 const keys=[o.key,o.keyY],linked=o.v?o.linked:o.p.linked;
 const notes=[];
 if(!spectral(keys)&&variesPeriod(keys)&&o.hold==='f'&&!o.v)
   notes.push('As the period changes, λ changes with it to keep Λ/λ at '+fmt(o.p.f)+'.');
 else if(!spectral(keys))
   notes.push('The vacuum wavelength stays at '+fmt(currentValue({...o,key:'lambda'}))+' nm.');
 if(keys.includes('delta'))notes.push(keys.includes('d1')?'We adjust d₃ to obtain each Δ/Λ.':
   keys.includes('d3')?'We adjust d₁ to obtain each Δ/Λ.':'We vary the two spacers at fixed d₁ + d₃.');
 if(keys.includes('nc')&&linked)notes.push('We release the cladding match for this sweep.');
 else if(keys.includes('nl')&&linked&&o.view!=='bulk')notes.push('The cladding follows the spacer index.');
 const materials=(o.v??o.p).materials;
 if(keys.some(k=>materials?.[k]||k==='nc'&&linked&&materials?.nl))
   notes.push('Each swept index replaces its material law with a constant at that point.');
 if(keys.includes('n'))notes.push('We round the sample positions to whole cells.'+(o.view==='finite'?' Choose a starting mode in an internal bandgap.':''));
 if(o.v&&o.v.count===1)notes.push('With one candidate, the solver cannot check for competing modes.');
 if(o.method==='vector')notes.push('Full-vector calculations can take time. Start with a coarse grid.');
 return notes.join(' ');
}
const tracking={
 bulk:'We follow the selected band edge by its symmetry and order within that symmetry family. Its band number can change when a gap closes.',
 edge:'We follow the edge mode in the selected gap. The penetration depth is the distance over which the field amplitude falls by a factor of e inside the crystal.',
 finite:'At fixed cell count we follow the guided branch even if it loses its edge localization. When N changes, we look for the same parity in the same gap. The outer quarters give the fraction of the integrated squared scalar field in the two end quarters of the stack.',
 '2d':'We compare electric fields on the changing cross-section. The overlap helps identify the mode at the next point. It does not measure optical coupling efficiency. If the match is ambiguous, try smaller steps or request more candidate modes.'
};
const derivatives=' We estimate group index and dispersion from five nearby wavelengths at each point, keeping the geometry fixed.';

function axisInputs(suffix){
 const axis=suffix?'Y':'X';
 return `<div class="scan-grid" ${suffix?'data-s="second" hidden':''}>
   <label><span data-s="label${suffix}">${axis} parameter</span><select data-s="key${suffix}"></select></label>
   <label>Start<input data-s="lo${suffix}" aria-label="${axis} start" type="number" step="any"></label>
   <label>End<input data-s="hi${suffix}" aria-label="${axis} end" type="number" step="any"></label>
   <label>Points<input data-s="count${suffix}" aria-label="${axis} points" type="number" min="2" max="501" step="1"></label>
 </div>`;
}

export function mountScan(host,applyPoint,previewPlanar){
 host.classList.add('parameter-scan');
 host.innerHTML=`<summary>Parameter sweep</summary>
 <div class="scan-body">
  <p data-s="empty" class="hint"></p>
  <div data-s="setup" hidden>
   <div class="scan-type" role="group" aria-label="Sweep dimensions">
    <button type="button" data-s="line" aria-pressed="true">One parameter</button>
    <button type="button" data-s="map" aria-pressed="false">Two parameters</button>
   </div>
   ${axisInputs('')}${axisInputs('Y')}
   <div class="scan-branch">
    <label>Starting solution<select data-s="mode"></select></label>
    <label data-s="lock">Keep fixed<select data-s="hold"><option value="lambda">Wavelength λ</option><option value="f">Normalized frequency Λ/λ</option></select></label>
   </div>
   <label class="scan-derivative" data-s="extra" hidden><input type="checkbox" data-s="dispersion">Calculate group index and dispersion</label>
   <p class="hint" data-s="hint"></p>
   <details class="scan-method"><summary>How we follow the mode</summary><p data-s="method"></p></details>
   <div class="scan-actions"><button type="button" class="scan-run" data-s="run">Run sweep</button>
    <button type="button" data-s="cancel" hidden>Cancel</button>
    <span role="status" data-s="status"></span></div>
  </div>
  <div data-s="output" hidden class="scan-output">
   <div data-s="retained" class="scan-retained" hidden>
    <span data-s="current"></span>
    <button type="button" data-s="restart">Start a new sweep from this structure</button>
   </div>
   <div class="scan-tools"><div class="scan-quantity"><div><label for="${host.id}Metric">Plot</label><span data-s="metricHelp"></span></div><select id="${host.id}Metric" data-s="metric"></select></div>
    <button type="button" data-s="csv">Download CSV</button><button type="button" data-s="json">JSON ↓</button><button type="button" data-s="svg">SVG ↓</button></div>
   <div data-s="contours" hidden></div>
   <div data-s="refine" hidden></div>
   <div class="scan-display">
    <div class="scan-graphics">
     <div data-s="figure"></div>
     <div class="scan-preview" data-s="preview" hidden>
      <div class="preview-head" data-s="previewHead"><strong>Selected point</strong></div>
      <p data-s="summary"></p>
      <p role="status" data-s="previewStatus"></p>
      <div data-s="previewPlots"></div>
     </div>
    </div>
    <div class="scan-inspect">
     <div class="scan-sliders">
     <label><span data-s="inspectX">Inspect point</span> <strong data-s="position"></strong><input data-s="point" type="range" min="0" step="1"></label>
     <label data-s="inspectY" hidden>Y sample <strong data-s="positionY"></strong><input data-s="pointY" type="range" min="0" step="1"></label>
     </div>
     <div class="scan-values">
     <dl data-s="values"></dl>
     <button type="button" class="scan-run scan-apply" data-s="apply">Apply point and show mode</button>
     <button type="button" data-s="stopApply" hidden>Cancel</button>
     <p data-s="feedback" role="status"></p><p data-s="note"></p>
     </div>
    </div>
   </div>
   <p class="hint" data-s="caption"></p>
  </div>
 </div>`;
 const ui=Object.fromEntries([...host.querySelectorAll('[data-s]')].map(e=>[e.dataset.s,e]));
 const vector=host.id==='vectorScan';
 if(!vector)enlargePlot(ui.previewPlots,ui.previewHead,'selected mode');
 const field=document.querySelector(vector?'.two-field':'.layout .field');
 const results=document.querySelector(vector?'.two-comparison':'.layout .geometry');
 // Move the existing panel so keyboard order follows the layout and the
 // current sweep survives a change of orientation.
 const mobile=matchMedia('(max-width:900px)');
 const edit=document.getElementById(vector?'open2dParams':'openParams').parentElement;
 const desktopNext=host.nextElementSibling;
 function placePanel(){
   if(mobile.matches)vector?edit.after(host):edit.after(document.getElementById('planarStart'),host);
   else desktopNext.before(host);
 }
 mobile.addEventListener('change',placePanel);
 if(mobile.matches)placePanel();
 const back=document.createElement('div'),backButton=document.createElement('button'),appliedText=document.createElement('span');
 back.className='scan-return';back.hidden=true;
 backButton.type='button';
 back.append(appliedText,backButton);
 field.querySelector(vector?'.field-key':'.plot-caption').prepend(back);
 let base=null,signature='',rows=[],active=null,reference=0,referenceY=0,selected=0;
 let map=false,nx=0,first=true;
 // Keep the original sweep and its full-precision inputs while the waveguide
 // displays a sampled point. A new sweep starts from the live waveguide.
 let live=null,runOptions=null,applying=null,committing=false,applied=null;
 let series=[];
 const history=[];
 const overlays=mountContours(ui.contours,draw);
 const refiner=mountRefiner(ui.refine,{
   region:box=>ui.figure.firstElementChild?.showRegion?.(box),
   calculate:refine,back:previousMap,cancel:stopRefining
 });
 let previewJob=null,previewTimer,prepared=null,redrawPreview=null;
 const options=()=>({...base,key:ui.key.value,keyY:map?ui.keyY.value:undefined,hold:ui.hold.value});
 const modes=()=>base.v?base.result.modes:base.modes;
 const running=on=>{ui.run.disabled=on;ui.cancel.hidden=!on;};
 function reset(){
   cancelApply();
   clearPreview();
   applied=null;runOptions=null;
   history.length=0;series=[];refiner.reset();overlays.setData([],metrics,[],'',false);back.hidden=ui.retained.hidden=true;
   active?.abort();active=null;running(false);
   rows=[];ui.figure.replaceChildren();ui.output.hidden=true;ui.status.textContent='';
 }
 function explain(){
   const o=options(),axes=[o.key,o.keyY].filter(Boolean),wave=axes.includes('lambda');
   ui.lock.hidden=!!o.v||!variesPeriod(axes)||spectral(axes);
   ui.extra.hidden=!map||!o.v||wave;
   const start=axes.map(key=>fmt(currentValue({...o,key}))+(lengths.has(key)?' nm':'')).join(' and ');
   const total=ui.count.valueAsNumber*(map?ui.countY.valueAsNumber:1);
   const detail=['Starting '+(map?'values ':'value ')+start+'.',description(o)];
   if(map&&Number.isInteger(total)&&total>0){
     detail.push(total.toLocaleString('en-US')+' parameter pairs.');
     if(!ui.extra.hidden&&ui.dispersion.checked)detail.push('Dispersion requires four additional wavelength solves per matched point.');
     if(o.v&&wave)detail.push('Dispersion requires at least five consecutive matched wavelengths.');
     if(total>10000)detail.push('This grid can take substantial time and memory, especially on mobile.');
   }
   ui.hint.textContent=detail.join(' ');
   ui.method.textContent=tracking[o.view]+(['edge','finite'].includes(o.view)||!ui.extra.hidden&&ui.dispersion.checked?derivatives:
     o.v&&wave?' We estimate group index and dispersion from five consecutive matched wavelengths. Near the ends we use off-centre or one-sided differences.':'')+
     (map&&o.v?' We track the mode along one parameter and use those solutions to start sweeps along the other. Near crossings, check the overlap and reduce the step if necessary.':'')+
     ' If a point is missing, inspect it for the reason. A failed match alone does not establish cutoff.';
   ui.run.textContent=map?'Calculate map':'Run sweep';
 }
 function defaultAxis(suffix){
   const key=ui['key'+suffix].value,o={...base,key},x=currentValue(o);
   const loInput=ui['lo'+suffix],hiInput=ui['hi'+suffix];
   let [lo,hi]=suggestedRange(o);
   // A wider planar example includes both dispersion signs. Vector mode
   // tracking needs smaller steps when the search returns few candidates.
   if(map&&!base.v&&['d2','d3'].includes(key)){
     lo=Math.max(10,.5*x);hi=Math.min(800,1.5*x);
   }
   if(map&&base.method==='vector'&&key!=='n'){
     lo=Math.max(lo,.98*x);hi=Math.min(hi,1.02*x);
   }
   setParameter(loInput,lo);setParameter(hiInput,hi);
   if(loInput.value===hiInput.value&&lo!==hi){setParameter(loInput,lo,true);setParameter(hiInput,hi,true);}
   const count=map?(base.method==='vector'?3:base.v?11:21):(base.method==='vector'?5:base.v?11:31);
   ui['count'+suffix].value=key==='n'?hi-lo+1:key==='lambda'&&base.v?Math.max(count,5):count;
   loInput.step=hiInput.step=key==='n'?'1':'any';
 }
 function secondAxis(preferred){
   const available=keysFor(base.view).filter(k=>compatibleAxes(ui.key.value,k));
   ui.keyY.replaceChildren(...available.map(k=>new Option(parameters[k],k)));
   ui.keyY.value=[preferred,'d3','d2'].find(k=>available.includes(k));
 }
 function configure(two,x,y){
   reset();map=two;
   ui.line.setAttribute('aria-pressed',String(!map));
   ui.map.setAttribute('aria-pressed',String(map));
   ui.second.hidden=ui.inspectY.hidden=!map;
   ui.label.textContent=map?'X parameter':'Parameter';
   ui.inspectX.textContent=map?'X sample':'Inspect point';
   ui.key.value=keysFor(base.view).includes(x)?x:map?'d2':'d1';
   secondAxis(y);
   defaultAxis('');defaultAxis('Y');
   explain();
 }
 function draw(){
   if(!rows.length||!host.open||ui.figure.hidden||ui.figure.clientWidth<1)return;
   const key=ui.metric.value;
   const args={rows:series,key,xlabel:parameters[ui.key.value],width:ui.figure.clientWidth,selected,reference,onSelect:inspect};
   const plot=map?scanMap({...args,contours:overlays.levels(),onSelect:i=>{if(!refiner.pick(rows[i]))inspect(i);},ylabel:parameters[ui.keyY.value],zlabel:metrics[key],referenceY}):
     scanPlot({...args,ylabel:metrics[key]});
   ui.figure.replaceChildren(plot);
   if(map)refiner.paint();
 }
 function inspect(index){
   if(index!==selected)cancelApply();
   selected=index;
   const i=index%nx,j=Math.floor(index/nx),r=rows[index];
   ui.point.value=i;ui.pointY.value=j;
   ui.position.textContent=(i+1)+' / '+nx;
   ui.positionY.textContent=(j+1)+' / '+(rows.length/nx);
   ui.values.replaceChildren();
   const add=(name,value)=>{
     const dt=document.createElement('dt'),dd=document.createElement('dd');
     dt.textContent=name;dd.textContent=value;ui.values.append(dt,dd);
   };
   add(parameters[ui.key.value],fmt(r.value));
   if(map)add(parameters[ui.keyY.value],fmt(r.valueY));
   for(const option of ui.metric.options){
     const k=option.value;
     if(!Number.isFinite(r[k]))continue;
     add(metrics[k],fmt(k==='fraction'?100*r[k]:r[k]));
   }
   for(const [k,label] of [['band','Band'],['zak','Zak phase'],['gap','Gap'],['parity','Parity'],['kind','Localization'],['polarization','Polarization']])
     if(r[k]!=null)add(label,r[k]);
   ui.note.textContent=[r.reason,r.note,r.derivativeNote,r.warnings].filter(Boolean).join(' ');
   preview(r);
   applicationState();
   const svg=ui.figure.firstElementChild;
   if(map&&svg?.selectCell)svg.selectCell(index);
   else draw();
 }
 function applicationState(message=''){
   const available=Number.isFinite(rows[selected]?.neff);
   ui.apply.disabled=!available||!!applying||!!previewJob||!!active;
   ui.stopApply.hidden=!applying;
   ui.apply.textContent=rows[selected]===applied?'Show applied mode':'Apply point and show mode';
   ui.feedback.textContent=message||(!available?'No resolved mode is available at this point.':
     applying?'Solving the selected structure and checking the mode…':'');
 }
 function cancelApply(){
   applying?.abort();applying=null;
 }
 function pointLabel(row){
   const symbols={d1:'d₁',d2:'d₂',d3:'d₃',height:'h',lambda:'λ',delta:'Δ/Λ',f:'Λ/λ',n:'N'};
   const value=(k,x)=>(symbols[k]??parameters[k])+' = '+fmt(x)+(lengths.has(k)?' nm':'');
   return [value(runOptions.key,row.value),...(map?[value(runOptions.keyY,row.valueY)]:[])].join(', ');
 }
 function clearPreview(){
   clearTimeout(previewTimer);
   previewJob?.abort();
   previewJob=prepared=redrawPreview=null;
   ui.previewPlots.replaceChildren();
   ui.previewPlots.style.minHeight='';
   ui.preview.hidden=true;
 }
 function preview(row){
   const previousHeight=ui.previewPlots.offsetHeight;
   clearPreview();
   ui.preview.hidden=false;
   const coordinates=document.createElement('span');
   coordinates.textContent=pointLabel(row);
   ui.summary.replaceChildren(coordinates);
   if(!Number.isFinite(row.neff)){
     ui.previewStatus.textContent=row.reason||'No mode was resolved at this point.';
     return;
   }
   const index=document.createElement('span');
   index.innerHTML='n<sub>eff</sub> = '+fmt(row.neff);
   ui.summary.append(index);
   if(Number.isFinite(row.D)){
     const dispersion=document.createElement('span');
     dispersion.textContent='D = '+fmt(row.D)+' fs/(nm cm)';
     ui.summary.append(dispersion);
   }
   const job=new AbortController();
   previewJob=job;
   // Keep the map and sliders stationary while the previous field is replaced.
   ui.previewPlots.style.minHeight=previousHeight+'px';
   ui.previewStatus.textContent=vector?'Calculating the selected mode…':'';
   // Wait until the slider settles before starting a new eigenmode solve.
   previewTimer=setTimeout(async()=>{
     try{
       if(vector){
         const {preview2D}=await import('./scan-preview-2d.js?v=64');
         job.signal.throwIfAborted();
         const point=await preview2D(ui.previewPlots,runOptions,row,job.signal);
         if(previewJob===job)prepared=point;
       }else{
         const {point,redraw}=previewPlanar(ui.previewPlots,runOptions,row);
         prepared=point;
         redrawPreview=redraw;
       }
       if(previewJob===job)ui.previewStatus.textContent='';
     }catch(error){
       if(previewJob===job)ui.previewStatus.textContent='Preview unavailable. '+error.message;
     }finally{
       if(previewJob===job){
         ui.previewPlots.style.minHeight='';
         previewJob=null;
         applicationState();
       }
     }
   },vector?180:60);
 }
 if(!vector)new ResizeObserver(()=>{
   if(ui.previewPlots.clientWidth)redrawPreview?.();
 }).observe(ui.previewPlots);
 function showApplied(){
   host.open=false;
   showFieldTab(vector);
   backButton.focus({preventScroll:true});
   if(mobile.matches){
     document.querySelector(vector?'.two-d .result-tabs':'.layout .result-tabs')?.scrollIntoView({block:'start'});
     return;
   }
   // Keep both the structure and the return button in view when space allows.
   const y=Math.min(field.getBoundingClientRect().top-12,
     Math.max(results.getBoundingClientRect().top-12,back.getBoundingClientRect().bottom+24-window.innerHeight));
   window.scrollBy(0,y);
 }
 backButton.onclick=()=>{
   host.open=true;
   ui.point.focus({preventScroll:true});
   ui.output.scrollIntoView({block:'start'});
 };
 ui.stopApply.onclick=()=>{cancelApply();applicationState('Cancelled. The structure is unchanged.');};
 ui.apply.onclick=async()=>{
   if(rows[selected]===applied){showApplied();return;}
   const row=rows[selected];
   if(!Number.isFinite(row?.neff)||applying)return;
   const job=new AbortController();applying=job;
   applicationState();
   try{
     await applyPoint(runOptions,row,job.signal,change=>{
       if(job.signal.aborted)return;
       if(!host.isConnected||!host.getClientRects().length)throw Error('Return to the sweep to apply this point.');
       committing=true;
       try{change();}finally{committing=false;}
       applied=row;
       ui.setup.hidden=true;
       ui.retained.hidden=back.hidden=false;
       ui.current.textContent=appliedText.textContent=pointLabel(row);
       backButton.textContent=map?'Back to map':'Back to sweep';
       showApplied();
     },prepared);
     if(applying===job){applying=null;applicationState();}
   }catch(error){
     if(applying===job){applying=null;applicationState(error.message);}
   }
 };
 ui.restart.onclick=()=>{
   load(live);
   ui.key.focus({preventScroll:true});
   host.scrollIntoView({block:'start'});
 };
 function caption(){
   const key=ui.metric.value;
   const topics={neff:'neff',beta:'beta',ng:'group',D:'dispersion',factor:'factor',depth:'depth',
     fraction:vector?'localization2d':'localization',overlap:'overlap',lambda:'wavelength',f:'frequency'};
   ui.metricHelp.innerHTML=topics[key]?info(topics[key]):'';
   const count=rows.filter(r=>Number.isFinite(r.neff)&&Number.isFinite(r[key])).length;
   if(map){
     ui.caption.textContent='Select a cell or use the two sliders. '+count+' of '+rows.length+' cells have a value for this quantity.'+
       (count<rows.length?' Inspect a hatched cell to see why its value is unavailable.':'')+
       (key==='D'?' Positive D indicates anomalous dispersion and negative D indicates normal dispersion.':'');
   }else{
     const issue=rows.find(r=>r.reason&&!/^Not sampled|^Tracking stopped at an earlier/.test(r.reason))?.reason;
     ui.caption.textContent=(count?'Select a point on the curve or move the slider. The grey dashed line marks the starting value when it lies in range. ':'')+
       (issue?'Some points are missing. '+issue:'');
   }
 }
 function stopRefining(){
   active?.abort();active=null;
   applicationState();
 }
 function previousMap(){
   if(active||!history.length)return;
   cancelApply();
   const old=history.pop();
   rows=old.rows;runOptions=old.options;
   present({metric:old.metric,index:old.selected});
   refiner.focus();
 }
 async function refine(grid){
   if(active)return;
   cancelApply();
   const job=new AbortController();active=job;
   applicationState();
   const {values:x,valuesY:y}=grid,dx=x.at(-1)-x[0],dy=y.at(-1)-y[0];
   const cx=x[0]+dx/2,cy=y[0]+dy/2;
   const progress=n=>{if(active===job)refiner.message('Calculating '+n+' / '+x.length*y.length+' points…');};
   try{
     let inputs={...runOptions,...grid},data;
     progress(0);
     if(vector){
       const {resolveScan2D,run2D}=await import('./scan-2d.js?v=60');
       job.signal.throwIfAborted();
       // Restart field tracking near the chosen region, using a verified
       // solution from the parent map rather than jumping from the design.
       const anchor=rows[nearestMode(rows,cx,cy,dx,dy)];
       const point=await resolveScan2D(runOptions,anchor,job.signal);
       job.signal.throwIfAborted();
       inputs={...inputs,...point,linked:point.v.linked};
       data=await run2D(inputs,progress,job.signal);
     }else data=await planarWorker(inputs,progress,job.signal);
     if(active!==job)return;
     const index=nearestMode(data,cx,cy,dx,dy);
     if(index<0)throw Error('No mode was resolved in this region. The previous map is unchanged. Try a different region or a smaller step.');
     const metric=ui.metric.value;
     history.push({rows,options:runOptions,selected,metric});
     active=null;rows=data;runOptions=inputs;
     present({metric,index});
     refiner.focus();
   }catch(error){
     if(active===job){active=null;refiner.message(error.message,true);applicationState();}
   }
 }
 function present(restore){
   nx=runOptions.values.length;
   ui.figure.replaceChildren();
   ui.setup.hidden=!!applied||history.length>0;
   series=rows.some(r=>Number.isFinite(r.fraction))?
     rows.map(r=>({...r,fraction:r.fraction==null?null:100*r.fraction})):rows;
   const valid=rows.filter(r=>Number.isFinite(r.neff));
   ui.status.textContent=valid.length+' of '+rows.length+' points resolved.';
   const keys=Object.keys(metrics).filter(k=>k!==ui.key.value&&(!map||k!==ui.keyY.value)&&valid.some(r=>Number.isFinite(r[k]))&&
     (!['lambda','f'].includes(k)||valid.some(r=>Number.isFinite(r[k])&&Math.abs(r[k]-valid[0]?.[k])>1e-10)));
   const expectsD=map&&(base.view==='edge'||base.view==='finite'||base.v&&
     (ui.key.value==='lambda'||ui.keyY.value==='lambda'||!ui.extra.hidden&&ui.dispersion.checked));
   if(expectsD&&!keys.includes('D'))ui.status.textContent+=' Dispersion is unavailable on this grid. Inspect a point for details.';
   const previous=ui.metric.value;
   ui.metric.replaceChildren(...keys.map(k=>new Option(metrics[k],k)));
   if(restore&&keys.includes(restore.metric))ui.metric.value=restore.metric;
   else if(map&&keys.includes('D'))ui.metric.value='D';
   else if(keys.includes(previous))ui.metric.value=previous;
   overlays.setData(map?series:[],metrics,keys,ui.metric.value,!!restore);
   refiner.load(runOptions,history.length,valid.length);
   ui.output.hidden=false;
   ui.metric.disabled=ui.svg.disabled=ui.figure.hidden=!valid.length;
   ui.point.max=nx-1;
   ui.pointY.max=rows.length/nx-1;
   const dx=rows[nx-1].value-rows[0].value,dy=map?rows.at(-1).valueY-rows[0].valueY:1;
   const distance=r=>Math.hypot((r.value-reference)/dx,map?(r.valueY-referenceY)/dy:0);
   const pool=valid.length?valid:rows;
   inspect(restore?.index??rows.indexOf(pool.reduce((a,b)=>distance(a)<=distance(b)?a:b)));
   caption();
 }
 function samples(suffix,ref){
   return sampleValues(ui['key'+suffix].value,readParameter(ui['lo'+suffix]),readParameter(ui['hi'+suffix]),ui['count'+suffix].valueAsNumber,ref);
 }
 async function run(){
   reset();
   const job=new AbortController();active=job;
   try{
     const o=options(),i=Number(ui.mode.value);
     if(ui.mode.value===''||!Number.isInteger(i)||!modes()[i])throw Error('Choose an available starting solution.');
     reference=currentValue(o);
     referenceY=map?currentValue({...o,key:o.keyY}):0;
     const values=samples('',reference),valuesY=map?samples('Y',referenceY):undefined;
     nx=values.length;
     const total=nx*(valuesY?.length??1);
     running(true);
     const progress=n=>{if(active===job)ui.status.textContent='Calculating '+n+' / '+total+' points…';};
     progress(0);
     const grid={key:o.key,keyY:o.keyY,values,valuesY};
     const inputs=o.v?{...o,...grid,index:i,dispersion:!ui.extra.hidden&&ui.dispersion.checked}:
       {...grid,view:o.view,p:o.p,n:o.n,hold:o.hold,mode:modes()[i]};
     const data=o.v?await (await import('./scan-2d.js?v=60')).run2D(inputs,progress,job.signal):
       await planarWorker(inputs,progress,job.signal);
     if(active!==job)return;
     active=null;running(false);runOptions=inputs;rows=data;present();
   }catch(error){if(active===job){ui.status.textContent=error.message;throw error;}}
   finally{if(active===job){active=null;running(false);}}
 }
 ui.line.onclick=()=>{if(map){ui.hold.value=base.hold??'lambda';configure(false);}};
 ui.map.onclick=()=>{if(!map){ui.hold.value='lambda';configure(true);}};
 ui.key.onchange=()=>{
   reset();
   const y=ui.keyY.value;
   secondAxis(y);defaultAxis('');
   if(y!==ui.keyY.value)defaultAxis('Y');
   explain();
 };
 ui.keyY.onchange=()=>{reset();defaultAxis('Y');explain();};
 for(const el of [ui.lo,ui.hi,ui.count,ui.loY,ui.hiY,ui.countY,ui.mode,ui.hold,ui.dispersion])
   el.oninput=()=>{reset();explain();};
 ui.run.onclick=()=>run().catch(()=>{});
 ui.cancel.onclick=()=>{reset();ui.status.textContent='Sweep cancelled.';};
 ui.point.oninput=ui.pointY.oninput=()=>inspect(ui.pointY.valueAsNumber*nx+ui.point.valueAsNumber);
 ui.metric.onchange=()=>{draw();caption();};
 const filename=()=>'ssh-'+base.view+'-'+ui.key.value+(map?'-'+ui.keyY.value:'');
 ui.csv.onclick=()=>{
   const o=options(),i=Number(ui.mode.value);
   const meta={model:o.method??o.view,parameter:o.key,reference,...(map?{parameter_y:o.keyY,reference_y:referenceY}:{}),
     starting_solution:modeLabel(o,modes()[i],i),polarization:o.p?.pol,hold:ui.lock.hidden?'':o.hold};
   const data=rows.map(r=>({...meta,...Object.fromEntries(Object.entries(r).map(([k,v])=>[csvNames[k]??k,v]))}));
   downloadFile(filename()+'.csv',rowsCSV(data),'text/csv;charset=utf-8');
 };
 function resultJSON(){
   if(!runOptions||!rows.length)throw Error('Run a sweep first.');
   return {schema:'ssh-sweep-v1',model:runOptions.method??runOptions.view,
     axes:{x:{parameter:runOptions.key,values:runOptions.values},
       ...(map?{y:{parameter:runOptions.keyY,values:runOptions.valuesY}}:{})},
     units:{d1:'nm',d2:'nm',d3:'nm',height:'nm',lambda:'nm',beta:'µm⁻¹',depth:'µm',D:'fs/(nm cm)',fraction:'fraction'},
     settings:{hold:runOptions.hold,geometry:runOptions.p??runOptions.v,geometryLengthUnit:vector?'µm':'nm',modeIndex:runOptions.index,mode:runOptions.mode,dispersion:runOptions.dispersion},
     rows:rows.map(r=>({...r}))};
 }
 ui.json.onclick=()=>downloadFile(filename()+'.json',JSON.stringify(resultJSON(),null,2),'application/json');
 ui.svg.onclick=()=>{
   const plot=ui.figure.firstElementChild.cloneNode(true);
   plot.querySelectorAll('[data-region]').forEach(el=>el.remove());
   downloadFile(filename()+'-'+ui.metric.value+'.svg',new XMLSerializer().serializeToString(plot),'image/svg+xml');
 };
 new ResizeObserver(draw).observe(ui.figure);
 host.ontoggle=draw;
 function load(next){
   const old=base;
   if(old&&next&&old.view!==next.view)host.open=false;
   base=next;reset();
   const available=!!base&&modes().length>0;
   ui.setup.hidden=!available;ui.empty.hidden=available;
   if(!available){
     ui.empty.textContent=next?'No '+names[next.view]+' is available at this operating point. Change the starting parameters.':'Solve the cross-section and select a mode above the field map to start a sweep.';
     return;
   }
   const query=new URLSearchParams(location.search);
   const requested=first&&query.get('sweep'),against=first&&query.get('against');
   const key=requested||ui.key.value,y=against||ui.keyY.value;
   if(against&&keysFor(base.view).includes(against)&&compatibleAxes(key,against))map=true;
   ui.key.replaceChildren(...keysFor(base.view).map(k=>new Option(parameters[k],k)));
   ui.mode.replaceChildren(...modes().map((m,i)=>new Option(modeLabel(base,m,i),i)));
   ui.mode.value=String(Math.max(0,base.index));
   if(first||!map&&old?.hold!==base.hold)ui.hold.value=map?'lambda':base.hold??'lambda';
   if(first||old?.method!==base.method)ui.dispersion.checked=base.method==='eim';
   first=false;
   configure(map,key,y);
   if(requested){
     for(const [name,input] of [['start',ui.lo],['end',ui.hi],['points',ui.count],['startY',ui.loY],['endY',ui.hiY],['pointsY',ui.countY]]){
       if(query.has(name))setParameter(input,Number(query.get(name)),true);
     }
     if(query.has('sweepMode'))ui.mode.value=query.get('sweepMode');
     if(['lambda','f'].includes(query.get('sweepHold')))ui.hold.value=query.get('sweepHold');
     if(query.has('sweepDispersion'))ui.dispersion.checked=query.get('sweepDispersion')==='true';
     explain();
   }
 }
 const update=next=>{
   const id=next?.v?null:JSON.stringify([next?.view,next?.p,next?.n,next?.index,next?.hold]);
   const same=next?.v?live?.result===next.result&&live?.index===next.index:id===signature;
   signature=id;live=next;
   if(!same&&!committing)load(next);
 };
 update.configure=cfg=>{
   if(!base||!modes().length)throw Error('Select or calculate a starting mode first.');
   if(!keysFor(base.view).includes(cfg.key))throw Error('Unsupported sweep parameter.');
   if(cfg.keyY&&(!keysFor(base.view).includes(cfg.keyY)||!compatibleAxes(cfg.key,cfg.keyY)))throw Error('Choose two independent supported parameters.');
   configure(!!cfg.keyY,cfg.key,cfg.keyY);
   for(const [key,input] of [['start',ui.lo],['end',ui.hi],['points',ui.count],['startY',ui.loY],['endY',ui.hiY],['pointsY',ui.countY]])
     if(cfg[key]!=null)setParameter(input,Number(cfg[key]),true);
   if(cfg.mode!=null){if(!modes()[cfg.mode])throw Error('Starting mode index is unavailable.');ui.mode.value=String(cfg.mode);}
   if(cfg.hold!=null){if(!['lambda','f'].includes(cfg.hold))throw Error('Choose lambda or f.');ui.hold.value=cfg.hold;}
   if(cfg.dispersion!=null)ui.dispersion.checked=!!cfg.dispersion;
   samples('',currentValue(options()));
   if(map)samples('Y',currentValue({...options(),key:cfg.keyY}));
   explain();return {configured:true};
 };
 update.run=run;
 update.result=resultJSON;
 update.cancel=()=>ui.cancel.click();
 update.status=()=>({running:!!active,message:ui.status.textContent,hasResult:!!runOptions});
 return update;
}
