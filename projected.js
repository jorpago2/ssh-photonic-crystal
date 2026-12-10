import {spectrum, edges, period} from './physics.js?v=9';
import {indicesAt,rangeOf} from './material-laws.js?v=54';

// Use the same frequency slices and band boundaries in both 1D views.
export function projectedRows(p, max, includeEdges=false,min=0) {
  const count=320;
  const [lo,hi]=rangeOf(p.materials,p.linked);
  return Array.from({length:count},(_,i)=>{
    const f=min+(max-min)*(i+.5)/count,lambda=period(p)/f;
    const empty=includeEdges?{f,b:[],e:[]}:{f,b:[]};
    if(lambda<lo||lambda>hi)return empty;
    let q;
    try{q=p.materials?indicesAt(p,lambda):p;}catch{return empty;}
    if(q.nh<=q.nl)return empty;
    const spec=spectrum(q,f);
    const row={f,nh:q.nh,nl:q.nl,nc:q.nc,b:spec.bands.map(b=>[b.l.x,b.h.x])};
    if (includeEdges) row.e=edges(q,f,spec).map(m=>[m.order,m.x]);
    return row;
  });
}
