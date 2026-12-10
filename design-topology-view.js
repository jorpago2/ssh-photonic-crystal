import {asymmetryPreview} from './design-asymmetry.js?v=43';
import {period} from './physics.js?v=9';
import {axes} from './diagram.js?v=1';
import {$,value,fmt} from './design-toolkit.js?v=34';
import {topology,bulkOnly} from './design-topology.js?v=43';

export function configureTopology(task){
  const tool=topology[task];
  if(!tool)return;
  if(bulkOnly(task)||task==='bic'){
    $('labLinked').checked=true;
    $('labLinked').disabled=true;
    if(bulkOnly(task)){
      $('labLinked').closest('label').hidden=true;
      $('labNc').closest('label').hidden=true;
      $('labNh').closest('.design-controls').classList.add('matched-media');
    }
  }
  for(const key of tool.hideLayers||[]){
    $('labD'+key.slice(1)).closest('label').hidden=true;
  }
  if(task==='bic'){
    $('labN').closest('label').querySelector('span').textContent='Number of dimers in the profile';
    $('labD1').closest('label').querySelector('span').textContent='End spacer d₁ (halved at each end)';
  }
}

function gapTarget(){
  const c=value('bgCentre'),w=value('bgWidth');
  if(!(w>0&&c>w/2))return '<p>Choose a positive lower edge and a positive width.</p>';
  return `<svg class="topology-cell" viewBox="0 0 390 176" role="img" aria-label="Target interval of effective index between two bulk bands">
    <g fill="#e0edf7"><rect x="98" y="12" width="270" height="35"/><rect x="98" y="125" width="270" height="35"/></g>
    <path d="M92 47H368M92 125H368" stroke="#14628d" stroke-width="2"/>
    <path d="M92 86H368" stroke="#af5100" stroke-dasharray="6 4"/>
    <g fill="#23394a" font-size="15" text-anchor="end"><text x="81" y="52">${fmt(c+w/2)}</text><text x="81" y="91">${fmt(c)}</text><text x="81" y="130">${fmt(c-w/2)}</text></g>
    <g fill="#23394a" font-size="15" text-anchor="middle"><text x="233" y="35">Higher-index band</text><text x="233" y="149">Lower-index band</text>
      <text x="233" y="73">Target width ${fmt(w)}</text><text x="233" y="109">Gap ${fmt(value('bgOrder'))}</text></g>
    </svg><p>The dashed line marks the requested centre. The two solid lines give the target band edges in effective index.</p>`;
}

// Even the shortest layer has a separate callout. The material boundaries
// themselves follow the physical thicknesses, except for the symbolic map.
export function cellDrawing(p,symbolic=false){
  if(![p.d1,p.d2,p.d3,p.nh,p.nl].every(x=>x>0))return '<p>Enter positive dimensions and indices.</p>';
  const ds=symbolic?[1,2,3,2,1]:[p.d1/2,p.d2,p.d3,p.d2,p.d1/2];
  const L=ds.reduce((a,b)=>a+b,0);
  let x=25;
  const layers=ds.map((d,i)=>{
    const w=340*d/L,mid=x+w/2,t=43+i*76;
    x+=w;
    return `<rect x="${x-w}" y="67" width="${w}" height="43" fill="${i%2?'#2e608d':'#deedf7'}"/>
      <path d="M${mid} 111v7L${t} 134" stroke="#74899b" fill="none"/>
      <text x="${t}" y="153">${['d₁/2','d₂','d₃','d₂','d₁/2'][i]}</text>`;
  }).join('');
  return `<svg class="topology-cell" viewBox="0 0 390 231" role="img" aria-label="One symmetric cell, cut halfway through the spacer. The two films flank the central gap.">
    <g text-anchor="middle" fill="#263b4d" font-size="15">
      <path d="M25 37v17m0 -9H365m0 -8v17" stroke="#263b4d"/>
      <text x="195" y="29">${symbolic?'One period Λ (schematic)':'Λ = '+fmt(period(p))+' nm'}</text>
      ${layers}
      <rect x="25" y="67" width="340" height="43" fill="none" stroke="#334d60"/>
      <path d="M195 53V116" stroke="#b95200" stroke-width="1.7" stroke-dasharray="5 3"/>
    </g>
    <g fill="#263b4d" font-size="15"><rect x="26" y="173" width="15" height="15" fill="#2e608d"/>
      <text x="51" y="186">Film index ${fmt(p.nh)}</text><rect x="26" y="200" width="15" height="15" fill="#deedf7" stroke="#a9bacc"/>
      <text x="51" y="213">Spacer and gap index ${fmt(p.nl)}</text></g>${axes(322,201,1.12)}
  </svg>`;
}

export function topologyPreview(task,guide,step){
  const {p}=guide;
  if(task==='bandgap'&&step===1)return {title:'Requested gap',html:gapTarget()};
  if(task==='asymmetry'&&step===2)return asymmetryPreview(p,value('filmOffset'));
  const notes={
    asymmetry:'Both paths start with identical films. We cut the crystal at the left edge of the cell and keep the dashed line as the origin for the Zak phase.',
    origin:'The crystal begins halfway through the spacer and extends to the right. We measure the parity of the Bloch fields about the dashed line at the centre of d₃.',
    phase:'We vary both spacings on the map. The dashed line marks the inversion centre used to define the Zak phase.',
    transition:'As one spacer widens, the other narrows by the same amount. The period and film thickness stay fixed. We measure parity about the dashed line.',
    bandgap:'The dashed line marks the cell origin used for band parity and Zak phase. The search changes the dimensions within your limits.',
    bic:'Each dimer retains its two films and central gap. The tailored spacings replace the uniform intercell spacer along the array.'
  };
  return {title:task==='phase'?'Unit cell convention':'Reference unit cell',html:cellDrawing(p,task==='phase'||task==='bic')+
    '<p>'+(notes[task]||'At the left boundary the cladding meets the first half-spacer. The periodic crystal extends along +z. The dashed line marks the cell centre.')+'</p>'+
    '<p class="hint">Light propagates along +y, out of the page. The layers are uniform along x.</p>'};
}

export const suggestedNext={origin:'asymmetry',asymmetry:'origin',phase:'transition',transition:'origin',bandgap:'existence',existence:'protection',protection:'existence',bic:'algebraic'};
