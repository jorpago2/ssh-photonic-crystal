import {solveDimer} from './dimer-live-model.js?v=52';
import * as plot from './dimer-live-plots.js?v=52';
import {formatResult as fmt,readParameter,setParameter} from '../parameter-input.js?v=2';

import {indicesAt,rangeOf} from '../material-laws.js?v=54';

const reference={d1:100,d2:100,d3:200,nl:1.6,nh:3.5,lambda:1000,pol:'TM'};
const inputs={
  d1:['Spacer d₁ (nm)',30,400,1],
  d2:['Film d₂ (nm)',40,220,1],
  d3:['Dimer gap d₃ (nm)',30,400,1],
  lambda:['Wavelength λ (nm)',700,2500,1],
  nl:['Spacer index',1,4.2,.01],
  nh:['Film index',1,4.2,.01]
};
const keys=Object.keys(inputs);
const stages={structure:'Unit cell',root:'Index',field:'Field',transition:'Transition'};

// Archive all four stages, independently of the scroll position or screen size.
function guideOf(s,n){
  const {d1,d2,d3,nh,nl,pol,materials}=s.p;
  return {p:{d1,d2,d3,nh,nl,pol,nc:nl,linked:true,f:s.f,...(materials?{materials}:{})},n,lambda:s.lambda};
}
function dimerProject(s,n){
  const {d1,d2,d3,nh,nl,pol}=s.p;
  const guide=guideOf(s,n);
  const charts=[['Unit cell',plot.geometry],['Dimer equation',plot.residual],['Bloch bands',plot.bands]];
  const csv=[
    {name:'Dimer solution',text:['wavelength_nm,d1_nm,d2_nm,d3_nm,nh,nl,polarization,root_neff,signed_zeta,winding,decay_periods,gap_neff',
      [s.lambda,d1,d2,d3,nh,nl,pol,s.root?.neff,s.root?-s.ratio:null,s.winding,s.depth,s.gap].join(',')].join('\n')},
    {name:'Dimer equation',text:['trial_neff,F',...s.residual].join('\n')},
    {name:'Bloch bands',text:['band,K_period_over_pi,neff',...s.bands.flatMap((b,i)=>b.map(row=>[i+1,...row]))].join('\n')}
  ];
  if(s.root){
    charts.push(['Normalized field',plot.field],['Winding',plot.circle]);
    csv.push({name:'Field profile',text:['z_over_period,normalized_'+(pol==='TM'?'Ex':'Hx'),...s.field].join('\n')});
    const circle=Array.from({length:361},(_,i)=>{
      const t=2*Math.PI*i/360;
      return [t,s.ratio+Math.cos(t),Math.sin(t)];
    });
    csv.push({name:'Winding circle',text:['K_period_rad,Re_q,Im_q',...circle].join('\n')});
  }
  const note=!s.root?'No guided first-gap root.':
    'Dimer root '+fmt(s.root.neff)+', |ζ| = '+fmt(s.ratio)+'. '+
    (s.winding===1?'Localized edge mode.':s.winding===0?'The plotted field grows into the crystal and is not an edge mode.':'The gap closes and the field is extended.');
  return {guide,csv,note,figures:charts.map(([name,draw])=>({name,svg:draw(s)})),tables:[]};
}
function valid(v){
  return ['TE','TM'].includes(v.pol)&&v.nh>v.nl&&keys.every(k=>v[k]>=inputs[k][1]&&v[k]<=inputs[k][2]);
}
function startingValues({p,lambda,experiment}){
  if(experiment){
    const [pol,...values]=experiment.split(',');
    const saved={pol,...Object.fromEntries(keys.map((k,i)=>[k,Number(values[i])]))};
    if(valid(saved))return indicesAt({...saved,materials:p.materials,linked:true},saved.lambda);
  }
  const supplied={...p,lambda};
  return valid(supplied)?supplied:null;
}

function control(key){
  const [name,min,max,step]=inputs[key];
  return `<div class="dl-input"><label>${name}
    <input type="number" min="${min}" max="${max}" step="any" data-param="${key}" inputmode="decimal"></label>
    <input type="range" min="${min}" max="${max}" step="${step}" data-param="${key}" aria-label="Adjust ${name}"></div>`;
}
function controls(){
  return `<div class="dl-controls">
    ${control('d1')}
    <div class="dl-actions"><button type="button" data-action="equal">Set d₁ = d₃</button>
    <button type="button" data-action="reset">Reset example</button></div>
    <details><summary>Wavelength, films and materials</summary>
      <div class="dl-extra"><label class="dl-pol">Polarization <select data-param="pol"><option>TM</option><option>TE</option></select></label>
      ${keys.slice(1).map(control).join('')}</div>
      <small>The cladding shares the spacer index. Changing a thickness keeps λ fixed.</small>
    </details>
    <div role="alert" class="dl-error" hidden></div>
  </div><div class="dl-values" role="status"></div><div class="dl-plot"></div>`;
}

function status(s){
  const state=s.winding===1?'Localized edge mode':s.winding===0?'Growing solution':'Extended field';
  if(!s.root)return '<strong>No guided first-gap root</strong>';
  return `<strong>${state}</strong><span>Root <i>n</i><sub>eff</sub> = ${fmt(s.root?.neff)}</span><span>|ζ| = ${fmt(s.ratio)}</span>`;
}
function fieldView(s,transition=false){
  if(!s.root)return '';
  const decay=s.winding===1
    ?`The amplitude falls to 1/e over ${fmt(s.depth)} periods (${fmt(s.depth*s.L/1000)} µm).`
    :s.winding===0?'This continuation grows to the right. It cannot describe a guided mode at the left edge.'
    :'The field changes sign each period and its magnitude repeats. It is no longer confined to the edge.';
  const field=plot.field(s);
  return transition?field:`${field}<p>Blue strips mark the films. ${s.p.pol==='TM'?'E<sub>x</sub>':'H<sub>x</sub>'} is normalized to its peak magnitude over the displayed region. ${decay}</p>`;
}
function illustration(stage,s){
  const noRoot='<p>There is no first-gap dimer root above the cladding light line at this wavelength. Try a shorter wavelength or a thicker film.</p>';
  switch(stage){
    case 'structure':
      return `${plot.geometry(s)}<p>The cell starts halfway through a spacer. The two films and the gap between them form the dimer. Changing d₁ moves the next dimer. Here Λ = ${fmt(s.L)} nm and Λ/λ = ${fmt(s.f)}.</p>`+(s.root?'':noRoot);
    case 'root':
      return plot.residual(s)+(s.root?'<p>The zero of <i>F</i> gives the candidate effective index. Changing d₁ alone leaves the entire curve unchanged. Whether this root gives an edge mode depends on |ζ|.</p>':noRoot);
    case 'field':
      return fieldView(s)||noRoot;
    case 'transition': {
      const note=s.winding===null?'The bands meet at the zone boundary. The circle passes through the origin, where its phase is undefined.':s.winding===1?'The circle encloses the origin. The dimer root lies in the first gap and gives a localized mode.':'The gap is open, but the circle misses the origin. The dimer root no longer gives a mode at this edge.';
      return `<div class="dl-pair"><div><b>Bloch bands</b>${plot.bands(s)}</div>
        ${s.root?`<div><b>${s.winding===null?'Winding undefined':'Winding W = '+s.winding}</b>${plot.circle(s)}</div>`:''}</div>
         ${s.root?fieldView(s,true):''}<p>${s.gap==null?'':`First gap in <i>n</i><sub>eff</sub> = ${fmt(s.gap)}. `}${s.root?note:''}</p>${s.root?'<p>The dashed line marks the dimer root. The cross marks the circle centre and the dot or arrow locates the origin. Each field is normalized to its largest magnitude in the six cells shown.</p>':noRoot}`;
    }
  }
}

export function mountDimer(host,source,viewHash){
  const supplied=startingValues(source);
  let v=supplied||{...reference},s=solveDimer(v,v.lambda),stage='structure';
  const narrow=matchMedia('(max-width: 930px)');
  const abort=new AbortController(),events={signal:abort.signal};
  const slots=[...host.querySelectorAll('[data-live]')];
  const anchors=[...host.querySelectorAll('h2[data-stage]')];
  const dock=document.createElement('div');
  dock.className='dl-dock';
  host.append(dock);
  const transfers=[...host.querySelectorAll('a[data-model="edge"]')];
  for(const a of transfers)delete a.dataset.model;
  const tool=host.querySelector('.doc-tool');
  const message=document.createElement('p');
  message.className='dl-source';
  if(!supplied)message.textContent='The current waveguide is outside the interactive ranges. We start with the 1000 nm example.';
  else if(source.p.nc!==source.p.nl&&!source.experiment)message.textContent='For this derivation we match the cladding to the spacer. Your waveguide retains its original cladding until you open the example in the solver.';
  if(message.textContent)slots[0].before(message);

  // The example has its own shareable state. Only the explicit waveguide link
  // transfers it to the solver, where wavelength must remain fixed.
  function links(){
    const hash=new URLSearchParams(viewHash('docs','dimer').slice(1));
    hash.set('experiment',[v.pol,...keys.map(k=>v[k])].join(','));
    history.replaceState(null,'','#'+hash);
    const model=new URLSearchParams(viewHash('edge').slice(1));
    if(!v.materials)model.delete('materials');
    for(const k of ['d1','d2','d3','nl','nh','pol'])model.set(k,v[k]);
    Object.entries({nc:v.nl,linked:true,f:s.f,hold:'lambda',mode:0}).forEach(([k,x])=>model.set(k,x));
    const supported=s.f>=.08&&s.f<=.85;
    for(const a of transfers){
      if(supported)a.href='#'+model;
      else a.removeAttribute('href');
      a.textContent=supported?'Open this structure in the semi-infinite waveguide':'Waveguide transfer requires 0.08 ≤ Λ/λ ≤ 0.85.';
    }
    if(tool){
      tool.hidden=!supported;
      model.set('view','design');
      tool.hash=model.toString();
    }
  }
  function draw(){
    for(const panel of host.querySelectorAll('.dl-panel')){
      const current=panel.dataset.figure||stage;
      panel.querySelector('.dl-values').innerHTML=status(s);
      panel.querySelector('.dl-plot').innerHTML=illustration(current,s);
      panel.querySelector('.dl-settings').textContent=`${v.pol} at ${fmt(v.lambda)} nm, d₃ = ${fmt(v.d3)} nm`;
    }
    for(const b of dock.querySelectorAll('[data-jump]'))b.setAttribute('aria-pressed',String(b.dataset.jump===stage));
  }
  function sync(skip){
    const [min,max]=rangeOf(v.materials,true);
    for(const el of host.querySelectorAll('[data-param]')){
      el.disabled=!!v.materials?.[el.dataset.param];
      if(el.dataset.param==='lambda'){
        el.min=Math.max(700,min);
        el.max=Math.min(2500,max);
      }
      if(el===skip)continue;
      const x=v[el.dataset.param];
      if(el.type==='number')setParameter(el,x);
      else el.value=x;
      el.removeAttribute('aria-invalid');
    }
  }
  function update(next,skip){
    v=next;
    s=solveDimer(v,v.lambda);
    host.querySelectorAll('.dl-error').forEach(e=>{e.hidden=true;});
    skip?.removeAttribute('aria-invalid');
    sync(skip);
    draw();
    links();
  }
  function edit(e){
    const el=e.target,k=el.dataset.param;
    if(!k)return;
    const value=k==='pol'?el.value:el.type==='number'?readParameter(el):el.valueAsNumber;
    let next={...v,[k]:value},problem;
    try{next=indicesAt({...next,linked:true},next.lambda);}
    catch(error){problem=error.message;}
    if(!problem&&valid(next)){
      update(next,el);
      return;
    }
    const error=el.closest('.dl-controls').querySelector('.dl-error');
    error.textContent=problem||(value>=inputs[k][1]&&value<=inputs[k][2]?'The film index must exceed the spacer index.':`Enter a value between ${inputs[k][1]} and ${inputs[k][2]}.`)+' The plots retain the last valid settings.';
    error.hidden=false;
    el.setAttribute('aria-invalid','true');
  }
  function follow(){
    if(host.hidden||narrow.matches)return;
    const focus=Math.min(300,innerHeight*.35);
    const current=anchors.filter(a=>a.getBoundingClientRect().top<=focus).at(-1)?.dataset.stage||'structure';
    if(current!==stage){stage=current;draw();}
  }
  const jumps=Object.entries(stages).map(([k,label])=>`<button data-jump="${k}">${label}</button>`).join('');
  const shortcuts=document.createElement('div');
  shortcuts.className='dl-tabs dl-mobile';
  shortcuts.setAttribute('role','group');
  shortcuts.setAttribute('aria-label','Jump to an interactive figure');
  shortcuts.innerHTML=jumps;
  slots[0].before(shortcuts);
  function layout(){
    const content='<div class="dl-settings"></div>'+controls();
    dock.innerHTML=narrow.matches?'':`<div class="dl-tabs" role="group" aria-label="Jump to derivation">${jumps}</div><div class="dl-panel">${content}</div>`;
    for(const slot of slots)slot.innerHTML=narrow.matches?`<div class="dl-panel" data-figure="${slot.dataset.live}"><strong>${stages[slot.dataset.live]}</strong>${content}</div>`:'';
    sync();
    draw();
    requestAnimationFrame(follow);
  }
  host.addEventListener('input',edit,events);
  host.addEventListener('click',e=>{
    const button=e.target.closest('button');
    if(!button)return;
    if(button.dataset.action==='equal')update({...v,d1:v.d3});
    if(button.dataset.action==='reset')update(supplied?.materials?{...supplied}:{...reference});
    if(button.dataset.jump){
      const target=narrow.matches?slots.find(a=>a.dataset.live===button.dataset.jump):
        anchors.find(a=>a.dataset.stage===button.dataset.jump)||host.querySelector('h1');
      target.tabIndex=-1;
      target.focus({preventScroll:true});
      target.scrollIntoView({block:'start'});
      dock.scrollTop=0;
      follow();
    }
  },events);
  narrow.addEventListener('change',layout,events);
  window.addEventListener('scroll',follow,{passive:true,...events});
  window.addEventListener('resize',follow,events);
  layout();
  links();
  return {dispose:()=>abort.abort(),guide:n=>guideOf(s,n),capture:n=>dimerProject(s,n)};
}
