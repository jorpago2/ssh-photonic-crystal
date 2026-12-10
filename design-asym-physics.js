import {act,bisect,layer,mul,tau,weight} from './physics.js?v=9';

const filmA=p=>p.d2a??p.d2,filmB=p=>p.d2b??p.d2;
export const length=p=>p.d1+filmA(p)+p.d3+filmB(p);

export function stack(p){
  const L=length(p),end=[p.nl,p.d1/(2*L)];
  return [end,[p.nh,filmA(p)/L],[p.nl,p.d3/L],[p.nh,filmB(p)/L],end];
}

// Same field and normalized weighted derivative as physics.js. The cut is
// the midpoint of d1 even when it is no longer an inversion centre.
export function unit(p,f,x){
  let M=[1,0,0,1];
  for(const [n,t] of stack(p))M=mul(layer(p,n,t,f,x),M);
  return M;
}

// The first two Dirichlet levels bracket the zone-boundary search. They fall
// in successive gaps (including their endpoints), even when a gap is too
// narrow to see on a uniform index grid. Count nodes with the field angle.
function endAngle(p,f,nEff){
  let a=0, b=1, angle=0;
  for(const [n,t] of stack(p)){
    const steps=Math.max(1,Math.ceil(4*t*f*Math.sqrt(Math.max(0,n*n-nEff*nEff))));
    const M=layer(p,n,t/steps,f,f*nEff);
    for(let i=0;i<steps;i++){
      const [u,v]=act(M,[a,b]),norm=Math.hypot(u,v);
      angle+=Math.atan2(b*u-a*v,a*u+b*v);
      a=u/norm; b=v/norm;
    }
  }
  return angle;
}

// The Dirichlet level can itself be one of the two band edges. Use the
// interior sign so an exact endpoint zero cannot mask the opposite edge.
function crossing(fn,l,h,positiveAtHigh){
  for(let i=0;i<56;i++){
    const mid=(l+h)/2;
    if(mid===l||mid===h)break;
    if((fn(mid)>0)===positiveAtHigh)h=mid;
    else l=mid;
  }
  return (l+h)/2;
}

// det(M+I) = tr(M)+2. Near a folded-band degeneracy the determinant
// retains the small splitting that subtraction of the trace loses.
function boundary([a,b,c,d]){
  return Math.abs(a+d+2)<1e-6 ? (a+1)*(d+1)-b*c : a+d+2;
}

function surface(M,left){
  const [a,b,c,d]=M,delta=boundary(M);
  if(!(delta<0))return {error:NaN};
  const factor=-1/(1-delta/2+Math.sqrt(-delta*(1-delta/4)));
  // Use the better-conditioned row of M-factor*I. Orient the eigenvector
  // with positive field so the sign agrees with the surface slope mismatch.
  const [u,v]=Math.hypot(b,factor-a)>Math.hypot(factor-d,c)
    ? [b,factor-a] : [factor-d,c];
  const error=Math.sign(u)*(v-left*u)/(Math.hypot(u,v)*Math.hypot(1,left));
  return {error,factor,left};
}

export function solveGap(p,lambda){
  const result={low:null,high:null,top:null,neff:null,ratio:null,factor:null,left:null,status:'unresolved'};
  const f=length(p)/lambda;
  if(![lambda,p.d1,filmA(p),p.d3,filmB(p),p.nl,p.nh,p.nc].every(v=>Number.isFinite(v)&&v>0)
      ||p.nh<=p.nl||f*p.nh>20)return result;
  const M=n=>unit(p,f,f*n),phase=n=>endAngle(p,f,n),start=phase(0);
  // At long wavelengths the first Dirichlet level may have negative
  // beta squared. Band 1 can still be partly or fully accessible.
  const dir=start>=Math.PI?bisect(n=>phase(n)-Math.PI,0,p.nh):0;
  const next=start>=2*Math.PI?bisect(n=>phase(n)-2*Math.PI,0,dir):0;
  const zone=n=>boundary(M(n)),centre=n=>{const [a,,,d]=M(n);return a+d-2;};
  const top=crossing(centre,dir,p.nh,true);
  if(!(top>dir&&Math.abs(centre(top))<1e-7))return result;
  result.top=top;
  if(!(dir>0)){
    if(zone(0)<0)result.high=crossing(zone,0,top,true);
    return result;
  }
  if(p.d1===p.d3&&filmA(p)===filmB(p)){
    if(Math.abs(zone(dir))<1e-8)return {...result,low:dir,high:dir,status:'closed'};
    return result;
  }
  const high=crossing(zone,dir,top,true);
  if(!(high<top&&Math.abs(zone(high))<1e-7))return result;
  result.high=high;
  if(!(zone(next)>=0))return result;
  const low=crossing(zone,next,dir,false);
  if(!(high-low>1e-10&&Math.abs(zone(low))<1e-7&&zone((low+high)/2)<0))return result;
  result.low=low;
  if(high<=p.nc)return {...result,status:'below'};

  const match=n=>surface(M(n),weight(p,p.nc)*tau*f*Math.sqrt((n-p.nc)*(n+p.nc)));
  const mismatch=n=>match(n).error;
  // The decaying surface slope decreases with n_eff between its poles.
  // At the Dirichlet level [0,1] is an eigenvector with multiplier M22.
  // Only split the search if this is the decaying branch. Otherwise a
  // perfectly regular guided solution could fall exactly at that level.
  const lower=Math.max(low,p.nc),pole=dir>lower&&dir<high&&Math.abs(M(dir)[3])<1;
  const cuts=pole?[lower,dir,high]:[lower,high];
  for(let i=1;i<cuts.length;i++){
    const pad=Math.max(2e-13,(high-low)*1e-11),lo=cuts[i-1]+pad,hi=cuts[i]-pad;
    if(lo>=hi)continue;
    const a=mismatch(lo),b=mismatch(hi);
    if(!Number.isFinite(a+b))return result;
    if(!(a>0&&b<0))continue;
    const neff=bisect(mismatch,lo,hi,a),{factor,left}=match(neff);
    const [u,v]=act(M(neff),[1,left]);
    if(!(Math.abs(factor)<1&&Math.hypot(u-factor,v-factor*left)<1e-7*Math.hypot(1,left)))return result;
    return {...result,neff,ratio:Math.abs(factor),factor,left,status:'guided'};
  }
  return {...result,status:'none'};
}

// Either band can extend into negative beta squared. Only plot the part
// that admits a real, positive propagation constant.
export function bandDiagram(p,lambda,gap,steps=48){
  if(!Number.isInteger(steps)||steps<1)throw Error('Use a positive half-zone sample count.');
  const {low,high,top}=gap,f=length(p)/lambda;
  const trace=n=>{const [a,,,d]=unit(p,f,f*n);return (a+d)/2;};
  // The next Dirichlet eigenvalue lies in gap 2. If it is absent, zero
  // is the lower search bound, possibly partway through band 2.
  const start=Number.isFinite(top)?endAngle(p,f,0):NaN;
  const next=Number.isFinite(low)&&start>=2*Math.PI
    ?bisect(n=>endAngle(p,f,n)-2*Math.PI,0,low):0;
  function branch(l,h,increasing){
    const available=Number.isFinite(l)&&Number.isFinite(h)&&h>l;
    const limit=available?trace(l):NaN;
    const points=[];
    for(let i=0;i<=steps;i++){
      const k=i/steps,target=Math.cos(Math.PI*k);
      let n=null;
      if(available&&(increasing?limit<=target+1e-10:limit>=target-1e-10)){
        const x=i===steps?(increasing?l:h):crossing(v=>trace(v)-target,l,h,increasing);
        if(x>1e-10&&Math.abs(trace(x)-target)<1e-7)n=x;
      }
      points.push([k,n]);
    }
    return [...points.slice(1).reverse().map(([k,n])=>[-k,n]),...points];
  }
  const first=high??(start<Math.PI?0:null);
  return [branch(first,top,true),branch(next,low,false)];
}
