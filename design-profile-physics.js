import {resolvedMode} from './design-boundary-field.js?v=34';
import {period,layer,mul,cell,bisect} from './physics.js?v=9';
import {envelopeLevels,measuredEnvelope,envelopeRms,predictEnvelope} from './design-envelope.js?v=37';
import {solveStack,fieldStack} from './design-physics.js?v=2';
import {designBranch} from './design-engine.js?v=37';
import {recoverSpectrum} from './design-joint.js?v=34';

const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const length=stack=>stack.reduce((sum,a)=>sum+a.thickness,0);
export const gaps=stack=>stack.filter(a=>a.kind==='spacer').slice(1,-1).map(a=>a.thickness);
export function withGaps(stack,values) {
  let i=0;
  return stack.map((a,j)=>a.kind==='spacer'&&j>0&&j<stack.length-1 ? {...a,thickness:values[i++]} : a);
}
export function centers(stack) {
  let z=0;
  const x=[];
  for(const a of stack) {
    if(a.kind==='dimer gap')x.push((z+a.thickness/2)/1000);
    z+=a.thickness;
  }
  return x;
}

export function exactMode(p,stack,lambda,mode) {
  if(!mode)return null;
  const gamma=2*Math.PI/lambda*Math.sqrt(mode.neff**2-p.nc**2);
  if(!(gamma>0))return null;
  const {points,quality}=fieldStack(p,stack,lambda,mode.neff,{samples:64,padding:14/(period(p)*gamma),tailSamples:192});
  if(quality<=.99999&&stack[0].kind==='coating')return resolvedMode(p,stack,lambda,mode);
  return quality>.99999 ? {level:mode.level,neff:mode.neff,lambda,field:points} : null;
}

// During a local adjustment, keep the same node count and require field
// overlap. Re-solve the accepted geometry with the mode picker's solver.
export function tuneGaps(o,seed,score,step,passes=4) {
  let best=seed;
  for(let k=0;k<passes;k++){
    const delta=step*.6**k;
    const count=gaps(best.stack).length;
    for(let i=-1;i<count;i++){
      const base=best;
      for(const sign of [-1,1]){
        const ds=gaps(base.stack).map((d,j)=>i<0||j===i?clamp(d+sign*delta,o.min,o.max):d);
        const stack=withGaps(base.stack,ds);
        const mode=designBranch(o.p,stack,o.lambda,base.selected,length(base.stack));
        const selected=exactMode(o.p,stack,o.lambda,mode);
        if(!selected)continue;
        const trial=score(stack,selected);
        if(trial.loss<best.loss)best=trial;
      }
    }
  }
  if(best===seed)return seed;
  const mode=solveStack(o.p,best.stack,o.lambda).find(m=>m.level===best.selected.level);
  const selected=exactMode(o.p,best.stack,o.lambda,mode);
  if(!selected)return seed;
  const checked=score(best.stack,selected);
  return checked.loss<seed.loss?checked:seed;
}

function reference(o) {
  if(o.n<2)throw Error('Use at least two dimers.');
  if(!(o.min>0&&o.max>=o.min&&Number.isFinite(o.max)))throw Error('Enter positive spacer limits in increasing order.');
  const saved=o.preliminary?.data;
  const p=saved?.p||o.reference?.p||o.p,edge=saved?.estimate||o.estimate;
  if(Math.abs(p.nc-p.nl)>1e-8||!edge?.factor||!(edge.neff>p.nc))
    throw Error('Match the cladding to the spacer and select a finite mode in a gap with an isolated edge solution.');
  const levels=envelopeLevels(p,o.lambda,o.stack,edge.neff);
  const compareBoth=saved&&o.task==='family'&&o.referenceType!=='finite';
  if(!compareBoth&&!levels.includes(o.selected?.level))
    throw Error('Select one of the guided branches next to the isolated edge index (mode orders '+levels.join(' or ')+').');
  const gamma=2*Math.PI/o.lambda*Math.sqrt(edge.neff**2-p.nl**2);
  const neutral=p.d1-Math.log(Math.abs(edge.factor))/gamma;
  return {p,edge,levels:saved&&o.task!=='family'?[o.selected.level]:levels,gamma,neutral:Math.abs(neutral-p.d3)<1e-10*p.d3?p.d3:neutral};
}

function candidates(o,stack,levels) {
  const all=solveStack(o.p,stack,o.lambda);
  return all.filter(m=>levels.includes(m.level)).map(m=>exactMode(o.p,stack,o.lambda,m)).filter(Boolean);
}

// All widths are amplitude FWHM in micrometres. Work in log amplitude
// so a very small target on a distant dimer does not underflow a ratio.
export function logShape(o,z) {
  const x=2*Math.abs(z-o.center)/o.width;
  if(o.shape==='algebraic')return -o.exponent*Math.log1p(Math.expm1(Math.LN2/o.exponent)*x);
  if(o.shape==='double'){
    const a=-Math.LN2*x*x,b=Math.log(o.ratio)-Math.LN2*(2*(z-o.second)/o.width)**2;
    return Math.max(a,b)+Math.log1p(Math.exp(-Math.abs(a-b)));
  }
  const order=o.shape==='exponential'?1:o.shape==='super'?o.order:2;
  return -Math.LN2*x**order;
}
export function targetAt(o,x) {
  const logs=x.map(z=>logShape(o,z)),peak=Math.max(...logs);
  return logs.map(a=>Math.exp(a-peak));
}

export function physicalSeed(o,ref) {
  const {p,edge,neutral,gamma}=ref;
  const body=2*p.d2+p.d3,ds=[];
  let z=centers(o.stack)[0],limited=0;
  for(let i=1;i<o.n;i++){
    // The spacer also moves the next sample. Solve the ratio and the
    // physical position together, then propagate from the actual position.
    const error=d=>gamma*(d-neutral)-logShape(o,z+(body+d)/1000)+logShape(o,z);
    let best=o.min,roots=[],a=o.min,fa=error(a);
    for(let j=1;j<=128;j++){
      const b=j===128?o.max:o.min+(o.max-o.min)*j/128,fb=error(b);
      if(Math.abs(fb)<Math.abs(error(best)))best=b;
      if(fa===0)roots.push(a);
      else if(fb===0||Math.sign(fa)!==Math.sign(fb))roots.push(fb===0?b:bisect(error,a,b,fa));
      a=b;fa=fb;
    }
    const previous=ds.at(-1)??p.d1;
    if(roots.length)best=roots.sort((a,b)=>Math.abs(a-previous)-Math.abs(b-previous))[0];
    else if(Math.abs(error(best))>1e-9)limited++;
    ds.push(best);
    z+=(body+best)/1000;
  }
  const stack=withGaps(o.stack,ds),x=centers(stack),target=targetAt(o,x);
  return {stack,x,target,predicted:predictEnvelope(p,o.lambda,stack,edge),limited};
}

// Interpolate the half-amplitude crossings around the largest sampled
// peak. An open lobe at either end has no measurable two-sided FWHM.
export function peakWidth(x,y) {
  const i=y.indexOf(Math.max(...y)),half=y[i]/2;
  function crossing(step) {
    for(let j=i;j+step>=0&&j+step<y.length;j+=step){
      const k=j+step;
      if(y[k]<=half)return x[j]+(x[k]-x[j])*(half-y[j])/(y[k]-y[j]);
    }
    return null;
  }
  const left=crossing(-1),right=crossing(1);
  return {peak:x[i],width:left===null||right===null?null:right-left};
}

function assess(o,stack,selected) {
  const x=centers(stack),target=targetAt(o,x),actual=measuredEnvelope(selected.field,stack);
  return {stack,selected,x,target,actual,loss:envelopeRms(actual,target)};
}

function retune(o,best) {
  if(!o.spectral)return best;
  // recoverSpectrum uses the initial dimer samples while proposing a
  // spectral correction. Re-evaluate the moving physical target before
  // accepting that correction.
  const proposal=recoverSpectrum(o,best),joint={...proposal.joint};
  if(!joint.after||proposal.stack===best.stack)return {...best,joint};
  const trial=assess(o,proposal.stack,proposal.selected);
  const m=joint.after;
  const loss=Math.hypot(trial.loss/(o.envelopeScale??.05),m.score/(o.jointDScale??o.spectral.dispersionScale??1),
    o.spectral.targetIndex==null?0:(m.neff-o.spectral.targetIndex)/(o.spectral.indexScale??.001));
  if(joint.before&&loss>=joint.before.loss)
    return {...best,joint:{before:joint.before,after:joint.before,reason:'The dimer change did not improve the combined error at the new physical positions.'}};
  joint.after={...m,rms:trial.loss,loss};
  return {...trial,joint};
}

export function runProfile(o,profileIndex=0) {
  const ref=reference(o),seed=o.preliminary?.data.variants[profileIndex]??physicalSeed(o,ref);
  const initialMode=candidates(o,seed.stack,ref.levels).sort((a,b)=>
    Number(b.level===o.selected?.level)-Number(a.level===o.selected?.level));
  if(!initialMode.length)return {noDesign:true,seed};
  const initial=assess(o,seed.stack,initialMode[0]);
  let best=initial;
  if(o.refine) {
    const step=Math.min((o.max-o.min)/4,.35/ref.gamma);
    const score=(stack,mode)=>assess(o,stack,mode);
    const starts=[];
    // A broad finite mode often gives a better starting point than a
    // single-edge solution dominated by the opposite termination.
    for(const offset of [0,2,4]){
      const d=clamp(ref.neutral+offset*step,o.min,o.max);
      const stack=withGaps(o.stack,Array(o.n-1).fill(d));
      for(const m of candidates(o,stack,ref.levels))starts.push(score(stack,m));
    }
    const alternatives=ref.levels.map(level=>starts.filter(s=>s.selected.level===level).sort((a,b)=>a.loss-b.loss)[0]);
    for(const start of [...initialMode.map(m=>score(seed.stack,m)),...alternatives]){
      if(!start)continue;
      const improved=tuneGaps(o,start,score,step,6);
      if(improved.loss<best.loss)best=improved;
    }
  }
  best=retune(o,best);
  const p={...o.p,d2:best.stack[1].thickness,d3:best.stack[2].thickness};
  return {...best,p,n:o.n,seed,initial:{x:initial.x,actual:initial.actual,loss:initial.loss,neff:initial.selected.neff,level:initial.selected.level}};
}

export function logTail(m,p,q,m0) {
  const x=Math.log1p(m/m0);
  return -p*x-q*Math.log1p(x);
}

export function classifyTail(o,ref) {
  const {p,edge,neutral,gamma}=ref;
  const raw=m=>neutral+(logTail(m+1,o.power,o.logPower,o.offset)-logTail(m,o.power,o.logPower,o.offset))/gamma;
  const spacing=m=>clamp(raw(m),o.min,o.max);
  const limit=clamp(neutral,o.min,o.max);
  // For p>0, q>=0 the required spacers approach the neutral spacing
  // monotonically from below. A finite clipped prefix leaves the exponents
  // unchanged. A limit at the lower bound makes the whole tail uniform.
  const regime=limit<neutral?'exponential':limit>neutral?'growing':
    o.min>=neutral?'constant':'power';
  const summable=regime==='exponential'||(regime==='power'&&
    (o.power>.5||(o.power===.5&&o.logPower>.5)));
  // If both gaps coincide, the primitive lattice has just one film.
  // A doubled-cell trace of -2 then hides an interior propagating band.
  const uniform=limit===p.d3;
  const q={...p,d1:limit},L=period(q),f=L/o.lambda,x=f*edge.neff;
  const t=uniform?mul(layer(q,p.nl,p.d3/L,f,x),layer(q,p.nh,p.d2/L,f,x)):cell(q,f,x);
  const trace=(t[0]+t[3])/2;
  const band=Math.abs(trace)<1-1e-7?'interior':Math.abs(trace)>1+1e-7?'gap':'threshold';
  const bic=summable&&band==='interior'&&edge.neff>p.nc;
  const ds=Array.from({length:o.n-1},(_,m)=>spacing(m));
  const clipped=ds.filter((d,i)=>d!==raw(i)).length;
  const stack=withGaps(o.stack,ds);
  const tail=[];
  let log=0;
  for(let m=0;m<=1023;m++){
    if(m<32||m%8===7)tail.push({m,log:log/Math.LN10});
    log+=gamma*(spacing(m)-neutral);
  }
  return {regime,summable,band,bic,uniform,trace,limit,neutral,clipped,stack,tail,edgeIndex:edge.neff};
}

export function runAlgebraic(o) {
  const ref=reference(o),theory=o.preliminary?.data.theory??classifyTail(o,ref);
  const selected=candidates(o,theory.stack,ref.levels).find(m=>m.level===o.selected.level);
  const base={theory,stack:theory.stack,p:o.p,n:o.n};
  if(!selected)return {...base,noDesign:true};
  return {...base,selected,predicted:predictEnvelope(ref.p,o.lambda,theory.stack,ref.edge),
    actual:measuredEnvelope(selected.field,theory.stack)};
}
