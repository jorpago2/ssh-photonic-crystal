import {atLambda,sweep} from './dispersion2d-run.js?v=54';
import {matchGeometry} from './design2d-match.js?v=49';

// Two guard samples on each side give every target wavelength a centred
// five-point derivative. The band includes both endpoints and its centre.
export function plan2D({band,step}){
  if(!(Number.isFinite(band)&&band>=0&&Number.isFinite(step)&&step>0))
    throw Error('Use a nonnegative bandwidth and a positive wavelength step, both in nm.');
  const half=band===0?0:Math.max(1,Math.ceil(band/(2*step)-1e-12));
  if(half>48)throw Error('Increase the wavelength step or reduce the band. At most 97 target wavelengths are supported.');
  const spacing=half?band/(2*half):step;
  return {points:2*half+5,span:(2*half+4)*spacing,step:spacing,inBandPoints:2*half+1};
}

const limits={d1:[10,10000],d2:[10,10000],d3:[10,10000],height:[50,1e6]};
const dimensions=v=>Object.fromEntries(Object.keys(limits).map(k=>[k,v[k]*1000]));
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi));
const maxAbs=a=>Math.max(...a.map(Math.abs));
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);

// A local linear estimate only proposes the next geometry. For a trial error
// bound, each wavelength defines a slab |error + gradient · move| <= bound.
// Project onto these slabs and the dimension bounds, keeping the best proposal.
// The actual mode solves below always determine whether the design improves.
function propose(errors,gradients,ranges){
  let move=ranges.map(()=>0),score=maxAbs(errors),low=0;
  const norms=gradients.map(g=>dot(g,g));
  for(let iter=0;iter<26;iter++){
    const bound=(low+score)/2,x=move.slice();
    for(let pass=0;pass<24;pass++){
      let changed=false;
      gradients.forEach((g,i)=>{
        const e=errors[i]+dot(g,x);
        if(!norms[i]||Math.abs(e)<=bound)return;
        const scale=(e-clamp(e,-bound,bound))/norms[i];
        for(let j=0;j<x.length;j++)x[j]=clamp(x[j]-scale*g[j],...ranges[j]);
        changed=true;
      });
      if(!changed)break;
    }
    const predicted=maxAbs(errors.map((e,i)=>e+dot(gradients[i],x)));
    if(predicted>bound+1e-10*Math.max(1,bound))low=bound;
    if(predicted<score){score=predicted;move=x;}
  }
  return move;
}

export async function fit2D({session,method,v,material='constant',linked=false,centre,index,goal,onProgress}){
  const {target,tolerance,budget,bounds={}}=goal;
  const {points,span}=plan2D(goal),lambda=1000*v.lambda;
  if(!Number.isFinite(target)||!Number.isFinite(tolerance)||tolerance<0)
    throw Error('Specify a finite dispersion target and a nonnegative tolerance.');
  if(!['eim','vector'].includes(method)||!centre?.modes?.[index])
    throw Error('Select a reference mode from the chosen 2D solver.');
  if(!Number.isInteger(budget)||budget<1)throw Error('The geometry budget must be a positive integer.');
  if(!(lambda-span/2>=200&&lambda+span/2<=1e6))
    throw Error('Keep all wavelength samples, including the two extra points on each side, within 200 to 1,000,000 nm.');
  for(const end of [lambda-span/2,lambda+span/2])atLambda(v,end,material,linked);
  // Evaluation alone ignores any inactive limits left in the form.
  const keys=budget===1?[]:Object.keys(bounds),base=dimensions(v);
  if(!keys.length&&budget>1)throw Error('Select at least one dimension to vary.');
  for(const k of keys){
    const range=bounds[k];
    if(!Object.hasOwn(limits,k)||!Array.isArray(range)||range.length!==2||
       !range.every(Number.isFinite)||range[0]>=range[1]||range[0]<limits[k][0]||range[1]>limits[k][1])
      throw Error('Check the lower and upper limits for '+k+' in nm.');
    if(!(base[k]>=range[0]-1e-9&&base[k]<=range[1]+1e-9))
      throw Error('Include the starting value of '+k+' within its design limits.');
  }
  const history=[],seen=new Set();
  let best=null,initial=null;
  const done=()=>history.length>=budget||best?.score<=tolerance;
  const errors=rows=>rows.filter(r=>r.inBand).map(r=>r.D-target);
  async function evaluate(d){
    const signature=keys.map(k=>d[k].toPrecision(12)).join(',');
    if(done()||seen.has(signature))return null;
    seen.add(signature);
    const trial=history.length+1,record={trial,...d,score:null,D:null,neff:null,overlap:null,reason:''};
    const progress=p=>onProgress?.({trial,budget,bestScore:best?.score??null,...p});
    progress({lambda,done:0,total:points});
    try{
      let settings={...v},result=centre,i=index;
      if(best){
        const previous=best.centre.modes[best.index];
        for(const k of keys)settings[k]=d[k]/1000;
        settings.target=previous.neff;
        if(method==='eim')settings.family=previous.polarization;
        settings=atLambda(settings,lambda,material,linked);
        result=await session.solve(settings);
        const match=matchGeometry(best.centre,best.index,result);
        record.overlap=match.overlap??null;
        if(match.index<0)throw Error(match.reason||'The reference mode could not be identified.');
        i=match.index;
      }
      const {rows,warnings}=await sweep({session,method,v:settings,material,linked,centre:result,index:i,
        span,points,onProgress:progress});
      rows.forEach((r,j)=>{r.inBand=j>=2&&j<points-2;});
      const missing=rows.find(r=>!Number.isFinite(r.neff)||(r.inBand&&!Number.isFinite(r.D)));
      if(missing){
        const reason=rows.find(r=>r.reason&&r.target!==null)?.reason;
        throw Error('The mode was lost within the wavelengths needed for the centred derivatives. '+(reason||missing.derivativeNote));
      }
      const residuals=errors(rows),score=maxAbs(residuals),mid=rows[(points-1)/2];
      Object.assign(record,{score,D:mid.D,neff:mid.neff});
      if(!best||score<best.score){
        best={...record,v:settings,centre:result,index:i,rows,warnings};
        initial??=best;
      }
      history.push(record);
      return residuals;
    }catch(error){
      if(error.name==='AbortError'||!best)throw error;
      record.reason=error.message||'The mode calculation failed.';
      history.push(record);
      return null;
    }
  }

  await evaluate(base);
  // Keep the first perturbations small enough to recognize the same field
  // across a long array. Rescale each variable by its own local search radius.
  const radius=keys.map(k=>Math.min(.025*base[k],(bounds[k][1]-bounds[k][0])/5));
  while(!done()&&radius.some(x=>x>1e-7)){
    const pivot=dimensions(best.v),startScore=best.score,offset=errors(best.rows);
    const gradients=offset.map(()=>keys.map(()=>0));
    const ranges=keys.map((k,j)=>bounds[k].map(b=>clamp((b-pivot[k])/radius[j],-3,3)));
    const opposite=[];
    for(let j=0;j<keys.length&&!done();j++){
      const k=keys[j],[lo,hi]=ranges[j],sign=hi>=-lo?1:-1;
      for(const direction of [sign,-sign]){
        const move=clamp(direction,lo,hi);
        if(Math.abs(move)<1e-10)continue;
        const response=await evaluate({...pivot,[k]:clamp(pivot[k]+move*radius[j],...bounds[k])});
        if(!response)continue;
        gradients.forEach((g,i)=>{g[j]=(response[i]-offset[i])/move;});
        if(direction===sign)opposite.push({...pivot,[k]:clamp(pivot[k]-sign*radius[j],...bounds[k])});
        break;
      }
    }
    if(done())break;
    const move=propose(offset,gradients,ranges),candidate={...pivot};
    keys.forEach((k,j)=>{candidate[k]=clamp(pivot[k]+move[j]*radius[j],...bounds[k]);});
    await evaluate(candidate);
    if(best.score>=startScore)for(const d of opposite)await evaluate(d);
    keys.forEach((k,j)=>{
      const moved=Math.abs(best[k]-pivot[k])>=radius[j];
      const factor=best.score>=startScore ? .5 : moved ? 1.25 : .8;
      radius[j]=Math.min(radius[j]*factor,(bounds[k][1]-bounds[k][0])/2);
    });
  }
  return {best,initial,history,met:best.score<=tolerance};
}
