import {parameters,keysFor,currentValue,sampleValues,suggestedRange} from './scan-input.js?v=58';
import {scanPlot} from './scan-plot.js?v=58';
import {formatResult as fmt,readParameter,setParameter} from './parameter-input.js?v=2';
import {downloadFile} from './workspace-export.js?v=53';
import {rowsCSV} from './design-project.js?v=54';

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
   const worker=new Worker(new URL('./scan-worker.js?v=58',import.meta.url),{type:'module'});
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
function description(o){
 const key=o.key,linked=o.v?o.linked:o.p.linked;
 const notes=[];
 if(['d1','d2','d3'].includes(key)&&o.hold==='f'&&!o.v)
   notes.push('The period changes, so λ changes with it to keep Λ/λ fixed.');
 else if(!['lambda','f'].includes(key))
   notes.push('The vacuum wavelength stays at '+fmt(currentValue({...o,key:'lambda'}))+' nm.');
 if(key==='delta')notes.push('The two spacers change in opposite directions at fixed period and film thickness.');
 if(key==='nl'&&linked&&o.view!=='bulk')notes.push('The cladding follows the spacer index.');
 if(key==='nc'&&linked)notes.push('Only the cladding changes. We release the index match for this sweep.');
 if((o.v??o.p).materials?.[key]||key==='nc'&&linked&&(o.v??o.p).materials?.nl)
   notes.push('The swept index replaces its material law with a constant at each point.');
 if(key==='n')notes.push('We round the sample positions to whole cells.'+(o.view==='finite'?' Choose a starting mode in an internal bandgap.':''));
 if(o.v&&o.v.count===1)notes.push('With one candidate, the solver cannot check for competing modes.');
 if(o.v&&o.method==='vector')notes.push('Each point requires a full-vector solve. Start with a short range and a few points.');
 return notes.join(' ');
}
const tracking={
 bulk:'We follow the selected band edge by its symmetry and order within that symmetry family. Its band number can change when a gap closes.',
 edge:'We follow the edge mode in the selected gap. The penetration depth is the distance over which the field amplitude falls by a factor of e inside the crystal.',
 finite:'At fixed cell count we follow the guided branch even if it loses its edge localization. When N changes, we look for the same parity in the same gap. The outer quarters give the fraction of the integrated squared scalar field in the two end quarters of the stack.',
 '2d':'We compare electric fields on the changing cross-section. The overlap helps identify the mode at the next point. It does not measure optical coupling efficiency. If the match is ambiguous, try smaller steps or request more candidate modes.'
};
const derivatives=' We estimate group index and dispersion from five nearby wavelengths at each point, keeping the geometry fixed.';

export function mountScan(host){
 host.classList.add('parameter-scan');
 host.innerHTML=`<summary>Parameter sweep</summary>
 <div class="scan-body">
  <p data-s="empty" class="hint"></p>
  <div data-s="setup" hidden>
   <div class="scan-grid">
    <label>Parameter<select data-s="key"></select></label>
    <label>Start<input data-s="lo" type="number" step="any"></label>
    <label>End<input data-s="hi" type="number" step="any"></label>
    <label>Points<input data-s="count" type="number" min="2" max="501" step="1"></label>
   </div>
   <div class="scan-branch">
    <label>Starting solution<select data-s="mode"></select></label>
    <label data-s="lock">Keep fixed<select data-s="hold"><option value="lambda">Wavelength λ</option><option value="f">Normalized frequency Λ/λ</option></select></label>
   </div>
   <p class="hint" data-s="hint"></p>
   <details class="scan-method"><summary>How we follow the mode</summary><p data-s="method"></p></details>
   <div class="scan-actions"><button type="button" class="scan-run" data-s="run">Run sweep</button>
    <button type="button" data-s="cancel" hidden>Cancel</button>
    <span role="status" data-s="status"></span></div>
  </div>
  <div data-s="output" hidden class="scan-output">
   <div class="scan-tools"><label>Plot<select data-s="metric"></select></label>
    <button type="button" data-s="csv">Download CSV</button><button type="button" data-s="svg">SVG ↓</button></div>
   <div class="scan-display">
    <div data-s="figure"></div>
    <div class="scan-inspect">
     <label>Inspect point <strong data-s="position"></strong><input data-s="point" type="range" min="0" step="1"></label>
     <dl data-s="values"></dl><p data-s="note"></p>
    </div>
   </div>
   <p class="hint" data-s="caption"></p>
  </div>
 </div>`;
 const ui=Object.fromEntries([...host.querySelectorAll('[data-s]')].map(e=>[e.dataset.s,e]));
 let base=null,signature='',rows=[],active=null,reference=0,selected=0;
 const options=()=>({...base,key:ui.key.value,hold:ui.hold.value});
 const modes=()=>base.v?base.result.modes:base.modes;
 const running=on=>{ui.run.disabled=on;ui.cancel.hidden=!on;};
 function reset(){
   active?.abort();active=null;running(false);
   rows=[];ui.figure.replaceChildren();ui.output.hidden=true;ui.status.textContent='';
 }
 function explain(){
   const o=options();
   ui.lock.hidden=!!o.v||!['d1','d2','d3'].includes(o.key);
   ui.hint.textContent='Starting value '+fmt(currentValue(o))+(lengths.has(o.key)?' nm. ':'. ')+description(o);
   ui.method.textContent=tracking[o.view]+(['edge','finite'].includes(o.view)?derivatives:
     o.v?' For wavelength sweeps, we estimate group index and dispersion from five consecutive matched points. Near the ends we use off-centre or one-sided differences.':'')+
     ' If a point is missing, inspect it for the reason. A failed match alone does not establish cutoff.';
 }
 function defaults(){
   reset();
   const o=options(),[lo,hi]=suggestedRange(o);
   setParameter(ui.lo,lo);setParameter(ui.hi,hi);
   if(ui.lo.value===ui.hi.value&&lo!==hi){setParameter(ui.lo,lo,true);setParameter(ui.hi,hi,true);}
   ui.count.value=o.key==='n'?hi-lo+1:o.method==='vector'?5:o.v?11:31;
   ui.lo.step=ui.hi.step=o.key==='n'?'1':'any';
   explain();
 }
 function draw(){
   if(!rows.length||!host.open||ui.figure.clientWidth<1)return;
   const key=ui.metric.value,series=key==='fraction'?rows.map(r=>({...r,fraction:r.fraction==null?null:100*r.fraction})):rows;
   const plot=scanPlot({rows:series,key,xlabel:parameters[ui.key.value],ylabel:metrics[key],
     width:ui.figure.clientWidth,selected,reference,onSelect:inspect});
   ui.figure.replaceChildren(plot);
 }
 function inspect(index){
   selected=index;ui.point.value=index;
   const r=rows[index];
   ui.position.textContent=(index+1)+' / '+rows.length;
   ui.values.replaceChildren();
   const add=(name,value)=>{
     const dt=document.createElement('dt'),dd=document.createElement('dd');
     dt.textContent=name;dd.textContent=value;ui.values.append(dt,dd);
   };
   add(parameters[ui.key.value],fmt(r.value));
   for(const k of Object.keys(metrics)){
     if(k===ui.key.value||!Number.isFinite(r[k]))continue;
     if(['lambda','f'].includes(k)&&!rows.some(t=>Number.isFinite(t[k])&&Math.abs(t[k]-r[k])>1e-10))continue;
     add(metrics[k],fmt(k==='fraction'?100*r[k]:r[k]));
   }
   for(const [k,label] of [['band','Band'],['zak','Zak phase'],['gap','Gap'],['parity','Parity'],['kind','Localization'],['polarization','Polarization']])
     if(r[k]!=null)add(label,r[k]);
   ui.note.textContent=[r.reason,r.note,r.derivativeNote,r.warnings].filter(Boolean).join(' ');
   draw();
 }
 function present(){
   const valid=rows.filter(r=>Number.isFinite(r.neff));
   ui.status.textContent=valid.length+' of '+rows.length+' points resolved.';
   const keys=Object.keys(metrics).filter(k=>k!==ui.key.value&&rows.some(r=>Number.isFinite(r[k]))&&
     (!['lambda','f'].includes(k)||rows.some(r=>Number.isFinite(r[k])&&Math.abs(r[k]-valid[0]?.[k])>1e-10)));
   const previous=ui.metric.value;
   ui.metric.replaceChildren(...keys.map(k=>new Option(metrics[k],k)));
   if(keys.includes(previous))ui.metric.value=previous;
   ui.output.hidden=false;
   ui.metric.disabled=ui.svg.disabled=ui.figure.hidden=!valid.length;
   ui.point.max=rows.length-1;
   const firstIssue=rows.find(r=>r.reason&&!/^Not sampled|^Tracking stopped at an earlier/.test(r.reason))?.reason;
   ui.caption.textContent=(valid.length?'Select a point on the curve or move the slider. The grey dashed line marks the starting value when it lies in range. ':'')+
     (firstIssue?'Some points are missing. '+firstIssue:'');
   const pool=valid.length?valid:rows;
   inspect(rows.indexOf(pool.reduce((a,b)=>Math.abs(a.value-reference)<=Math.abs(b.value-reference)?a:b)));
 }
 async function run(){
   reset();
   const job=new AbortController();active=job;
   try{
     const o=options(),i=Number(ui.mode.value);
     reference=currentValue(o);
     const values=sampleValues(o.key,readParameter(ui.lo),readParameter(ui.hi),ui.count.valueAsNumber,reference);
     running(true);
     const progress=n=>{if(active===job)ui.status.textContent='Calculating '+n+' / '+values.length+' points…';};
     progress(0);
     const data=o.v?await (await import('./scan-2d.js?v=58')).run2D({...o,index:i,values},progress,job.signal):
       await planarWorker({view:o.view,p:o.p,n:o.n,key:o.key,hold:o.hold,mode:modes()[i],values},progress,job.signal);
     if(active!==job)return;
     rows=data;present();
   }catch(error){if(active===job)ui.status.textContent=error.message;}
   finally{if(active===job){active=null;running(false);}}
 }
 ui.key.onchange=defaults;
 for(const el of [ui.lo,ui.hi,ui.count,ui.mode,ui.hold])el.oninput=()=>{reset();explain();};
 ui.run.onclick=run;
 ui.cancel.onclick=()=>{reset();ui.status.textContent='Sweep cancelled.';};
 ui.point.oninput=()=>inspect(ui.point.valueAsNumber);
 ui.metric.onchange=draw;
 const filename=()=>'ssh-'+base.view+'-'+ui.key.value;
 ui.csv.onclick=()=>{
   const o=options(),i=Number(ui.mode.value);
   const meta={model:o.method??o.view,parameter:o.key,reference,starting_solution:modeLabel(o,modes()[i],i),
     polarization:o.p?.pol,hold:ui.lock.hidden?'':o.hold};
   const data=rows.map(r=>({...meta,...Object.fromEntries(Object.entries(r).map(([k,v])=>[csvNames[k]??k,v]))}));
   downloadFile(filename()+'.csv',rowsCSV(data),'text/csv;charset=utf-8');
 };
 ui.svg.onclick=()=>downloadFile(filename()+'-'+ui.metric.value+'.svg',new XMLSerializer().serializeToString(ui.figure.firstElementChild),'image/svg+xml');
 new ResizeObserver(draw).observe(ui.figure);
 host.ontoggle=draw;
 return next=>{
   const id=next?.v?null:JSON.stringify([next?.view,next?.p,next?.n,next?.index,next?.hold]);
   if(next?.v?base?.result===next.result&&base?.index===next.index:id===signature)return;
   const old=base;
   signature=id;base=next;reset();
   const available=!!base&&modes().length>0;
   ui.setup.hidden=!available;ui.empty.hidden=available;
   if(!available){
     ui.empty.textContent=next?'No '+names[next.view]+' is available at this operating point. Change the starting parameters.':'Solve the cross-section and select a mode above the field map to start a sweep.';
     return;
   }
   const requested=!old&&new URLSearchParams(location.search).get('sweep');
   const key=requested||ui.key.value;
   if(keysFor(base.view).includes(requested))host.open=true;
   ui.key.replaceChildren(...keysFor(base.view).map(k=>new Option(parameters[k],k)));
   if(keysFor(base.view).includes(key))ui.key.value=key;
   ui.mode.replaceChildren(...modes().map((m,i)=>new Option(modeLabel(base,m,i),i)));
   ui.mode.value=String(Math.max(0,base.index));
   if(!old||old.hold!==base.hold)ui.hold.value=base.hold??'lambda';
   defaults();
 };
}
