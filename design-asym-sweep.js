import {length,solveGap} from './design-asym-physics.js?v=43';
import {zakPhase} from './design-asym-zak.js?v=43';

export function geometry(p,t,offset){
  const u=Math.min(1,Math.max(0,2*t-.5)),change=offset*Math.min(4*t,1,4*(1-t));
  return {...p,d1:(1-u)*p.d1+u*p.d3,d3:(1-u)*p.d3+u*p.d1,d2a:p.d2+change,d2b:p.d2-change};
}

// Keep the last resolved guided solution on the guided side of each boundary.
// A numerical failure cannot serve as evidence that the branch has ended.
function threshold(sample,a,b){
  if((a.status==='guided')===(b.status==='guided'))return null;
  let yes=a.status==='guided'?a:b,no=yes===a?b:a;
  if(no.status==='unresolved'||no.status==='closed')return null;
  for(let i=0;i<18;i++){
    const m=sample((yes.t+no.t)/2);
    if(m.status==='unresolved')return null;
    if(m.status==='guided')yes=m;
    else no=m;
  }
  const limits=[['upper band',yes.high],['lower band',yes.low],['cladding light line',yes.nc]];
  const [name,n]=limits.sort((x,y)=>Math.abs(x[1]-yes.neff)-Math.abs(y[1]-yes.neff))[0];
  return {t:yes.t,limit:Math.abs(n-yes.neff)<1e-6?name:null};
}

export function sweep({p,lambda,offset,steps}){
  if(p.d1===p.d3)throw Error('Choose different initial spacings so that exchanging them changes the cell.');
  if(!Number.isFinite(offset)||p.d2-Math.abs(offset)<10||p.d2+Math.abs(offset)>600)
    throw Error('Reduce the thickness offset. Each film must stay between 10 and 600 nm.');
  if(!Number.isInteger(steps)||steps<4||steps>40)throw Error('Use 4 to 40 intervals per stage.');
  const L=length(p),cache=new Map(),times=new Set(Array.from({length:4*steps+1},(_,i)=>i/(4*steps)));
  function sample(t,d){
    const cell=geometry(p,t,d),{d1,d2a,d2b,d3}=cell;
    const key=[d1,d2a,d2b,d3].join(',');
    if(!cache.has(key))cache.set(key,solveGap(cell,lambda));
    const gap=cache.get(key);
    return {t,nc:p.nc,d1,d2a,d2b,d3,gap,...gap};
  }
  const regular=[...times];
  const events=[];
  for(const [path,d] of [['equal',0],['offset',offset]]){
    const points=regular.map(t=>sample(t,d));
    for(let i=1;i<points.length;i++){
      const e=threshold(t=>sample(t,d),points[i-1],points[i]);
      if(!e)continue;
      events.push({...e,path,ends:points[i-1].status==='guided'});
      times.add(e.t);
    }
  }
  const grid=[...times].sort((a,b)=>a-b);
  function trace(path,d){
    let previous=null;
    return grid.map(t=>{
      const {gap,d1,d2a,d2b,d3}=sample(t,d);
      if(!('phase' in gap))gap.phase=zakPhase(geometry(p,t,d),lambda,gap);
      const phase=gap.phase==null?null:gap.phase/Math.PI;
      // Follow one continuous representative modulo 2π only within an isolated band.
      previous=phase==null||previous==null?phase:phase+2*Math.round((previous-phase)/2);
      return {path,t,lambda_nm:lambda,polarization:p.pol,n_film:p.nh,n_spacer:p.nl,n_cladding:p.nc,
        period_nm:L,d1_nm:d1,film_A_nm:d2a,d3_nm:d3,film_B_nm:d2b,
        low:gap.low,high:gap.high,top:gap.top,width:gap.low==null?null:gap.high-gap.low,
        zak_over_pi:phase,plot_phase:previous,status:gap.status,neff:gap.neff,ratio:gap.ratio,factor:gap.factor,left:gap.left};
    });
  }
  const equal=trace('equal',0),detour=trace('offset',offset);
  // Use the same representative at the common endpoint on both plots.
  const shift=detour.at(-1).plot_phase==null?0:detour.at(-1).plot_phase-equal.at(-1).plot_phase;
  if(Math.abs(shift)>=1)for(const r of equal)if(r.t>.5&&r.plot_phase!=null)r.plot_phase+=shift;
  return {p,lambda,offset,events,rows:[...equal,...detour]};
}
