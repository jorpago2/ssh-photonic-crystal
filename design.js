import {completedDesign,compatible,spacerInputs,matchMode} from './design-chain.js?v=1';
import {repeatingCell} from './design-classify.js?v=3';
import {axes} from './diagram.js?v=1';
import {fieldStack,periodicStack,stackFromSpacers} from './design-physics.js?v=2';
import {apodized,interfaceStack,defectStack,inverse} from './design-engine.js?v=5';
import {goalGraphic} from './design-icons.js?v=3';
import {groups,goals,fields,waveguideFields,readGuide,validateGuide,updateDefaults,refreshOptions,readOptions} from './design-setup.js?v=6';
import {bandSvg} from './design-bands.js?v=2';
import {formatResult as fmt,readParameter,readParameterList,setParameter,setParameterList} from './parameter-input.js?v=2';

const $=id=>document.getElementById(id);
let state, worker;
// Available while the page is open, including when switching between model tabs.
const designs=[];
const number=(id)=>$(id).type==='number'?readParameter($(id)):Number($(id).value);
const tick=(x,span)=>Math.abs(x)<1e-10*span?'0':fmt(x);
function scaleTicks(lo,hi,count){
 const target=(hi-lo)/count,unit=10**Math.floor(Math.log10(target));
 const step=unit*([1,2,2.5,5].find(v=>v*unit>=target)??10);
 const n=Math.ceil(lo/step-1e-9),m=Math.floor(hi/step+1e-9);
 return Array.from({length:Math.max(0,m-n+1)},(_,i)=>(n+i)*step);
}
const escapeText=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sub=s=>`<tspan baseline-shift="-0.28em" font-size="75%">${s}</tspan>`;
const svgLabel=s=>escapeText(s).replace(/([nEH])_(eff|g|x)/g,(_,letter,index)=>letter+sub(index));
const component=p=>p.pol==='TM'?'E_x':'H_x';
function fieldKey(o){
 const feature=o.feature||o;
 const marked=feature.interfaceKind ? (feature.interfaceKind==='domain'?' The dashed line marks the interface.':' The dashed line marks the centre of the modified gap.') : '';
 return `<div class="field-key"><svg viewBox="-20 -32 60 50" aria-label="Cross-section axes" role="img">${axes(0,0)}</svg>
   <p class="hint">Light propagates along +<i>y</i>, out of the page. The field is uniform along <i>x</i> and normalized to its peak magnitude. The stack starts at <i>z</i> = 0. Blue shading marks the films.${marked}</p></div>`;
}
// The interface joins two different half-spacers. It need not bisect their sum.
function featurePosition(stack,o){
 const feature=o.feature||o;
 if(!feature.interfaceKind)return null;
 const domain=feature.interfaceKind==='domain';
 const i=domain?4*feature.cell:4*(feature.cell-1)+2;
 return stack.slice(0,i).reduce((z,a)=>z+a.thickness,0)+(domain?o.p.d1:stack[i].thickness)/2;
}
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
 const marker=stack?featurePosition(stack,state.options):null;
 const index=charts.push({title,xlabel,ylabel,series,stack,marker})-1;
 return `<div class="design-chart" data-chart="${index}"></div>`;
}
function chartSvg({title,xlabel,ylabel,series,stack,marker},W,pairedHeight){
 const pts=series.flatMap(s=>s.data.filter(([x,y])=>Number.isFinite(x)&&Number.isFinite(y)));
 if(!pts.length)return '<p>No data to plot.</p>';
 let xmin=Math.min(...pts.map(p=>p[0])),xmax=Math.max(...pts.map(p=>p[0]));
 let ymin=Math.min(...pts.map(p=>p[1])),ymax=Math.max(...pts.map(p=>p[1]));
 if(xmin===xmax){xmin-=.5;xmax+=.5;}
 if(ymin===ymax){ymin-=.5;ymax+=.5;}
 const pad=(ymax-ymin)*.08;
 ymin-=pad;ymax+=pad;
 if(stack){ymin=-1.12;ymax=1.12;}
 const yValues=stack?[1,.5,0,-.5,-1]:scaleTicks(ymin,ymax,6);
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
  if(marker!=null)svg+=`<path d="M${X(marker)} ${T}V${H-B}" stroke="#b95200" stroke-width="1.8" stroke-dasharray="5 3"/>`;
  svg+=`<path d="M${L} ${Y(0)}H${W-R}" stroke="#b6c3cc"/>`;
 }
 svg+=`<rect x="${L}" y="${T}" width="${W-L-R}" height="${H-T-B}" fill="none" stroke="#253746"/>`;
 const discrete=series.some(s=>s.pointsOnly||(s.dots&&!s.continuous));
 const count=Math.max(1,Math.min(W<430?3:6,Math.floor(xmax)-Math.ceil(xmin)+1));
 const xt=discrete
  ? Array.from({length:count},(_,i)=>Math.round(xmin+i*(xmax-xmin)/Math.max(1,count-1)))
  : scaleTicks(xmin,xmax,Math.max(3,Math.floor((W-L-R)/64)));
 for(const v of xt){
  const x=X(v);
  svg+=`<path d="M${x} ${H-B}v5" stroke="#253746"/><text x="${x}" y="${H-B+21}" text-anchor="${x>W-30?'end':'middle'}">${tick(v,xmax-xmin)}</text>`;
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
   if(s.dots||s.pointsOnly)svg+=`<circle cx="${X(x)}" cy="${Y(y)}" r="3.6" fill="${s.color}"/>`;
   if(!s.pointsOnly)segment.push([X(x),Y(y)]);
  }
  flush();
 }
 return svg+`<text x="${(L+W-R)/2}" y="${H-7}" text-anchor="middle" font-size="14">${escapeText(xlabel)}</text><text transform="translate(16 ${(T+H-B)/2}) rotate(-90)" text-anchor="middle" font-size="14">${svgLabel(ylabel)}</text></svg>`;
}
// Evaluate the actual layer solution densely only for the displayed mode.
function displayField(p,stack,lambda,neff){
 return fieldStack(p,stack,lambda,neff,{samples:64,tailSamples:160}).points;
}
function fieldPanel(result,o){
 const mode=result.selected, ref=state.modes[o.mode-1];
 const titles={inverse:'Field in the designed waveguide',optimize:'Field in the optimized waveguide',disorder:'Unperturbed mode'};
 const heading=titles[o.task]||`${modeTitles[ref.kind]} (mode ${o.mode})`;
 return `<section><div class="design-field-heading"><h2>${heading}</h2><span>${o.p.pol}, n<sub>eff</sub> = ${fmt(mode.neff)} at ${fmt(o.lambda)} nm</span></div>
 ${plot('Mode field and layers','Transverse position z (nm)','Normalized '+component(o.p),[{data:mode.field,color:'#0072b2'}],result.stack)}
 ${fieldKey(o)}</section>`;
}
function crossings(data,key,level){
 const found=[];
 data.forEach((b,i)=>{
  if(!Number.isFinite(b[key]))return;
  const a=data[i-1];
  if(b[key]===level)found.push(fmt(b.lambda));
  else if(Number.isFinite(a?.[key])&&(a[key]-level)*(b[key]-level)<0)
   found.push(fmt(a.lambda+(b.lambda-a.lambda)*(level-a[key])/(b[key]-a[key])));
 });
 return found.join(', ');
}
function dispersionResults(data){
 const panels=[['Effective index','n_eff','neff'],['Group index','n_g','ng'],['Waveguide dispersion','D (fs nm⁻¹ cm⁻¹)','D']];
 const zeros=crossings(data,'D',0);
 const message=zeros?`Estimated zero-dispersion wavelengths (nm) — <strong>${zeros}</strong>.`
   :data.some(d=>Number.isFinite(d.D))?'The calculated dispersion curve has no detected zero.':'Too few consecutive samples to calculate dispersion.';
 return `<section><h2>Wavelength sweep</h2><div class="plot-grid dispersion-grid">${panels.map(([t,y,k])=>
  `<div><h3>${t}</h3>${plot(t,'Wavelength λ (nm)',y,[{data:data.map(x=>[x.lambda,x[k]]),color:'#0072b2'}])}</div>`).join('')}</div>
  <p>${message}</p><p class="hint">The material indices remain fixed. Both derivatives require two tracked wavelengths on either side, so the group index and dispersion curves cover a shorter interval.</p></section>`;
}
function cutoffResults(data,o){
 const valid=data.filter(d=>Number.isFinite(d.neff)), missing=data.length-valid.length;
 const hits=crossings(data,'edge',o.threshold);
 const series=(key,line)=>[{data:data.map(d=>[d.lambda,d[key]]),color:'#0072b2'},{data:data.map(d=>[d.lambda,line]),color:'#b95200',dash:true}];
 return `<section><h2>Guidance and edge localization</h2><div class="plot-grid"><div><h3>Effective index</h3>
  ${plot('Guided branch','Wavelength λ (nm)','n_eff',series('neff',o.p.nc))}
  <p>The dashed line marks the cladding index n<sub>c</sub> = ${fmt(o.p.nc)}. ${missing?
    `The solver tracked the mode from ${fmt(valid[0].lambda)} to ${fmt(valid.at(-1).lambda)} nm. A missing solution alone cannot establish cutoff.`:
    'The mode remains guided at every sampled wavelength.'}</p></div>
  <div><h3>Field near the edges</h3>${plot('Edge localization','Wavelength λ (nm)','Edge fraction',series('edge',o.threshold))}
  <p>The dashed line marks the chosen threshold of ${fmt(o.threshold)}. ${hits?'The fraction reaches this value at approximately '+hits+' nm.':'The tracked samples show no crossing.'} Crossing this threshold does not imply cutoff.</p></div></div>
  <p class="hint">The edge fraction integrates the squared field in up to two cells at each end and divides by the integral over the plotted profile, including 1.5Λ of cladding on each side. ${o.n<=4?'Here the two edge regions cover the whole stack. ':''}The mode selector uses a separate comparison between the outer quarters and the centre.</p></section>`;
}
function envelopeResults(result){
 const actual=[],spacers=[];
 let z=0,start;
 for(const layer of result.stack){
  if(layer.kind==='spacer'){
   spacers.push(layer.thickness);
   if(start!=null)actual.push(Math.max(0,...result.selected.field.filter(([x])=>x>=start&&x<=z).map(([,y])=>Math.abs(y))));
   start=z+layer.thickness;
  }
  z+=layer.thickness;
 }
 const normalize=values=>{const peak=Math.max(...values)||1;return values.map((v,i)=>[i+1,v/peak]);};
 const target=normalize(result.target), profile=normalize(actual);
 const errors=profile.map(([,v],i)=>Math.abs(v-target[i][1])), worst=Math.max(...errors);
 return `<section><h2>Target and calculated envelope</h2>
  ${plot('Dimer field amplitude','Dimer number','Normalized amplitude',[{data:target,color:'#b95200',dash:true},{data:profile,color:'#0072b2',dots:true}])}
  <p>The largest amplitude difference is <strong>${fmt(worst)}</strong> at dimer ${errors.indexOf(worst)+1}. The blue points give the peak field magnitude in each dimer. The dashed curve shows the target. Each profile is normalized to its own maximum.</p>
  <p class="hint">The spacer design assumes a single edge in a semi-infinite crystal. In the finite waveguide, the two edges can couple. We show the guided mode with the largest field overlap with the original mode, so its envelope can differ from the target.</p>
  <h3>Physical spacer thicknesses</h3><p>From left to right, the internal spacers measure ${spacers.slice(1,-1).map(fmt).join(', ')} nm. The left and right end layers measure ${fmt(spacers[0])} and ${fmt(spacers.at(-1))} nm, respectively.</p>
  <p>${result.outside?`${result.outside} of the requested internal spacings fell outside the allowed range and were clipped.`:'All internal spacings fall within the specified limits.'}</p></section>`;
}
function optimizationResults(result,o){
 const b=result.best, band=o.objective==='band', units='fs/(nm cm)';
 const limit=b.d2===o.d2min||b.d2===o.d2max||b.d3===o.d3min||b.d3===o.d3max;
 const values=b.samples.map(s=>s.D), low=Math.min(...values), high=Math.max(...values);
 const worst=b.samples.reduce((a,v)=>Math.abs(v.D-o.targetD)>Math.abs(a.D-o.targetD)?v:a);
 const signMiss=o.targetD>0?low<=0:o.targetD<0?high>=0:false;
 const regime=d=>d>0?'anomalous':d<0?'normal':'zero';
 const warning=signMiss?`<p class="target-warning">The best design found does not give ${regime(o.targetD)} dispersion ${band?'at every sampled wavelength':'at the selected wavelength'}.</p>`:'';
 const curve=band?`<div class="target-curve">
   ${plot('Calculated and target dispersion','Wavelength λ (nm)','D (fs nm⁻¹ cm⁻¹)',[
     {data:b.samples.map(s=>[s.lambda,o.targetD]),color:'#b95200',dash:true},
     {data:b.samples.map(s=>[s.lambda,s.D]),color:'#0072b2',dots:true,continuous:true}
   ])}
   <p class="hint">The blue points show the calculated dispersion. The dashed line marks the target.</p>
  </div>`:'';
 return `<section class="target-result"><h2>Closest match found</h2>
  <div class="${band?'target-columns':''}"><div>
   <p class="result-line">Film thickness d<sub>2</sub> = <strong>${fmt(b.d2)} nm</strong>, gap d<sub>3</sub> = <strong>${fmt(b.d3)} nm</strong>.</p>
   <dl class="target-values">
    <div><dt>Target D</dt><dd>${fmt(o.targetD)} ${units}</dd></div>
    <div><dt>Calculated D at ${fmt(o.lambda)} nm</dt><dd>${fmt(b.D)} ${units}</dd></div>
    ${band?`<div><dt>Range across the band</dt><dd>${fmt(low)} to ${fmt(high)} ${units}</dd></div>`:''}
    <div><dt>${band?'RMS deviation':'Absolute deviation'}</dt><dd>${fmt(b.score)} ${units}</dd></div>
    ${band?`<div><dt>Largest deviation at ${fmt(worst.lambda)} nm</dt><dd>${fmt(Math.abs(worst.D-o.targetD))} ${units}</dd></div>`:''}
   </dl>
   ${warning}
   <p class="hint">${limit?'At least one dimension lies at a search limit. ':''}${band?
     `We use ${b.searchSamples} wavelengths for the initial search and compare the closest designs at ${b.samples.length} wavelengths, including both ends of the band. The reported deviations apply to these samples.`:
     'We minimize the absolute deviation at the selected wavelength.'} Material indices remain fixed.</p>
  </div>${curve}</div></section>`;
}
function disorderResults(result){
 const data=result.data, count=data.filter(d=>Number.isFinite(d.neff)).length;
 return `<section><h2>Effective index shifts</h2>
 ${plot('Selected mode across realizations','Realization','Δn_eff',[
   {data:data.map(d=>[d.sample,0]),color:'#b95200',dash:true},
   {data:data.map(d=>[d.sample,d.neff===null?null:d.neff-result.selected.neff]),color:'#0072b2',pointsOnly:true}])}
 <p>We tracked the mode in ${count} of ${data.length} realizations. Each point gives the perturbed effective index minus the unperturbed value. The dashed line marks zero shift.</p>
 <p class="hint">We select the perturbed mode by field overlap. Nearly degenerate modes can mix, so the closest field profile may change between realizations.</p></section>`;
}
function draw(result,o){
 charts=[];
 const p=result.best?{...o.p,d2:result.best.d2,d3:result.best.d3}:o.p;
 result.selected.field=displayField(p,result.stack,o.lambda,result.selected.neff);
 let html=`<p class="result-summary">${escapeText(calculationSummary(o))}</p>`;
 if(o.task==='optimize')html+=optimizationResults(result,o);
 html+=fieldPanel(result,o);
 switch(o.task){
  case 'dispersion':html+=dispersionResults(result.data);break;
  case 'cutoff':html+=cutoffResults(result.data,o);break;
  case 'apodization':
  case 'interface':html+=classifiedModeList(o.mode);break;
  case 'inverse':html+=envelopeResults(result);break;
  case 'disorder':html+=disorderResults(result);break;
 }
 showCharts(html);
 saveDesign(o,result);
}

function sourceLabel(source){
 return `Design ${source.id} — ${goals[source.task].title}`;
}
function sourceDescription(source){
 const label=source.feature?(source.feature.interfaceKind==='domain'?'two domains':'gap defect')
   :source.uniform?'periodic stack':'custom spacers';
 return `${source.n} cells, ${label}. ${source.p.pol} mode ${source.mode.level} at ${fmt(source.lambda)} nm, effective index ${fmt(source.mode.neff)}.`;
}
function updatePicker(){
 const select=$('designSource');
 select.replaceChildren(new Option('Original 1D waveguide','0'),...designs.map(d=>new Option(sourceLabel(d),d.id)));
 select.value=String(state.sourceId);
 $('sourcePicker').hidden=!designs.length;
 const source=designs[state.sourceId-1];
 $('sourceInfo').textContent=source?sourceDescription(source)+' Only tools compatible with this geometry are available.':'Start with the parameters from the 1D model.';
 for(const button of $('goalPicker').querySelectorAll('[data-goal]')){
  button.disabled=!compatible(source,button.dataset.goal);
  button.title=button.disabled?'This tool requires a periodic starting structure or identical dimers.':'';
 }
}
function saveDesign(o,result){
 const source=completedDesign(o,result);
 source.id=designs.push(source);
 state.sourceId=source.id;
 const select=$('nextTool');
 select.replaceChildren();
 for(const group of groups){
  const options=document.createElement('optgroup');
  options.label=group.title;
  for(const task of group.tools){
   if(compatible(source,task))options.append(new Option(goals[task].title,task));
  }
  if(options.children.length)select.append(options);
 }
 const suggested={optimize:'inverse',inverse:'disorder',apodization:'dispersion',interface:'disorder',dispersion:'disorder',cutoff:'disorder',disorder:'dispersion'};
 select.value=source.n===1&&o.task==='optimize'?'dispersion':suggested[o.task];
 $('continueInfo').textContent=o.task==='disorder'
   ? 'Continue with the unperturbed waveguide and its selected mode.'
   : ['inverse','apodization'].includes(o.task)
     ? 'The next tool uses the new spacers. In a finite waveguide, changing them can shift the dispersion. You can check it with Calculate mode dispersion.'
     : 'The next tool starts from this layer sequence and the selected mode at the operating wavelength.';
 $('continueDesign').onclick=()=>chooseGoal(select.value,source);
 updatePicker();
}
function layerSummary(stack){
 const rows=stack.map((a,i)=>`<tr><td>${i+1}</td><td>${a.kind}</td><td>${fmt(a.thickness)}</td></tr>`).join('');
 return `<details class="mode-criteria"><summary>Layer thicknesses from left to right</summary>
   <div class="layer-list"><table><thead><tr><th>Layer</th><th>Type</th><th>Thickness (nm)</th></tr></thead><tbody>${rows}</tbody></table></div></details>`;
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
  }else if(state.custom){
   stack=state.source.stack.map(a=>({...a,index:a.kind==='film'?nh:nl}));
   heading='Imported waveguide';
   const feature=state.source.feature;
   if(feature){
    const domain=feature.interfaceKind==='domain';
    marker={type:domain?'interface':'defect',index:feature.cell};
    cell=domain?feature.cell+1:feature.cell;
   }
  }else{stack=periodicStack(p,n);if(task==='inverse'||task==='optimize')heading='Reference stack before design';else if(task==='disorder')heading='Unperturbed reference stack';}
 }catch(error){host.innerHTML=`<p class="hint">${escapeText(error.message)}</p>`;return;}
 state.stack=stack;
 const total=stack.reduce((sum,layer)=>sum+layer.thickness,0),start=30,span=240,outer=12,yy=30,hh=28,film='#2e608d',space='#e4eff7',clad='#eee7f5',ink='#263b4d';
 const dim=(x,y,w,label)=>`<text x="${x}" y="${y}" fill="${ink}" font-size="11.5" text-anchor="${w}">${label}</text>`;
 let svg=`<svg viewBox="0 0 300 251" role="img" aria-label="${heading}: ${n} dimers and an expanded local cell"><title>${heading}</title><rect width="300" height="251" fill="white"/>`;
 svg+=dim(12,13,'start',`${heading} (${n} ${n===1?'dimer':'dimers'})`);
 svg+=`<rect x="${start-outer}" y="${yy}" width="${outer}" height="${hh}" fill="${clad}"/><rect x="${start+span}" y="${yy}" width="${outer}" height="${hh}" fill="${clad}"/>`;
 let z=0,gap=0;for(const layer of stack){const x=start+span*z/total,w=span*layer.thickness/total;svg+=`<rect x="${x}" y="${yy}" width="${w}" height="${hh}" fill="${layer.kind==='film'?film:space}"/>`;if(layer.kind==='dimer gap'){gap++;if(marker?.type==='defect'&&gap===marker.index)svg+=`<rect x="${x}" y="${yy}" width="${w}" height="${hh}" fill="none" stroke="#b95200" stroke-width="1.5"/>`;}z+=layer.thickness;}
 svg+=`<rect x="${start-outer}" y="${yy}" width="${span+2*outer}" height="${hh}" fill="none" stroke="${ink}" stroke-width="0.8"/><path d="M${start} ${yy}v${hh} M${start+span} ${yy}v${hh}" stroke="${ink}" stroke-dasharray="2 2" stroke-width="0.8"/>`;
 if(marker?.type==='interface'){
  const pos=featurePosition(stack,{task,interfaceKind:'domain',cell:marker.index,p});
  svg+=`<path d="M${start+span*pos/total} 23v42" stroke="#b95200" stroke-width="1.3" stroke-dasharray="3 2"/>`;
 }
 if(marker)svg+=dim(290,70,'end',marker.type==='interface'?'Dashed line: interface':'Outlined: defect gap');
 const i=cell-1,parts=[marker?.type==='interface'?p.d3/2:stack[4*i].thickness/(i===0?1:2),stack[4*i+1].thickness,stack[4*i+2].thickness,stack[4*i+3].thickness,stack[4*i+4].thickness/(i===n-1?1:2)],cellWidth=parts.reduce((a,b)=>a+b,0);
 svg+=dim(12,82,'start',`Cell ${cell} in detail`);
 const x0=20,width=260,y=93,height=28,scale=width/cellWidth;let x=x0;const mids=[];
 for(let j=0;j<parts.length;j++){const w=parts[j]*scale;mids.push(x+w/2);svg+=`<rect x="${x}" y="${y}" width="${w}" height="${height}" fill="${j===1||j===3?film:space}" stroke="white" stroke-width="0.4"/>`;if(j===2&&marker?.type==='defect')svg+=`<rect x="${x}" y="${y}" width="${w}" height="${height}" fill="none" stroke="#b95200" stroke-width="1.5"/>`;x+=w;}
 svg+=`<rect x="${x0}" y="${y}" width="${width}" height="${height}" fill="none" stroke="${ink}" stroke-width="0.8"/>`;
 const labels=['Spacer','Film','Gap','Film','Spacer'],targets=[29,87,150,213,271];
 labels.forEach((v,j)=>{
  svg+=`<path d="M${mids[j]} ${y+height}V127 L${targets[j]} 137" fill="none" stroke="#718297" stroke-width="0.7"/>`+dim(targets[j],149,'middle',v)+dim(targets[j],164,'middle',fmt(parts[j]));
 });
 svg+=dim(150,180,'middle','Layer thickness (nm)');
 const key=(y,color,label,idx,value)=>`<rect x="14" y="${y-9}" width="10" height="10" fill="${color}" stroke="#a9bacc" stroke-width=".6"/>`+
   dim(30,y,'start',`${label}  n${sub(idx)} = ${fmt(value)}`);
 svg+=key(198,film,'Film','h',nh)+key(218,space,'Spacer and gap','ℓ',nl)+key(238,clad,'Cladding','c',nc);
 svg+=axes(236,219,1.05);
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
  const current = worker = new Worker('design-worker.js?v=7',{type:'module'});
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
      ? `<div${i+1===selected?' class="selected"':''}><dt>Mode ${i+1}${i+1===selected?' (shown)':''}</dt><dd>${fmt(m.neff)}</dd></div>`
      : '').join('');
    return rows ? `<h3>${label}</h3><dl class="design-mode-list">${rows}</dl>` : '';
  });
  return `<section><h2>Guided modes at the operating wavelength</h2>
    ${state.usesReference?`<p class="hint">${referenceNote}</p>`:''}
    ${groups.join('')}<p class="hint">Modes are numbered by decreasing effective index before rounding. Different modes can have the same displayed value.</p></section>`;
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
      if (mode.kind===type) group.append(new Option(`Mode ${i+1}  (${fmt(mode.neff)})`,i+1));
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
    list.some(m=>m.kind==='edge-localized') ? 'Modes are numbered by decreasing effective index before rounding.' :
    'No guided mode meets the edge-localization criterion at this wavelength.';
  filterModes(selected+1);
}
function modePreview(ref) {
  const {p,lambda}=state.options;
  const {f,zoom}=state.bands;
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
      ${plot('Mode field and layers','Transverse position z (nm)','Normalized '+component(p),[{data:displayField(p,state.stack,lambda,ref.neff),color:'#0072b2'}],state.stack)}
      <p class="hint">n<sub>eff</sub> = ${fmt(ref.neff)} at ${fmt(lambda)} nm.</p>
    </div>
    ${fieldKey(state.options)}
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
      inverse(p,n,lambda,ref,target,min,max,state.stack);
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
  $('modeTransfer').textContent='';
  state.modeKey=null;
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
    const match=matchMode(list,old);
    const tracked=match>=0;
    $('modeTransfer').textContent=!state.source.mode?'':tracked
      ? `Mode ${match+1} is the suggested continuation. Check its field before calculating.`
      : 'The previous mode could not be matched reliably. Choose a mode from the current structure.';
    const gap=state.task==='interface' ? list.findIndex(m=>m.kind==='gap mode') : -1;
    const edge=list.findIndex(m=>m.kind==='edge-localized');
    const selected=tracked ? match : gap>=0 ? gap : Math.max(0,edge);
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
  const cell=state.stack && repeatingCell(guide.p,state.stack);
  const {d1,d2,d3}=cell||guide.p;
  const period=state.stack ? d1+2*d2+d3 : 0;
  $('labSource').innerHTML=period ? `${cell?'Period':'Reference period'} Λ = ${fmt(period)} nm. Light propagates along +<i>y</i>, out of the page. The layers are uniform along <i>x</i> and vary along <i>z</i>.` : '';
}
function focusHeading(id) {
  if ($('designView').hidden) return;
  $(id).focus({preventScroll:true});
  window.scrollTo(0,0);
}
function chooseGoal(task,source=designs[state.sourceId-1]||state.original) {
  if(!compatible(source,task))return;
  state.source=source;
  state.custom=!!source.stack&&!source.uniform;
  state.base=state.p=source.p;
  state.task=task;
  state.reference=source.mode||null;
  state.modeKey=null;
  state.modes=[];
  $('designTool').innerHTML=fields[task];
  $('labPol').value=source.p.pol;
  for(const k of ['Nh','Nl','Nc','D1','D2','D3'])setParameter($('lab'+k),source.p[k.toLowerCase()]);
  $('labLinked').checked=!!source.p.linked;
  $('labN').value=source.n;
  $('labN').readOnly=state.custom;
  setParameter($('labLambda'),source.lambda);
  $('uniformLayers').hidden=state.custom;
  $('savedLayers').hidden=!state.custom;
  $('savedLayers').innerHTML=state.custom?layerSummary(source.stack):'';
  if(state.custom&&task==='apodization'){
   $('labKind').value='manual';
   setParameterList($('labManual'),spacerInputs(source.stack));
   $('labManual').dataset.edited='true';
  }
  $('sourceBanner').hidden=!source.mode;
  $('sourceBanner').textContent=source.mode?`Starting from ${sourceLabel(source)}. ${sourceDescription(source)}`:'';
  goTo(1);
}
function calculationSummary(o) {
  const guide = `${o.n} ${o.n===1?'cell':'cells'}, ${o.p.pol} at ${fmt(o.lambda)} nm`;
  let detail;
  switch (o.task) {
    case 'dispersion':
    case 'cutoff':
      detail = `${o.points} wavelengths from ${fmt(o.start)} to ${fmt(o.end)} nm`;
      if (o.task==='cutoff') detail += `, with an edge threshold of ${fmt(o.threshold)}`;
      break;
    case 'apodization':
      detail = $('labKind').selectedOptions[0].textContent+' spacer profile';
      break;
    case 'inverse':
      detail = `Internal spacers between ${fmt(o.min)} and ${fmt(o.max)} nm`;
      break;
    case 'interface':
      detail = o.interfaceKind==='domain' ? `Interface after cell ${o.cell}` : `Gap of ${fmt(o.defect)} nm in cell ${o.cell}`;
      break;
    case 'optimize':
      detail = `Target D = ${fmt(o.targetD)} fs/(nm cm)` + (o.objective==='band'
        ? ` from ${fmt(o.lambda-o.band/2)} to ${fmt(o.lambda+o.band/2)} nm` : ' at the operating wavelength');
      break;
    case 'disorder':
      detail = `${o.realizations} samples with up to ${fmt(o.amount)}% variation in ${o.disorderKind==='index'?'refractive index':'layer thickness'}`;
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
    updatePicker();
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
  const startHint=state.task==='optimize'
    ? 'Set the wavelength for the dispersion target. If you choose a band in step 2, this wavelength will be its centre.'
    : state.task==='inverse'
      ? 'Start with identical dimers and match the cladding index to the spacer index. This lets us infer each spacing from the field envelope.'
      : 'Set the operating wavelength, polarization and layer dimensions for the reference waveguide.';
  const first=state.custom
    ? 'We keep the saved layer thicknesses. You can change the wavelength, polarization or refractive indices below.'
    : startHint;
  $('stepHint').textContent=[first,goal.hint,goal.mode,''][step-1];
  $('continuePanel').hidden=!finished;
  $('designMethod').hidden=step!==2;
  $('methodText').textContent=goal.method;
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
      state.options.feature=state.source.feature;
      state.options.stack=state.stack;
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
  state={sourceKey:key,original:source,sourceId:0,step:0};
  $('designView').innerHTML=`<main class="design-view">
    <div id="goalPicker">
      <h1 id="goalTitle" tabindex="-1">1D design tools</h1>
      <p class="design-lead">Choose what you want to calculate or design in the finite waveguide.</p>
      <div id="sourcePicker" class="chain-panel" hidden>
        <label>Starting waveguide<select id="designSource"></select></label>
        <div><p id="sourceInfo"></p><p class="hint">Previous designs are available while this page stays open.</p></div>
      </div>
      ${groups.map(group=>`<div class="goal-group">
        <h2>${group.title}</h2>
        <div class="goal-grid">${group.tools.map(id=>`
          <button type="button" class="goal-card" data-goal="${id}">
            ${goalGraphic(id)}
            <span class="goal-name">${goals[id].title}<span aria-hidden="true">→</span></span>
            <span class="goal-description">${goals[id].description}</span>
          </button>`).join('')}
        </div></div>`).join('')}
    </div>
    <div id="designFlow" hidden>
      <div class="flow-heading"><h1 id="flowTitle" tabindex="-1"></h1>
        <button type="button" id="changeGoal" class="link">All objectives</button>
      </div>
      <p class="hint" id="sourceBanner" hidden></p>
      <ol id="designProgress" aria-label="Design progress"></ol>
      <div id="continuePanel" class="chain-panel" hidden>
        <div><h2>Continue with this waveguide</h2><p class="hint" id="continueInfo"></p></div>
        <label>Next tool<select id="nextTool"></select></label>
        <button type="button" id="continueDesign">Continue</button>
      </div>
      <div id="designBody">
        <section id="designInputs">
          <h2 id="stepTitle"></h2>
          <p id="stepHint" class="hint"></p>
          <div id="guideFields">${waveguideFields}</div>
          <div id="designTool" class="design-tool"></div>
          <div id="designMethod" class="design-method"><h3>How it works</h3><p class="hint" id="methodText"></p></div>
          <div id="modeFields">
            <p id="modeSummary"></p>
            <label>Mode type<select id="labModeFilter"></select></label>
            <label><span>Guided mode (n<sub>eff</sub>)</span><select id="labMode"></select></label>
            <p id="modeTransfer" class="hint"></p>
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
  $('designSource').onchange=()=>{state.sourceId=Number($('designSource').value);updatePicker();};
  updatePicker();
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
