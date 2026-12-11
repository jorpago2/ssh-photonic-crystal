// Band intervals are calculated by the 1D solver. This drawing only maps
// those intervals and the selected solution to the effective-index axis.
export function bandDiagram({p,sp,mode,kind}) {
  const f=p.f, bands=sp.bands;
  const values=bands.flatMap(b=>[b.l.x/f,b.h.x/f]);
  if(mode)values.push(mode.x/f);
  const lo=Math.max(0,Math.min(p.nc,...values)-.08);
  const hi=Math.max(p.nh,...values)+.08;
  const x=value=>50+(value-lo)/(hi-lo)*390;
  const positions=Array.from({length:5},(_,i)=>lo+i*(hi-lo)/4);
  let digits=2;
  while(digits<10&&new Set(positions.map(v=>v.toFixed(digits))).size<positions.length)digits++;
  const num=value=>value.toFixed(digits).replace(/(\.\d*?[1-9])0+$|\.0+$/,'$1');
  const detail=value=>value.toFixed(Math.max(3,digits)).replace(/(\.\d*?[1-9])0+$|\.0+$/,'$1');
  const ticks=positions.map(v=>`<path d="M${x(v)} 79v5" stroke="#344b5c"/><text x="${x(v)}" y="98" text-anchor="middle">${num(v)}</text>`).join('');
  const guides=positions.slice(1,-1).map(v=>`<path d="M${x(v)} 46v33" stroke="#dce5eb" stroke-width=".8"/>`).join('');
  const regions=bands.map((b,i)=>{
    const left=b.l.x/f,right=b.h.x/f;
    return `<rect x="${x(left)}" y="50" width="${Math.max(0,x(right)-x(left))}" height="25" fill="#9ebccc" stroke="#6289a3" stroke-width=".8"><title>Band ${i+1}: ${detail(left)} to ${detail(right)}</title></rect>`;
  }).join('');
  const cladding=kind==='bulk'?'':`<path d="M${x(p.nc)} 45v35" stroke="#b84b00" stroke-width="2" stroke-dasharray="4 3"><title>Cladding index ${detail(p.nc)}</title></path>`;
  const selected=mode?`<path d="M${x(mode.x/f)} 44v36" stroke="#006ba5" stroke-width="2.5"/><circle cx="${x(mode.x/f)}" cy="79" r="3.5" fill="#006ba5"><title>Selected effective index ${detail(mode.x/f)}</title></circle>`:'';
  const key=`<rect x="50" y="25" width="12" height="8" fill="#9ebccc" stroke="#6289a3" stroke-width=".7"/><text x="67" y="33" font-size="11">Allowed band</text>`+
    (mode?`<path d="M164 23v12" stroke="#006ba5" stroke-width="2.5"/><text x="171" y="33" font-size="11">Selected ${kind==='bulk'?'state':'mode'}</text>`:'')+
    (kind!=='bulk'?`<path d="M300 23v12" stroke="#b84b00" stroke-width="2" stroke-dasharray="4 3"/><text x="307" y="33" font-size="11">Cladding index</text>`:'');
  return `<text x="50" y="15" font-weight="bold">1. Crystal bands at the selected wavelength</text>${key}`+
    `<rect x="50" y="46" width="390" height="33" fill="#f5f8fa" stroke="#c2d0d9" stroke-width=".8"/>${guides}${regions}${cladding}${selected}`+
    `<path d="M50 79H440" stroke="#203040" stroke-width="1.2"/>${ticks}`+
    `<text x="245" y="119" text-anchor="middle">Effective index n<tspan baseline-shift="sub" font-size="10">eff</tspan></text>`;
}
