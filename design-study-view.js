import {atWavelength} from './design-materials.js?v=45';
import {cellDrawing} from './design-topology-view.js?v=43';
import {$,value,fmt} from './design-toolkit.js?v=34';
import {setParameter} from './parameter-input.js?v=2';
import {axes} from './diagram.js?v=1';

export function setupStudy(task,loadExample){
  const coated=task==='coatSlope';
  $('labLinked').checked=!coated;
  $('labLinked').disabled=true;
  if(coated&&value('labNc')===value('labNl'))setParameter($('labNc'),1);
  $('labLambda').closest('[data-part]').insertAdjacentHTML('beforebegin',`<div class="study-example">
    <button id="loadExample" type="button">Load 1550 nm example</button>
    <p class="hint">Resets this tool to a Si₃N₄ / SiO₂ example with dispersive indices and H<sub>x</sub> as the scalar field (TE in this explorer).</p>
    <label>Material model<select id="studyMaterial"><option value="constant">Constant indices</option><option value="nitride">Si₃N₄ / SiO₂ with material dispersion</option></select></label>
    <p id="materialNote" class="hint"></p></div>`);
  $('loadExample').onclick=loadExample;
}

export function syncMaterials(task){
  const model=$('studyMaterial').value,dispersive=model==='nitride';
  $('labNl').readOnly=$('labNh').readOnly=dispersive;
  let note=dispersive?'The film and spacer indices follow the Luke and Malitson fits. Values below are evaluated at the operating wavelength.':'The film and spacer indices stay fixed when the wavelength changes.';
  if(task==='coatSlope')note+=' The exterior index stays fixed and can be set independently.';
  if(dispersive){
    try{
      const p=atWavelength({d1:1,d2:1,d3:1},value('labLambda'),model);
      setParameter($('labNl'),p.nl);
      setParameter($('labNh'),p.nh);
    }catch(e){note=e.message;}
  }
  $('materialNote').textContent=note;
}

export function studyPreview(task,p,step){
  const basic={title:task==='ordering'?'Reference dimer and end spacers':'Reference unit cell',html:cellDrawing(p)+
    '<p>The films are dark blue. The layers vary along z and light propagates along y, out of the page.</p>'};
  if(step!==2||!$('plateau'))return basic;
  const manual=$('prefixNm').value.trim(),n=value('plateau');
  if(!Number.isInteger(n)||n<0||n>40)return basic;
  const ds=manual?manual.split(/[\s,;]+/).map(Number):Array(n).fill(p.d3);
  if(ds.length>40||ds.some(d=>!(d>=10&&d<=800)))return basic;
  const count=Math.min(14,ds.length+4),width=p.d1/2+Array.from({length:count},(_,i)=>2*p.d2+p.d3+(ds[i]??p.d1)).reduce((a,b)=>a+b,0);
  const x=z=>22+354*z/width;
  let z=p.d1/2,films='';
  for(let i=0;i<count;i++){
    for(const start of [z,z+p.d2+p.d3])films+=`<rect x="${x(start)}" y="46" width="${354*p.d2/width}" height="47"/>`;
    z+=2*p.d2+p.d3+(ds[i]??p.d1);
  }
  return {title:'Apodized waveguide',html:`<svg class="topology-cell" viewBox="0 0 400 153" role="img" aria-label="First ${count} dimers and their actual spacings">
    <rect x="22" y="46" width="354" height="47" fill="#dcebf6"/><g fill="#285d86">${films}</g>
    <g fill="#24394a" font-size="15"><text x="22" y="29">First ${count} dimers</text><text x="22" y="122">0</text>
      <text x="261" y="122" text-anchor="end">Shown length ${fmt(width/1000)} µm</text><text x="379" y="70">…</text></g>${axes(338,130)}</svg>
    <p>After ${ds.length} specified spacers, the spacing stays at ${fmt(p.d1)} nm. The stack extends indefinitely to the right.</p>`};
}
