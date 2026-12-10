import {windingPanel,bindWinding} from './design-topology-winding.js?v=43';
import {layers,profile} from './physics.js?v=9';
import {axes} from './diagram.js?v=1';
import {fmt,input,table,value} from './design-toolkit.js?v=34';
import {runOrigin} from './design-topology-origin-core.js?v=40';

const blue='#0072b2',orange='#ad4900',ink='#273745',grey='#637487';
const phase=row=>row.zak??(row.gap_width_neff===0?'Undefined':'Unresolved');
const index=n=>'n<sub>eff</sub> = '+fmt(n);
const spacings=r=>`d₁ = ${fmt(r.d1_nm)} nm, d₃ = ${fmt(r.d3_nm)} nm`;
const titles={
  ssh:'Topological SSH edge mode',
  connected:'The mode connects to the topological SSH edge mode',
  closed:'The first gap is closed',
  none:'No guided edge mode was resolved in the first gap',
  inconclusive:'The origin of the mode is undetermined'
};

function conclusion(r){
  const d=r.rows[r.selected],mid=r.rows[(r.rows.length-1)/2];
  const why={
    ssh:`As the spacings become equal, this mode spreads into the crystal and meets the two bands at ${index(mid.gap_high_neff)}. The bands exchange parity when the gap reopens. The reversed termination has no guided mode in this gap.`,
    connected:`With the crystal fixed, we can follow the guided mode at every sampled cladding index back to the matched reference. In that reference the branch ends at the band crossing and disappears when we reverse the dimerization.`,
    closed:'Equal spacings halve the primitive period. The two folded bands touch, so there is no isolated first-gap mode to classify. Choose different spacings to follow the transition.',
    none:d.gap_high_neff<=r.p.nc?'The entire gap lies at or below the cladding index. The field cannot decay into the cladding there.':
      'For this termination we found no field that matches across the boundary and decays on both sides. There is no guided mode to classify at this operating point.',
    inconclusive:d.gap_width_neff==null?'The solver could not resolve the first gap. We cannot assign a topological origin.':
      !r.closure||!r.inversion?'We could not verify both the gap closure and the exchange of band parities.':
      !r.reference?'We could not follow the matched edge branch all the way to the band crossing. A mode can reach the cladding light line first. Its origin remains open.':
      'We could not connect this mode to the matched SSH branch throughout the cladding sweep.'
  };
  return `<section class="target-result"><h2>${titles[r.verdict]}</h2>
    <p class="result-line"><strong>${d.neff==null?d.edge_status:index(d.neff)}</strong> for your ${r.p.pol} design at ${fmt(r.lambda)} nm (${spacings(d)}).</p>
    <p>${why[r.verdict]}</p></section>`;
}

function gapPlot(r,row){
  const line=(key,color,dash=false)=>({data:r.rows.map(s=>[s.delta_over_period,s[key]]),color,dash});
  const marks=[row.gap_low_neff,row.gap_high_neff,row.neff].filter(Number.isFinite);
  return ['First gap and guided mode as the spacings are exchanged','Dimerization Δ/Λ','Effective index n_eff',[
    line('even_gap_edge_neff',grey,true),line('odd_gap_edge_neff',orange),
    line('neff',blue),{data:marks.map(y=>[row.delta_over_period,y]),color:ink,pointsOnly:true,continuous:true}
  ]];
}

function fieldPlot(r,row){
  const component=r.p.pol==='TM'?'E_x':'H_x',count=5;
  const labels=['Normalized mode field across the first five cells','Position z (µm)','Normalized '+component];
  if(row.neff==null)return [...labels,[]];
  const p={...r.p,d1:row.d1_nm,d3:row.d3_nm},f=row.normalized_frequency,L=row.period_nm/1000;
  const field=profile(p,f,{x:row.neff*f,left:row.left,factor:row.factor},count);
  const cell=layers(p).map(([n,t])=>({kind:n===p.nh?'film':'spacer',thickness:t*L}));
  return [...labels,[{data:field.map(([z,v])=>[z*L,v]),color:blue}],Array(count).fill(cell).flat()];
}

function sampleText(s){
  const gap=s.gap_width_neff>0?`Gap from ${fmt(s.gap_low_neff)} to ${fmt(s.gap_high_neff)}.`:
    s.gap_width_neff===0?`The bands meet at ${index(s.gap_high_neff)}.`:'Gap unresolved.';
  return `<strong>${spacings(s)}</strong>. ${gap} The Zak phase of band 1 is ${phase(s).toLowerCase()}.
    ${s.neff==null?s.edge_status+'.':`The mode has ${index(s.neff)} and retains ${fmt(100*s.ratio)}% of its field amplitude per cell in magnitude.`}`;
}

function comparison(r){
  const mid=(r.rows.length-1)/2;
  const entries=[0,mid,2*mid].map(i=>{
    const s=r.rows[i];
    return [i===mid?'Equal spacings':i===r.selected?'Your design':'Reversed',
      fmt(s.d1_nm)+' / '+fmt(s.d3_nm),s.boundary_parity??(s.gap_width_neff===0?'Both':'—'),phase(s),s.winding??(s.dimer_ratio===1?'Undefined':'—'),fmt(s.neff)];
  });
  return `<section><h2>Why the band order matters</h2>
    <p>We compare the same crystal cut at two different spacers. The two end designs have the same bulk bands, but a different layer spacing at the boundary.</p>
    ${table(['Geometry','d₁ / d₃ (nm)','Band 1 parity at π/Λ','Zak phase','Winding W','Mode index'],entries)}
    <p>Band 1 has the highest effective index. We measure field parity about the centre of d₃ and cut the crystal halfway through d₁. For an isolated band, opposite parities at the zone centre and boundary give a Zak phase of π. Equal parities give zero.</p>
    <p class="hint">A dash means no value was resolved. The Zak phase depends on the cell origin. To classify a mode we also check the actual termination and follow the guided solution.</p></section>`;
}

function cladding(r,plot){
  if(r.p.nc===r.p.nl)return '';
  const count=r.continuation.filter(s=>s.neff!=null).length;
  return `<section><h2>Does the mode connect to the matched reference?</h2>
    <p>With the layer dimensions fixed at your design, we vary the cladding index from the spacer index (${fmt(r.p.nl)}) to ${fmt(r.p.nc)}. We find a guided root at ${count} of ${r.continuation.length} samples.</p>
    ${count?plot('Guided branch as the cladding changes','Cladding index','Effective index n_eff',
      [{data:r.continuation.map(s=>[s.nc,s.neff]),color:blue}]):''}
    <p class="hint">We only identify a connection if the matched reference passes the band inversion test and the guided branch is present at every sampled cladding index. A gap in the sampled branch leaves the classification open.</p></section>`;
}

function report(r,o,plot){
  if(r.rows.length===1)return conclusion(r)+windingPanel(r);
  const d=r.rows[r.selected];
  return conclusion(r)+`<section class="origin-sweep"><h2>Follow the mode as the gap closes</h2>
    <p>We exchange d₁ and d₃ at fixed period and wavelength. At Δ/Λ = (d₃ − d₁)/(4Λ) = 0 the spacings are equal. Move the slider to inspect the fields on either side.</p>
    <label for="originPoint">Dimerization Δ/Λ</label>
    <div class="origin-controls"><input type="range" min="0" max="${r.rows.length-1}" step="1" value="${r.selected}" id="originPoint">
      <output for="originPoint" id="originDelta">${fmt(d.delta_over_period)}</output>
      <button id="originReset" type="button">Return to my design</button></div>
    <p id="originSample" aria-live="polite">${sampleText(d)}</p>
    <div class="plot-grid">
      <div><h3>Band edges and guided mode</h3><div id="originGap">${plot(...gapPlot(r,d))}</div>
        <div class="origin-key"><span>Even band edge</span><span>Odd band edge</span><span>Guided mode</span></div>
        <p class="hint">Black dots mark the selected spacings. The interval between the two band edges is the first gap.</p></div>
      <div><h3>Field at the selected spacing</h3>
        <div id="originField" ${d.neff==null?'hidden':''}>${plot(...fieldPlot(r,d))}
          <div class="field-key"><svg viewBox="-20 -32 60 50" role="img" aria-label="Propagation along y, layers along z, uniform along x">${axes(0,0)}</svg>
          <p class="hint">The cladding ends at z = 0. Shading marks the films. We show the first five cells of the semi-infinite crystal.</p></div></div>
        <p id="originEmpty" ${d.neff!=null?'hidden':''}>${d.edge_status}. There is no guided profile to display at this sample.</p></div>
    </div></section>`+windingPanel(r)+cladding(r,plot)+comparison(r)+
    `<details class="mode-criteria"><summary>Scope of the classification</summary>
      <p>We test the first gap of a bare, semi-infinite SSH waveguide. In the matched reference we check the edge index and decay against the dimer solution, the closing of the gap and the exchange of parity. We require the localized branch on the π side to reach the crossing and find no matched counterpart on the other side.</p>
      <p>A missing or unresolved branch does not establish a trivial origin. Other gaps, added defects, finite waveguides and interfaces between two crystals require separate tests. See <a href="https://doi.org/10.1002/nap2.70168">da Silva et al.</a> for the role of the cladding.</p></details>`;
}

function bind(host,r,o,choose,updatePlot){
  const get=id=>host.querySelector('#'+id),slider=get('originPoint');
  const sync=bindWinding(host,r,i=>{slider.value=i;inspect(true);});
  if(!slider){sync(0);return;}
  function inspect(redraw){
    const s=r.rows[Number(slider.value)];
    sync(Number(slider.value));
    slider.setAttribute('aria-valuetext',fmt(s.delta_over_period)+', '+spacings(s));
    get('originDelta').textContent=fmt(s.delta_over_period);
    get('originSample').innerHTML=sampleText(s);
    get('originField').hidden=s.neff==null;
    get('originEmpty').hidden=s.neff!=null;
    if(s.neff==null)get('originEmpty').textContent=s.edge_status+'. There is no guided profile to display at this sample.';
    if(redraw){
      updatePlot(get('originGap').firstElementChild,...gapPlot(r,s));
      if(s.neff!=null)updatePlot(get('originField').firstElementChild,...fieldPlot(r,s));
    }
    choose({...r.p,d1:s.d1_nm,d3:s.d3_nm,f:s.normalized_frequency},r.lambda);
  }
  slider.oninput=()=>inspect(true);
  get('originReset').onclick=()=>{slider.value=r.selected;inspect(true);};
  inspect(false);
}

export const originTool={
  title:'Topological mode classification',step:'Band inversion',scope:'uniform',skipMode:true,
  description:'Is the guided mode in the first gap a topological SSH edge mode? Compare the winding number, Zak phase and field as the gap closes.',
  hint:'We classify the first gap of a semi-infinite waveguide with a single cladding boundary.',
  method:[
    'We use the parity of the Bloch fields to calculate the Zak phase of the first band.',
    'We match the fields at the cladding and look for a mode that decays on both sides.',
    'We reverse the dimerization at fixed period and follow the branch to the band crossing. If the cladding differs from the spacer, we also trace the mode back to matched cladding.'
  ],
  route:[
    {title:'Your waveguide',hint:'The cladding touches the first half-spacer. We look for a guided mode between the two bands with the highest effective indices.',parts:['operating','materials','layers']},
    {title:'Reverse the dimerization',hint:'We exchange d₁ and d₃ gradually, keeping the period and wavelength fixed. This lets us see whether the mode meets the bands when the gap closes.',parts:['all']}
  ],
  fields:input('originSteps','Samples including equal spacing (odd)',5,201,61,2),
  read:()=>({steps:value('originSteps')}),run:runOrigin,report,bind
};
