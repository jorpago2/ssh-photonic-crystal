import {period} from './physics.js?v=9';

// Vacuum wavelength in nm. The Sellmeier fits use micrometres.
export function atWavelength(p,lambda,material='constant'){
  if(!(lambda>0&&Number.isFinite(lambda)))throw Error('Use a positive vacuum wavelength.');
  const q={...p,f:period(p)/lambda};
  if(material==='nitride'){
    if(lambda<310||lambda>3700)throw Error('Keep all wavelength samples between 310 and 3700 nm for these Sellmeier fits.');
    const x=(lambda/1000)**2;
    const term=(a,b)=>a*x/(x-b*b);
    q.nl=Math.sqrt(1+term(.6961663,.0684043)+term(.4079426,.1162414)+term(.8974794,9.896161));
    q.nh=Math.sqrt(1+term(3.0249,.1353406)+term(40314,1239.842));
  }else if(material!=='constant')throw Error('Unknown material model.');
  if(q.linked)q.nc=q.nl;
  return q;
}

export function example(task){
  const pair=task==='ordering',coat=task==='coatSlope';
  return atWavelength({pol:'TE',d1:pair?220:252.5205309218712,
    d2:pair?220:207.4392545165664,d3:pair?440:505.0410618437424,
    linked:!coat,nc:1},1550,'nitride');
}
