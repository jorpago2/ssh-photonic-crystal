import {spectrum, edges} from './physics.js?v=8';

// Use the same frequency slices and band boundaries in both 1D views.
export function projectedRows(p, max, includeEdges=false) {
  const count=320;
  return Array.from({length:count},(_,i)=>{
    const f=max*(i+.5)/count;
    const spec=spectrum(p,f);
    const row={f,b:spec.bands.map(b=>[b.l.x,b.h.x])};
    if (includeEdges) row.e=edges(p,f,spec).map(m=>[m.order,m.x]);
    return row;
  });
}
