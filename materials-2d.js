import {rangeOf} from './material-laws.js?v=54';
import {formatResult as fmt} from './parameter-input.js?v=2';

export function hasLibrary(materials){
  return !!(materials?.nh||materials?.nl||materials?.nc);
}

// Keep names as text nodes. Imported material names are user input.
export function describeLibrary(materials,linked){
  if(!hasLibrary(materials))return '';
  const label=k=>materials[k]?.name||'a fixed index';
  const [lo,hi]=rangeOf(materials,linked);
  const band=Number.isFinite(hi)?' The common wavelength range is '+fmt(lo)+'–'+fmt(hi)+' nm.':'';
  return 'The films use '+label('nh')+' and the spacers use '+label('nl')+'. '+
    (linked?'The cladding follows the spacer.':'The cladding uses '+label('nc')+'.')+band;
}

export function lockedIndex(k,materials,linked){
  return (k==='nc'&&linked)||!!materials?.[k];
}

export function checkIndices(v){
  if(!['nh','nl','nc'].every(k=>v[k]>=1&&v[k]<=4.2))
    throw Error('All refractive indices must be between 1 and 4.2 at each wavelength.');
  if(v.nh<=Math.max(v.nl,v.nc))
    throw Error('The film index must exceed the spacer and cladding indices at each wavelength.');
}
