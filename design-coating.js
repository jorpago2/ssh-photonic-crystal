import {sampleIndices} from './design-materials.js?v=54';
import {bisect,edges,match,period,spectrum,tau,weight} from './physics.js?v=9';
import {periodicStack} from './design-physics.js?v=2';
import {guidedRange,resolvedMode} from './design-boundary-field.js?v=34';

// Slopes are s φ'/k0, where s is the polarization weight used by physics.js.
const slope=(p,n,x)=>weight(p,n)*Math.sqrt(x*x-n*n);
const no=reason=>({noDesign:true,reason});
export function matchedEdge(p,lambda,order){
  p=sampleIndices(p,lambda);
  const f=period(p)/lambda;
  const e=edges({...p,nc:p.nl},f).find(e=>e.order===order);
  if(!e||e.x/f<=Math.max(p.nc,p.nl))return null;
  return {neff:e.x/f,factor:Math.abs(e.factor),low:e.gap.l.x/f,high:e.gap.h.x/f};
}

// Continue the phase through field nodes. Its integer multiple of π at
// matching labels the coating branch, even when the transverse wave number
// passes through zero as wavelength or spacer thickness changes.
function exitAngle(p,lambda,x,index,t){
  const u=slope(p,p.nc,x),s=weight(p,index),q2=index*index-x*x;
  const q=Math.sqrt(Math.abs(q2)),v=tau*t/lambda;
  if(q2<=0){
    const b=q?Math.tanh(q*v)/q:v;
    return -Math.atan2(u-s*q2*b,1+u*b/s);
  }
  const phase=q*v-Math.atan2(u,s*q);
  const angle=Math.atan2(s*q*Math.sin(phase),Math.cos(phase));
  return angle+tau*Math.round((phase-angle)/tau);
}

export function coatingSolutions(p,lambda,x,index,min,max){
  if(!(x>Math.max(p.nl,p.nc)&&index>0&&max>=min&&min>=0))return [];
  const u=slope(p,p.nc,x),v=slope(p,p.nl,x),s=weight(p,index);
  const q2=index*index-x*x,q=Math.sqrt(Math.abs(q2));
  const a=u-v,b=s*q2+u*v/s,scale=lambda/tau,out=[];
  function add(t){
    if(!(t>0&&t>=min-1e-9&&t<=max+1e-9))return;
    const phase=exitAngle(p,lambda,x,index,t)+Math.atan(v);
    const branch=Math.round(phase/Math.PI);
    if(Math.abs(phase-branch*Math.PI)<1e-8)out.push({index,t,branch});
  }
  if(q2>0){
    const offset=Math.atan2(q*a,b),start=Math.ceil((min*q/scale-offset)/Math.PI-1e-12);
    for(let j=start;;j++){
      const t=scale*(offset+j*Math.PI)/q;
      if(t>max+1e-9)break;
      add(t);
    }
  }else if(!q)add(scale*a/b);
  else if(index===p.nl&&p.nc===p.nl)add(min||max);
  else if(index!==p.nl&&index!==p.nc){
    const h=q*a/b;
    if(h>0&&h<1)add(scale*Math.atanh(h)/q);
  }
  return out;
}

function gapAt(p,lambda,order){
  p=sampleIndices(p,lambda);
  const f=period(p)/lambda,{gaps,bands}=spectrum(p,f);
  const gap=gaps.find(g=>bands.filter(b=>b.l.x>=g.h.x-1e-9).length===order);
  if(!gap)return null;
  const lo=Math.max(gap.l.x/f,p.nc)+1e-11,hi=gap.h.x/f-1e-11;
  if(!(hi>lo))return null;
  return {lo,hi,p,lambda,f};
}

export function coatedRoot(gap,film){
  if(!gap)return null;
  const {lo,hi,p,lambda,f}=gap;
  const error=x=>exitAngle(p,lambda,x,film.index,film.t)
    +Math.atan(match(p,f,x*f).right/(tau*f))-film.branch*Math.PI;
  const a=error(lo),b=error(hi);
  if(!(a*b<0))return null;
  const x=bisect(error,lo,hi,a);
  return Math.abs(error(x))<1e-7&&Math.abs(match(p,f,x*f).factor)<1?x:null;
}

function evaluate(grid,film,delta){
  const rows=grid.map(({lambda,gaps,ideal})=>{
    const [minus,centre,plus]=gaps.map(g=>coatedRoot(g,film));
    const sensitivity=minus!=null&&plus!=null?(plus-minus)/(2*delta):null;
    return {lambda,ideal,minus,centre,plus,sensitivity};
  });
  const complete=rows.every(r=>r.centre!=null&&r.sensitivity!=null);
  const rms=complete?Math.hypot(...rows.map(r=>r.sensitivity))/Math.sqrt(rows.length):null;
  return {film,rows,rms};
}

export function isolatedCoating(o,broad){
  const {p,lambda,order,delta,tMin,tMax}=o;
  if(!(delta>0&&delta<p.d1))throw Error('The spacer change must be positive and smaller than the spacer thickness.');
  if(!(tMin>=0&&tMax>0&&tMax>=tMin))throw Error('Check the coating thickness limits.');
  const edge=matchedEdge(p,lambda,order);
  if(!edge)return no('The matched reference has no decaying edge mode in this gap above both the spacer and cladding indices. Try a different gap, wavelength or cladding.');
  if(broad&&!(o.width>0&&o.width<2*lambda&&o.indexMax>=o.indexMin))throw Error('Check the wavelength band and coating index limits.');
  const grid=Array.from({length:broad?17:1},(_,i)=>{
    const l=broad?lambda+(i-8)*o.width/16:lambda;
    return {lambda:l,ideal:matchedEdge(p,l,order)?.neff??null,
      gaps:[-delta,0,delta].map(d=>gapAt({...p,d1:p.d1+d},l,order))};
  });
  const bare=evaluate(grid,{index:p.nc,t:0,branch:0},delta);
  let best=null,possible=0;
  const solutions=index=>coatingSolutions(p,lambda,edge.neff,index,tMin,tMax);
  if(!broad){
    const list=solutions(o.index);
    possible=list.length;
    if(!list[o.solution-1])return no(`There are ${possible} positive matching thicknesses in the chosen range. Try a lower solution number, another coating index or a wider thickness range.`);
    best=evaluate(grid,list[o.solution-1],delta);
  }else{
    // Keep exact matching at the centre. Search every permitted thickness
    // branch and refine the best index locally on the same wavelength grid.
    function trial(index){
      for(const film of solutions(index)){
        possible++;
        const c=evaluate(grid,film,delta);
        if(c.rms==null)continue;
        if(!best||c.rms<best.rms)best=c;
      }
    }
    let step=(o.indexMax-o.indexMin)/32;
    if(p.nc===p.nl&&p.nl>=o.indexMin&&p.nl<=o.indexMax)trial(p.nl);
    if(!step)trial(o.indexMin);
    else for(let j=0;j<=32;j++)trial(o.indexMin+j*step);
    for(let k=0;k<3&&best&&step>0;k++){
      const mid=best.film.index;
      step/=5;
      for(let j=-5;j<=5;j++){
        const index=mid+j*step;
        if(index>=o.indexMin&&index<=o.indexMax)trial(index);
      }
    }
    if(!best)return no(possible?'No sampled coating kept the selected branch bound throughout the band for all three spacer thicknesses. Try a narrower band or a smaller spacer change.':'No sampled coating matched the edge at the centre wavelength. Widen the index or thickness range.');
  }
  const centre=best.rows[broad?8:0].centre;
  if(centre==null||Math.abs(centre-edge.neff)>1e-7)return no('The coated boundary did not reproduce the requested decaying mode. Try another gap or thickness.');
  const sweep=broad?null:Array.from({length:17},(_,i)=>{
    const d1=p.d1+delta*(i-8)/8,gap=gapAt({...p,d1},lambda,order);
    const coated=coatedRoot(gap,best.film),raw=coatedRoot(gap,bare.film);
    const ratio=coated==null?null:Math.abs(match(gap.p,gap.f,coated*gap.f).factor);
    return {d1,coated,raw,ratio};
  });
  return {p,lambda,order,edge,best,bare,possible,sweep};
}

export function designCoating(o,broad){
  const report=o.preliminary?.data??isolatedCoating(o,broad);
  if(report.noDesign)return report;
  const {p,n,lambda}=o,{edge,best}=report;
  if(o.preliminary&&(report.lambda!==lambda||report.order!==o.order||
    ['pol','nh','nl','nc','d1','d2','d3'].some(k=>report.p[k]!==p[k])))
    throw Error('The coated boundary has changed. Recalculate the isolated edge before adding the second cladding.');
  const stack=[{kind:'coating',index:best.film.index,thickness:best.film.t},...periodicStack(p,n)];
  const candidates=guidedRange(p,stack,lambda,edge.low,edge.high)
    .map(m=>resolvedMode(p,stack,lambda,m)).filter(Boolean);
  // A strongly localized mode at the uncoated right boundary may be closer
  // in index than the intended left mode. Require appreciable left-side power.
  const left=m=>m.tails[0]+m.power.slice(0,6).reduce((a,b)=>a+b,0);
  const selected=candidates.filter(m=>left(m)>=Math.min(.2,1/(2*n)))
    .sort((a,b)=>Math.abs(a.neff-edge.neff)-Math.abs(b.neff-edge.neff)||left(b)-left(a))[0];
  if(!selected)return {...no('The isolated edge matches, but we could not resolve a guided finite mode in the gap with appreciable power at the coated end. Closely spaced modes can be difficult to separate. Try a different cell count.'),...report};
  return {...report,p,n,stack,selected,resolvedField:true,leftPower:left(selected)};
}
