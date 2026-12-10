import {overlapFields,periodicStack,stackFromSpacers} from './design-physics.js';
import {apodized,interfaceStack,defectStack} from './design-engine.js?v=2';
const $=id=>document.getElementById(id);
let state,worker,workerTask,results,modeReference=null,modeTimer,modeValid=false,revision=0;
const number=(id)=>Number($(id).value), fmt=x=>Number.isFinite(x)?Number(x.toFixed(3)).toString():'—';
const modeIndex=x=>Number.isFinite(x)?x.toFixed(8):'—';
const tick=(x,span)=>!Number.isFinite(x)?'—':span<.001?(x===0?'0':x.toExponential(3)):fmt(x);
const fields={
 dispersion:`<label>Start λ (nm)<input id="labStart" type="number" min="1"></label><label>End λ (nm)<input id="labEnd" type="number" min="1"></label><label>Wavelength points<input id="labPoints" type="number" min="9" max="201" value="41"></label>`,
 cutoff:`<label>Start λ (nm)<input id="labStart" type="number" min="1"></label><label>End λ (nm)<input id="labEnd" type="number" min="1"></label><label>Wavelength points<input id="labPoints" type="number" min="9" max="201" value="41"></label><label>Edge fraction threshold<input id="labThreshold" type="number" min="0" max="1" step="0.05" value="0.5"></label>`,
 apodization:`<label class="wide">Spacer profile<select id="labKind"><option value="uniform">Uniform</option><option value="linear">Linear</option><option value="gaussian">Gaussian</option><option value="manual">Custom values</option></select></label><label data-profile="range">Minimum d₁ (nm)<input id="labMin" type="number" min="1" value="70"></label><label data-profile="range">Maximum d₁ (nm)<input id="labMax" type="number" min="1" value="160"></label><label class="wide" data-profile="manual">Custom spacers (nm), including boundaries<textarea id="labManual" rows="2"></textarea></label>`,
 inverse:`<label class="wide">Target amplitudes, one per dimer<textarea id="labTarget" rows="3"></textarea></label><label>Minimum d₁ (nm)<input id="labMin" type="number" min="1" value="10"></label><label>Maximum d₁ (nm)<input id="labMax" type="number" min="1" value="800"></label><p class="wide hint">Enter a positive field amplitude for each dimer. This design assumes that the cladding and spacer have the same index. The calculation flags any spacer that reaches a thickness limit.</p>`,
 optimize:`<label>Objective<select id="labObjective"><option value="zero">D = 0 at λ</option><option value="flat">Low |D| over a band</option></select></label><label>Band width (nm)<input id="labBand" type="number" min="1" value="100"></label><label>Minimum d₂ (nm)<input id="labD2min" type="number" min="1"></label><label>Maximum d₂ (nm)<input id="labD2max" type="number" min="1"></label><label>Minimum d₃ (nm)<input id="labD3min" type="number" min="1"></label><label>Maximum d₃ (nm)<input id="labD3max" type="number" min="1"></label>`,
 interface:`<label class="wide">Structure<select id="labInterface"><option value="domain">Interface between reversed dimerizations</option><option value="defect">Single intracell-gap defect</option></select></label><label>Interface after cell / defect cell<input id="labCell" type="number" min="1"></label><label>Defect d₃ (nm)<input id="labDefect" type="number" min="1"></label>`,
 disorder:`<label>Disorder in<select id="labDisorder"><option value="thickness">Layer thickness</option><option value="index">Layer index</option></select></label><label>Maximum deviation ± (%)<input id="labAmount" type="number" min="0" max="30" value="2"></label><label>Realizations<input id="labRealizations" type="number" min="1" max="100" value="10"></label><label>Random seed<input id="labSeed" type="number" min="0" value="42"></label>`
};
function config(forModes=false){let p={...state.p,pol:$('labPol').value,nh:number('labNh'),nl:number('labNl'),nc:number('labNc'),d1:number('labD1'),d2:number('labD2'),d3:number('labD3'),linked:$('labLinked').checked},lambda=number('labLambda'),n=number('labN'),mode=number('labMode'),task=$('labTask').value;
 if(!Number.isInteger(n)||n<1||n>40||!(lambda>0)||!Number.isFinite(lambda))throw Error('Use 1–40 cells and a positive wavelength.');
 if([p.nh,p.nl,p.nc].some(x=>!Number.isFinite(x)||x<1||x>4.2)||p.nh<=p.nc||p.nh<=p.nl)throw Error('Use indices from 1 to 4.2, with the film index above the spacer and cladding.');
 if(!(p.d1>=10&&p.d1<=800&&p.d2>=10&&p.d2<=600&&p.d3>=10&&p.d3<=800))throw Error('Use d₁ and d₃ from 10–800 nm and d₂ from 10–600 nm.');
 state.p=p;summary();
 const o={p,n,lambda,mode,task};
 if(task==='dispersion'||task==='cutoff')Object.assign(o,{start:number('labStart'),end:number('labEnd'),points:number('labPoints')});
 if(task==='cutoff')o.threshold=number('labThreshold');
 if(task==='apodization')Object.assign(o,{kind:$('labKind').value,min:number('labMin'),max:number('labMax'),manual:$('labManual').value});
 if(task==='inverse')Object.assign(o,{target:$('labTarget').value,min:number('labMin'),max:number('labMax')});
 if(task==='interface')Object.assign(o,{interfaceKind:$('labInterface').value,cell:number('labCell'),defect:number('labDefect')});
 if(task==='disorder')Object.assign(o,{disorderKind:$('labDisorder').value,amount:number('labAmount'),realizations:number('labRealizations'),seed:number('labSeed')});
 if(task==='optimize')Object.assign(o,{objective:$('labObjective').value,band:number('labBand'),d2min:number('labD2min'),d2max:number('labD2max'),d3min:number('labD3min'),d3max:number('labD3max')});
 if(!forModes&&['dispersion','cutoff'].includes(task)&&(!(o.start>0)||o.end<=o.start||o.points<9||o.points>201||!Number.isInteger(o.points)||lambda<o.start||lambda>o.end))throw Error('The wavelength range must contain the operating wavelength and have 9–201 points.');
 if(!forModes&&task==='cutoff'&&!(o.threshold>=0&&o.threshold<=1))throw Error('The edge fraction threshold must be between zero and one.');
 if(!forModes&&task==='optimize'&&(!(o.d2min>0)||o.d2max<=o.d2min||!(o.d3min>0)||o.d3max<=o.d3min||!(o.band>0)))throw Error('Enter positive, ordered thickness ranges and a positive bandwidth.');
 if(!forModes&&task==='disorder'&&(!(o.amount>=0&&o.amount<=30)||!Number.isInteger(o.realizations)||o.realizations<1||o.realizations>100))throw Error('Use 0–30% disorder and 1–100 realizations.');
 if(task==='interface'&&(!Number.isInteger(o.cell)||o.cell<1||o.cell>n||(o.interfaceKind==='domain'&&o.cell===n)))throw Error('Choose an interface that leaves at least one cell on each side.');
 return o;
}
function changeTask(){const t=$('labTask').value,n=number('labN'),l=number('labLambda'),p=state.p;$('designTool').innerHTML=fields[t];
 const set=(id,value)=>{if($(id))$(id).value=value;};set('labStart',fmt(l*.85));set('labEnd',fmt(l*1.15));set('labManual',Array(n+1).fill(p.d1).join(', '));set('labTarget',Array.from({length:n},(_,i)=>fmt(Math.max(.001,Math.exp(-.06*i*i)))).join(', '));set('labD2min',fmt(p.d2*.7));set('labD2max',fmt(p.d2*1.3));set('labD3min',fmt(p.d3*.7));set('labD3max',fmt(p.d3*1.3));set('labCell',Math.max(1,Math.floor(n/2)));set('labDefect',fmt(p.d3*1.25));
 $('designDescription').textContent=descriptions[t];refreshProfiles();renderDesignStructure();
}
function setStatus(message){$('designStatus').textContent=message;$('designMobileStatus').textContent=message;}
function stale(){if(results){$('designStale').hidden=false;}}
function refreshProfiles(){const kind=$('labKind');if(!kind)return;document.querySelectorAll('#designTool [data-profile]').forEach(label=>{label.hidden=label.dataset.profile==='manual'?kind.value!=='manual':!['linear','gaussian'].includes(kind.value);});}
function invalidateModes(){modeValid=false;if(!results)showCharts('<section><h2>Mode field</h2><p>Searching for guided modes…</p></section>');$('labRun').disabled=true;stale();if(worker){worker.terminate();worker=null;}clearTimeout(modeTimer);setStatus('Parameters changed. Updating the guided modes…');modeTimer=setTimeout(listModes,300);}
const descriptions={dispersion:'Track a guided mode across wavelength and calculate its effective index, group index and dispersion.',cutoff:'Follow a guided mode as the wavelength changes and check where it loses confinement.',apodization:'Set the spacing between dimers and calculate the guided modes and field.',inverse:'Estimate spacer thicknesses for a target field envelope, then solve the finite structure.',optimize:'Vary the film thickness and the gap within each dimer to reduce the dispersion of the selected mode.',interface:'Create a single defect or join two domains with opposite dimerizations.',disorder:'Estimate how fabrication errors shift the effective index of the selected mode.'};
function start(data,callback){if(worker)worker.terminate();const active=worker=new Worker('design-worker.js?v=2',{type:'module'}),request=++revision;workerTask=data.task;$('labRun').disabled=true;setStatus('Calculating…');active.onmessage=e=>{if(worker!==active||request!==revision)return;active.terminate();worker=null;if(e.data.error){$('labRun').disabled=!modeValid;setStatus(e.data.error);return;}callback(e.data);$('labRun').disabled=!modeValid;};active.onerror=e=>{if(worker!==active)return;active.terminate();worker=null;$('labRun').disabled=!modeValid;setStatus('Calculation failed: '+e.message);};active.postMessage(data);}
function listModes(){let o;try{o=config(true);}catch(e){modeValid=false;$('labRun').disabled=true;if(!results)showCharts('<section><h2>Mode field</h2><p>'+escapeText(e.message)+'</p></section>');setStatus(e.message);return;}start({...o,listFor:o.task,task:'list'},({list})=>{const sel=$('labMode');sel.innerHTML='';if(!list.length){modeValid=false;if(!results)showCharts('<section><h2>Mode field</h2><p>No guided modes were found for these parameters.</p></section>');setStatus('No guided modes found.');return;}
 state.modeList=list;list.forEach((m,i)=>sel.add(new Option(`Mode ${i+1}, nₑff = ${modeIndex(m.neff)}`,i+1)));let best=0,score=-1;
 list.forEach((m,i)=>{const a=m.field,lo=a[0][0],hi=a.at(-1)[0],width=hi-lo;let total=0,edge=0;for(let j=1;j<a.length;j++){let v=(a[j][1]**2+a[j-1][1]**2)/2*(a[j][0]-a[j-1][0]);total+=v;if(a[j][0]<lo+width*.2||a[j][0]>hi-width*.2)edge+=v;}if(total&&edge/total>score){score=edge/total;best=i;}});let tracked=false;if(modeReference){let closest=-1,overlap=0;list.forEach((m,i)=>{const a=overlapFields(modeReference.field,m.field);if(a>overlap){overlap=a;closest=i;}});if(overlap>=.5){best=closest;tracked=true;}}sel.selectedIndex=best;modeReference=list[best];modeValid=true;previewMode();$('labRun').disabled=false;setStatus(`${list.length} guided ${list.length===1?'mode':'modes'} found. ${tracked?'The selected field most closely matches the previous one.':'The selected mode has the largest fraction of its field intensity near the edges.'}`);});}
const escapeText=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const svgLabel=s=>escapeText(s).replace('n_eff','n<tspan baseline-shift="sub" font-size="11">eff</tspan>').replace('n_g','n<tspan baseline-shift="sub" font-size="11">g</tspan>');
// Keep labels and axes aligned as the available panel width changes.
let charts=[];
const chartObserver=new ResizeObserver(entries=>{
 for(const {target,contentRect} of entries){
  const width=Math.floor(contentRect.width);
  if(!width||!target.isConnected||Number(target.dataset.width)===width)continue;
  target.dataset.width=width;
  target.innerHTML=chartSvg(charts[Number(target.dataset.chart)],width);
 }
});
function showCharts(html){
 chartObserver.disconnect();
 $('designResults').innerHTML=html;
 $('designResults').querySelectorAll('[data-chart]').forEach(node=>chartObserver.observe(node));
}
function plot(title,xlabel,ylabel,series,stack){
 const index=charts.push({title,xlabel,ylabel,series,stack})-1;
 return `<div class="design-chart" data-chart="${index}"></div>`;
}
function chartSvg({title,xlabel,ylabel,series,stack},W){
 const pts=series.flatMap(s=>s.data.filter(([x,y])=>Number.isFinite(x)&&Number.isFinite(y)));
 if(!pts.length)return '<p>No data to plot.</p>';
 let xmin=Math.min(...pts.map(p=>p[0])),xmax=Math.max(...pts.map(p=>p[0]));
 let ymin=Math.min(...pts.map(p=>p[1])),ymax=Math.max(...pts.map(p=>p[1]));
 if(xmin===xmax){xmin-=.5;xmax+=.5;}
 if(ymin===ymax){ymin-=.5;ymax+=.5;}
 const pad=(ymax-ymin)*.08;
 ymin-=pad;ymax+=pad;
 if(stack){ymin=-1.12;ymax=1.12;}
 const yValues=stack?[1,.5,0,-.5,-1]:Array.from({length:5},(_,i)=>ymax-i*(ymax-ymin)/4);
 const labels=yValues.map(y=>tick(y,ymax-ymin));
 const H=stack?Math.min(340,Math.max(235,W*.32)):270,L=Math.max(59,38+8*Math.max(...labels.map(t=>t.length))),R=16,T=14,B=54;
 const X=x=>L+(x-xmin)/(xmax-xmin)*(W-L-R),Y=y=>H-B-(y-ymin)/(ymax-ymin)*(H-T-B);
 let svg=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${escapeText(title)}" fill="#263a4b" font-size="13">`;
 if(stack){
  let z=0;
  for(const a of stack){
   if(a.kind==='film')svg+=`<rect x="${X(z)}" y="${T}" width="${X(z+a.thickness)-X(z)}" height="${H-B-T}" fill="#d5e6f4"/>`;
   z+=a.thickness;
  }
  svg+=`<path d="M${L} ${Y(0)}H${W-R}" stroke="#b6c3cc"/>`;
 }
 svg+=`<rect x="${L}" y="${T}" width="${W-L-R}" height="${H-T-B}" fill="none" stroke="#253746"/>`;
 const intervals=W<430?2:4;
 for(let i=0;i<=intervals;i++){
  const v=xmin+i*(xmax-xmin)/intervals,x=X(v);
  svg+=`<path d="M${x} ${H-B}v5" stroke="#253746"/><text x="${x}" y="${H-B+21}" text-anchor="${i===intervals?'end':'middle'}">${fmt(v)}</text>`;
 }
 yValues.forEach((v,i)=>{svg+=`<path d="M${L-5} ${Y(v)}h5" stroke="#253746"/><text x="${L-9}" y="${Y(v)+4}" text-anchor="end">${labels[i]}</text>`;});
 for(const s of series){
  let segment=[];
  const flush=()=>{
   if(segment.length===1)svg+=`<circle cx="${segment[0][0]}" cy="${segment[0][1]}" r="3" fill="${s.color}"/>`;
   else if(segment.length)svg+=`<polyline fill="none" stroke="${s.color}" stroke-width="2" ${s.dash?'stroke-dasharray="6 4"':''} points="${segment.join(' ')}"/>`;
   segment=[];
  };
  for(const [x,y] of s.data){
   if(!Number.isFinite(x)||!Number.isFinite(y)){flush();continue;}
   segment.push([X(x),Y(y)]);
  }
  flush();
 }
 return svg+`<text x="${(L+W-R)/2}" y="${H-7}" text-anchor="middle" font-size="14">${escapeText(xlabel)}</text><text transform="translate(16 ${(T+H-B)/2}) rotate(-90)" text-anchor="middle" font-size="14">${svgLabel(ylabel)}</text></svg>`;
}
function fieldPanel(mode,stack,p,lambda){
 const component=p.pol==='TM'?'Eₓ':'Hₓ';
 return `<section><div class="design-field-heading"><h2>Mode field</h2><span>n<sub>eff</sub> = ${modeIndex(mode.neff)} at ${fmt(lambda)} nm</span></div>
 ${plot('Mode field and layers','Transverse position z (nm)','Normalized '+component,[{data:mode.field,color:'#0072b2'}],stack)}
 <p class="hint">The shaded layers are the high-index films. The field is normalized to its peak magnitude.</p></section>`;
}
function previewMode(){
 if(results||!modeValid||!modeReference||!state.stack)return;
 charts=[];
 showCharts(fieldPanel(modeReference,state.stack,state.p,number('labLambda')));
}
function draw(result,o){
 results=result;
 $('designStale').hidden=true;
 charts=[];
 const field=result.selected?.field;
 let html=field?fieldPanel(result.selected,result.stack||[],o.p,o.lambda):'';
 if(o.task==='dispersion'){const d=result.data;html+=`<section><h2>Dispersion</h2><div class="plot-grid dispersion-grid">${[['Effective index','n_eff','neff'],['Group index','n_g','ng'],['Chromatic dispersion','D (fs nm⁻¹ cm⁻¹)','D']].map(([t,y,k])=>`<div><h3>${t}</h3>${plot(t,'Wavelength λ (nm)',y,[{data:d.map(x=>[x.lambda,x[k]]),color:'#0072b2'}])}</div>`).join('')}</div>`;let zeros=[];for(let i=1;i<d.length;i++)if(Number.isFinite(d[i-1].D)&&Number.isFinite(d[i].D)&&d[i-1].D*d[i].D<0)zeros.push(fmt(d[i-1].lambda+(d[i].lambda-d[i-1].lambda)*Math.abs(d[i-1].D)/(Math.abs(d[i-1].D)+Math.abs(d[i].D))));html+=`<p>Estimated zero-dispersion wavelengths: <strong>${zeros.length?zeros.join(', ')+' nm':'none found in the calculated interval'}</strong>.</p><p class="hint">Material indices are fixed. The five-point derivative requires two neighboring wavelengths on each side, so dispersion is unavailable near the ends of the sweep or where tracking fails.</p></section>`;}
 if(o.task==='cutoff'){const valid=result.data.filter(x=>x.neff!==null),missing=result.data.filter(x=>x.neff===null), crossings=[];for(let i=1;i<result.data.length;i++){const a=result.data[i-1],b=result.data[i];if(Number.isFinite(a.edge)&&Number.isFinite(b.edge)&&(a.edge-o.threshold)*(b.edge-o.threshold)<0)crossings.push(fmt(a.lambda+(b.lambda-a.lambda)*(o.threshold-a.edge)/(b.edge-a.edge)));}html+=`<section><h2>Guided-mode tracking</h2><div class="plot-grid"><div><h3>Effective index</h3>${plot('Guided branch','Wavelength λ (nm)','n_eff',[{data:result.data.map(x=>[x.lambda,x.neff]),color:'#0072b2'},{data:result.data.map(x=>[x.lambda,o.p.nc]),color:'#b95200',dash:true}])}<p>The dashed line marks the cladding index. ${missing.length?`The branch was not tracked at ${missing.length} sampled wavelengths. The tracked wavelengths span ${fmt(valid[0].lambda)}–${fmt(valid.at(-1).lambda)} nm.`:'The mode remains guided throughout the sweep.'}</p></div><div><h3>Edge localization</h3>${plot('Edge localization','Wavelength λ (nm)','Edge intensity fraction',[{data:result.data.map(x=>[x.lambda,x.edge]),color:'#0072b2'},{data:result.data.map(x=>[x.lambda,o.threshold]),color:'#b95200',dash:true}])}<p>The dashed line marks the chosen threshold. Crossings: ${crossings.length?crossings.join(', ')+' nm':'none in the calculated interval'}.</p></div></div><p class="hint">The edge fraction gives the share of the integrated field intensity in the first and last two periods. A drop below the threshold indicates weaker edge localization. A missing mode can also mean that tracking failed. This solver only follows guided modes.</p></section>`;}
 if(o.task==='apodization'||o.task==='interface')html+=`<section><h2>Guided modes</h2><dl class="design-mode-list">${result.modes.map((n,i)=>`<div><dt>Mode ${i+1}</dt><dd>${modeIndex(n)}</dd></div>`).join('')}</dl><p class="hint">Modes are ordered by decreasing effective index. A localized field alone does not establish a topological origin.</p></section>`;
 if(o.task==='inverse'){const stack=result.stack,limits=[];let z=0,start=null;for(const layer of stack){if(layer.kind==='film'&&start===null)start=z;if(layer.kind==='dimer gap'&&start!==null){}else if(layer.kind==='spacer'&&start!==null){limits.push([start,z]);start=null;}z+=layer.thickness;}const actual=limits.map(([a,b])=>Math.max(0,...field.filter(v=>v[0]>=a&&v[0]<=b).map(v=>Math.abs(v[1])))),maxA=Math.max(...actual,1e-12),maxT=Math.max(...result.target);html+=`<section><h2>Target and calculated envelope</h2>${plot('Dimer field amplitude','Dimer number','Normalized amplitude',[{data:result.target.map((v,i)=>[i+1,v/maxT]),color:'#b95200',dash:true},{data:actual.map((v,i)=>[i+1,v/maxA]),color:'#0072b2'}])}<p class="hint">The blue curve shows the peak amplitude in each dimer. The dashed orange curve gives the target. Each curve is normalized to its own maximum.</p><h2>Designed spacers</h2><p>${result.spacers.map(fmt).join(', ')} nm</p><p>${result.outside?`${result.outside} requested spacings were outside the allowed range and were clipped.`:'All requested spacings are within the allowed range.'} ${result.growing?`${result.growing} amplitude ratios are at least one. Check the field at both boundaries to assess confinement.`:''}</p><p class="hint">The design assumes an isolated edge mode, identical dimers and matched cladding. Coupling between the two edges of the finite waveguide can change the field profile.</p></section>`;}
 if(o.task==='optimize')html+=`<section><h2>Best design found</h2><p class="result-line">d₂ = <strong>${fmt(result.best.d2)} nm</strong>, d₃ = <strong>${fmt(result.best.d3)} nm</strong></p><p>At ${fmt(o.lambda)} nm, D = ${fmt(result.best.D)} fs/(nm cm). The root-mean-square dispersion over the sampled wavelengths is ${fmt(result.best.score)} fs/(nm cm).</p><p class="hint">The field above corresponds to the best dimensions found within the specified ranges. The search assumes constant material indices and may miss a better solution between samples.</p><button id="labApply">Use these dimensions</button></section>`;
 if(o.task==='disorder')html+=`<section><h2>Mode shifts</h2>${plot('Selected mode across realizations','Realization','Δn_eff',[{data:result.data.map(d=>[d.sample,d.neff===null?null:d.neff-result.selected.neff]),color:'#0072b2'},{data:result.data.map(d=>[d.sample,0]),color:'#b95200',dash:true}])}<p class="hint">The dashed line marks the unperturbed effective index. Each layer varies independently within the specified range, with a uniform distribution. Gaps indicate that the solver lost track of the mode.</p></section>`;
 showCharts(html);if($('labApply'))$('labApply').onclick=()=>{state.p.d2=result.best.d2;state.p.d3=result.best.d3;$('labD2').value=fmt(result.best.d2);$('labD3').value=fmt(result.best.d3);summary();changeTask();invalidateModes();};}
// Draw the same layer sequence that the selected calculation will solve.
function renderDesignStructure(){
 const host=$('labStructure');if(!host)return;
 const ids=['labD1','labD2','labD3','labNh','labNl','labNc','labN'];
 const values=ids.map(id=>{const el=$(id);return el.value.trim()===''?NaN:Number(el.value);});
 const [d1,d2,d3,nh,nl,nc,n]=values;
 if(values.some(x=>!Number.isFinite(x))||!Number.isInteger(n)||n<1||n>40||d1<10||d1>800||d2<10||d2>600||d3<10||d3>800||[nh,nl,nc].some(v=>v<1||v>4.2)||nh<=Math.max(nl,nc)){host.innerHTML='<p class="hint">Enter valid layer dimensions, material indices and 1–40 cells to view the structure.</p>';return;}
 const p={...state.p,d1,d2,d3,nh,nl,nc},task=$('labTask').value;
 let stack,heading='Finite stack',cell=Math.ceil(n/2),marker=null;
 try{
  if(task==='apodization'){
   const kind=$('labKind')?.value;if(!kind)throw Error('Choose a spacer profile to view the structure.');
   stack=stackFromSpacers(p,apodized(p,n,kind,number('labMin'),number('labMax'),$('labManual').value));
   heading=kind==='uniform'?'Uniform stack':'Apodized stack';
  }else if(task==='interface'){
   const kind=$('labInterface')?.value,at=number('labCell'),defect=number('labDefect');
   if(!kind)throw Error('Choose a structure to view it.');
   if(!Number.isInteger(at)||at<1||at>n||(kind==='domain'&&at===n))throw Error('Choose a valid interface or defect cell.');
   if(kind==='defect'&&!(defect>0))throw Error('Enter a positive defect gap.');
   if(kind==='domain'){stack=interfaceStack(p,n,at);heading='Interface between domains';cell=at+1;marker={type:'interface',index:at};}
   else{stack=defectStack(p,n,at,defect);heading='Stack with gap defect';cell=at;marker={type:'defect',index:at};}
  }else{stack=periodicStack(p,n);if(task==='inverse'||task==='optimize')heading='Reference stack before design';else if(task==='disorder')heading='Unperturbed reference stack';}
 }catch(error){host.innerHTML=`<p class="hint">${escapeText(error.message)}</p>`;return;}
 state.stack=stack;
 const total=stack.reduce((sum,layer)=>sum+layer.thickness,0),start=30,span=240,outer=12,yy=30,hh=28,film='#2e608d',space='#e4eff7',clad='#eee7f5',ink='#263b4d';
 const dim=(x,y,w,label)=>`<text x="${x}" y="${y}" fill="${ink}" font-size="11.5" text-anchor="${w}">${label}</text>`;
 let svg=`<svg viewBox="0 0 300 232" role="img" aria-label="${heading}: ${n} dimers and an expanded local cell"><title>${heading}</title><rect width="300" height="232" fill="white"/>`;
 svg+=dim(12,13,'start',`${heading} (${n} ${n===1?'dimer':'dimers'})`);
 svg+=`<rect x="${start-outer}" y="${yy}" width="${outer}" height="${hh}" fill="${clad}"/><rect x="${start+span}" y="${yy}" width="${outer}" height="${hh}" fill="${clad}"/>`;
 let z=0,gap=0;for(const layer of stack){const x=start+span*z/total,w=span*layer.thickness/total;svg+=`<rect x="${x}" y="${yy}" width="${w}" height="${hh}" fill="${layer.kind==='film'?film:space}"/>`;if(layer.kind==='dimer gap'){gap++;if(marker?.type==='defect'&&gap===marker.index)svg+=`<rect x="${x}" y="${yy}" width="${w}" height="${hh}" fill="none" stroke="#b95200" stroke-width="1.5"/>`;}z+=layer.thickness;}
 svg+=`<rect x="${start-outer}" y="${yy}" width="${span+2*outer}" height="${hh}" fill="none" stroke="${ink}" stroke-width="0.8"/><path d="M${start} ${yy}v${hh} M${start+span} ${yy}v${hh}" stroke="${ink}" stroke-dasharray="2 2" stroke-width="0.8"/>`;
 if(marker?.type==='interface'){const end=1+4*marker.index,spacer=stack[end-1],pos=stack.slice(0,end).reduce((sum,layer)=>sum+layer.thickness,0)-spacer.thickness/2,x=start+span*pos/total;svg+=`<path d="M${x} 23v42" stroke="#b95200" stroke-width="1.3" stroke-dasharray="3 2"/>`;}
 if(marker)svg+=dim(290,70,'end',marker.type==='interface'?'Dashed line: interface':'Outlined: defect gap');
 const i=cell-1,parts=[stack[4*i].thickness/(i===0?1:2),stack[4*i+1].thickness,stack[4*i+2].thickness,stack[4*i+3].thickness,stack[4*i+4].thickness/(i===n-1?1:2)],cellWidth=parts.reduce((a,b)=>a+b,0);
 svg+=dim(12,82,'start',`Cell ${cell} in detail`);
 const x0=20,width=260,y=93,height=28,scale=width/cellWidth;let x=x0;const mids=[];
 for(let j=0;j<parts.length;j++){const w=parts[j]*scale;mids.push(x+w/2);svg+=`<rect x="${x}" y="${y}" width="${w}" height="${height}" fill="${j===1||j===3?film:space}" stroke="white" stroke-width="0.4"/>`;if(j===2&&marker?.type==='defect')svg+=`<rect x="${x}" y="${y}" width="${w}" height="${height}" fill="none" stroke="#b95200" stroke-width="1.5"/>`;x+=w;}
 svg+=`<rect x="${x0}" y="${y}" width="${width}" height="${height}" fill="none" stroke="${ink}" stroke-width="0.8"/>`;
 const labels=['Left','Film','Gap','Film','Right'],targets=[29,87,150,213,271];
 labels.forEach((v,j)=>{
  svg+=`<path d="M${mids[j]} ${y+height}V127 L${targets[j]} 137" fill="none" stroke="#718297" stroke-width="0.7"/>`+dim(targets[j],149,'middle',v)+dim(targets[j],164,'middle',fmt(parts[j]));
 });
 svg+=dim(150,180,'middle','Layer thickness (nm)');
 svg+=`<rect x="12" y="188" width="10" height="10" fill="${film}"/>`+dim(27,197,'start',`Film nₕ = ${fmt(nh)}`)+`<rect x="158" y="188" width="10" height="10" fill="${space}" stroke="#b6c8d6"/>`+dim(173,197,'start',`Spacer nℓ = ${fmt(nl)}`);
 svg+=`<rect x="12" y="208" width="10" height="10" fill="${clad}" stroke="#c9bed2"/>`+dim(27,217,'start',`Cladding n꜀ = ${fmt(nc)}`)+`<path d="M215 213h48m-5-3 5 3-5 3" fill="none" stroke="${ink}"/>`+dim(270,217,'start','z');
 host.innerHTML=svg+'</svg>';
}
function summary(){let p=state.p;$('labSource').textContent=`Reference period Λ = ${fmt(p.d1+2*p.d2+p.d3)} nm.`;renderDesignStructure();}
export function initDesign(source){clearTimeout(modeTimer);if(worker){worker.terminate();worker=null;}results=null;modeReference=null;modeValid=false;state={p:{...source.p}};let p=state.p;for(const [id,key] of [['labPol','pol'],['labNh','nh'],['labNl','nl'],['labNc','nc'],['labD1','d1'],['labD2','d2'],['labD3','d3']])$(id).value=p[key];$('labLinked').checked=!!p.linked;$('labNc').disabled=!!p.linked;$('labN').value=source.n;$('labLambda').value=fmt(source.lambda);summary();changeTask();invalidateModes();}
export function mountDesign(source){chartObserver.disconnect();$('designView').innerHTML=`<main class="design-view"><div class="design-mobile"><button id="labEdit">Edit parameters</button></div><div class="intro"><h1>1D design tools</h1><p id="designDescription"></p></div><div class="design-layout"><section id="designParameters"><div class="design-step"><h3><span>1</span> Waveguide and materials</h3><div class="design-controls"><label>Polarization<select id="labPol"><option value="TE">TE (Hₓ)</option><option value="TM">TM (Eₓ)</option></select></label><label>Number of cells N<input id="labN" type="number" min="1" max="40" step="1" value="9"></label><label class="wide">Wavelength λ (nm)<input id="labLambda" type="number" min="1" step="any" value="1000"></label></div><details class="design-geometry"><summary>Refractive indices and layer thicknesses</summary><div class="design-controls"><label>Film index nₕ<input id="labNh" type="number" min="1" max="4.2" step="any"></label><label>Spacer index nℓ<input id="labNl" type="number" min="1" max="4.2" step="any"></label><label>Cladding index<input id="labNc" type="number" min="1" max="4.2" step="any"></label><label class="design-check"><input id="labLinked" type="checkbox"> Match cladding to spacer</label><label>Intercell spacer d₁ (nm)<input id="labD1" type="number" min="10" max="800" step="any"></label><label>Film d₂ (nm)<input id="labD2" type="number" min="10" max="600" step="any"></label><label>Intracell gap d₃ (nm)<input id="labD3" type="number" min="10" max="800" step="any"></label></div></details><p id="labSource" class="hint"></p><div id="labStructure" class="design-structure"></div></div><div class="design-step"><h3><span>2</span> Select a guided mode</h3><p class="hint">Modes are listed in order of decreasing effective index.</p><div class="design-controls"><label class="wide">Mode<select id="labMode"><option value="1">1</option></select></label><button id="labFind" type="button">Find modes</button></div></div><div class="design-step"><h3><span>3</span> Choose a calculation</h3><select id="labTask" aria-label="Design tool"><option value="dispersion">Mode dispersion</option><option value="apodization">Spacer apodization</option><option value="inverse">Inverse envelope design</option><option value="cutoff">Guided-mode cutoff</option><option value="optimize">Dispersion design</option><option value="interface">Defects and interfaces</option><option value="disorder">Fabrication disorder</option></select><div id="designTool" class="design-tool"></div><button id="labRun" class="primary">Calculate</button><p id="designStatus" role="status" class="hint"></p><button id="labView" class="design-mobile">View results</button></div></section><div class="design-output"><p id="designMobileStatus" class="design-mobile design-notice" role="status"></p><p id="designStale" class="design-notice" role="status" hidden>Parameters changed. The results below are from the previous calculation.</p><div id="designResults" class="design-results"><section><h2>Ready to calculate</h2><p>Choose a tool, select a guided mode and calculate its response.</p></section></div></div></div></main>`;
 $('labTask').onchange=()=>{changeTask();invalidateModes();};$('labFind').onclick=()=>{clearTimeout(modeTimer);listModes();};
 $('designParameters').addEventListener('input',event=>{const id=event.target.id;if(!id||id==='labTask')return;if(id==='labPol')modeReference=null;if(id==='labLinked'||id==='labNl'){const linked=$('labLinked').checked;$('labNc').disabled=linked;if(linked)$('labNc').value=$('labNl').value;}if(['labN','labNh','labNl','labNc','labLinked','labD1','labD2','labD3','labKind','labMin','labMax','labManual','labInterface','labCell','labDefect'].includes(id))renderDesignStructure();stale();const geometry=['labPol','labNh','labNl','labNc','labLinked','labD1','labD2','labD3','labN','labLambda','labKind','labMin','labMax','labManual','labInterface','labCell','labDefect'].includes(id);if(geometry){refreshProfiles();invalidateModes();}else if(worker&&workerTask!=='list'){worker.terminate();worker=null;revision++;$('labRun').disabled=!modeValid;setStatus('Parameters changed. Calculate again to update the results.');}});
 $('designParameters').addEventListener('change',event=>{if(event.target.id==='labMode'&&state.modeList){modeReference=state.modeList[Number(event.target.value)-1];previewMode();}});
 $('labEdit').onclick=()=>{document.body.classList.add('editingDesign');window.scrollTo(0,0);};$('labView').onclick=()=>{document.body.classList.remove('editingDesign');window.scrollTo(0,0);};$('labRun').onclick=()=>{if(!modeValid){setStatus('Find guided modes for the current structure first.');return;}let o;try{o=config();}catch(e){setStatus(e.message);return;}start(o,({result})=>{setStatus('Calculation complete.');draw(result,o);document.body.classList.remove('editingDesign');});};initDesign(source);
}

