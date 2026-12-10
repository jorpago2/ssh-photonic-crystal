import {sampleIndices,sampleStack,hasDispersion,plotWavelengths} from './design-materials.js?v=54';
import {bisect} from './physics.js?v=9';
import {nodeCount,periodicStack,fieldStack} from './design-physics.js?v=2';
import {measuredEnvelope} from './design-envelope.js?v=37';
import {edgeAt,edgeOrder,finiteModel,grid,searchDimer,selectable} from './design-spectrum-core.js?v=54';

export const guidanceLimit='The inverse light-line cutoff search requires fixed indices. With dispersive materials, select localization only or use the cutoff wavelength sweep.';

// For fixed material indices the number of guided modes decreases with
// wavelength. Count modes just above the light line, independently of any
// field-overlap test. Extrapolate in cladding decay constant to zero.
export function lightLineCutoff(p,stack,level,lambda){
  if(hasDispersion(p))throw Error(guidanceLimit);
  if(level===1&&stack.every(a=>a.index>=p.nc))return null;
  function threshold(offset){
    const guided=l=>nodeCount(p,stack,l,p.nc+offset)>=level;
    if(!guided(lambda))return null;
    let lo=lambda,hi=lambda;
    for(let i=0;i<32&&guided(hi);i++)hi*=1.5;
    if(guided(hi))return null;
    for(let i=0;i<44;i++){
      const mid=(lo+hi)/2;
      if(guided(mid))lo=mid;
      else hi=mid;
    }
    return (lo+hi)/2;
  }
  const a=threshold(1e-9),b=threshold(1e-11);
  return a==null||b==null?null:b+(b-a)/9;
}

// Follow the same Sturm level up to cutoff, where the growing cladding
// tail makes comparison with the operating-wavelength field unreliable.
function levelIndex(p,stack,l,level){
  [p,stack]=sampleStack(p,stack,l);
  const lo=p.nc+1e-9,hi=p.nh-1e-10;
  const side=x=>nodeCount(p,stack,l,x)>=level?1:-1;
  return side(lo)>0&&side(hi)<0?bisect(side,lo,hi,1):null;
}

// Loss of an edge root alone does not establish a light-line cutoff.
function isolatedCutoff(p,order,lambda){
  let lo=lambda,hi=lambda,m=edgeAt(p,lo,order);
  if(!m)return null;
  for(let i=0;i<60;i++){
    hi*=1.1;
    const next=edgeAt(p,hi,order);
    if(!next)break;
    lo=hi;m=next;
  }
  if(lo===hi)return null;
  for(let i=0;i<35;i++){
    const mid=(lo+hi)/2,next=edgeAt(p,mid,order);
    if(next){lo=mid;m=next;}
    else hi=mid;
  }
  return m.neff-p.nc<1e-5?lo:null;
}

const gamma=(p,l,m)=>2*Math.PI/l*Math.sqrt(m.neff**2-p.nl**2);
const matched=p=>Math.abs(p.nc-p.nl)<1e-8;
const ratio=(p,l,order)=>{
  const m=edgeAt(p,l,order);
  return m?Math.abs(m.factor):null;
};
function followsMatchedLaw(p,l,m){
  p=sampleIndices(p,l);
  return matched(p)&&m&&m.neff>p.nl&&
    Math.abs(Math.log(Math.abs(m.factor))-gamma(p,l,m)*(p.d1-p.d3))<1e-7;
}

// For matched cladding a change of spacer multiplies the field ratio by
// exp(gamma * delta d1). Verify the branch and the predicted ratio directly.
// For a different cladding solve the full edge matching problem in d1.
function setRatio(o,p,order){
  const {localLambda:l,ratioTarget:t,d1min:a,d1max:b}=o;
  const sampled=sampleIndices(p,l);
  if(matched(sampled)){
    const ref={...sampled,d1:Math.min(p.d1,p.d3/2)},m=edgeAt(ref,l,order);
    if(followsMatchedLaw(ref,l,m)){
      const d1=p.d3+Math.log(t)/gamma(ref,l,m);
      if(d1<a||d1>b)return null;
      const q={...p,d1},r=ratio(q,l,order);
      if(r!=null&&Math.abs(r-t)<1e-6)return q;
    }
  }
  let prev=null;
  const roots=[];
  for(const x of [...new Set([...grid(a,b,25),...(p.d1>=a&&p.d1<=b?[p.d1]:[])])].sort((x,y)=>x-y)){
    const r=ratio({...p,d1:x},l,order);
    if(r==null){prev=null;continue;}
    if(Math.abs(r-t)<1e-8)roots.push(x);
    if(prev&&(prev.r-t)*(r-t)<0){
      let lo=prev.x,hi=x;
      for(let j=0;j<35;j++){
        const mid=(lo+hi)/2,v=ratio({...p,d1:mid},l,order);
        if(v==null)break;
        if((v-t)*(prev.r-t)>0)lo=mid;
        else hi=mid;
      }
      const mid=(lo+hi)/2,v=ratio({...p,d1:mid},l,order);
      if(v!=null&&Math.abs(v-t)<1e-6)roots.push(mid);
    }
    prev={x,r};
  }
  roots.sort((x,y)=>Math.abs(x-p.d1)-Math.abs(y-p.d1));
  return roots.length?{...p,d1:roots[0]}:null;
}

function localCheck(o,p,order){
  const l=o.localLambda,h=.001*l,t=o.ratioTarget;
  const modes=[l-h,l,l+h].map(x=>edgeAt(p,x,order));
  if(modes.some(m=>!m))return null;
  const [a,b,c]=modes.map(m=>Math.abs(m.factor));
  if(Math.abs(b-t)>1e-6||(a-t)*(c-t)>=0)return null;
  return {ratio:b,depth:-1/Math.log(b),increasing:c>a,
    matchedLaw:modes.every((m,i)=>followsMatchedLaw(p,l+(i-1)*h,m))};
}

function penetrationSweep(o,p,order){
  return plotWavelengths(p,o.localLambda,.2,41).map(lambda=>{
    const m=edgeAt(p,lambda,order);
    return {lambda,value:m?Math.abs(m.factor):null,neff:m?.neff??null};
  });
}

export function isolatedPenetration(o){
  if(o.limit!=='localization')throw Error('A finite guidance cutoff requires a cell count and a guided mode.');
  const {order,d1min,d1max,localLambda,ratioTarget}=o;
  if(!Number.isInteger(order)||order<1)throw Error('Choose a positive bandgap number.');
  if(!(localLambda>0&&ratioTarget>0&&ratioTarget<1&&d1min>=10&&d1max<=800&&d1max>=d1min))
    throw Error('Check the threshold wavelength, amplitude ratio and allowed spacers.');
  // The range midpoint breaks ties if more than one spacer solves the
  // boundary condition. No pre-existing finite guide selects the gap.
  const p=setRatio(o,{...o.p,d1:(d1min+d1max)/2},order);
  const localization=p&&localCheck(o,p,order);
  if(!localization)throw Error('No crossing of the requested amplitude ratio was found in this gap within the spacer range. Try another gap, wavelength or spacing interval.');
  return {p,order,localLambda,ratioTarget,localization,threshold:edgeAt(p,localLambda,order),
    operating:edgeAt(p,o.lambda,order)??null,ratios:penetrationSweep(o,p,order)};
}

export function designCutoff(o){
  const order=edgeOrder(o),local=o.limit!=='guidance',guide=o.limit!=='localization';
  const fail=reason=>({noDesign:true,reason});
  if(guide&&hasDispersion(o.p))throw Error(guidanceLimit);
  if(local&&!order)return fail('Choose a finite mode in the same gap as a decaying semi-infinite edge mode. A bulk mode has no isolated-edge penetration length.');
  if(guide&&o.selected.level===1&&o.stack.every(a=>a.index>=o.p.nc))
    return fail('For this index profile the fundamental finite mode has no long-wavelength guidance cutoff. Choose a higher-order mode.');
  const geometry=p=>local?setRatio(o,p,order):p;
  const metric=(p,cutoff)=>cutoff==null?null:{p,cutoff,signed:cutoff-o.guideLambda,error:Math.abs(cutoff-o.guideLambda)};
  let semi=null,seed=null,ranked=[];
  if(guide){
    if(order)semi=searchDimer(o,p=>{
      const q=geometry(p);
      return q&&metric(q,isolatedCutoff(q,order,o.lambda));
    })[0]??null;
    const evaluate=q=>{
      if(!q||!finiteModel(o,q))return null;
      const cutoff=lightLineCutoff(q,periodicStack(q,o.n),o.selected.level,o.lambda);
      return local&&cutoff<=o.localLambda?null:metric(q,cutoff);
    };
    if(semi)seed=evaluate(semi.p);
    ranked=searchDimer(o,p=>evaluate(geometry(p)),semi);
  }else{
    const prior=o.preliminary?.data;
    if(prior&&(order!==prior.order||o.localLambda!==prior.localLambda||o.ratioTarget!==prior.ratioTarget||
       ['pol','nh','nl','nc','d2','d3'].some(k=>o.p[k]!==prior.p[k])||
       !(prior.p.d1>=o.d1min&&prior.p.d1<=o.d1max)))
      return fail('Keep the isolated spacer and choose a finite branch in its gap. Recalculate the isolated edge if you change the target or materials.');
    const p=prior?{...o.p,d1:prior.p.d1}:geometry(o.p);
    if(p)ranked=[{p}];
  }
  for(const candidate of ranked){
    const {p,cutoff}=candidate;
    const localization=local?localCheck(o,p,order):null;
    if(local&&!localization)continue;
    const design=selectable(o,p);
    if(!design)continue;
    const final={cutoff,localization};
    if(local){
      final.ratios=penetrationSweep(o,p,order);
      // The finite mode can be guided but delocalized. Show the finite
      // index at this wavelength, without assigning it a Bloch multiplier.
      final.localIndex=levelIndex(p,design.stack,o.localLambda,o.selected.level);
      if(final.localIndex!=null){
        const field=fieldStack(...sampleStack(p,design.stack,o.localLambda),o.localLambda,final.localIndex,{samples:64});
        if(field.quality>.99999)final.envelope=measuredEnvelope(field.points,design.stack);
      }
    }
    if(guide){
      const lo=Math.min(o.lambda,.9*cutoff),hi=1.03*cutoff;
      final.indices=grid(lo,hi,31).map(lambda=>({lambda,
        value:levelIndex(p,design.stack,lambda,o.selected.level)}));
    }
    return {...design,semi,seed,final};
  }
  return fail(local?
    'No design in the search retained the selected finite mode and crossed the requested cell ratio. Try a wider spacer range or a different penetration threshold.':
    'No finite light-line crossing was resolved for this mode within the search. Try another mode or a wider dimer range.');
}
