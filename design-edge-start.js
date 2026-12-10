import {isolatedEdges} from './design-reference.js?v=54';

// Include the 15- and 33-point grids used by the two spacer searches.
// Their 14 and 32 subdivisions share a 224-interval refinement.
function spacers(o){
  if(o.task==='minimum')return [o.p.d1];
  if(!['coupling','couplingBand','penetration'].includes(o.task))
    throw Error('This tool does not start from an isolated edge.');
  const [a,b]=o.widths;
  if(!(a>0&&b>=a&&Number.isFinite(b)))throw Error('Check the spacer thickness limits.');
  if(a===b)return [a];
  const samples=new Set([a,b]);
  for(let i=1;i<224;i++)samples.add(a+(b-a)*i/224);
  if(o.p.d1>=a&&o.p.d1<=b)samples.add(o.p.d1);
  return [...samples].sort((a,b)=>a-b);
}

export function edgeStart(o){
  const gaps=new Map();
  for(const d1 of spacers(o)){
    for(const edge of isolatedEdges({...o.p,d1},o.lambda)){
      if(!gaps.has(edge.order))gaps.set(edge.order,[]);
      gaps.get(edge.order).push({...edge,d1});
    }
  }
  // A median admissible sample avoids seeding right at a gap closure.
  const choices=[...gaps.values()].map(list=>
    list.find(e=>e.d1===o.p.d1)??list[Math.floor(list.length/2)]
  ).sort((a,b)=>a.order-b.order);
  const reason=choices.length?null:o.task==='minimum'
    ? 'No guided edge mode decays into this semi-infinite crystal. Try a different spacer thickness, cladding index or wavelength.'
    : 'No guided edge mode was found at the sampled spacer thicknesses. Try a different range, cladding index or wavelength.';
  return {choices,reason};
}

export function edgeOptions(o,choice,even){
  const fixed=o.task==='minimum';
  const d1=fixed?o.p.d1:choice?.d1;
  if(!fixed&&!(d1>=o.widths[0]&&d1<=o.widths[1]))
    throw Error('Choose an edge in the current spacer range.');
  // The minimum-N tool uses the actual isolated index in its error test.
  // Re-evaluate the reference for the current inputs before starting any search.
  const p={...o.p,d1};
  const edge=isolatedEdges(p,o.lambda).find(e=>e.order===choice?.order);
  if(!edge)throw Error('Choose a decaying edge mode for the current geometry and wavelength.');
  return {...o,p,estimate:{...edge,d1},even};
}
