import {period} from './physics.js?v=9';
import {indicesAt,rangeOf} from './material-laws.js?v=54';

export function sampleIndices(p,lambda){
  if(!p.materials)return p;
  const q=indicesAt(p,lambda);
  if(!(q.nh>q.nl))throw Error('The film index must exceed the spacer index throughout the wavelength interval.');
  return q;
}

// Only automatic plots may shrink to fit the data. A requested design
// band is always evaluated as entered, including its derivative samples.
export function plotWavelengths(p,lambda,span,count,margin=0){
  const [min,max]=rangeOf(p.materials,p.linked);
  const a=Math.max(lambda*(1-span),min/(1-margin));
  const b=Math.min(lambda*(1+span),max/(1+margin));
  if(a>lambda||b<lambda)throw Error('The wavelength and its derivative samples must lie within the material range.');
  const mid=(count-1)/2;
  return Array.from({length:count},(_,i)=>lambda+(i-mid)*(i<mid?lambda-a:b-lambda)/mid)
    .filter((l,i,rows)=>i===0||l!==rows[i-1]);
}

// A finite design may carry different thicknesses or index offsets in each
// layer. Retain those offsets while changing the material background at λ.
// A separately specified coating keeps its own index.
export function sampleStack(p,stack,lambda){
  const q=sampleIndices(p,lambda);
  if(q.nh===p.nh&&q.nl===p.nl)return [q,stack];
  const layers=stack.map(a=>{
    const key=a.kind==='film'?'nh':['spacer','dimer gap'].includes(a.kind)?'nl':null;
    return key?{...a,index:q[key]+(a.index-p[key])}:a;
  });
  return [q,layers];
}
export function hasDispersion(p){
  const laws=p.materials;
  return !!laws&&[laws.nh,laws.nl,p.linked?null:laws.nc].some(m=>m&&m.kind!=='constant');
}
export function dispersionNote(p){
  return hasDispersion(p)
    ?'We evaluate the assigned material indices at every wavelength, including the samples used for derivatives.'
    :'The material indices remain fixed, so D includes waveguide dispersion only.';
}


// Vacuum wavelength in nm. The Sellmeier fits use micrometres.
export function atWavelength(p,lambda,material='constant'){
  if(!(lambda>0&&Number.isFinite(lambda)))throw Error('Use a positive vacuum wavelength.');
  const q={...(material==='nitride'?p:sampleIndices(p,lambda)),f:period(p)/lambda};
  if(material==='nitride'){
    delete q.materials;
    if(lambda<310||lambda>3700)throw Error('Keep all wavelength samples between 310 and 3700 nm for these Sellmeier fits.');
    const x=(lambda/1000)**2;
    const term=(a,b)=>a*x/(x-b*b);
    q.nl=Math.sqrt(1+term(.6961663,.0684043)+term(.4079426,.1162414)+term(.8974794,9.896161));
    q.nh=Math.sqrt(1+term(3.0249,.1353406)+term(40314,1239.842));
  }else if(material!=='constant'&&material!=='library')throw Error('Unknown material model.');
  if(q.linked)q.nc=q.nl;
  return q;
}

export function example(task){
  const pair=task==='ordering',coat=task==='coatSlope';
  return atWavelength({pol:'TE',d1:pair?220:252.5205309218712,
    d2:pair?220:207.4392545165664,d3:pair?440:505.0410618437424,
    linked:!coat,nc:1},1550,'nitride');
}
