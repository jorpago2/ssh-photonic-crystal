import {period} from './physics.js?v=9';
import {formatResult as fmt} from './parameter-input.js?v=2';
import {enlargePlot} from './plot-viewer.js?v=64';
import {deltaOf, phaseGrid, phasePoint} from './phase-model.js?v=67';
import {phaseMap, mapIndex, mapSelection, transverseBands, fieldPlot} from './phase-plots.js?v=67';

const key=(style,label)=>`<span><i class="ph-${style}"></i>${label}</span>`;
const figure=(id,title,legend='')=>`<div class="ph-figure">
  <div class="ph-heading"><h2>${title}</h2></div>
  <div data-ph="${id}" class="ph-plot"></div>
  <div class="ph-legend">${legend}</div>
  <p data-ph="${id}Note"></p></div>`;
const markup=`<summary>Topology and phase transitions</summary>
  <div class="ph-body">
    <p>We vary the two spacers in opposite directions, keeping the period and film thickness fixed.
    The colours show the Zak phase of the first band. Dots mark designs with a bound edge mode in the first gap.</p>
    <p>Select a point or play the transition at a fixed wavelength. This preview leaves the waveguide settings unchanged.</p>
    <div class="ph-cladding">
      <label>Exterior medium <select data-ph="cladding">
        <option value="current">Current cladding</option><option value="matched">Match the spacer</option>
        <option value="constant">Set a constant index</option>
      </select></label>
      <label hidden>Cladding index <input data-ph="nc" type="number" step="any" min="0.01" max="10"></label>
      <button type="button" data-ph="reset">Reset preview</button>
    </div>
    <p data-ph="status" role="status"></p>
    <div data-ph="results" hidden>
      <div class="ph-controls">
        <label>Dimerization Δ/Λ <strong data-ph="dValue"></strong>
          <input type="range" min="0" step="1" data-ph="delta"></label>
        <label>Wavelength λ <strong data-ph="wValue"></strong>
          <input type="range" min="0" step="1" data-ph="lambda"></label>
        <div class="ph-buttons"><button type="button" data-ph="play">Play transition</button>
          <button type="button" data-ph="zero">Equal spacers</button></div>
      </div>
      <p class="ph-settings" data-ph="settings"></p>
      <div class="ph-grid">
        ${figure('map','Phase diagram',key('zero','Zak 0')+key('pi','Zak π')+key('closed','Closed gap')+key('partial','Unresolved')+key('dots','Bound edge mode'))}
        ${figure('bands','Transverse Bloch bands',key('line0','Band 1')+key('line1','Band 2')+key('edge','Edge index'))}
        ${figure('parity','Bloch field symmetry')}
        ${figure('edge','Semi-infinite waveguide')}
      </div>
      <details class="ph-help"><summary>How to read the transition</summary>
        <p>We define Δ/Λ = (d₃ − d₁)/(4Λ). The cell starts halfway through d₁, so its inversion centre lies halfway through d₃.
        With this origin, equal field parities at the zone centre and edge give a Zak phase of 0 for an isolated band. Opposite parities give π.</p>
        <p>When d₁ = d₃, the primitive period halves. In the original Brillouin zone the two branches meet wherever the crossing has a real effective index.
        At the crossing either parity is possible, so an individual band has no unique Zak phase. Interchanging the spacers leaves the bulk spectrum unchanged but shifts the cell origin relative to the layers.</p>
        <p>The dots come from a separate transfer-matrix calculation. At the midpoint of d₁ we match the field to a solution that decays into the exterior and into the crystal.
        Changing the cladding can remove the bound mode without changing the bulk bands or their Zak phase. The edge index is a reference level, since an edge mode has no real transverse Bloch wave number in the gap.</p>
        <p>We show positive real effective indices. Grey marks an incomplete or unresolved first band. White indicates unavailable material parameters or a lost index contrast.
        Each dot represents one sampled design. A narrow feature between samples may be missed.</p>
      </details>
    </div>
  </div>`;

function explain(point){
  const {q,phase,bands,gap,width,mode}=point;
  if(!q)return ['The material indices are outside the model range at this wavelength.','','',''];
  const map=phase==='0'||phase==='π'?`Band 1 has Zak phase <b>${phase}</b> about the centre of d₃.`
    :phase==='closed'?'The first gap closes here. A single-band Zak phase is undefined.'
    :'The first band is incomplete or degenerate. We cannot assign its Zak phase.';
  const partial=bands.some(b=>b.zak==='partial')?' Only the part with real effective index is shown.':'';
  const band=width===0?'The bands meet at the zone edge.':width!=null?`First gap width in effective index <b>${fmt(width)}</b>.`
    :gap?'The lower gap edge lies outside the plotted range.':'The first gap is outside the resolved spectrum.';
  const parity=phase==='closed'?'At the crossing, even and odd zone-edge fields share the same index.'
    :bands[0]?.l.parity?'Compare the field on either side of z = 0, the centre of d₃.':'Only resolved symmetry points are shown.';
  const edge=mode?`<b>Bound edge mode</b> with <i>n</i><sub>eff</sub> = ${fmt(mode.x/q.f)}. Its amplitude falls by a factor of e over ${fmt(mode.depth)} periods. The boundary is at z = 0.`
    :phase==='closed'?'At the crossing the field extends into the crystal, so the first gap cannot confine an edge mode.'
    :!gap?'There is no resolved first gap in which to look for an edge mode.'
    :gap.h.x<=q.nc*q.f?'The entire gap lies below the cladding index. The exterior field cannot decay.'
    :'No bound edge mode was found for this termination and cladding in the first gap.';
  return [map,band+partial,parity+' Shading marks the high-index films. Each field is normalized to its own peak.',edge];
}

export function mountPhase(host){
  host.classList.add('phase-view');
  host.innerHTML=markup;
  const ui=Object.fromEntries([...host.querySelectorAll('[data-ph]')].map(e=>[e.dataset.ph,e]));
  for(const id of ['map','bands','parity','edge']){
    const heading=ui[id].previousElementSibling;
    enlargePlot(ui[id],heading,heading.textContent);
  }
  let base=null,signature='',grid,rows=[],i=0,j=0,job=0,timer=null,paused=false;
  const stop=()=>{
    clearTimeout(timer);
    timer=null;
    ui.play.textContent='Play transition';
  };
  function render(){
    const point=rows[j][i],q=point.q,d=grid.delta[i],w=grid.lambda[j];
    ui.delta.value=i;
    ui.lambda.value=j;
    ui.dValue.textContent=fmt(d);
    ui.wValue.textContent=fmt(w)+' nm';
    ui.delta.setAttribute('aria-valuetext',fmt(d));
    ui.lambda.setAttribute('aria-valuetext',fmt(w)+' nm');
    ui.settings.textContent=q?`${q.pol} polarization, Λ = ${fmt(period(q))} nm, d₁ = ${fmt(q.d1)} nm, d₂ = ${fmt(q.d2)} nm, d₃ = ${fmt(q.d3)} nm, cladding index ${fmt(q.nc)}.`:'';
    mapSelection(ui.map.firstElementChild,grid,i,j);
    ui.bands.innerHTML=transverseBands(point,rows[j]);
    const parity=fieldPlot(point,false);
    ui.parity.innerHTML=parity.svg;
    ui.parity.nextElementSibling.innerHTML=parity.labels.map((label,k)=>key('line'+k,label)).join('');
    ui.edge.innerHTML=fieldPlot(point,true).svg;
    const notes=explain(point);
    ['map','bands','parity','edge'].forEach((id,k)=>{ui[id+'Note'].innerHTML=notes[k];});
    ui.bands.nextElementSibling.lastElementChild.hidden=!point.mode;
    ui.bands.nextElementSibling.children[1].hidden=!(point.bands?.length>1);
    ui.bands.nextElementSibling.firstElementChild.hidden=!point.bands?.length;
  }
  function select(x,y){
    stop();
    paused=false;
    i=x;j=y;
    render();
  }
  ui.map.onclick=e=>{
    const point=mapIndex(ui.map.firstElementChild,grid,e);
    if(point)select(...point);
  };
  ui.delta.oninput=()=>select(+ui.delta.value,j);
  ui.lambda.oninput=()=>select(i,+ui.lambda.value);
  ui.zero.onclick=()=>select(grid.delta.indexOf(0),j);
  ui.play.onclick=()=>{
    if(timer!==null){stop();paused=true;ui.play.textContent='Resume transition';return;}
    if(!paused)i=0;
    paused=false;
    ui.play.textContent='Pause transition';
    const advance=()=>{
      if(!host.open || host.hidden || document.hidden || !host.getClientRects().length){stop();return;}
      render();
      if(i===grid.delta.length-1){stop();return;}
      timer=setTimeout(()=>{i++;advance();},grid.delta[i]===0?1800:190);
    };
    advance();
  };

  function calculate(reset=false){
    stop();
    paused=false;
    const ticket=++job;
    if(!host.open || host.hidden || !base)return;
    const prevDelta=reset?undefined:grid?.delta[i],prevLambda=reset?undefined:grid?.lambda[j];
    ui.results.hidden=true;
    const p={...base};
    if(ui.cladding.value==='matched')p.linked=true;
    if(ui.cladding.value==='constant'){
      p.linked=false;
      p.nc=ui.nc.valueAsNumber;
      if(!ui.nc.value || !ui.nc.validity.valid){
        ui.status.textContent='Enter a cladding index between 0.01 and 10.';
        return;
      }
      p.materials={...p.materials,nc:null};
    }
    try{grid=phaseGrid(p);}
    catch(error){ui.status.textContent=error.message;return;}
    const nearest=(values,v)=>values.reduce((best,n,k)=>Math.abs(n-v)<Math.abs(values[best]-v)?k:best,0);
    i=nearest(grid.delta,prevDelta??deltaOf(p));
    j=nearest(grid.lambda,prevLambda??period(p)/p.f);
    ui.delta.max=grid.delta.length-1;
    ui.lambda.max=grid.lambda.length-1;
    rows=[];
    ui.status.textContent='Calculating the phase diagram…';
    function batch(){
      if(ticket!==job || !host.open || host.hidden)return;
      const start=performance.now();
      do{
        const lambda=grid.lambda[rows.length];
        rows.push(grid.delta.map(d=>phasePoint(p,d,lambda)));
      }while(rows.length<grid.lambda.length && performance.now()-start<13);
      if(rows.length<grid.lambda.length){requestAnimationFrame(batch);return;}
      ui.map.innerHTML=phaseMap(grid,rows);
      ui.status.textContent='';
      render();
      ui.results.hidden=false;
    }
    requestAnimationFrame(batch);
  }
  function reset(){
    ui.cladding.value='current';
    ui.nc.value=base?.nc??1;
    ui.nc.parentElement.hidden=true;
    grid=undefined;
    calculate(true);
  }
  ui.cladding.onchange=()=>{
    ui.nc.parentElement.hidden=ui.cladding.value!=='constant';
    calculate();
  };
  ui.nc.oninput=()=>calculate();
  ui.reset.onclick=reset;
  host.addEventListener('toggle',()=>calculate());
  return (p,view)=>{
    host.hidden=!p || !['bulk','edge'].includes(view);
    if(host.hidden){stop();job++;signature='';return;}
    const next=JSON.stringify([p.d1,p.d2,p.d3,p.nl,p.nh,p.nc,p.linked,p.pol,p.f,p.materials]);
    if(next===signature)return;
    signature=next;
    base={...p};
    reset();
  };
}
