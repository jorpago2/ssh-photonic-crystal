import {mountDispersion2D} from './dispersion2d-view.js?v=54';
import {plotRows,rowsCSV,sharedCell} from './design-project.js?v=54';
import {topology,bulkOnly} from './design-topology.js?v=54';
import {configureTopology,topologyPreview,suggestedNext} from './design-topology-view.js?v=54';
import {firstModel,spectralRoute,spectralTasks,pairs,envelopes} from './design-model-routes.js?v=54';
import {preliminaryReport} from './design-preliminary.js?v=54';
import {period,spectrum} from './physics.js?v=9';
import {dimerReport,localizationReport,dimerSketch as cellSketch} from './design-dimer-report.js?v=54';
import {spectralDimerReport} from './design-spectrum-stage.js?v=54';
import {dispersionControls,dimerSketch,spacingLabels,spacingFor,decayValue,initialSpacing,spectrumCSV,reusableDispersion,spectrumSummary} from './design-dispersion-flow.js?v=54';
import {mountSteps} from './design-steps.js?v=54';
import {edgeOptions} from './design-edge-start.js?v=54';
import {intentPreview} from './design-intent.js?v=54';
import {sameGap} from './design-reference.js?v=54';
import {modelReport,suggestedMode,sensitivityReport} from './design-model-report.js?v=54';
import {optimizationResults,dispersionResults,cutoffResults} from './design-spectral-report.js?v=54';
import {envelopeResults} from './design-envelope-report.js?v=37';
import {completedDesign,compatible as canUse,spacerInputs,matchMode,dispersionSeed2D} from './design-chain.js?v=49';
import {repeatingCell} from './design-classify.js?v=3';
import {axes} from './diagram.js?v=1';
import {fieldStack,periodicStack,stackFromSpacers} from './design-physics.js?v=2';
import {apodized,interfaceStack,defectStack,inverse} from './design-engine.js?v=54';
import {goalGraphic} from './design-icons.js?v=45';
import {startingMethod,startLabels,matchesMethod} from './design-start.js?v=54';
import {groups,goals,fields,waveguideFields,readGuide,validateGuide,updateDefaults,refreshOptions,readOptions} from './design-setup.js?v=54';
import {bandSvg} from './design-bands.js?v=54';
import {formatResult as fmt,readParameter,readParameterList,setParameter,setParameterList} from './parameter-input.js?v=2';

import {tools} from './design-tools.js?v=54';
import {targetRange} from './design-toolkit.js?v=34';
import {resolvedMode} from './design-boundary-field.js?v=34';
import {studies} from './design-studies.js?v=54';
import {rangeOf} from './material-laws.js?v=54';
import {guidanceLimit} from './design-cutoff-target.js?v=54';
import {example,atWavelength,sampleIndices,hasDispersion} from './design-materials.js?v=54';
import {setupStudy,syncMaterials,studyPreview,studyTransfer,studyCladdingIssue} from './design-study-view.js?v=54';
import {reading} from './design-reading.js?v=45';
const standalone={...topology,...studies};
Object.assign(goals,tools);
const compatible=(source,task)=>canUse(source,task,tools[task]?.scope);
const $=id=>document.getElementById(id);
let state, worker;
// Available while the page is open, including when switching between model tabs.
const designs=[];
const number=(id)=>$(id).type==='number'?readParameter($(id)):Number($(id).value);
const tick=(x,span)=>Math.abs(x)<1e-10*span?'0':fmt(x);
// Keep effective-index axes in absolute decimal values, even for narrow ranges.
function indexTicks(values){
 const gap=Math.min(...values.slice(1).map((value,i)=>Math.abs(value-values[i])).filter(x=>x>0));
 const digits=Number.isFinite(gap)?Math.min(15,Math.max(3,Math.ceil(-Math.log10(gap))+1)):3;
 return values.map(value=>Number(value).toFixed(digits).replace(/(\.\d*?)0+$/,'$1').replace(/\.$/,''));
}
const isIndexAxis=label=>/(?:n_eff|effective index)/i.test(label);
function scaleTicks(lo,hi,count){
 const target=(hi-lo)/count,unit=10**Math.floor(Math.log10(target));
 const step=unit*([1,2,2.5,5].find(v=>v*unit>=target)??10);
 const n=Math.ceil(lo/step-1e-9),m=Math.floor(hi/step+1e-9);
 return Array.from({length:Math.max(0,m-n+1)},(_,i)=>(n+i)*step);
}
const escapeText=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sub=s=>`<tspan baseline-shift="-0.28em" font-size="75%">${s}</tspan>`;
const svgLabel=s=>escapeText(s).replace(/([nEHk])_(eff|g|x|z)/g,(_,letter,index)=>letter+sub(index));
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
 // Wide comparisons become one labelled group per design on narrow screens.
 for(const table of $('designResults').querySelectorAll('.stage-table')){
  const heads=table.tHead.rows[0].cells;
  if(heads.length<4)continue;
  table.classList.add('wide-comparison');
  for(const row of table.tBodies[0].rows){
   for(const cell of row.cells)cell.dataset.column=heads[cell.cellIndex].textContent
     .replace(/^d2 /,'d₂ ').replace(/^d3 /,'d₃ ').replace(/^neff$/,'Effective index');
  }
 }
 $('designResults').querySelectorAll('[data-chart]').forEach(node=>chartObserver.observe(node));
}
function plot(title,xlabel,ylabel,series,stack){
 const marker=stack?featurePosition(stack,state.outputOptions||state.options):null;
 const index=charts.push({title,xlabel,ylabel,series,stack,marker})-1;
 return `<div class="design-chart" data-chart="${index}"></div>`;
}
// Keep the resize observer and the chart data in sync as the user moves a slider.
function updatePlot(node,title,xlabel,ylabel,series,stack){
 const chart={title,xlabel,ylabel,series,stack};
 charts[Number(node.dataset.chart)]=chart;
 if(node.clientWidth)node.innerHTML=chartSvg(chart,node.clientWidth,0);
}
function chartSvg({title,xlabel,ylabel,series,stack,marker},W,pairedHeight){
 const pts=series.flatMap(s=>s.data.filter(([x,y])=>Number.isFinite(x)&&Number.isFinite(y)));
 if(!pts.length)return '<p>No data to plot.</p>';
 let [xmin,xmax]=series[0].xDomain??[Math.min(...pts.map(p=>p[0])),Math.max(...pts.map(p=>p[0]))];
 let ymin=Math.min(...pts.map(p=>p[1])),ymax=Math.max(...pts.map(p=>p[1]));
 if(xmin===xmax){xmin-=.5;xmax+=.5;}
 if(ymin===ymax){ymin-=.5;ymax+=.5;}
 const pad=(ymax-ymin)*.08;
 ymin-=pad;ymax+=pad;
 if(stack){ymin=-1.12;ymax=1.12;}
 const yValues=stack?[1,.5,0,-.5,-1]:scaleTicks(ymin,ymax,6);
 let offset=0;
 if(!isIndexAxis(ylabel)&&new Set(yValues.map(y=>tick(y,ymax-ymin))).size<yValues.length){
  offset=Number(yValues[0].toFixed(3));
  if(offset)ylabel+=' '+(offset>0?'− ':'+ ')+fmt(Math.abs(offset));
 }
 const labels=isIndexAxis(ylabel)?indexTicks(yValues):yValues.map(y=>tick(y-offset,ymax-ymin));
 const H=pairedHeight||(stack?Math.min(340,Math.max(235,W*.32)):270),L=Math.max(59,38+8*Math.max(...labels.map(t=>t.length))),R=16,T=14,B=54;
 const X=x=>L+(x-xmin)/(xmax-xmin)*(W-L-R),Y=y=>H-B-(y-ymin)/(ymax-ymin)*(H-T-B);
 let svg=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${escapeText(title)}" fill="#263a4b" font-size="13">`;
 if(stack){
  let z=0;
  for(const a of stack){
   if(a.kind==='coating')svg+=`<rect x="${X(z)}" y="${T}" width="${X(z+a.thickness)-X(z)}" height="${H-B-T}" fill="#f3cf96"/>`;
   if(a.kind==='film')svg+=`<rect x="${X(z)}" y="${T}" width="${X(z+a.thickness)-X(z)}" height="${H-B-T}" fill="#d5e6f4"/>`;
   z+=a.thickness;
  }
  if(marker!=null)svg+=`<path d="M${X(marker)} ${T}V${H-B}" stroke="#b95200" stroke-width="1.8" stroke-dasharray="5 3"/>`;
  svg+=`<path d="M${L} ${Y(0)}H${W-R}" stroke="#b6c3cc"/>`;
 }
 svg+=`<rect x="${L}" y="${T}" width="${W-L-R}" height="${H-T-B}" fill="none" stroke="#253746"/>`;
 const discrete=series.some(s=>(s.pointsOnly||s.dots)&&!s.continuous);
 const count=Math.max(1,Math.min(W<430?3:6,Math.floor(xmax)-Math.ceil(xmin)+1));
 const xt=discrete
  ? Array.from({length:count},(_,i)=>Math.round(xmin+i*(xmax-xmin)/Math.max(1,count-1)))
  : scaleTicks(xmin,xmax,Math.max(3,Math.floor((W-L-R)/64)));
 const xLabels=isIndexAxis(xlabel)?indexTicks(xt):xt.map(v=>tick(v,xmax-xmin));
 for(const [i,v] of xt.entries()){
  const x=X(v);
  svg+=`<path d="M${x} ${H-B}v5" stroke="#253746"/><text x="${x}" y="${H-B+21}" text-anchor="${x>W-30?'end':'middle'}">${xLabels[i]}</text>`;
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
 return svg+`<text x="${(L+W-R)/2}" y="${H-7}" text-anchor="middle" font-size="14">${svgLabel(xlabel)}</text><text transform="translate(16 ${(T+H-B)/2}) rotate(-90)" text-anchor="middle" font-size="14">${svgLabel(ylabel)}</text></svg>`;
}
// Evaluate the actual layer solution densely only for the displayed mode.
function displayField(p,stack,lambda,neff){
 const raw=fieldStack(p,stack,lambda,neff,{samples:64,tailSamples:160});
 if(raw.quality<.99999||stack[0].kind==='coating'){
  const joined=resolvedMode(p,stack,lambda,{neff});
  if(joined)return joined.field;
 }
 return raw.points;
}
function fieldPanel(result,o){
 const mode=result.selected, ref=state.modes[o.mode-1];
 const titles={inverse:'Field in the designed waveguide',optimize:o.dimer&&!o.refineFinite?'Field in the finite waveguide':'Field in the optimized waveguide',disorder:'Unperturbed mode'};
 const heading=tools[o.task]?'Finite waveguide field':titles[o.task]||`${modeTitles[ref.kind]} (mode ${o.mode})`;
 return `<section><div class="design-field-heading"><h2>${heading}</h2><span>${o.p.pol}, n<sub>eff</sub> = ${fmt(mode.neff)} at ${fmt(o.lambda)} nm</span></div>
 ${plot('Mode field and layers','Transverse position z (nm)','Normalized '+component(o.p),[{data:mode.field,color:'#0072b2'}],result.stack)}
 ${fieldKey(o)}${result.stack[0].kind==='coating'?'<p>The amber layer is the coating.</p>':''}${tools[o.task]?layerSummary(result.stack):''}</section>`;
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
// A bulk band, an isolated edge and an infinite tail all have useful
// results before there is a finite mode to put in the waveguide library.
function standaloneResult(o,result,inspection={}){
  state.report={o,result};
  const tool=standalone[o.task],host=$('designResults');
  state.noDesign=true;
  state.outputOptions=o;
  charts=[];
  showCharts(tool.report(result,o,plot));
  const next=$('topologyNext'),tail=o.task==='bic';
  next.closest('.chain-panel').hidden=!!studies[o.task];
  const destinations=tail?['algebraic']:['origin','asymmetry','phase','bandgap','transition','existence','protection','topoInterface','interface','dispersion','minimum','bic'];
  next.replaceChildren(...destinations.filter(id=>id!==o.task).map(id=>new Option(goals[id].title,id)));
  next.value=suggestedNext[o.task];
  $('topologyUse').textContent=tail?'Check finite truncation':'Use this cell';
  const choose=(p,lambda=o.lambda)=>{
    state.inspected=p?{p,lambda,n:result.n??state.source.n}:null;
    $('topologyUse').disabled=next.disabled=!p;
    $('topologySelection').textContent=p
      ?`${p.pol} at ${fmt(lambda)} nm. d₁ = ${fmt(p.d1)} nm, d₂ = ${fmt(p.d2)} nm, d₃ = ${fmt(p.d3)} nm.`+
        (tail?' We keep the fitted tail and its spacer limits.':bulkOnly(o.task)?' You can set the cladding in the edge calculation.':'')
      :o.task==='asymmetry'?'The other tools use two identical films. Select either endpoint or the equal-film path to continue.'
      :'The selected termination has an extra layer. Choose an uncoated cell to continue.';
    $('topologyUse').onclick=()=>{
      if(!p)return;
      const task=next.value,order=o.gap??o.order??(['transition','origin','asymmetry'].includes(o.task)?1:undefined);
      // Bulk calculations have no exterior. Restore an independently chosen
      // cladding if it is still compatible with the new film index.
      const prior=state.source.p;
      const cell={...p,linked:p.linked&&p.nc===p.nl,f:period(p)/lambda};
      if(bulkOnly(o.task)&&!prior.linked&&prior.nc<p.nh){
        cell.nc=prior.nc;
        cell.linked=false;
      }
      const source={p:cell,lambda,n:result.n??state.source.n,uniform:true,order};
      chooseGoal(task,source);
      const inputs=tail?{...result.inputs}:{};
      if(order&&$('edgeGap'))inputs.edgeGap=order;
      if(order&&$('bgOrder')&&order<=8)inputs.bgOrder=order;
      for(const [id,value] of Object.entries(inputs)){
        setParameter($(id),value);
        $(id).dataset.edited='true';
      }
      previewStructure();
      $('sourceBanner').hidden=false;
      $('sourceBanner').textContent=tail?'We carried over the fitted tail, the dimer and the spacer limits. Continue through the predicted envelope to solve the truncated waveguide.':
        'We carried over the selected unit cell, polarization and wavelength.'+
        (task==='bic'?' This construction matches the cladding to the spacer.':bulkOnly(task)?'':' Check the cladding for this calculation.');
    };
  };
  choose(result.p,result.lambda??o.lambda);
  tool.bind?.(host,result,o,choose,updatePlot);
  const controls=Array.from(host.querySelectorAll('select[id],input[type="range"][id]'));
  for(const el of controls){
    if(!(el.id in inspection))continue;
    el.value=inspection[el.id];
    el.dispatchEvent(new window.Event('input'));
    el.dispatchEvent(new window.Event('change'));
  }
  $('topologyCSV').onclick=()=>downloadRows(o.task+'.csv',result.rows);
  $('topologySave').onclick=()=>{
    state.prepared={o,result,inspection:Object.fromEntries(controls.map(el=>[el.id,el.value]))};
    savePrediction();
  };
}

function draw(result,o){
 state.report={o,result};
 if(standalone[o.task])return standaloneResult(o,result);
 charts=[];
 state.outputOptions=null;
 state.noDesign=!!result.noDesign;
 if(tools[o.task]){
  const tool=tools[o.task];
  let html=tool.report(result,o,plot);
  state.outputOptions={...o,p:result.p||o.p,feature:result.feature||o.feature};
  if(!result.noDesign){
   const variant=result.variants?.[state.variant]||result;
   if(!variant.resolvedField)variant.selected.field=displayField(variant.p||o.p,variant.stack,variant.lambda||o.lambda,variant.selected.neff);
   html+=fieldPanel(variant,{...state.outputOptions,lambda:variant.lambda||o.lambda});
   saveDesign(o,result);
  }
  showCharts(html);
  return;
 }
 const p=['optimize','inverse'].includes(o.task)?{...o.p,d2:result.stack[1].thickness,d3:result.stack[2].thickness}:o.p;
 result.selected.field=displayField(p,result.stack,o.lambda,result.selected.neff);
 let html=`<p class="result-summary">${escapeText(calculationSummary(o))}</p>`;
 if(o.task==='optimize')html+=optimizationResults(result,o,plot);
 else if(o.task!=='inverse'&&!(o.task==='apodization'&&o.preliminary)&&o.reference.type!=='coated')html+=modelReport(o,result.selected);
 if(['inverse','apodization'].includes(o.task))html+=envelopeResults(result,o,plot);
 if(o.task==='disorder')html+=sensitivityReport(result.workflow.slopes);
 html+=fieldPanel(result,o);
 switch(o.task){
  case 'dispersion':html+=dispersionResults(result,o,plot);break;
  case 'cutoff':html+=cutoffResults(result,o,plot);break;
  case 'apodization':
  case 'interface':html+=classifiedModeList(o.mode);break;

  case 'disorder':html+=disorderResults(result);break;
 }
 showCharts(html);
 saveDesign(o,result);
}

function sourceLabel(source){
 return `Design ${source.id} — ${source.name||goals[source.task].title}`;
}
function sourceDescription(source){
 const label=source.feature?(source.feature.interfaceKind==='domain'?'two domains':'gap defect')
   :source.stack[0].kind==='coating'?'coated stack':source.uniform?'periodic stack':'custom spacers';
 return `${source.n} cells, ${label}. ${source.p.pol} mode ${source.mode.level} at ${fmt(source.lambda)} nm, effective index ${fmt(source.mode.neff)}.`;
}
function showStart(label,kind){
 label.dataset.start=kind;
 label.textContent=startLabels[kind];
}
function describeStart(){
 const note=$('startNote');
 note.hidden=state.step!==1&&!(state.task==='cutoffDesign'&&stage()?.kind==='settings');
 if(note.hidden)return;
 const {p}=readGuide(state.base);
 const [kind,detail]=startingMethod(state.task,{
  custom:state.custom,single:state.matched||state.staged,limit:$('specLimit')?.value,
  matchedCladding:Math.abs(p.nc-p.nl)<1e-8
 });
 showStart(note.querySelector('[data-start]'),kind);
 $('startDetail').textContent=detail;
}
function filterObjectives(){
 const category=$('objectiveGroup').value,method=$('objectiveMethod').value;
 let count=0,available=0;
 for(const group of $('goalPicker').querySelectorAll('[data-group]')){
  const inGroup=category==='all'||category===group.dataset.group;
  const before=count;
  for(const card of group.querySelectorAll('[data-goal]')){
   card.hidden=!inGroup||!matchesMethod(card.querySelector('[data-start]').dataset.start,method);
   if(!card.hidden){count++;if(!card.disabled)available++;}
  }
  group.hidden=count===before;
 }
 $('filterCount').textContent=count===0?'No tools match both filters.':
   count+(count===1?' tool':' tools')+(available===count?'':' ('+available+' available for this waveguide)');
 $('clearFilters').disabled=category==='all'&&method==='all';
}
function saveFilters(){
 const url=new URL(location.href);
 for(const [key,value] of [['group',$('objectiveGroup').value],['method',$('objectiveMethod').value]]){
  if(value==='all')url.searchParams.delete(key);
  else url.searchParams.set(key,value);
 }
 url.searchParams.delete('tool');
 history.replaceState(null,'',url);
}
function updatePicker(){
 updateSpectra();
 updatePredictions();
 const select=$('designSource');
 select.replaceChildren(new Option('Original 1D waveguide','0'),...designs.map(d=>new Option(sourceLabel(d),d.id)));
 select.value=String(state.sourceId);
 $('sourcePicker').hidden=!designs.length;
 const source=designs[state.sourceId-1];
 $('sourceInfo').textContent=source?sourceDescription(source)+' Only tools compatible with this geometry are available.':'Start with the parameters from the 1D model.';
 for(const button of $('goalPicker').querySelectorAll('[data-goal]')){
  button.disabled=!compatible(source,button.dataset.goal);
  const [kind]=startingMethod(button.dataset.goal,{custom:!!source?.stack&&!source.uniform});
  showStart(button.querySelector('[data-start]'),kind);
  button.title=button.disabled?'This tool cannot retain the saved layer sequence. Choose the original waveguide or another compatible design.':'';
 }
 filterObjectives();
}
function saveDesign(o,result){
 if(!state.saved){
  state.saved=(result.variants||[result]).map(v=>{
   const design=completedDesign(o,v);
   design.id=designs.push(design);
   return design;
  });
 }
 const source=state.saved[state.variant];
 $('variantPicker').hidden=state.saved.length<2;
 const variants=$('variantSelect');
 variants.replaceChildren(...state.saved.map((d,i)=>new Option(d.name||String(i+1),i)));
 variants.value=String(state.variant);
 variants.onchange=()=>{state.variant=Number(variants.value);draw(result,o);};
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
 const next=source.n===1&&o.task==='optimize'?'dispersion':tools[o.task]?.next||suggested[o.task];
 select.value=compatible(source,next)&&goals[next]?next:'dispersion';
 const continuation=o.task==='disorder'
   ? 'Continue with the unperturbed waveguide and its selected mode.'
   : o.task==='bandwidth'&&source.spectral.band
     ? 'The next tool keeps the geometry. Envelope design can recheck the dispersion tolerance '+targetRange(source.spectral)+'.'
   : ['inverse','apodization'].includes(o.task)
     ? 'The next tool uses the new spacers. In a finite waveguide, changing them can shift the dispersion. You can check it with Calculate mode dispersion.'
     : 'The next tool starts from this layer sequence and the selected mode at the operating wavelength.';
 select.onchange=()=>{
   $('continueInfo').textContent=studies[select.value]?studyTransfer(select.value,source):continuation;
 };
 select.onchange();
 $('continueDesign').onclick=()=>chooseGoal(select.value,source);
 const seed=dispersionSeed2D(source);
 if(seed){
  const panel=document.createElement('div');
  panel.className='chain-panel';
  panel.innerHTML=`<div><h2>Include the waveguide height</h2>
    <p class="hint">We keep the finite layer sequence and the dispersion target. The 1D effective index helps us find the corresponding mode in 2D.
    ${Number.isFinite(o.targetIndex)?'The 2D fit optimizes dispersion only.':''}</p></div>
    <button type="button">Continue in 2D with EIM</button>`;
  panel.querySelector('button').onclick=()=>openDispersion2D(null,seed,true);
  $('designResults').prepend(panel);
 }
 updatePicker();
}
function layerSummary(stack){
 const rows=stack.map((a,i)=>`<tr><td>${i+1}</td><td>${a.kind}</td><td>${fmt(a.index)}</td><td>${fmt(a.thickness)}</td></tr>`).join('');
 return `<details class="mode-criteria"><summary>Layer thicknesses from left to right</summary>
   <div class="layer-list"><table><thead><tr><th>Layer</th><th>Type</th><th>Index</th><th>Thickness (nm)</th></tr></thead><tbody>${rows}</tbody></table></div></details>`;
}
// Draw the same layer sequence that the selected calculation will solve.
function renderDesignStructure(){
 const host=$('labStructure');state.stack=null;
 const ids=['labD1','labD2','labD3','labNh','labNl','labNc','labN'];
 const values=ids.map(number);
 const [d1,d2,d3,nh,nl,nc,count]=values;
 const n=state.task==='minimum'?1:count;
 if(values.some(x=>!Number.isFinite(x))||!Number.isInteger(n)||n<1||n>40||(!state.custom&&(d1<10||d1>800||d2<10||d2>600||d3<10||d3>800))||[nh,nl,nc].some(v=>v<1||v>4.2)||nh<=Math.max(nl,nc)){host.innerHTML='<p class="hint">Enter valid layer dimensions, material indices and 1–40 cells to view the structure.</p>';return;}
 const p={...state.base,d1,d2,d3,nh,nl,nc},task=state.task;
 let stack,heading='Finite stack',cell=Math.ceil(n/2),marker=null;
 try{
  if(task==='topoInterface'){
   const at=number('tiCut'),lo=number('tiLo'),hi=number('tiHi');
   if(!Number.isInteger(at)||at<2||n-at<2)throw Error('Leave at least two cells on each side of the junction.');
   if(!(lo>0&&hi>=lo))throw Error('Check the left spacer range.');
   p.d1=(lo+hi)/2;
   stack=interfaceStack(p,n,at);
   heading='Trial junction';cell=at+1;marker={type:'interface',index:at};
  }else if(task==='apodization'){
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
   stack=state.source.stack.map(a=>({...a,index:a.kind==='coating'?a.index:a.kind==='film'?nh:nl}));
   heading='Imported waveguide';
   const feature=state.source.feature;
   if(feature){
    const domain=feature.interfaceKind==='domain';
    marker={type:domain?'interface':'defect',index:feature.cell};
    cell=domain?feature.cell+1:feature.cell;
   }
  }else{stack=periodicStack(p,n);if(task==='inverse'||task==='optimize'||tools[task])heading='Reference stack before design';else if(task==='disorder')heading='Unperturbed reference stack';}
 }catch(error){host.innerHTML=`<p class="hint">${escapeText(error.message)}</p>`;return;}
 state.stack=stack;
 const total=stack.reduce((sum,layer)=>sum+layer.thickness,0),start=30,span=240,outer=12,yy=30,hh=28,film='#2e608d',space='#e4eff7',clad='#eee7f5',ink='#263b4d';
 const dim=(x,y,w,label)=>`<text x="${x}" y="${y}" fill="${ink}" font-size="11.5" text-anchor="${w}">${label}</text>`;
 let svg=`<svg viewBox="0 0 300 251" role="img" aria-label="${task==='minimum'?'One period of the crystal':heading}"><title>${heading}</title><rect width="300" height="251" fill="white"/>`;
 svg+=dim(12,13,'start',task==='minimum'?'One period of the crystal':`${heading} (${n} ${n===1?'dimer':'dimers'})`);
 if(task!=='minimum')svg+=`<rect x="${start-outer}" y="${yy}" width="${outer}" height="${hh}" fill="${clad}"/><rect x="${start+span}" y="${yy}" width="${outer}" height="${hh}" fill="${clad}"/>`;
 let z=0,gap=0;for(const layer of stack){const x=start+span*z/total,w=span*layer.thickness/total;svg+=`<rect x="${x}" y="${yy}" width="${w}" height="${hh}" fill="${layer.kind==='coating'?'#f3cf96':layer.kind==='film'?film:space}"/>`;if(layer.kind==='dimer gap'){gap++;if(marker?.type==='defect'&&gap===marker.index)svg+=`<rect x="${x}" y="${yy}" width="${w}" height="${hh}" fill="none" stroke="#b95200" stroke-width="1.5"/>`;}z+=layer.thickness;}
 if(task!=='minimum')svg+=`<rect x="${start-outer}" y="${yy}" width="${span+2*outer}" height="${hh}" fill="none" stroke="${ink}" stroke-width="0.8"/><path d="M${start} ${yy}v${hh} M${start+span} ${yy}v${hh}" stroke="${ink}" stroke-dasharray="2 2" stroke-width="0.8"/>`;
 if(task==='minimum')svg+=dim(16,49,'middle','…')+dim(284,49,'middle','…');
 if(marker?.type==='interface'){
  const pos=featurePosition(stack,{task,interfaceKind:'domain',cell:marker.index,p});
  svg+=`<path d="M${start+span*pos/total} 23v42" stroke="#b95200" stroke-width="1.3" stroke-dasharray="3 2"/>`;
 }
 if(marker)svg+=dim(290,70,'end',marker.type==='interface'?'Dashed line: interface':'Outlined: defect gap');
 if(stack[0].kind==='coating'){
  svg+=dim(12,72,'start','Amber coating: '+fmt(stack[0].thickness)+' nm, index '+fmt(stack[0].index));
  stack=stack.slice(1);
 }
 const i=cell-1,parts=[marker?.type==='interface'?p.d3/2:stack[4*i].thickness/(i===0?1:2),stack[4*i+1].thickness,stack[4*i+2].thickness,stack[4*i+3].thickness,stack[4*i+4].thickness/(i===n-1?1:2)],cellWidth=parts.reduce((a,b)=>a+b,0);
 svg+=dim(12,82,'start',task==='minimum'?'Layer sequence':`Cell ${cell} in detail`);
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
  const kind=stage()?.kind,picking=['mode','edge','localization','preliminary'].includes(kind);
  $('labNext').disabled = active || (picking && !state.canRun);
  $('designInputs').inert=active;
  $('edgeOrder').disabled=active||!state.edges?.length;
  $('labMode').disabled = active || !state.modes?.length;
  $('labModeFilter').disabled = active || !state.modes?.length;
  $('labNext').textContent = active
    ? (state.loadingModes ? 'Finding modes…' : 'Calculating…')
    : (state.step===state.steps.length-1 ? 'Calculate' : 'Next');
  if(state.staged&&!active){
    if(state.step===state.firstStep-1)$('labNext').textContent='Calculate '+state.steps[state.firstStep-1].title.toLowerCase();
    if(kind==='preliminary')$('labNext').textContent='Continue to finite waveguide';
  }
  if(state.matched){
    const labels={bounds:'Design dimer',spectrum:'Choose localization',localization:'Continue to finite waveguide',
      size:'Find finite modes',mode:$('refineFinite').checked?'Refine finite design':'Evaluate finite mode'};
    if(active&&kind==='bounds')$('labNext').textContent='Fitting dimer…';
    else if(!active&&labels[kind])$('labNext').textContent=labels[kind];
  }
}
function solve(data,done) {
  stopWorker();
  const current = worker = new Worker('design-worker.js?v=54',{type:'module'});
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
      ${state.modes.some(m=>m.kind==='edge-localized')?'<span class="edge-point">Edge-localized</span>':''}
      ${state.modes.some(m=>m.kind==='bulk-like')?'<span class="bulk-point">Bulk-like</span>':''}
      ${hasOther?'<span class="other-point">Other modes</span>':''}
    </div>
  </section>`;
}
function selectMode() {
  const ref = state.modes[Number($('labMode').value)-1];
  if (!ref) return;
  state.reference=ref;
  state.outputOptions=null;
  state.canRun=true;
  charts=[];
  const {p,n,lambda,min,max,target}=state.options;
  state.bands.selected=Number($('labMode').value)-1;
  state.options.reference=state.modelReference;
  state.options.estimate=state.prepared?.result?.data.estimate??sameGap(state.modelReference,ref);
  if(state.matched){
    $('modeHelp').textContent=ref.kind==='edge-localized'
      ?'The field is stronger near the outer edges than in the middle of this waveguide.'
      :'This mode lies in the selected gap, but its field is weakly localized. Check the profile before continuing.';
  }
  const explanation=state.staged&&envelopes.includes(state.task)
    ?'<section><p>The bands refer to the periodic cell. The field below is a solution of the finite layer sequence.</p></section>'
    :state.modelReference.type==='coated'
    ?'<section><h3>Coated waveguide</h3><p>The coating changes the boundary condition. We solve the full stack and show the bands of its uncoated periodic interior for orientation.</p></section>'
    :modelReport(state.options,ref);
  showCharts(explanation+modePreview(ref));
  $('bandZoom').onclick=()=>{
    const bands=state.bands, chart=$('designBands');
    bands.zoom=!bands.zoom;
    $('bandZoom').textContent=bands.zoom?'Full map':'Zoom in';
    $('bandZoom').setAttribute('aria-pressed',String(bands.zoom));
    const {width,height}=chart.getBoundingClientRect();
    chart.innerHTML=bandSvg(bands,width,height);
  };
  status('');
  if (state.task==='inverse'&&!state.staged) {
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
  const key=JSON.stringify([o.p,o.lambda,state.stack,o.feature,o.interfaceKind,o.cell,o.dimer?.order,state.prepared?.choice?.order]);
  if (key===state.modeKey && state.modes?.length) {
    if(!state.staged||!stagedModes(o))selectMode();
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
  solve({...o,originalTask:o.task,task:'list'},({list,reference,cell,f,rows,max,modelReference})=>{
    state.modelReference=modelReference;
    state.modes=list;
    state.bands={cell,f,rows,max,modes:list,zoom:false};
    state.usesReference=reference==='reference';
    if (!list.length) {
      $('labMode').replaceChildren(new Option('No guided modes',''));
      status(o.dimer?'No finite mode was resolved in the selected gap. Try more cells or a shorter penetration depth.':'No guided modes were found. Go back and adjust the wavelength or waveguide.',true);
      return;
    }
    if(o.dimer){
      finiteGapChoices(o);
      if(state.canRun)state.modeKey=key;
      return;
    }
    if(state.staged&&stagedModes(o)){
      if(state.canRun)state.modeKey=key;
      return;
    }
    state.modeKey=key;
    const match=matchMode(list,old);
    const tracked=match>=0;
    $('modeTransfer').textContent=!state.source.mode?'':tracked
      ? `Mode ${match+1} is the suggested continuation. Check its field before calculating.`
      : 'The previous mode could not be matched reliably. Choose a mode from the current structure.';
    const requested=state.source.order;
    const inGap=requested?list.findIndex(m=>sameGap(modelReference,m)?.order===requested):-1;
    const selected=suggestedMode(modelReference,list,inGap>=0?inGap:match);
    setupModeFilter(selected,tracked);
  });
}

function syncCladding() {
  const linked=$('labLinked').checked,models=state.base.materials;
  const info=$('libraryInfo');
  state.materialError='';
  info.hidden=!models||!Object.values(models).some(Boolean);
  if(!info.hidden){
    const labels=[];
    for(const [key,label] of [['Nh','Films'],['Nl','Spacers'],['Nc','Cladding']]){
      const model=models[key.toLowerCase()],follows=key==='Nc'&&linked;
      if(model||follows)labels.push(label+' — '+(follows?'same as spacers':model.name));
      $('lab'+key).readOnly=!!model||!!(key==='Nc'&&studies[state.task]&&state.task!=='coatSlope');
    }
    try{
      const {p,lambda}=readGuide(state.base),q=sampleIndices(p,lambda);
      for(const key of ['Nh','Nl','Nc'])if(models[key.toLowerCase()])setParameter($('lab'+key),q[key.toLowerCase()]);
      const [lo,hi]=rangeOf(models,linked);
      if(Number.isFinite(hi))labels.push('Keep all samples, including those for derivatives, between '+lo+' and '+hi+' nm');
    }catch(e){state.materialError=e.message;}
    if(state.task==='cutoffDesign'&&hasDispersion(readGuide(state.base).p))labels.push('Only the penetration threshold can be designed with dispersive indices');
    info.textContent=labels.join('. ')+'. Edit assignments in Materials. '+state.materialError;
  }
  $('labNc').disabled=linked;
  if(linked)setParameter($('labNc'),number('labNl'));
}
function designGuide(){
  return {...readGuide(state.base),stack:state.stack,spectral:state.source.spectral,feature:state.source.feature,uniform:!state.custom};
}
function toolDefaults(tool){
  for(const [id,v] of Object.entries(tool.defaults?.(designGuide())||{})){
    const el=$(id);
    if(!el||el.dataset.edited||el.dataset.confirmed)continue;
    if(el.type==='number')setParameter(el,v);
    else if(el.type==='checkbox')el.checked=!!v;
    else if(Array.isArray(v))setParameterList(el,v);
    else el.value=v;
  }
}
function stage(){return state.steps?.[state.step-1];}
function previewStructure(defaults=false) {
  const study=studies[state.task],library=study&&$('studyMaterial').value==='library';
  if(library)syncCladding();
  if(study)syncMaterials(state.task,state.source.p);
  if(!library)syncCladding();
  if(state.task==='cutoffDesign')describeStart();
  const guide=readGuide(state.base);
  const tool=tools[state.task];
  if(standalone[state.task]){
    if(defaults)toolDefaults(tool);
    tool.refresh?.(guide);
    const preview=studies[state.task]?studyPreview(state.task,guide.p,state.step):topologyPreview(state.task,guide,state.step);
    $('previewHeading').textContent=preview.title;
    $('intentView').hidden=false;
    $('intentView').innerHTML=preview.html;
    $('geometryView').hidden=true;
    return;
  }
  if(defaults&&Number.isInteger(guide.n)&&guide.n>=1&&guide.n<=40){
    if(tool){
      renderDesignStructure();
      toolDefaults(tool);
    }else updateDefaults(state.task,guide);
  }
  refreshOptions(state.task,guide);
  renderDesignStructure();
  tool?.refresh?.(designGuide());
  const cell=state.stack && repeatingCell(guide.p,state.stack);
  const {d1,d2,d3}=cell||guide.p;
  const period=state.stack ? d1+2*d2+d3 : 0;
  $('labSource').innerHTML=period ? `${cell?'Period':'Reference period'} Λ = ${fmt(period)} nm. Light propagates along +<i>y</i>, out of the page. The layers are uniform along <i>x</i> and vary along <i>z</i>.` : '';
  if(stage()?.kind!=='settings')return;
  const parts=stage().parts;
  const geometry=parts.some(x=>['layers','materials','dimer'].includes(x));
  let target=!geometry && intentPreview(state.task,designGuide());
  if(state.staged&&state.step<state.firstStep&&!target&&!envelopes.includes(state.task)){
    const fixed=state.steps.slice(0,state.firstStep).some(s=>s.parts.includes('layers'));
    const exterior=['interface','topoInterface'].includes(state.task)?'':`<p>Cladding index ${fmt(guide.p.nc)}.</p>`;
    target={title:'Dimer in the periodic crystal',html:cellSketch(guide.p,guide.p)+exterior+
      (fixed?`<p>Adjacent dimers are separated by a ${fmt(d1)} nm spacer. The periodic region continues indefinitely.</p>`:
        '<p>We vary the spacer between adjacent dimers within the chosen limits.</p>')};
  }
  const afterMode=state.steps.slice(0,state.step-1).some(s=>s.kind==='mode');
  $('modeReminder').hidden=!afterMode;
  if(afterMode)$('modeReminder').innerHTML=`Mode ${number('labMode')} has n<sub>eff</sub> = ${fmt(state.reference.neff)} at ${fmt(guide.lambda)} nm.`;
  $('previewHeading').textContent=target?.title||'Waveguide cross-section';
  $('intentView').hidden=!target;
  $('intentView').innerHTML=target?.html||'';
  $('geometryView').hidden=!!target;
  if(target)return;
  if(state.task==='topoInterface'){
    $('previewHeading').textContent='Junction between the two domains';
    const mid=(number('tiLo')+number('tiHi'))/2;
    $('labSource').textContent=state.stack?`We show the midpoint of the search range, d₁ = ${fmt(mid)} nm on the left. The two gaps exchange roles on the right.`:'';
  }
  if(['coating','broadCoating'].includes(state.task)){
    $('previewHeading').textContent='Before adding the coating';
    if(guide.p.nc===guide.p.nl)$('labSource').textContent='The cladding already matches the spacer. Change the exterior index to design for a mismatch.';
  }
  if(state.task==='minimum'&&!target){
    $('previewHeading').textContent='Repeating unit cell';
    $('labSource').textContent=period?`One period is ${fmt(period)} nm long. We repeat this cell for each trial value of N.`:'';
  }
  if(!target && ['coupling','couplingBand','penetration'].includes(state.task)){
    const {d2,d3,nh,nl,nc}=guide.p;
    $('previewHeading').textContent='Fixed dimer dimensions';
    const w=260*d2/(2*d2+d3);
    $('labStructure').innerHTML=Number.isFinite(w)&&w>0&&d3>0?`<svg viewBox="0 0 300 125" role="img" aria-label="Two films separated by the gap within one dimer">
      <rect x="20" y="16" width="260" height="38" fill="#e4eff7"/>
      <g fill="#2e608d"><rect x="20" y="16" width="${w}" height="38"/><rect x="${280-w}" y="16" width="${w}" height="38"/></g>
      <g fill="#263b4d" font-size="12"><text x="20" y="77">Film     d₂ = ${fmt(d2)} nm,   nₕ = ${fmt(nh)}</text>
      <text x="20" y="99">Gap     d₃ = ${fmt(d3)} nm,   nℓ = ${fmt(nl)}</text></g>${axes(253,95,1)}</svg>`:'';
    $('labSource').textContent=`The cladding index is ${fmt(nc)}. We search the allowed spacer thicknesses between dimers.`;
  }
}
// The matched path has two complete results before the optional finite solve.
// Neither the cell count nor a trial spacer enters the resonance fit.
const savedSpectra=[];
function opticalInputs(){
  const nl=number('labNl');
  return {lambda:number('labLambda'),p:{...(state.base.materials?{materials:state.base.materials}:{}),pol:$('labPol').value,nh:number('labNh'),nl,nc:nl,linked:true}};
}
function fitOptions(){
  const guide=opticalInputs();
  if(!(guide.p.nh>guide.p.nl))throw Error('The film index must exceed the spacer index.');
  return state.task==='optimize'?readOptions(state.task,guide,true)
    :{...guide,task:state.task,...tools[state.task].read(guide)};
}
function applyTarget(o){
  $('labPol').value=o.p.pol;
  $('labObjective').value=o.objective;
  $('labFitIndex').checked=o.targetIndex!=null;
  for(const [id,v] of Object.entries({Lambda:o.lambda,Nh:o.p.nh,Nl:o.p.nl,TargetD:o.targetD,
    Band:o.band||100,TargetIndex:o.targetIndex,IndexScale:o.indexScale,DispersionScale:o.dispersionScale,
    D2min:o.d2min,D2max:o.d2max,D3min:o.d3min,D3max:o.d3max})){
    if(Number.isFinite(v))setParameter($('lab'+id),v);
  }
  syncCladding();
}
function renderFitInputs(){
  syncCladding();
  const g=opticalInputs();
  refreshOptions(state.task,g);
  tools[state.task]?.refresh?.(g);
  const target=stage().kind==='bounds'?{title:'Which dimensions set the spectrum?',html:dimerSketch(g.p)}
    :intentPreview(state.task,g);
  $('previewHeading').textContent=target?.title||'Spectral target';
  $('intentView').hidden=false;
  $('intentView').innerHTML=target?.html||'<p>Enter the target and a positive wavelength to preview the spectrum.</p>';
  $('geometryView').hidden=true;
}
function fitSpectrum(){
  const o=fitOptions();
  if(JSON.stringify(o)===JSON.stringify(state.fit?.o)){goTo(3);return;}
  state.loadingModes=false;
  status('Fitting the dimer resonances across the requested thickness ranges…');
  solve({task:'fitDimers',options:o},({candidates})=>{
    if(!candidates.length)throw Error('We found no guided resonance that supports a decaying field at the required wavelengths within these thickness limits. Try wider limits or a different operating wavelength.');
    state.fit={o,candidates,choice:0};
    setResonance(0);
    goTo(3);
  });
}
function setResonance(index,spacing){
  const fit=state.fit,c=fit.candidates[index];
  fit.choice=index;
  fit.d1=spacing??initialSpacing(c);
  $('spacingUnit').value='spacer';
  setParameter($('spacingValue'),fit.d1);
  state.reference=null;
  state.modeKey=null;
  $('refineFinite').checked=false;
}
function selectedDimer(){return state.fit.candidates[state.fit.choice];}
function renderSpectrum(){
  const {o,candidates,choice}=state.fit;
  $('dimerSelect').replaceChildren(...candidates.map((c,i)=>new Option(`Gap ${c.order} (${spectrumSummary(o,c)})`,i)));
  $('dimerSelect').selectedIndex=choice;
  $('dimerChoice').hidden=candidates.length===1;
  $('stepHint').textContent=candidates.length===1?'We found one resonance branch in the search range. The table shows its closest fit.':'Choose the branch to keep. Each branch has its own fitted dimer.';
  $('keepHint').textContent='You can keep the spectrum or choose how far the field penetrates.';
  $('keepDesign').textContent='Save dimer and finish';
  charts=[];
  const report=o.task==='optimize'?dimerReport:spectralDimerReport;
  showCharts(report(o,selectedDimer(),plot));
  state.canRun=true;
  busy(false);
}
function renderLocalization(){
  const {o}=state.fit,c=selectedDimer(),unit=$('spacingUnit').value;
  $('spacingLabel').textContent=spacingLabels[unit];
  $('spacingHelp').textContent=`At ${fmt(o.lambda)} nm, the field amplitude falls to 1/e over one decay length. The available spacers start at 10 nm and must be thinner than ${fmt(c.limit)} nm.`;
  $('keepHint').textContent='The semi-infinite design is complete.';
  $('keepDesign').textContent='Save semi-infinite design and finish';
  let d1;
  try{d1=spacingFor(c,number('spacingValue'),unit);}
  catch(e){
    state.canRun=false;
    $('keepDesign').disabled=$('exportSpectrum').disabled=true;
    showCharts('<section><h2>Check the localization</h2><p>'+escapeText(e.message)+'</p></section>');
    status(e.message,true);
    busy(false);
    return;
  }
  state.fit.d1=d1;
  state.canRun=true;
  $('keepDesign').disabled=$('exportSpectrum').disabled=false;
  status('');
  charts=[];
  showCharts(localizationReport(o,c,d1,plot));
  busy(false);
}
function setupFiniteStack(){
  const {o,d1}=state.fit,c=selectedDimer();
  for(const [id,v] of [['labD1',d1],['labD2',c.d2],['labD3',c.d3]])setParameter($(id),v);
  renderDesignStructure();
  $('previewHeading').textContent='Finite waveguide cross-section';
  $('intentView').hidden=true;
  $('geometryView').hidden=false;
  $('labSource').textContent=`Each end layer is half a spacer. The full spacer is ${fmt(d1)} nm thick.`;
  $('finiteDimensions').innerHTML=`At ${fmt(o.lambda)} nm, the isolated edge has n<sub>eff</sub> = ${fmt(c.neff)} and an amplitude decay length of ${fmt(decayValue(c,d1,'periods'))} periods. We keep d<sub>2</sub> = ${fmt(c.d2)} nm and d<sub>3</sub> = ${fmt(c.d3)} nm for the first finite calculation.`;
}
function finiteInputs(){
  const {o,d1}=state.fit,c=selectedDimer(),n=number('labN');
  const p={...state.base,...o.p,d1,d2:c.d2,d3:c.d3};
  validateGuide(o.task,{p,n,lambda:o.lambda});
  state.stack=periodicStack(p,n);
  return {...o,p,n,stack:state.stack,dimer:c,refineFinite:$('refineFinite').checked};
}
function finiteGapChoices(o){
  const f=(o.p.d1+2*o.p.d2+o.p.d3)/o.lambda,x=o.dimer.neff*f;
  const gap=spectrum(o.p,f).gaps.find(g=>g.l.x<x&&x<g.h.x);
  const matches=state.modes.map((m,i)=>({m,i})).filter(({m})=>gap&&gap.l.x<m.neff*f&&m.neff*f<gap.h.x);
  const select=$('labMode');
  select.replaceChildren(...matches.map(({m,i})=>new Option(`${m.level%2?'Symmetric':'Antisymmetric'} (mode ${m.level}, ${fmt(m.neff)})`,i+1)));
  if(!matches.length){
    select.add(new Option('No finite mode in this gap',''));
    $('modeHelp').textContent='Try more cells or a shorter penetration depth. The semi-infinite design remains available.';
    status('No guided finite mode was resolved in the selected gap.',true);
    return;
  }
  const old=matches.find(({m})=>m.level===state.reference?.level);
  if(old)select.value=String(old.i+1);
  // Use the exact dimer solution as the reference, even if a separate
  // surface-root search struggles close to a band edge.
  const c=o.dimer;
  state.modelReference.list=[{order:c.order,neff:c.neff,low:gap.l.x/f,high:gap.h.x/f,factor:-decayValue(c,o.p.d1,'ratio')}];
  selectMode();
}
function saveSpectrum(){
  const {o,candidates,choice,d1}=state.fit;
  const record={o,candidates,choice,d1:stage().kind==='localization'?d1:null,inputs:captureInputs()};
  const key=r=>JSON.stringify([r.o,r.choice,r.d1]);
  if(!savedSpectra.some(r=>key(r)===key(record)))savedSpectra.push(record);
  goTo(0);
  $('savedSpectrum').value=String(savedSpectra.findIndex(r=>key(r)===key(record)));
  $('savedSpectrum').onchange();
}
function updateSpectra(){
  $('savedSpectra').hidden=!savedSpectra.length;
  if(!savedSpectra.length)return;
  $('savedSpectrum').replaceChildren(...savedSpectra.map(({o,candidates,choice,d1},i)=>{
    const c=candidates[choice];
    return new Option(`${i+1}. ${goals[o.task].title} (${d1==null?'dimer':'isolated edge'}, ${o.p.pol} at ${fmt(o.lambda)} nm, gap ${c.order})`,i);
  }));
  $('savedSpectrum').selectedIndex=savedSpectra.length-1;
  $('savedSpectrum').onchange=()=>{
    const r=savedSpectra[number('savedSpectrum')],c=r.candidates[r.choice];
    $('savedDetails').textContent=`d₂ = ${fmt(c.d2)} nm, d₃ = ${fmt(c.d3)} nm${r.d1==null?'':', d₁ = '+fmt(r.d1)+' nm'}. ${spectrumSummary(r.o,c)}.`;
    $('reuseSpectrum').hidden=r.d1==null;
  };
  $('savedSpectrum').onchange();
}
function savedDimerGuide(r){
  const c=r.candidates[r.choice];
  const p={...r.o.p,d1:r.d1??state.original.p.d1,d2:c.d2,d3:c.d3};
  return {p,n:state.original.n,lambda:r.o.lambda,uniform:true,order:c.order};
}
function resumeSpectrum(){
  const r=savedSpectra[number('savedSpectrum')];
  chooseGoal(r.o.task,savedDimerGuide(r),true);
  restoreInputs(r.inputs);
  state.fit={...r};
  setResonance(r.choice,r.d1);
  goTo(r.d1==null?3:4);
}
function transferSpectrum(){
  const r=savedSpectra[number('savedSpectrum')],c=r.candidates[r.choice];
  const source={...savedDimerGuide(r),spectral:reusableDispersion(r.o,c)};
  chooseGoal($('reuseTool').value,source);
  $('sourceBanner').hidden=false;
  $('sourceBanner').textContent=`Starting from the saved semi-infinite design in gap ${c.order}. Any finite cell count is a new design choice.`;
}
function downloadSpectrum(){
  const localized=stage().kind==='localization';
  const csv=spectrumCSV(state.fit.o,selectedDimer(),localized?state.fit.d1:null);
  const a=document.createElement('a');
  const name={optimize:'dispersion',indexDesign:'effective-index',groupIndex:'group-index',zeros:'zero-crossings',bandwidth:'bandwidth'}[state.fit.o.task];
  a.download=(localized?'semi-infinite-':'dimer-')+name+'.csv';
  a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
function captureInputs(root=$('designInputs'),all=false){
  const values={};
  for(const el of root.querySelectorAll('input,select,textarea')){
    if(!el.id||(!all&&!el.closest('#stageFields,#guideFields')))continue;
    const value=el.type==='checkbox'?el.checked:el.type==='number'?readParameter(el):readParameterList(el);
    values[el.id]={value,edited:el.dataset.edited,confirmed:all&&el.dataset.confirmed};
  }
  return values;
}
function restoreInputs(values){
  for(const [id,{value,edited,confirmed}] of Object.entries(values)){
    const el=$(id);
    if(!el)continue;
    if(el.type==='checkbox')el.checked=value;
    else if(el.type==='number')setParameter(el,value,!!edited);
    else el.value=value;
    if(edited)el.dataset.edited=edited;
    if(confirmed)el.dataset.confirmed=confirmed;
  }
  syncCladding();
}
function switchModel(first){
  const values=captureInputs(stage().panel);
  chooseGoal(state.task,state.source,first,false);
  restoreInputs(values);
  if(state.matched)renderFitInputs();
  else previewStructure(true);
}

const savedPredictions=[];
function updatePredictions(){
  $('savedPredictions').hidden=!savedPredictions.length;
  $('predictionList').replaceChildren(...savedPredictions.map(({prepared:{o,choice}},i)=>
    new Option(`${i+1}. ${goals[o.task].title}, ${o.p.pol} at ${fmt(o.lambda)} nm${choice?', gap '+choice.order:''}`,i)));
}
function savePrediction(){
  const entry={source:state.source,inputs:captureInputs(),prepared:state.prepared};
  const key=r=>JSON.stringify([r.prepared.o,r.prepared.choice?.order,r.prepared.inspection]);
  let i=savedPredictions.findIndex(r=>key(r)===key(entry));
  if(i<0)i=savedPredictions.length;
  savedPredictions[i]=entry;
  goTo(0);
  $('predictionList').selectedIndex=i;
}
function resumePrediction(){
  const r=savedPredictions[number('predictionList')];
  chooseGoal(r.prepared.o.task,r.source,true);
  restoreInputs(r.inputs);
  previewStructure();
  state.prepared=r.prepared;
  if(standalone[state.task]){
    standaloneResult(r.prepared.o,r.prepared.result,r.prepared.inspection);
    goTo(state.steps.length);
  }else goTo(state.firstStep);
}
function predictionRows(){
  const {o,result,choice}=state.prepared;
  const meta={task:o.task,polarization:o.p.pol,reference_nm:o.lambda,gap_order:choice?.order??result.data.order??o.order,
    film_nm:o.p.d2,gap_nm:o.p.d3};
  return result.rows.map(row=>{
    const p=row.lambda_nm?sampleIndices(o.p,row.lambda_nm):o.p;
    return {...meta,film_index:p.nh,spacer_index:p.nl,...row};
  });
}
function exportPrediction(){
  downloadRows(state.task+'-semi-infinite.csv',predictionRows());
}
function downloadRows(filename,rows){
  const csv=rowsCSV(rows);
  const a=document.createElement('a');
  a.download=filename;
  a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
function firstOptions(){
  const task=state.task,guide=designGuide(),tool=tools[task];
  const {p,lambda}=guide;
  if(task==='interface')return {task,p,lambda,interfaceKind:$('labInterface').value,defect:number('labDefect')};
  if(task==='disorder')return {task,p,lambda,disorderKind:$('labDisorder').value};
  const o=tool?{...guide,task,...tool.read(guide,true)}:readOptions(task,guide,false,true);
  if(!envelopes.includes(task)){delete o.n;delete o.stack;}
  else if(!o.stack)throw Error('Check the sampled layer sequence.');
  return o;
}
function predict(order=state.prepared?.choice?.order??state.order){
  const o=firstOptions();
  state.loadingModes=false;
  status('Solving the structure without the far boundary…');
  solve({task:'preliminary',options:o,order},data=>{
    state.prepared={o,...data};
    state.reference=null;
    state.modeKey=null;
    goTo(state.firstStep);
  });
}
function renderPrediction(){
  const {o,choices,choice,result,problem}=state.prepared;
  if(state.familyMode){
    const i=state.steps.indexOf(state.familyMode);
    if(i<0&&o.referenceType==='finite')state.steps.splice(-1,0,state.familyMode);
    if(i>=0&&o.referenceType!=='finite')state.steps.splice(i,1);
  }
  $('predictionChoice').hidden=choices.length<2;
  $('predictionGap').replaceChildren(...choices.map(c=>new Option('Gap '+c?.order,c?.order)));
  if(choice)$('predictionGap').value=String(choice.order);
  $('keepHint').textContent=['interface','topoInterface'].includes(o.task)
    ?'You can keep the junction result or truncate both domains and add the outer claddings.'
    :'You can finish here or add the second boundary and solve the finite waveguide.';
  $('keepDesign').textContent='Save result and finish';
  $('keepDesign').disabled=!result;
  $('exportSpectrum').disabled=!result?.rows.length;
  state.canRun=!!result&&(o.task!=='cutoffDesign'||!!result.data.operating);
  charts=[];
  if(problem){
    showCharts('<section><h2>Check the design</h2><p>'+escapeText(problem)+'</p></section>');
    status(problem,true);
    return;
  }
  if(!state.canRun)$('keepHint').textContent='You can save the threshold. To continue, choose an operating wavelength with a guided edge mode in this gap.';
  if(o.task==='cutoffDesign')setParameter($('labD1'),result.data.p.d1);
  showCharts(preliminaryReport(o,result,choice,plot));
}
function stagedModes(o){
  const {task}=o,{choice,result}=state.prepared;
  if(['apodization','interface'].includes(task))return false;
  const levels=task==='family'?null:result.data.variants?.[0].levels;
  const matches=state.modes.map((m,i)=>({m,i})).filter(({m})=>levels?levels.includes(m.level):
    sameGap(state.modelReference,m)?.order===choice.order);
  $('labModeFilter').closest('label').hidden=true;
  const select=$('labMode');
  select.replaceChildren(...matches.map(({m,i})=>new Option(`Mode ${m.level}, ${modeTitles[m.kind].toLowerCase()} (${fmt(m.neff)})`,i+1)));
  if(!matches.length){
    select.add(new Option('No corresponding finite mode',''));
    status('No guided continuation was resolved. Adjust the finite geometry or return to the isolated result.',true);
    return true;
  }
  const old=matches.find(({m})=>m.level===state.reference?.level);
  if(old)select.value=String(old.i+1);
  $('modeHelp').textContent=levels?'These are the candidate branches for the predicted profile. Check the field before continuing.':
    'We show the guided modes in the gap selected for the isolated edge.';
  selectMode();
  return true;
}
function renderFitStep(current){
  const k=current.kind;
  const spectral=spectralTasks.includes(state.task);
  const optional=spectral||['dispersion','cutoff','disorder','apodization'].includes(state.task);
  $('dispersionPath').hidden=!optional||state.step!==1||!!(state.source.stack&&!state.source.uniform);
  $('dispersionModel').options[0].textContent=spectral||state.task==='apodization'?'Semi-infinite, matched cladding':'Semi-infinite edge';
  const models=$('dispersionModel');
  const isSweep=['dispersion','optimize'].includes(state.task);
  models.options[1].textContent=isSweep?'1D finite waveguide':'Existing finite waveguide';
  if(isSweep){
    models.options[0].textContent=state.task==='optimize'?'1D semi-infinite edge, matched cladding':'1D semi-infinite edge';
    if(!models.options[2])models.add(new Option('2D finite waveguide','2d'));
  }else if(models.options[2])models.remove(2);
  $('pathHint').textContent=state.matched
    ?'The cladding matches the spacer. We fit the dimer first, then choose the penetration depth. The finite waveguide is optional.'
    :state.staged?'We solve for one edge first. You can keep that result or continue to the finite waveguide.'
    :'Start here for a specific finite structure, including bulk modes and modes outside the isolated edge gap.';
  $('predictionChoice').hidden=true;
  $('finiteParity').hidden=!(state.staged&&pairs.includes(state.task)&&state.step===state.firstStep+1);
  $('dimerChoice').hidden=k!=='spectrum';
  $('localizationControls').hidden=k!=='localization';
  $('keepSpectrum').hidden=!['spectrum','localization','preliminary'].includes(k);
  $('keepDesign').disabled=$('exportSpectrum').disabled=false;
  $('finiteDimensions').hidden=k!=='size';
  $('refinementChoice').hidden=!state.matched||k!=='mode';
  $('labModeFilter').closest('label').hidden=state.matched;
  if(k==='preliminary')renderPrediction();
  if(!state.matched)return;
  if(k==='settings'||k==='bounds')renderFitInputs();
  if(k==='spectrum')renderSpectrum();
  if(k==='localization')renderLocalization();
  if(k==='size')setupFiniteStack();
}
function bindFitControls(){
  $('dispersionModel').onchange=()=>{
    if($('dispersionModel').value==='2d'){
      const guide=designGuide(),design=state.task==='optimize';
      if(design){
        guide.goal={target:number('labTargetD'),band:$('labObjective').value==='band'?number('labBand'):0};
        if(state.matched){
          // The 1D fit imposes matching. Keep the user's exterior for a direct 2D start.
          guide.p.linked=!!state.source.p.linked;
          guide.p.nc=guide.p.linked?guide.p.nl:state.source.p.nc;
        }
      }
      openDispersion2D(null,guide,design);
    }
    else switchModel($('dispersionModel').value==='matched');
  };
  $('predictionGap').onchange=()=>predict(number('predictionGap'));
  $('openPrediction').onclick=resumePrediction;
  $('dimerSelect').onchange=()=>{
    setResonance(number('dimerSelect'));
    renderSpectrum();
  };
  $('spacingUnit').onchange=()=>{
    const unit=$('spacingUnit').value;
    setParameter($('spacingValue'),decayValue(selectedDimer(),state.fit.d1,unit));
    renderLocalization();
  };
  $('spacingValue').oninput=renderLocalization;
  $('keepDesign').onclick=()=>state.staged?savePrediction():saveSpectrum();
  $('exportSpectrum').onclick=()=>state.staged?exportPrediction():downloadSpectrum();
  $('resumeSpectrum').onclick=resumeSpectrum;
  $('transferSpectrum').onclick=transferSpectrum;
  $('refineFinite').onchange=()=>busy(false);
  $('refineResult').onclick=()=>{
    $('refineFinite').checked=true;
    navigate(state.steps.length-1);
  };
}
function focusHeading(id) {
  if ($('designView').hidden) return;
  $(id).focus({preventScroll:true});
  window.scrollTo(0,0);
}
function startFromSingleEdge(task,source){
  if(task==='cutoffDesign')return false; // The initial objective is finite guidance.
  if(!source.stack)return true;
  if(['inverse','profile','algebraic','family'].includes(task))return true;
  if(!source.uniform)return false;
  return !source.mode||!['dispersion','cutoff','disorder','apodization'].includes(task);
}
function chooseGoal(task,source=designs[state.sourceId-1]||state.original,first=startFromSingleEdge(task,source),autoAdvance=true) {
  if(!compatible(source,task))return;
  state.source=source;
  state.matched=spectralTasks.includes(task)&&first;
  state.staged=!!firstModel[task]&&first;
  state.prepared=null;
  state.fit=null;
  state.report=null;
  state.saved=null;
  state.inspected=null;
  state.evaluatedOnly=false;
  state.custom=!state.matched&&!!source.stack&&!source.uniform;
  state.base=source.p;
  state.task=task;
  state.reference=source.mode||null;
  state.modeKey=null;
  state.modes=[];
  state.edges=[];
  state.order=source.order??null;
  state.stack=null;
  state.options=null;
  state.outputOptions=null;
  $('stageFields').replaceChildren();
  $('guideFields').innerHTML=waveguideFields;
  $('designTool').innerHTML=tools[task]?.fields||fields[task];
  if(task==='inverse'&&source.spectral){
    const t=source.spectral;
    $('jointOptions').hidden=false;
    $('jointHelp').textContent='The previous target was D = '+fmt(t.targetD)+' fs/(nm cm) '+targetRange(t)+(t.targetIndex!=null?', with a centre index of '+fmt(t.targetIndex):'')+'. We check it after changing the spacers. Optionally, we can fine-tune the dimer within the original limits while also fitting the envelope.';
    setParameter($('labJointDScale'),t.dispersionScale||1);
  }
  $('labPol').value=source.p.pol;
  for(const k of ['Nh','Nl','Nc','D1','D2','D3'])setParameter($('lab'+k),source.p[k.toLowerCase()]);
  $('labLinked').checked=!!source.p.linked&&!['coating','broadCoating'].includes(task);
  $('labN').value=source.n;
  $('labN').readOnly=state.custom;
  setParameter($('labLambda'),source.lambda);
  $('uniformLayers').hidden=state.custom;
  for(const el of $('uniformLayers').querySelectorAll('input'))el.disabled=state.custom;
  $('savedLayers').hidden=!state.custom;
  $('savedLayers').innerHTML=state.custom?layerSummary(source.stack):'';
  if(state.custom&&task==='apodization'){
   $('labKind').value='manual';
   setParameterList($('labManual'),spacerInputs(source.stack));
   $('labManual').dataset.edited='true';
  }
  $('sourceBanner').hidden=!source.mode;
  $('sourceBanner').textContent=source.mode?`Starting from ${sourceLabel(source)}. ${sourceDescription(source)}`:'';
  if(source.mode&&studies[task])$('sourceBanner').textContent=`${sourceLabel(source)}. ${studyTransfer(task,source)}`;
  state.steps=mountSteps(task,state.matched?spectralRoute(task):state.staged?firstModel[task]:undefined);
  configureTopology(task);
  if(studies[task])setupStudy(task,()=>{
    chooseGoal(task,{p:example(task),lambda:1550,n:9,uniform:true},false,false);
    $('studyMaterial').value='nitride';
    previewStructure(true);
    $('sourceBanner').hidden=false;
    $('sourceBanner').textContent='The 1550 nm example is loaded. Editable values are displayed compactly. Calculations retain the full input precision.';
  });
  if(studies[task]&&Object.values(source.p.materials||{}).some(Boolean)){
    $('studyMaterial').replaceChildren(new Option('Assigned materials','library'));
    $('studyMaterial').disabled=true;
  }
  state.familyMode=state.staged&&task==='family'?state.steps.at(-2):null;
  state.firstStep=state.steps.findIndex(s=>s.kind==='preliminary')+1;
  $('dispersionModel').value=state.matched||state.staged?'matched':'finite';
  if(state.staged&&envelopes.includes(task)){
    $('labN').closest('label').querySelector('span').textContent='Number of dimers in the profile';
    $('labLinked').checked=true;
    $('labLinked').disabled=true;
    if(source.p.nc!==source.p.nl){
      $('sourceBanner').hidden=false;
      $('sourceBanner').textContent='For this prediction we set the cladding index equal to the spacer index. This changes the exterior of the starting waveguide.';
    }
    for(const id of ['labRefine','pfRefine'])if($(id))$(id).checked=false;
  }
  if(task==='cutoffDesign'&&state.staged)$('specLimit').value='localization';
  if(state.matched){
    state.reference=null;
    $('labLinked').checked=true;
    $('labLinked').closest('label').hidden=true;
    $('labNc').closest('label').hidden=true;
    $('labNh').closest('.design-controls').classList.add('matched-media');
    if(task!=='optimize')toolDefaults(tools[task]);
    else applyTarget({p:source.p,lambda:source.lambda,targetD:0,objective:'point',
      d2min:50,d2max:150,d3min:50,d3max:400,...source.spectral});
    $('sourceBanner').hidden=source.p.nc===source.p.nl&&!source.stack;
    $('sourceBanner').textContent='This path uses the film and spacer indices and sets the cladding equal to the spacer. Choose the finite starting model to retain an existing stack and its exterior index.';
  }
  $('edgeParity').value=source.mode?.level%2===0?'odd':'even';
  $('pairParity').value=$('edgeParity').value;
  $('designMethod').open=false;
  setStrategy(goals[task]);
  if(state.matched)$('methodText').innerHTML=`<li>We solve the matched dimer resonance and fit the spectral target by varying the film thickness and the gap. If several branches are available, we report a design for each.</li>
    <li>We then choose the spacer to set the transverse decay. At this stage the crystal extends indefinitely to the right.</li>
    <li>If we add a second boundary, we solve the finite modes in the same gap. We can keep the dimer or refine its dimensions for one of these modes.</li>`;
  state.step=0;
  if(!state.matched)previewStructure(true);
  goTo(1);
  // A saved waveguide already specifies the operating point and geometry.
  // Its first step remains editable from the progress bar or Back.
  if(autoAdvance&&!state.staged&&source.mode&&state.steps[1].kind==='mode'&&state.steps[0].parts.includes('materials'))navigate(2);
}
function calculationSummary(o) {
  const guide = `${o.n} ${o.n===1?'cell':'cells'}, ${o.p.pol} at ${fmt(o.lambda)} nm`;
  if(tools[o.task])return guide+'.';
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
      if(o.targetIndex!=null)detail+=', with a target effective index of '+fmt(o.targetIndex);
      break;
    case 'disorder':
      detail = `${o.realizations} samples with up to ${fmt(o.amount)}% variation in ${o.disorderKind==='index'?'refractive index':'layer thickness'}`;
      break;
  }
  return guide+'. '+detail+'.';
}
function setStrategy(goal){
  const strategy=goal.method.slice();
  if(state.source.stack?.[0].kind==='coating'&&!tools[state.task]){
    strategy[0]='We keep the coating and solve the complete stack. Its boundary condition differs from that of the bare periodic edge.';
    strategy[1]='We use the selected guided mode of the coated waveguide as the starting field.';
    if(state.task==='disorder')strategy[2]='We perturb every layer, including the coating, and follow the mode by field overlap.';
  }
  if(state.source.feature&&!tools[state.task]&&state.task!=='interface'){
    strategy[0]='We first match the fields of the two periodic regions at the junction and look for a mode that decays on both sides.';
    if(state.task==='cutoff')strategy[2]='We compare the finite index with the cladding light line. The edge fraction measures the field at the outer ends, so it can be small for a guided interface mode.';
    if(state.task==='dispersion')strategy[2]='We calculate the group index and dispersion of that finite branch using the indices at each wavelength.';
    if(state.task==='disorder')strategy[2]='We perturb each layer independently and follow the finite mode by field overlap.';
  }
  $('methodText').innerHTML=strategy.map(step=>'<li>'+step+'</li>').join('');
}
function showEdge(){
  const choice=state.edges[number('edgeOrder')];
  state.canRun=!!choice;
  if(!choice)return;
  state.order=choice.order;
  charts=[];
  const ratio=Math.abs(choice.factor);
  const samples=Array.from({length:11},(_,m)=>[m,ratio**m]);
  const note=state.task==='minimum'?'The spacer stays fixed throughout the cell count search.'
    :'This thickness illustrates the selected gap. We check that the edge remains localized as the spacer changes.';
  showCharts(`<section><h2>One isolated edge</h2>
    <p>At ${fmt(state.options.lambda)} nm, a spacer of ${fmt(choice.d1)} nm gives n<sub>eff</sub> = ${fmt(choice.neff)}. ${note}</p>
    ${plot('Decay from the first dimer','Periods from the edge','Relative field amplitude',[{data:samples,color:'#0072b2'}])}
    <p>Each period multiplies the field magnitude by |ζ| = ${fmt(ratio)}. The opposite edge enters the calculation when we solve the finite waveguide.</p></section>`);
}
function findEdges(){
  state.canRun=false;
  state.edges=[];
  $('edgeOrder').replaceChildren(new Option('Finding edge branches…',''));
  showCharts('');
  state.loadingModes=true;
  solve({task:'edgeList',options:state.options},({choices,reason})=>{
    state.edges=choices;
    if(!choices.length){
      $('edgeOrder').replaceChildren(new Option('No localized edge branch',''));
      status(reason,true);
      return;
    }
    $('edgeOrder').replaceChildren(...choices.map((e,i)=>new Option(`Gap ${e.order} (effective index ${fmt(e.neff)})`,i)));
    $('edgeOrder').selectedIndex=Math.max(0,choices.findIndex(e=>e.order===state.order));
    showEdge();
  });
}
function goTo(step,options=null,restoring=false) {
  stopWorker();
  state.step=step;
  status('');
  $('goalPicker').hidden=step!==0;
  $('designFlow').hidden=step===0;
  if (!step) {
    chartObserver.disconnect();
    updatePicker();
    saveFilters();
    focusHeading('goalTitle');
    return;
  }
  const goal=goals[state.task],current=stage(),finished=current.kind==='results';
  const mode=current.kind==='mode',edge=current.kind==='edge';
  const report=['spectrum','localization','preliminary'].includes(current.kind);
  $('flowTitle').textContent=goal.title;
  describeStart();
  const visibleSteps=state.matched&&step<5?Math.max(step,3):state.staged&&step<=state.firstStep?state.firstStep:state.steps.length;
  $('designProgress').innerHTML=state.steps.map(({title,panel},i)=>{
    if(i>=visibleSteps){if(panel)panel.hidden=true;return '';}
    if(panel)panel.hidden=step!==i+1;
    const label=`<span>${i+1}</span><b>${title}</b>`;
    return step>i+1
      ? `<li class="complete"><button data-step="${i+1}">${label}</button></li>`
      : `<li ${step===i+1?'aria-current="step"':''}>${label}</li>`;
  }).join('');
  $('stepTitle').textContent=current.title;
  const saved=state.custom&&current.parts.includes('layers')?' We keep the saved layer thicknesses.':'';
  const finiteReason={
    overlap:'The overlap depends on the signed field across the full waveguide and both cladding tails.',
    isolation:'The spacing to the nearest guided mode depends on the spectrum of the complete finite waveguide.',
    confinement:'The power fraction is normalized to the total guided power across the finite waveguide and both claddings.',
    robust:'We need a nominal finite mode to track its response to errors in individual layers.'
  };
  $('stepHint').textContent=(step===1&&finiteReason[state.task]?finiteReason[state.task]+' ':'')+current.hint+saved;
  $('topologyActions').hidden=!finished||!standalone[state.task];
  $('continuePanel').hidden=!finished||state.noDesign;
  $('designInputs').hidden=finished;
  $('modeFields').hidden=!mode;
  $('edgeFields').hidden=!edge;
  $('modeReminder').hidden=true;
  $('structurePreview').hidden=finished||mode||edge||report;
  $('designResults').hidden=!finished&&!mode&&!edge&&!report;
  $('refineResult').hidden=!finished||!state.matched||!state.evaluatedOnly;
  $('labNext').hidden=finished;
  // Put the two possible outcomes together, even on a narrow screen.
  if(report)$('keepDesign').after($('labNext'));
  else $('designStatus').after($('labNext'));
  $('labBack').textContent=step===1?'Back to objectives':mode&&step===2?'Edit waveguide':'Back';
  $('changeGoal').hidden=step===1;
  $('designBody').classList.toggle('choosing-mode',mode||edge||report);
  $('designBody').classList.toggle('show-results',finished);
  if(!finished)showCharts('');
  for(const later of state.steps.slice(step-1)){
    for(const el of later.panel?.querySelectorAll('[data-confirmed]')||[])delete el.dataset.confirmed;
  }
  renderFitStep(current);
  if(mode||edge){
    state.options=options;
    if(mode){
      $('modeSummary').textContent=`${options.n} cells, ${options.p.pol} at ${fmt(options.lambda)} nm.`;
      if(restoring&&state.modes.length)selectMode();
      else findModes();
    }else if(restoring&&state.edges.length)showEdge();
    else findEdges();
  }else if(!finished&&!state.matched&&!report)previewStructure();
  busy(!!worker);
  focusHeading('flowTitle');
}
function calculate(o){
  state.loadingModes=false;
  status(standalone[o.task]?'Calculating the multilayer response…':'Solving the waveguide and checking the design targets…');
  solve(o,({result})=>{
    state.evaluatedOnly=!!o.dimer&&!o.refineFinite;
    state.variant=0;
    state.saved=null;
    draw(result,o);
    goTo(state.steps.length);
  });
}
function optionsFor(next){
  if(state.matched)return finiteInputs();
  const guide=designGuide(),task=state.task,tool=tools[task];
  if(standalone[task]){
    const {p,lambda,n}=guide;
    if(!(p.nh>Math.max(p.nl,p.nc)&&lambda>0))throw Error('Check the wavelength and material indices.');
    if(studies[task]){
      const material=$('studyMaterial').value;
      return {task,p:atWavelength(p,lambda,material),lambda,material,...tool.read(guide)};
    }
    return {task,p,lambda,...(task==='bic'?{n}:{}),...tool.read(guide)};
  }
  if(state.staged&&envelopes.includes(task))guide.stack=state.prepared.o.stack;
  validateGuide(task,guide);
  if (!guide.stack&&!pairs.includes(task))throw Error('Check the layer sequence and dimensions.');
  // Analysis settings can come after the mode. They must not block finding
  // modes or change the stack on which that selection was made.
  if(next.kind==='mode' && state.steps.indexOf(next)<state.steps.length-2)
    return {...guide,task};
  const o=tool?{...guide,task,...tool.read(guide)}:readOptions(task,guide);
  // These searches build the actual stack for each candidate. The drawing
  // is a single period, an illustrative junction or a fixed dimer only.
  if(state.staged){
    o.preliminary=state.prepared.result;
    if(envelopes.includes(task)){
      o.estimate=o.preliminary.data.estimate;
      if(next.kind==='mode'){
        if(task!=='family')o.stack=o.preliminary.data.variants[0].stack;
        state.stack=o.stack;
      }
    }
  }
  if(task==='topoInterface'||pairs.includes(task)||state.steps.some(s=>s.kind==='edge'))delete o.stack;
  if(o.joint&&o.spectral&&(guide.lambda!==o.spectral.lambda||guide.p.pol!==o.spectral.pol))
    throw Error('Use the original wavelength and polarization to recover the previous spectral target, or clear that option.');
  return o;
}
function navigate(step){
  const next=state.steps[step-1];
  try{
    if(next?.kind==='preliminary'){
      if(state.step>step&&state.prepared)goTo(step);
      else predict();
      return;
    }
    if(!next||!['mode','edge','results'].includes(next.kind)){goTo(step);return;}
    const o=optionsFor(next);
    if(next.kind!=='results'){goTo(step,o);return;}
    if(state.staged&&pairs.includes(state.task)){
      calculate(edgeOptions(o,state.prepared.choice,$('pairParity').value==='even'));
    }else if(state.steps.some(s=>s.kind==='edge')){
      calculate(edgeOptions(o,state.edges[number('edgeOrder')],$('edgeParity').value==='even'));
    }else if(state.steps.some(s=>s.kind==='mode')){
      calculate({...o,mode:state.matched?state.reference.level:number('labMode'),selected:{...state.reference,lambda:o.lambda},
        reference:state.modelReference,estimate:o.estimate??sameGap(state.modelReference,state.reference)});
    }else calculate(o);
  }catch(e){status(e.message,true);}
}
function nextStep() {
  if (worker) return;
  status('');
  if(state.materialError)return status(state.materialError,true);
  if(state.task==='cutoffDesign'&&$('specLimit').value!=='localization'&&hasDispersion(readGuide(state.base).p))
    return status(guidanceLimit,true);
  const current=stage();
  if(state.matched){
    for(const el of current.panel.querySelectorAll('input,select,textarea')){
      if(!el.closest('[hidden]')&&!el.reportValidity())return;
    }
    if(state.task==='optimize'&&current.kind==='settings'&&$('labObjective').value==='band'&&!(number('labBand')>0&&number('labBand')<2*number('labLambda')))
      return status('Choose a positive bandwidth smaller than twice the centre wavelength.',true);
    if(current.kind==='bounds'){
      try{fitSpectrum();}catch(e){status(e.message,true);}
      return;
    }
    if(['mode','localization'].includes(current.kind)&&!state.canRun)return;
    navigate(state.step+1);
    return;
  }
  if(current.kind==='settings'||state.staged&&current.kind==='mode'){
    for(const el of current.panel.querySelectorAll('input,select,textarea')){
      if(!el.closest('[hidden]')&&!el.reportValidity())return;
    }
  }
  if(current.kind==='settings'){
    const {p,n}=designGuide();
    if(current.parts.includes('materials')){
      if(studies[state.task]){
        const issue=studyCladdingIssue(state.task,p);
        if(issue){
          $(state.task==='coatSlope'?'labNc':'labLinked').focus();
          return;
        }
      }
      if(!(p.nh>Math.max(state.staged&&['interface','topoInterface'].includes(state.task)?p.nl:p.nc,p.nl)))return status('The film index must exceed both the spacer and cladding indices.',true);
      if(['inverse','profile','algebraic','family'].includes(state.task)&&Math.abs(p.nc-p.nl)>1e-8)
        return status('Match the cladding and spacer indices for this design.',true);
    }
    if(current.parts.includes('@tiCut')&&(number('tiCut')<2||n-number('tiCut')<2))
      return status('Leave at least two cells on each side of the junction.',true);
    if(['interface','apodization'].includes(state.task)&&state.step===1&&!state.stack&&!(state.staged&&state.task==='interface'))
      return status($('labStructure').textContent,true);
    if(current.parts.includes('count')&&state.task==='penetration'&&n<4)
      return status('Use at least four cells to estimate the finite decay length.',true);
    if(current.parts.includes('@labTarget')){
      const values=readParameterList($('labTarget')).trim().split(/[\s,;]+/).map(Number);
      if(values.length!==n||values.some(v=>!Number.isFinite(v)||v<=0))
        return status(`Enter ${n} positive amplitudes, one per dimer.`,true);
    }
    // A confirmed target must not change when a later step edits materials.
    for(const el of current.panel.querySelectorAll('input,select,textarea'))el.dataset.confirmed='true';
  }else if(!state.canRun)return;
  navigate(state.step+1);
}
let disposeSweep=null;
export function openDispersion2D(transfer=null,guide=state.original,design=false,saved=null){
  disposeSweep?.();
  stopWorker();
  chartObserver.disconnect();
  const host=$('dispersion2dFlow');
  $('goalPicker').hidden=$('designFlow').hidden=true;
  host.hidden=false;
  const leave=()=>{
    disposeSweep?.();
    disposeSweep=null;
    host.hidden=true;
    const url=new URL(location.href);
    for(const k of ['model','solver','tool'])url.searchParams.delete(k);
    history.replaceState(null,'',url);
  };
  disposeSweep=mountDispersion2D(host,{guide,transfer,design,chartSvg,downloadRows,saved,
    continue2D:(next,fit)=>openDispersion2D(next,guide,fit),
    onExit:()=>{leave();goTo(0);},
    on1D:(source,first)=>{leave();chooseGoal(design?'optimize':'dispersion',source,first,false);}
  });
}

export function mountDesign(source,initialTool,keepOpen=false) {
  const key=JSON.stringify(source);
  if(state&&!initialTool&&keepOpen){
    if(state.sourceKey!==key){
      state.original=source;
      state.sourceKey=key;
      state.sourceId=0;
      updatePicker();
    }
    return;
  }
  disposeSweep?.();
  disposeSweep=null;
  stopWorker();
  chartObserver.disconnect();
  state={sourceKey:key,original:source,sourceId:0,step:0};
  $('designView').innerHTML=`<main class="design-view">
    <div id="dispersion2dFlow" hidden></div>
    <div id="goalPicker">
      <h1 id="goalTitle" tabindex="-1">Waveguide design tools</h1>
      <p class="design-lead">Choose what you want to design and how to start. An analytical starting point can still require numerical root finding or refinement.</p>
      ${reading}
      <section id="savedPredictions" hidden>
        <h2>Saved predictions</h2>
        <div class="chain-panel"><label>Saved calculation<select id="predictionList"></select></label>
          <p class="hint">Open a result to inspect it or continue with a finite waveguide. To keep the open result after reloading, save it in Projects.</p>
          <button type="button" id="openPrediction">Open result</button></div>
      </section>
      <section id="savedSpectra" hidden>
        <h2>Saved dimers and semi-infinite designs</h2>
        <div class="chain-panel">
          <label>Saved spectrum<select id="savedSpectrum"></select></label>
          <div><p id="savedDetails"></p><p class="hint">Open a design and save it in Projects to keep it after reloading.</p></div>
          <button type="button" id="resumeSpectrum">Open design</button>
        </div>
        <div id="reuseSpectrum" class="chain-panel">
          <label>Use this semi-infinite design in<select id="reuseTool">
            <option value="minimum">Minimum number of cells</option>
            <option value="inverse">Design a field envelope</option>
            <option value="profile">Set the peak position and width</option>
            <option value="coupling">Design edge coupling</option>
          </select></label>
          <button type="button" id="transferSpectrum">Use design</button>
        </div>
      </section>
      <div id="sourcePicker" class="chain-panel" hidden>
        <label>Starting waveguide<select id="designSource"></select></label>
        <div><p id="sourceInfo"></p><p class="hint">Previous designs are available while this page stays open.</p></div>
      </div>
      <div class="tool-filter" role="group" aria-label="Filter design tools">
        <label>Design objective<select id="objectiveGroup">
          <option value="all">All objectives</option>
          ${groups.map(g=>`<option value="${g.id}">${g.title}</option>`).join('')}
        </select></label>
        <label>Starting method<select id="objectiveMethod">
          <option value="all">All methods</option>
          <option value="analytical">Analytical start available</option>
          <option value="numerical">Numerical start available</option>
          <option value="either">Both options available</option>
        </select></label>
        <div class="filter-summary"><span id="filterCount" role="status"></span>
          <button type="button" class="link" id="clearFilters">Clear filters</button></div>
      </div>
      ${groups.map(group=>`<div class="goal-group" data-group="${group.id}">
        <h2>${group.title}</h2>
        ${group.description?`<p class="goal-intro">${group.description}</p>`:''}
        <div class="goal-grid">${group.tools.map(id=>`
          <button type="button" class="goal-card" data-goal="${id}">
            ${goalGraphic(id)}
            <span class="goal-name">${goals[id].title}<span aria-hidden="true">→</span></span>
            <span class="goal-description"><span>${goals[id].description}</span><strong data-start></strong></span>
          </button>`).join('')}
        </div></div>`).join('')}
    </div>
    <div id="designFlow" hidden>
      <div class="flow-heading"><h1 id="flowTitle" tabindex="-1"></h1>
        <button type="button" id="changeGoal" class="link">All objectives</button>
      </div>
      <p class="hint" id="sourceBanner" hidden></p>
      <p class="hint" id="libraryInfo" hidden></p>
      <p id="startNote"><strong data-start></strong> <span id="startDetail"></span></p>
      <ol id="designProgress" aria-label="Design progress"></ol>
      <button type="button" id="refineResult" hidden>Return to the finite mode for refinement</button>
      <div id="continuePanel" class="chain-panel" hidden>
        <div><h2>Continue with this waveguide</h2><p class="hint" id="continueInfo"></p></div>
        <label id="variantPicker" hidden>Profile to inspect and reuse<select id="variantSelect"></select></label>
        <label>Next tool<select id="nextTool"></select></label>
        <button type="button" id="continueDesign">Continue</button>
      </div>
      <div id="designBody">
        <section id="designInputs">
          <h2 id="stepTitle"></h2>
          <p id="stepHint" class="hint"></p>
          <p id="modeReminder" hidden></p>
          <div hidden><div id="guideFields"></div><div id="designTool"></div></div>
          <label id="predictionChoice" hidden>Reference gap<select id="predictionGap"></select></label>
          ${dispersionControls}
          <div id="stageFields"></div>
          <label id="finiteParity" hidden>Finite mode to retain<select id="pairParity"><option value="even">Symmetric</option><option value="odd">Antisymmetric</option></select></label>
          <div id="edgeFields" hidden>
            <label>Isolated edge mode<select id="edgeOrder"></select></label>
            <label>Finite mode to retain<select id="edgeParity"><option value="even">Symmetric</option><option value="odd">Antisymmetric</option></select></label>
            <p class="hint">The symmetry refers to the plotted field about the centre of the finite waveguide.</p>
          </div>
          <div id="modeFields">
            <p id="modeSummary"></p>
            <label>Mode type<select id="labModeFilter"></select></label>
            <label><span>Guided mode (n<sub>eff</sub>)</span><select id="labMode"></select></label>
            <p id="modeTransfer" class="hint"></p>
            <p id="modeHelp" class="hint"></p>
            <div id="refinementChoice" hidden>
              <label class="design-check"><input id="refineFinite" type="checkbox">Refine the dimer for this finite mode</label>
              <p class="hint">By default we evaluate the original dimensions. Refinement keeps the spacer and cell count fixed and can change the penetration depth.</p>
            </div>
            <details class="mode-criteria">
              <summary>How are modes classified?</summary>
              <p>At the operating wavelength, we compare each effective index with the bands of the infinite periodic crystal.</p>
              <p><strong>Bulk-like</strong> modes lie in a bulk band. For modes in an internal gap, we compare the mean squared field in the two outer quarters of the stack with that in the central half. We exclude the cladding.</p>
              <p>If the outer mean is larger, we label the mode <strong>edge-localized</strong>. Otherwise it appears under <strong>Other gap modes</strong>. Modes outside these bands and gaps remain unclassified.</p>
              <p>Localization alone does not establish a topological origin.</p>
            </details>
          </div>
          <details id="designMethod" class="design-method"><summary>How we calculate this</summary><ol id="methodText"></ol></details>
        </section>
        <section id="structurePreview">
          <h2 id="previewHeading">Waveguide cross-section</h2>
          <div id="intentView" hidden></div>
          <div id="geometryView">
          <div class="design-structure" id="labStructure"></div>
          <p id="labSource" class="hint"></p>
          </div>
        </section>
        <div id="designResults" class="design-results"></div>
      </div>
      <div id="topologyActions" hidden>
        <div class="chain-panel">
          <div><h2>Continue with this design</h2><p id="topologySelection" class="hint" aria-live="polite"></p></div>
          <label>Next calculation<select id="topologyNext"></select></label>
          <button type="button" id="topologyUse"></button>
        </div>
        <button type="button" id="topologySave">Save result in this tab</button>
        <button type="button" id="topologyCSV">Download CSV</button>
      </div>
      <div class="design-actions">
        <button type="button" id="labBack">Back</button>
        <p id="designStatus" role="status"></p>
        <button type="button" id="labNext" class="primary">Next</button>
      </div>
    </div>
  </main>`;
  bindFitControls();
  const query=new URLSearchParams(location.search),category=query.get('group');
  // Links to the former analytical category now select the starting method.
  const method=query.get('method')??(category==='analytical'?'analytical':'all');
  if(groups.some(g=>g.id===category))$('objectiveGroup').value=category;
  if(Object.hasOwn(startLabels,method))$('objectiveMethod').value=method;
  const changeFilters=()=>{filterObjectives();saveFilters();};
  $('objectiveGroup').onchange=$('objectiveMethod').onchange=changeFilters;
  $('clearFilters').onclick=()=>{
    $('objectiveGroup').value=$('objectiveMethod').value='all';
    changeFilters();
    $('objectiveGroup').focus();
  };
  $('designSource').onchange=()=>{state.sourceId=Number($('designSource').value);updatePicker();};
  updatePicker();
  $('goalPicker').querySelectorAll('[data-goal]').forEach(b=>b.onclick=()=>chooseGoal(b.dataset.goal));
  $('designProgress').onclick=e=>{
    const button=e.target.closest('button[data-step]');
    if (button) navigate(Number(button.dataset.step));
  };
  $('changeGoal').onclick=()=>goTo(0);
  $('labBack').onclick=()=>navigate(state.step-1);
  $('edgeOrder').onchange=showEdge;
  $('labNext').onclick=nextStep;
  $('labMode').onchange=selectMode;
  $('labModeFilter').onchange=()=>filterModes(number('labMode'));
  $('designInputs').oninput=e=>{
    if(e.target.id==='specLimit'&&state.staged!==(e.target.value==='localization')){
      switchModel(e.target.value==='localization');
      return;
    }
    if(e.target.closest('#stageFields'))e.target.dataset.edited='true';
    if(state.staged&&stage().kind==='mode'&&e.target.closest('#stageFields')){
      refreshOptions(state.task,designGuide());
      tools[state.task]?.refresh?.(designGuide());
      return;
    }
    if(state.matched){
      if(e.target.closest('#stageFields')){
        status('');
        if(stage().kind==='size')setupFiniteStack();
        else {if(tools[state.task])toolDefaults(tools[state.task]);renderFitInputs();}
      }
      return;
    }
    if (stage()?.kind!=='settings') return;
    e.target.dataset.edited='true';
    if(e.target.id==='labPol')state.reference=null;
    status('');
    previewStructure(e.target.id==='studyMaterial'||!!e.target.closest('[data-part]'));
  };
  if(['dispersion','optimize'].includes(initialTool)&&query.get('model')==='2d')openDispersion2D(null,source,initialTool==='optimize');
  else if(groups.some(g=>g.tools.includes(initialTool)))chooseGoal(initialTool);
}

// Persist numerical worker replies and exact inputs. The wizard rebuilds its
// controls, event handlers and reports from those data when a project opens.
const projectKeys=['source','task','matched','staged','prepared','fit','reference','modeKey',
  'modes','edges','order','stack','options','modelReference','bands','usesReference','variant',
  'evaluatedOnly','canRun','noDesign'];

function projectSource(kind){
  if(!state.step)return designs[state.sourceId-1]||state.original;
  const task=state.task;
  // The study tools compare several profiles or include an extra layer.
  // Their periodic reference alone cannot reproduce the displayed structure.
  if(studies[task]||task==='bic')return null;
  if(kind==='results'){
    if(standalone[task])return state.inspected;
    return state.saved?.[state.variant];
  }
  if(['topoInterface','interface'].includes(task))return null;
  const g=designGuide();
  if(state.matched){
    if(!['localization','size','mode'].includes(kind)||kind==='localization'&&!state.canRun)return null;
    const c=selectedDimer();
    return {p:{...state.fit.o.p,d1:state.fit.d1,d2:c.d2,d3:c.d3},n:g.n,lambda:state.fit.o.lambda};
  }
  if(kind==='preliminary'){
    if(envelopes.includes(task)||['coating','broadCoating'].includes(task))return null;
    const data=state.prepared.result?.data;
    const d1=data?.ideal?.d??data?.p?.d1??state.prepared.choice?.d1??g.p.d1;
    return {...g,stack:null,p:{...g.p,d1}};
  }
  if(kind==='edge')return {...g,stack:null,p:{...g.p,d1:state.edges[number('edgeOrder')]?.d1}};
  if(state.staged&&envelopes.includes(task)&&state.step>state.firstStep)
    return kind==='mode'?{...g,stack:state.options.stack}:null;
  if(g.stack&&task==='minimum')return {...g,stack:null};
  return g;
}

export function currentDesignGuide(){
  if(disposeSweep)return disposeSweep.currentGuide();
  if(!state)return null;
  if(!state.step){
    const source=designs[state.sourceId-1]||state.original;
    return sharedCell(source)||sharedCell({p:source.p,n:source.n,lambda:source.lambda});
  }
  if(stage()?.kind==='spectrum'&&state.fit)return sharedCell(savedDimerGuide(state.fit));
  return sharedCell(projectSource(stage()?.kind))||sharedCell(readGuide(state.base))||sharedCell(state.source);
}

export function applyDesignMaterials(guide){
  if(disposeSweep){
    state.original=guide;
    state.sourceKey=JSON.stringify(guide);
    state.sourceId=0;
    disposeSweep.applyMaterials(guide);
    return;
  }
  const task=state?.step&&state.task,first=state?.matched||state?.staged;
  mountDesign(guide,null);
  if(task)chooseGoal(task,guide,first,false);
}

export function captureDesignProject(){
  if(disposeSweep)return disposeSweep.capture();
  if(worker)throw Error('Wait for the design calculation to finish before saving.');
  const kind=stage()?.kind,source=projectSource(kind),guide=sharedCell(source);
  const csv=[];
  const add=(name,rows)=>{if(rows?.length)csv.push({name:name+'.csv',text:rowsCSV(rows)});};
  let note=state.step?goals[state.task].title+' ('+stage().title+').':'The project keeps the selected starting waveguide, prediction and spectrum.';
  if(!guide)note+=' This step has no single transferable periodic structure. Reopen the project in Design tools to retain its geometry and settings.';
  if(source?.stack)add('Layer sequence',source.stack.map((layer,i)=>({
    layer:i+1,material:layer.kind,index:layer.index,thickness_nm:layer.thickness
  })));
  if(!state.step){
    const picker={source:designs[state.sourceId-1],group:$('objectiveGroup').value,method:$('objectiveMethod').value,
      prediction:savedPredictions[$('predictionList').selectedIndex],spectrum:savedSpectra[$('savedSpectrum').selectedIndex]};
    return {guide,csv,note,settings:{picker}};
  }
  if(['spectrum','localization'].includes(kind)){
    csv.push({name:'Dimer spectrum.csv',text:spectrumCSV(state.fit.o,selectedDimer(),kind==='localization'?state.fit.d1:null)});
  }else if(kind==='preliminary'&&state.prepared.result?.rows.length)add('Prediction',predictionRows());
  else if(kind==='results'&&standalone[state.task])add('Results',state.report.result.rows);
  if(!$('designResults').hidden){
    const visible=[...$('designResults').querySelectorAll('[data-chart]')].map(el=>charts[Number(el.dataset.chart)]).filter(Boolean);
    add('Plot data',plotRows(visible));
  }
  const data=Object.fromEntries(projectKeys.map(k=>[k,state[k]]));
  const inspection=Object.fromEntries([...$('designResults').querySelectorAll('select[id],input[type="range"][id]')].map(el=>[el.id,el.value]));
  const settings={data,step:state.step,kind,inputs:captureInputs($('designInputs'),true),inspection,
    report:kind==='results'?state.report:null,hasFamilyMode:state.steps.includes(state.familyMode)};
  return {guide,settings,csv,note};
}

export function restoreDesignProject(settings){
  const {sweep,picker,data,inputs,step,kind,report,inspection}=settings;
  if(sweep)return openDispersion2D(sweep.transfer,sweep.guide,sweep.design,sweep);
  if(picker){
    if(picker.source){
      const source={...picker.source,id:designs.length+1};
      state.sourceId=designs.push(source);
    }
    if(picker.prediction)savedPredictions.push(picker.prediction);
    if(picker.spectrum)savedSpectra.push(picker.spectrum);
    $('objectiveGroup').value=picker.group;
    $('objectiveMethod').value=picker.method;
    goTo(0);
    if(picker.prediction)$('predictionList').selectedIndex=savedPredictions.length-1;
    return;
  }
  chooseGoal(data.task,data.source,data.matched||data.staged,false);
  for(const k of projectKeys)state[k]=data[k];
  if(state.familyMode&&!settings.hasFamilyMode)state.steps.splice(state.steps.indexOf(state.familyMode),1);
  if(state.steps[step-1]?.kind!==kind)throw Error('This project uses a different design sequence.');
  restoreInputs(inputs);
  // Later steps still read the selected mode or edge when continuing. Rebuild
  // both selectors before restoring the step, including filtered mode lists.
  if(state.edges.length){
    $('edgeOrder').replaceChildren(...state.edges.map((e,i)=>new Option(`Gap ${e.order} (effective index ${fmt(e.neff)})`,i)));
    $('edgeOrder').value=inputs.edgeOrder.value;
  }
  if(state.modes.length&&state.options&&state.steps.slice(0,step).some(s=>s.kind==='mode')){
    if(state.matched)finiteGapChoices(state.options);
    else if(!state.staged||!stagedModes(state.options)){
      const chosen=Number(inputs.labMode.value)||1;
      setupModeFilter(chosen-1,true);
      $('labModeFilter').value=inputs.labModeFilter.value;
      filterModes(chosen);
    }
  }else state.modeKey=null;
  if(report){
    if(standalone[data.task])standaloneResult(report.o,report.result,inspection);
    else draw(report.result,report.o);
  }
  goTo(step,state.options,true);
}
