import {overlapFields,periodicStack,stackFromSpacers} from './design-physics.js';
import {apodized,interfaceStack,defectStack,inverse} from './design-engine.js?v=2';
import {goalGraphic} from './design-icons.js?v=1';
import {goals,fields,waveguideFields,readGuide,validateGuide,updateDefaults,refreshOptions,readOptions} from './design-setup.js?v=3';
import {bandSvg} from './design-bands.js?v=1';
import {readParameter,readParameterList,setParameter} from './parameter-input.js?v=1';

const $=id=>document.getElementById(id);
let state, worker;
const number=(id)=>$(id).type==='number'?readParameter($(id)):Number($(id).value), fmt=x=>Number.isFinite(x)?Number(x.toFixed(3)).toString():'—';
const modeIndex=x=>Number.isFinite(x)?x.toFixed(8):'—';
const tick=(x,span)=>!Number.isFinite(x)?'—':span<.001?(x===0?'0':x.toExponential(3)):fmt(x);
const escapeText=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const svgLabel=s=>escapeText(s).replace('n_eff','n<tspan baseline-shift="sub" font-size="11">eff</tspan>').replace('n_g','n<tspan baseline-shift="sub" font-size="11">g</tspan>');
// Keep labels and axes aligned as the available panel width changes.
let charts=[];
const chartObserver=new ResizeObserver(entries=>{
 for(const {target,contentRect} of entries){
  const width=contentRect.width;
  const height=target.closest('.mode-plots') ? contentRect.height : 0;
  const size=width+'x'+height;
  if(!width||!target.isConnected||target.dataset.size===size)continue;
  target.dataset.size=size;
  target.innerHTML=target.id==='designBands'
    ? bandSvg(state.bands,width,height)
    : chartSvg(charts[Number(target.dataset.chart)],width,height);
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
function chartSvg({title,xlabel,ylabel,series,stack},W,pairedHeight){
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
 const H=pairedHeight||(stack?Math.min(340,Math.max(235,W*.32)):270),L=Math.max(59,38+8*Math.max(...labels.map(t=>t.length))),R=16,T=14,B=54;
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
function fieldPanel(mode,stack,p,lambda,kind){
 const component=p.pol==='TM'?'Eₓ':'Hₓ';
 return `<section><div class="design-field-heading"><h2>${kind ? modeTitles[kind] : 'Mode field'}</h2><span>n<sub>eff</sub> = ${modeIndex(mode.neff)} at ${fmt(lambda)} nm</span></div>
 ${plot('Mode field and layers','Transverse position z (nm)','Normalized '+component,[{data:mode.field,color:'#0072b2'}],stack)}
 <p class="hint">The shaded layers are the high-index films. The field is normalized to its peak magnitude.</p></section>`;
}
function draw(result,o){
 charts=[];
 const field=result.selected?.field;
 const kind=['inverse','optimize'].includes(o.task) ? null : state.modes[o.mode-1].kind;
 let html=field?fieldPanel(result.selected,result.stack||[],o.p,o.lambda,kind):'';
 if(o.task==='dispersion'){const d=result.data;html+=`<section><h2>Dispersion</h2><div class="plot-grid dispersion-grid">${[['Effective index','n_eff','neff'],['Group index','n_g','ng'],['Chromatic dispersion','D (fs nm⁻¹ cm⁻¹)','D']].map(([t,y,k])=>`<div><h3>${t}</h3>${plot(t,'Wavelength λ (nm)',y,[{data:d.map(x=>[x.lambda,x[k]]),color:'#0072b2'}])}</div>`).join('')}</div>`;let zeros=[];for(let i=1;i<d.length;i++)if(Number.isFinite(d[i-1].D)&&Number.isFinite(d[i].D)&&d[i-1].D*d[i].D<0)zeros.push(fmt(d[i-1].lambda+(d[i].lambda-d[i-1].lambda)*Math.abs(d[i-1].D)/(Math.abs(d[i-1].D)+Math.abs(d[i].D))));html+=`<p>Estimated zero-dispersion wavelengths: <strong>${zeros.length?zeros.join(', ')+' nm':'none found in the calculated interval'}</strong>.</p><p class="hint">Material indices are fixed. The five-point derivative requires two neighboring wavelengths on each side, so dispersion is unavailable near the ends of the sweep or where tracking fails.</p></section>`;}
 if(o.task==='cutoff'){const valid=result.data.filter(x=>x.neff!==null),missing=result.data.filter(x=>x.neff===null), crossings=[];for(let i=1;i<result.data.length;i++){const a=result.data[i-1],b=result.data[i];if(Number.isFinite(a.edge)&&Number.isFinite(b.edge)&&(a.edge-o.threshold)*(b.edge-o.threshold)<0)crossings.push(fmt(a.lambda+(b.lambda-a.lambda)*(o.threshold-a.edge)/(b.edge-a.edge)));}html+=`<section><h2>Guided-mode tracking</h2><div class="plot-grid"><div><h3>Effective index</h3>${plot('Guided branch','Wavelength λ (nm)','n_eff',[{data:result.data.map(x=>[x.lambda,x.neff]),color:'#0072b2'},{data:result.data.map(x=>[x.lambda,o.p.nc]),color:'#b95200',dash:true}])}<p>The dashed line marks the cladding index. ${missing.length?`The branch was not tracked at ${missing.length} sampled wavelengths. The tracked wavelengths span ${fmt(valid[0].lambda)}–${fmt(valid.at(-1).lambda)} nm.`:'The mode remains guided throughout the sweep.'}</p></div><div><h3>Edge localization</h3>${plot('Edge localization','Wavelength λ (nm)','Edge intensity fraction',[{data:result.data.map(x=>[x.lambda,x.edge]),color:'#0072b2'},{data:result.data.map(x=>[x.lambda,o.threshold]),color:'#b95200',dash:true}])}<p>The dashed line marks the chosen threshold. Crossings: ${crossings.length?crossings.join(', ')+' nm':'none in the calculated interval'}.</p></div></div><p class="hint">The edge fraction gives the share of the integrated field intensity in the first and last two periods. A drop below the threshold indicates weaker edge localization. A missing mode can also mean that tracking failed. This solver only follows guided modes.</p></section>`;}
 if(o.task==='apodization'||o.task==='interface')html+=classifiedModeList(o.mode);
 if(o.task==='inverse'){const stack=result.stack,limits=[];let z=0,start=null;for(const layer of stack){if(layer.kind==='film'&&start===null)start=z;if(layer.kind==='dimer gap'&&start!==null){}else if(layer.kind==='spacer'&&start!==null){limits.push([start,z]);start=null;}z+=layer.thickness;}const actual=limits.map(([a,b])=>Math.max(0,...field.filter(v=>v[0]>=a&&v[0]<=b).map(v=>Math.abs(v[1])))),maxA=Math.max(...actual,1e-12),maxT=Math.max(...result.target);html+=`<section><h2>Target and calculated envelope</h2>${plot('Dimer field amplitude','Dimer number','Normalized amplitude',[{data:result.target.map((v,i)=>[i+1,v/maxT]),color:'#b95200',dash:true},{data:actual.map((v,i)=>[i+1,v/maxA]),color:'#0072b2'}])}<p class="hint">The blue curve shows the peak amplitude in each dimer. The dashed orange curve gives the target. Each curve is normalized to its own maximum.</p><h2>Designed spacers</h2><p>${result.spacers.map(fmt).join(', ')} nm</p><p>${result.outside?`${result.outside} requested spacings were outside the allowed range and were clipped.`:'All requested spacings are within the allowed range.'} ${result.growing?`${result.growing} amplitude ratios are at least one. Check the field at both boundaries to assess confinement.`:''}</p><p class="hint">The design assumes an isolated edge mode, identical dimers and matched cladding. Coupling between the two edges of the finite waveguide can change the field profile.</p></section>`;}
 if(o.task==='optimize')html+=`<section><h2>Best design found</h2><p class="result-line">d₂ = <strong>${fmt(result.best.d2)} nm</strong>, d₃ = <strong>${fmt(result.best.d3)} nm</strong></p><p>At ${fmt(o.lambda)} nm, D = ${fmt(result.best.D)} fs/(nm cm). ${o.objective==='flat'?'The root-mean-square dispersion across the five samples is '+fmt(result.best.score)+' fs/(nm cm).':''}</p><p class="hint">The field above corresponds to the best dimensions found within the specified ranges. The search assumes constant material indices and may miss a better solution between samples.</p><button id="labApply">Use these dimensions</button></section>`;
 if(o.task==='disorder')html+=`<section><h2>Mode shifts</h2>${plot('Selected mode across realizations','Realization','Δn_eff',[{data:result.data.map(d=>[d.sample,d.neff===null?null:d.neff-result.selected.neff]),color:'#0072b2'},{data:result.data.map(d=>[d.sample,0]),color:'#b95200',dash:true}])}<p class="hint">The dashed line marks the unperturbed effective index. Each layer varies independently within the specified range, with a uniform distribution. Gaps indicate that the solver lost track of the mode.</p></section>`;
 showCharts(html);
 if ($('labApply')) $('labApply').onclick=()=>{
   setParameter($('labD2'),result.best.d2);
   setParameter($('labD3'),result.best.d3);
   goTo(1);
 };
}
// Draw the same layer sequence that the selected calculation will solve.
function renderDesignStructure(){
 const host=$('labStructure');state.stack=null;
 const ids=['labD1','labD2','labD3','labNh','labNl','labNc','labN'];
 const values=ids.map(number);
 const [d1,d2,d3,nh,nl,nc,n]=values;
 if(values.some(x=>!Number.isFinite(x))||!Number.isInteger(n)||n<1||n>40||d1<10||d1>800||d2<10||d2>600||d3<10||d3>800||[nh,nl,nc].some(v=>v<1||v>4.2)||nh<=Math.max(nl,nc)){host.innerHTML='<p class="hint">Enter valid layer dimensions, material indices and 1–40 cells to view the structure.</p>';return;}
 const p={...state.p,d1,d2,d3,nh,nl,nc},task=state.step===1?'reference':state.task;
 let stack,heading='Finite stack',cell=Math.ceil(n/2),marker=null;
 try{
  if(task==='apodization'){
   const kind=$('labKind')?.value;if(!kind)throw Error('Choose a spacer profile to view the structure.');
   stack=stackFromSpacers(p,apodized(p,n,kind,number('labMin'),number('labMax'),readParameterList($('labManual'))));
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
 const labels=['Spacer','Film','Gap','Film','Spacer'],targets=[29,87,150,213,271];
 labels.forEach((v,j)=>{
  svg+=`<path d="M${mids[j]} ${y+height}V127 L${targets[j]} 137" fill="none" stroke="#718297" stroke-width="0.7"/>`+dim(targets[j],149,'middle',v)+dim(targets[j],164,'middle',fmt(parts[j]));
 });
 svg+=dim(150,180,'middle','Layer thickness (nm)');
 svg+=`<rect x="12" y="188" width="10" height="10" fill="${film}"/>`+dim(27,197,'start',`Film nₕ = ${fmt(nh)}`)+`<rect x="158" y="188" width="10" height="10" fill="${space}" stroke="#b6c8d6"/>`+dim(173,197,'start',`Spacer nℓ = ${fmt(nl)}`);
 svg+=`<rect x="12" y="208" width="10" height="10" fill="${clad}" stroke="#c9bed2"/>`+dim(27,217,'start',`Cladding n꜀ = ${fmt(nc)}`)+`<path d="M215 213h48m-5-3 5 3-5 3" fill="none" stroke="${ink}"/>`+dim(270,217,'start','z');
 host.innerHTML=svg+'</svg>';
}

// The first two steps define the stack. Only then can we offer its guided modes.
function stopWorker() {
  worker?.terminate();
  worker = null;
}
function status(text='', error=false) {
  const box = $('designStatus');
  box.textContent = text;
  box.classList.toggle('problem',error);
}
function busy(active) {
  $('labNext').disabled = active || (state.step===3 && !state.canRun);
  $('labMode').disabled = active || !state.modes?.length;
  $('labModeFilter').disabled = active || !state.modes?.length;
  $('labNext').textContent = active
    ? (state.loadingModes ? 'Finding modes…' : 'Calculating…')
    : (state.step===3 ? 'Calculate' : 'Next');
}
function solve(data,done) {
  stopWorker();
  const current = worker = new Worker('design-worker.js?v=4',{type:'module'});
  busy(true);
  function finish(error,result) {
    if (worker!==current) return;
    stopWorker();
    try {
      if (error) throw Error(error);
      done(result);
    } catch (e) {
      status(e.message,true);
    } finally { busy(false); }
  }
  current.onmessage = ({data})=>finish(data.error,data);
  current.onerror = e=>finish(e.message || 'The calculation failed. Check the input values.');
  current.postMessage(data);
}

const modeKinds={
  'edge-localized':'Edge-localized',
  'bulk-like':'Bulk-like',
  'gap mode':'Other gap modes',
  unclassified:'Unclassified'
};
const modeTitles={
  'edge-localized':'Edge-localized mode',
  'bulk-like':'Bulk-like mode',
  'gap mode':'Other gap mode',
  unclassified:'Unclassified mode'
};
const referenceNote='This stack is not periodic. The labels use the bands of the original periodic waveguide as a reference. Check the field profile for localization at an interface or defect.';

function classifiedModeList(selected) {
  const groups=Object.entries(modeKinds).map(([kind,label])=>{
    const rows=state.modes.map((m,i)=>m.kind===kind
      ? `<div${i+1===selected?' class="selected"':''}><dt>Mode ${i+1}${i+1===selected?' (shown)':''}</dt><dd>${modeIndex(m.neff)}</dd></div>`
      : '').join('');
    return rows ? `<h3>${label}</h3><dl class="design-mode-list">${rows}</dl>` : '';
  });
  return `<section><h2>Guided modes at the operating wavelength</h2>
    ${state.usesReference?`<p class="hint">${referenceNote}</p>`:''}
    ${groups.join('')}<p class="hint">Mode numbers follow decreasing effective index across all groups.</p></section>`;
}

function filterModes(preferred) {
  const kind=$('labModeFilter').value, select=$('labMode');
  // Keep the solver's original one-based mode number even in a filtered list.
  select.replaceChildren();
  for (const [type,label] of Object.entries(modeKinds)) {
    if (kind!=='all' && kind!==type) continue;
    const group=document.createElement('optgroup');
    group.label=label;
    state.modes.forEach((mode,i)=>{
      if (mode.kind===type) group.append(new Option(`Mode ${i+1}, nₑff = ${modeIndex(mode.neff)}`,i+1));
    });
    if (group.children.length) {
      if (kind==='all') select.append(group);
      else select.append(...group.children);
    }
  }
  if ([...select.options].some(option=>Number(option.value)===preferred)) select.value=preferred;
  selectMode();
}

function setupModeFilter(selected,tracked) {
  const filter=$('labModeFilter'), list=state.modes;
  filter.replaceChildren(new Option(`All guided modes (${list.length})`,'all'));
  for (const [kind,label] of Object.entries(modeKinds)) {
    const count=list.filter(m=>m.kind===kind).length;
    if (!count && !['edge-localized','bulk-like'].includes(kind)) continue;
    const option=new Option(`${label} (${count})`,kind);
    option.disabled=!count;
    filter.add(option);
  }
  const kind=list[selected].kind;
  filter.value=tracked || (kind==='edge-localized' && state.task!=='interface') ? kind : 'all';
  $('modeHelp').textContent=state.usesReference ? referenceNote :
    list.some(m=>m.kind==='edge-localized') ? 'Mode numbers follow decreasing effective index across all groups.' :
    'No guided mode meets the edge-localization criterion at this wavelength.';
  filterModes(selected+1);
}
function modePreview(ref) {
  const {p,lambda}=state.options;
  const {f,zoom}=state.bands;
  const component=p.pol==='TM'?'Eₓ':'Hₓ';
  const hasOther=state.modes.some(m=>!['edge-localized','bulk-like'].includes(m.kind));
  return `<section class="mode-plots">
    <div class="band-preview">
      <div class="design-field-heading">
        <h2>${state.usesReference?'Reference bands':'Projected bands'}</h2>
        <button type="button" class="link" id="bandZoom" aria-pressed="${zoom}">${zoom?'Full map':'Zoom in'}</button>
      </div>
      <div class="design-chart" id="designBands" data-chart="bands"></div>
      <p class="hint">Λ/λ = ${fmt(f)}, &nbsp;k<sub>y</sub>Λ/(2π) = ${fmt(ref.neff*f)}</p>
    </div>
    <div class="field-preview">
      <div class="design-field-heading"><h2>${modeTitles[ref.kind]}</h2></div>
      ${plot('Mode field and layers','Transverse position z (nm)','Normalized '+component,[{data:ref.field,color:'#0072b2'}],state.stack)}
      <p class="hint">n<sub>eff</sub> = ${modeIndex(ref.neff)} at ${fmt(lambda)} nm. Shading marks the high-index films.</p>
    </div>
    <div class="band-key">
      <span class="selected-point">Selected mode</span><span class="band-fill">Bulk bands</span>
      <span class="light-line">Material light lines</span><span class="frequency-line">Operating frequency</span>
      <span class="edge-point">Edge-localized</span><span class="bulk-point">Bulk-like</span>
      ${hasOther?'<span class="other-point">Other modes</span>':''}
    </div>
  </section>`;
}
function selectMode() {
  const ref = state.modes[Number($('labMode').value)-1];
  if (!ref) return;
  state.reference=ref;
  state.canRun=true;
  charts=[];
  const {p,n,lambda,min,max,target}=state.options;
  state.bands.selected=Number($('labMode').value)-1;
  showCharts(modePreview(ref));
  $('bandZoom').onclick=()=>{
    const bands=state.bands, chart=$('designBands');
    bands.zoom=!bands.zoom;
    $('bandZoom').textContent=bands.zoom?'Full map':'Zoom in';
    $('bandZoom').setAttribute('aria-pressed',String(bands.zoom));
    const {width,height}=chart.getBoundingClientRect();
    chart.innerHTML=bandSvg(bands,width,height);
  };
  status('');
  if (state.task==='inverse') {
    try {
      // Check the same edge branch and spacer limits as the actual design.
      inverse(p,n,lambda,ref,target,min,max);
    } catch (e) {
      state.canRun=false;
      status(e.message,true);
    }
  }
  busy(false);
}
function findModes() {
  const o=state.options;
  const key=JSON.stringify([o.p,o.lambda,state.stack]);
  if (key===state.modeKey && state.modes?.length) {
    selectMode();
    return;
  }
  const old=state.reference;
  state.canRun=false;
  state.modes=[];
  $('labModeFilter').replaceChildren(new Option('All guided modes','all'));
  $('labMode').replaceChildren(new Option('Finding modes…',''));
  $('modeHelp').textContent='';
  showCharts('');
  state.loadingModes=true;
  solve({p:o.p,lambda:o.lambda,stack:state.stack,task:'list'},({list,reference,cell,f,rows,max})=>{
    state.modes=list;
    state.bands={cell,f,rows,max,modes:list,zoom:false};
    state.usesReference=reference==='reference';
    if (!list.length) {
      $('labMode').replaceChildren(new Option('No guided modes',''));
      status('No guided modes were found. Go back and adjust the wavelength or waveguide.',true);
      return;
    }
    state.modeKey=key;
    const scores=list.map(m=>old ? overlapFields(old.field,m.field) : 0);
    const tracked=Math.max(...scores)>=.5;
    const gap=state.task==='interface' ? list.findIndex(m=>m.kind==='gap mode') : -1;
    const edge=list.findIndex(m=>m.kind==='edge-localized');
    const selected=tracked ? scores.indexOf(Math.max(...scores)) : gap>=0 ? gap : Math.max(0,edge);
    setupModeFilter(selected,tracked);
  });
}

function syncCladding() {
  $('labNc').disabled=$('labLinked').checked;
  if ($('labLinked').checked) setParameter($('labNc'),number('labNl'));
}
function previewStructure() {
  syncCladding();
  const guide=readGuide(state.base);
  if (state.step===2) refreshOptions(state.task,guide);
  renderDesignStructure();
  const {d1,d2,d3}=guide.p;
  $('labSource').textContent=state.stack ? `Reference period Λ = ${fmt(d1+2*d2+d3)} nm` : '';
}
function focusHeading(id) {
  if ($('designView').hidden) return;
  $(id).focus({preventScroll:true});
  window.scrollTo(0,0);
}
function chooseGoal(task) {
  if (task!==state.task) {
    state.task=task;
    state.reference=null;
    state.modeKey=null;
    state.modes=[];
    $('designTool').innerHTML=fields[task];
  }
  goTo(1);
}
function calculationSummary(o) {
  const guide = `${o.n} ${o.n===1?'cell':'cells'}, ${o.p.pol} at ${fmt(o.lambda)} nm`;
  let detail;
  switch (o.task) {
    case 'dispersion':
    case 'cutoff':
      detail = `${o.points} wavelengths from ${fmt(o.start)} to ${fmt(o.end)} nm`;
      if (o.task==='cutoff') detail += `, with an edge threshold of ${o.threshold}`;
      break;
    case 'apodization':
      detail = $('labKind').selectedOptions[0].textContent+' spacer profile';
      break;
    case 'inverse':
      detail = `Internal spacers between ${o.min} and ${o.max} nm`;
      break;
    case 'interface':
      detail = o.interfaceKind==='domain' ? `Interface after cell ${o.cell}` : `Gap of ${o.defect} nm in cell ${o.cell}`;
      break;
    case 'optimize':
      detail = o.objective==='flat' ? `Minimum RMS dispersion over ${o.band} nm` : 'Minimum absolute dispersion at the operating wavelength';
      break;
    case 'disorder':
      detail = `${o.realizations} samples with up to ${o.amount}% variation in ${o.disorderKind==='index'?'refractive index':'layer thickness'}`;
      break;
  }
  return guide+'. '+detail+'.';
}
function goTo(step) {
  stopWorker();
  state.step=step;
  status('');
  $('goalPicker').hidden=step!==0;
  $('designFlow').hidden=step===0;
  if (!step) {
    focusHeading('goalTitle');
    return;
  }
  const goal=goals[state.task], finished=step===4;
  const titles=['Waveguide',goal.step,'Guided mode','Results'];
  $('flowTitle').textContent=goal.title;
  $('designProgress').innerHTML=titles.map((title,i)=>{
    const label=`<span>${i+1}</span>${title}`;
    return step>i+1
      ? `<li class="complete"><button data-step="${i+1}">${label}</button></li>`
      : `<li ${step===i+1?'aria-current="step"':''}>${label}</li>`;
  }).join('');
  $('stepTitle').textContent=titles[step-1];
  $('stepHint').textContent=[
    'Adjust the starting values from the 1D model.'+
      (state.task==='inverse'?' This design requires matching spacer and cladding indices.':''),
    goal.hint,
    state.task==='inverse' ? 'Choose a reference mode close to a semi-infinite edge solution. The calculation will compare the target envelope with the field in the finite waveguide.'
      : state.task==='interface' || state.task==='apodization'
        ? 'Inspect the modes of the modified waveguide. Select the field profile you want to examine.'
        : 'Select the mode to follow. The field profile is evaluated at the operating wavelength.',
    ''
  ][step-1];
  $('guideFields').hidden=step!==1;
  $('designTool').hidden=step!==2;
  $('modeFields').hidden=step!==3;
  $('designInputs').hidden=finished;
  $('structurePreview').hidden=step>2;
  $('designResults').hidden=step<3;
  $('labNext').hidden=finished;
  $('labBack').textContent=step===1?'Back to objectives':finished?'Change mode':'Back';
  $('changeGoal').hidden=step===1;
  $('designBody').classList.toggle('choosing-mode',step===3);
  $('designBody').classList.toggle('show-results',finished);
  $('stepTitle').hidden=finished;
  if (step===2) updateDefaults(state.task,readGuide(state.base));
  if (step<=2) previewStructure();
  if (step===3) {
    $('modeSummary').textContent=calculationSummary(state.options);
    findModes();
  }
  busy(!!worker);
  focusHeading('flowTitle');
}
function nextStep() {
  if (worker) return;
  status('');
  const step=state.step;
  const panel=step===1?'guideFields':step===2?'designTool':'modeFields';
  for (const el of $(panel).querySelectorAll('input,select,textarea')) {
    if (!el.reportValidity()) return;
  }
  try {
    const guide=readGuide(state.base);
    validateGuide(state.task,guide);
    if (step===1) {
      if (state.p.pol!==guide.p.pol) state.reference=null;
      state.p=guide.p;
      goTo(2);
    } else if (step===2) {
      state.options=readOptions(state.task,guide);
      renderDesignStructure();
      if (!state.stack) throw Error('Check the layer dimensions before selecting a mode.');
      goTo(3);
    } else if (step===3 && state.canRun) {
      const o={...state.options,mode:number('labMode')};
      state.loadingModes=false;
      status('Calculating the response of the selected mode…');
      solve(o,({result})=>{
        draw(result,o);
        goTo(4);
      });
    }
  } catch (e) { status(e.message,true); }
}

export function mountDesign(source) {
  const key=JSON.stringify(source);
  if (state?.sourceKey===key) return;
  stopWorker();
  chartObserver.disconnect();
  state={sourceKey:key,base:source.p,p:source.p,step:0};
  $('designView').innerHTML=`<main class="design-view">
    <div id="goalPicker">
      <h1 id="goalTitle" tabindex="-1">1D design tools</h1>
      <p class="design-lead">Choose an objective for the finite multilayer waveguide.</p>
      <div class="goal-grid">${Object.entries(goals).map(([id,g])=>`
        <button type="button" class="goal-card" data-goal="${id}">
          ${goalGraphic(id)}
          <span class="goal-name">${g.title}<span aria-hidden="true">→</span></span>
          <span class="goal-description">${g.description}</span>
        </button>`).join('')}
      </div>
    </div>
    <div id="designFlow" hidden>
      <div class="flow-heading"><h1 id="flowTitle" tabindex="-1"></h1>
        <button type="button" id="changeGoal" class="link">All objectives</button>
      </div>
      <ol id="designProgress" aria-label="Design progress"></ol>
      <div id="designBody">
        <section id="designInputs">
          <h2 id="stepTitle"></h2>
          <p id="stepHint" class="hint"></p>
          <div id="guideFields">${waveguideFields}</div>
          <div id="designTool" class="design-tool"></div>
          <div id="modeFields">
            <p id="modeSummary"></p>
            <label>Mode type<select id="labModeFilter"></select></label>
            <label>Guided mode<select id="labMode"></select></label>
            <p id="modeHelp" class="hint"></p>
            <details class="mode-criteria">
              <summary>How are modes classified?</summary>
              <p>At the operating wavelength, we compare each effective index with the bands of the infinite periodic crystal.</p>
              <p><strong>Bulk-like</strong> modes lie in a bulk band. For modes in an internal gap, we compare the mean squared field in the two outer quarters of the stack with that in the central half. We exclude the cladding.</p>
              <p>If the outer mean is larger, we label the mode <strong>edge-localized</strong>. Otherwise it appears under <strong>Other gap modes</strong>. Modes outside these bands and gaps remain unclassified.</p>
              <p>Localization alone does not establish a topological origin.</p>
            </details>
          </div>
        </section>
        <section id="structurePreview">
          <h2>Waveguide cross-section</h2>
          <div class="design-structure" id="labStructure"></div>
          <p id="labSource" class="hint"></p>
        </section>
        <div id="designResults" class="design-results"></div>
      </div>
      <div class="design-actions">
        <button type="button" id="labBack">Back</button>
        <p id="designStatus" role="status"></p>
        <button type="button" id="labNext" class="primary">Next</button>
      </div>
    </div>
  </main>`;
  $('labPol').value=source.p.pol;
  for (const k of ['Nh','Nl','Nc','D1','D2','D3']) setParameter($('lab'+k),source.p[k.toLowerCase()]);
  $('labLinked').checked=!!source.p.linked;
  $('labN').value=source.n;
  setParameter($('labLambda'),source.lambda);
  $('goalPicker').querySelectorAll('[data-goal]').forEach(b=>b.onclick=()=>chooseGoal(b.dataset.goal));
  $('designProgress').onclick=e=>{
    const button=e.target.closest('button[data-step]');
    if (button) goTo(Number(button.dataset.step));
  };
  $('changeGoal').onclick=()=>goTo(0);
  $('labBack').onclick=()=>goTo(state.step-1);
  $('labNext').onclick=nextStep;
  $('labMode').onchange=selectMode;
  $('labModeFilter').onchange=()=>filterModes(number('labMode'));
  $('designInputs').oninput=e=>{
    if (state.step>2) return;
    if (state.step===2) e.target.dataset.edited='true';
    status('');
    previewStructure();
  };
}
