import {plotWavelengths} from './design-materials.js?v=54';
import {designBranch,withDimer} from './design-engine.js?v=54';
import {periodicStack,solveStack,fieldStack,nodeCount} from './design-physics.js?v=2';
import {isolatedEdges} from './design-reference.js?v=54';
import {period} from './physics.js?v=9';

export const grid = (lo,hi,n) => Array.from({length:n},(_,i)=>lo+(hi-lo)*i/(n-1));
const clamp = (x,lo,hi) => Math.max(lo,Math.min(hi,x));
const rms = a => Math.hypot(...a)/Math.sqrt(a.length);
export const edgeAt = (p,l,order) => isolatedEdges(p,l).find(e=>e.order===order && Math.abs(e.factor)<1);
export const edgeOrder = o => o.reference?.type==='edge' ? o.estimate?.order : null;

export function finiteModel(o,p) {
  const stack=p.d1===o.p.d1 ? withDimer(o.stack,p.d2,p.d3) : periodicStack(p,o.n);
  const length=o.stack.reduce((sum,a)=>sum+a.thickness,0);
  const mode=designBranch(p,stack,o.lambda,o.selected,length);
  if(!mode)return null;
  return {stack,mode,at:l=>l===o.lambda?mode:designBranch(p,stack,l,mode)};
}

// A close doublet can be unresolved in the full mode list. Only offer designs
// whose final branch can be selected again in the next tool.
export function selectable(o,p) {
  const model=finiteModel(o,p);
  if(!model)return null;
  if(nodeCount(p,model.stack,o.lambda,p.nc+1e-9)>80)return null;
  const selected=solveStack(p,model.stack,o.lambda).find(m=>m.level===o.selected.level);
  if(!selected)return null;
  const field=fieldStack(p,model.stack,o.lambda,selected.neff,{samples:64});
  if(!(field.quality>.99999))return null;
  return {p:{...p,f:period(p)/o.lambda},n:o.n,stack:model.stack,selected:{...selected,lambda:o.lambda,field:field.points}};
}

export function spectralPoint(at,l,key) {
  const m=at(l);
  if(!m)return null;
  if(key==='neff')return m.neff;
  const h=.001*l,side=[-2,-1,1,2].map(j=>at(l+j*h));
  if(side.some(x=>!x))return null;
  const [a,b,c,d]=side.map(x=>x.neff-m.neff);
  if(key==='ng')return m.neff-l*(a-8*b+8*c-d)/(12*h);
  return -l*1e13/299792458*(16*(b+c)-a-d)/(12*h*h);
}

// Search both dimensions, always retaining the input when it is admissible.
// The finite stage evaluates the isolated-edge design and also samples the
// whole box, since hybridization can displace an optimum substantially.
export function searchDimer(o,evaluate,seed) {
  const {d2min:a,d2max:b,d3min:c,d3max:d}=o;
  const cache=new Map();
  function trial(x,y) {
    if(x<a||x>b||y<c||y>d)return null;
    const key=x+'/'+y;
    if(cache.has(key))return cache.get(key);
    const p={...o.p,d2:x,d3:y},result=evaluate(p);
    const item=Number.isFinite(result?.error)?{p,...result}:null;
    cache.set(key,item);
    return item;
  }
  const ranked=()=>[...cache.values()].filter(Boolean).sort((u,v)=>u.error-v.error);
  if(Number.isFinite(o.p.d2)&&Number.isFinite(o.p.d3))trial(o.p.d2,o.p.d3);
  if(seed)trial(seed.p.d2,seed.p.d3);
  for(const x of grid(a,b,5))for(const y of grid(c,d,5))trial(x,y);
  let best=ranked()[0];
  if(!best)return [];
  for(let k=3;k<=7;k++){
    const dx=(b-a)/2**k,dy=(d-c)/2**k;
    for(const i of [-1,0,1])for(const j of [-1,0,1])
      trial(clamp(best.p.d2+i*dx,a,b),clamp(best.p.d3+j*dy,c,d));
    best=ranked()[0];
  }
  // A scalar signed residual admits a bracket. For several zero targets,
  // refine the joint least-squares fit using the two local sensitivities.
  if(best.vector?.length>1)refineZeros(best,trial,[a,b,c,d]);
  else if(Number.isFinite(best.signed)&&!(best.width>0)){
    let other=ranked().find(v=>v.signed*best.signed<0);
    for(let i=0;other&&i<28&&Math.min(Math.abs(best.signed),Math.abs(other.signed))>1e-8;i++){
      const mid=trial((best.p.d2+other.p.d2)/2,(best.p.d3+other.p.d3)/2);
      if(!mid)break;
      if(mid.signed*best.signed>0)best=mid;
      else other=mid;
    }
  }
  return ranked();
}

function refineZeros(best,trial,[a,b,c,d]){
  const dot=(u,v)=>u.reduce((s,x,i)=>s+x*v[i],0);
  for(let k=0;k<8&&best.error>1e-6;k++){
    const {d2:x,d3:y}=best.p,r=best.vector;
    const h=x+.01<=b ? .01 : -.01,g=y+.01<=d ? .01 : -.01;
    const u=trial(x+h,y)?.vector.map((v,i)=>(v-r[i])/h);
    const v=trial(x,y+g)?.vector.map((v,i)=>(v-r[i])/g);
    if(!u||!v)return;
    const A=dot(u,u),B=dot(u,v),C=dot(v,v),U=dot(u,r),V=dot(v,r),det=A*C-B*B;
    if(!(det>1e-12*A*C))return;
    let improved=null;
    for(let t=1;t>=1/64;t/=2){
      const q=trial(clamp(x+t*(B*V-C*U)/det,a,b),clamp(y+t*(B*U-A*V)/det,c,d));
      if(q&&q.error<best.error){improved=q;break;}
    }
    if(!improved)return;
    best=improved;
  }
}

// The usable interval must contain the operating wavelength. Neither missing
// solutions nor separated in-tolerance islands extend that interval.
export function contiguous(rows,target,tolerance){
  const mid=(rows.length-1)/2;
  const valid=r=>Number.isFinite(r.value)&&Math.abs(r.value-target)<=tolerance;
  if(!valid(rows[mid]))return {width:0,low:null,high:null};
  function end(step){
    let i=mid;
    while(rows[i+step]&&valid(rows[i+step]))i+=step;
    const a=rows[i],b=rows[i+step];
    if(!Number.isFinite(b?.value))return a.lambda;
    const limit=target+Math.sign(b.value-target)*tolerance;
    return a.lambda+(b.lambda-a.lambda)*(limit-a.value)/(b.value-a.value);
  }
  const low=end(-1),high=end(1);
  return {low,high,width:high-low};
}

const curve=(at,key,wavelengths)=>wavelengths.map(lambda=>({lambda,value:spectralPoint(at,lambda,key)}));
export function evaluate(o,at,dense=false){
  if(o.task==='bandwidth'){
    const span=o.window/2;
    const wavelengths=grid(o.lambda-span,o.lambda+span,dense?65:9);
    wavelengths[(wavelengths.length-1)/2]=o.lambda;
    const rows=curve(at,'D',wavelengths);
    const centre=rows[(rows.length-1)/2].value;
    if(centre==null)return null;
    const interval=contiguous(rows,o.targetD,o.tolerance);
    const miss=Math.abs(centre-o.targetD);
    return {...interval,rows,centre,signed:centre-o.targetD,error:interval.width>0?-interval.width:miss};
  }
  if(o.task==='zeros'){
    const vector=o.targets.map(l=>spectralPoint(at,l,'D'));
    if(vector.some(v=>!Number.isFinite(v)))return null;
    return {vector,error:rms(vector),signed:vector.length===1?vector[0]:null};
  }
  const value=spectralPoint(at,o.lambda,o.task==='groupIndex'?'ng':'neff');
  if(value==null)return null;
  const signed=value-o.target;
  return {value,signed,error:Math.abs(signed)};
}

// Require a sign change on a continuous, tracked branch. A small D alone
// is insufficient, and one observed crossing may serve at most one target.
export function verifyZeros(o,at){
  const {targets,window}=o;
  const lo=Math.min(o.lambda,targets[0]-window),hi=Math.max(o.lambda,targets.at(-1)+window);
  const samples=new Set([...grid(lo,hi,41),o.lambda]);
  for(const l of targets)grid(l-window,l+window,9).forEach((x,i)=>samples.add(i===4?l:x));
  const rows=curve(at,'D',[...samples].sort((a,b)=>a-b)),crossings=[];
  const centre=rows.findIndex(r=>r.lambda===o.lambda);
  for(const direction of [-1,1]){
    let lost=false;
    for(let i=centre;i>=0&&i<rows.length;i+=direction){
      if(rows[i].value==null)lost=true;
      if(lost)rows[i].value=null;
    }
  }
  let previous=null;
  for(const row of rows){
    if(row.value==null){previous=null;continue;}
    if(row.value===0)continue;
    if(previous&&previous.value*row.value<0){
      let a=previous,b=row,valid=true;
      for(let j=0;j<24&&b.lambda-a.lambda>1e-5;j++){
        const lambda=(a.lambda+b.lambda)/2,value=spectralPoint(at,lambda,'D');
        if(value==null){valid=false;break;}
        if(a.value*value>0)a={lambda,value};
        else b={lambda,value};
      }
      if(valid){
        const root=(a.lambda+b.lambda)/2,h=root*1e-4;
        const left=spectralPoint(at,root-h,'D'),right=spectralPoint(at,root+h,'D');
        if(left*right<0&&Math.min(Math.abs(left),Math.abs(right))>1e-6)crossings.push(root);
      }
    }
    previous=row;
  }
  const found=targets.map((l,i)=>{
    const low=i?(targets[i-1]+l)/2:-Infinity,high=i+1<targets.length?(targets[i+1]+l)/2:Infinity;
    return crossings.filter(x=>x>low&&x<=high&&Math.abs(x-l)<=window)
      .sort((a,b)=>Math.abs(a-l)-Math.abs(b-l))[0]??null;
  });
  return {rows,found,crossings};
}

export function designSpectrum(o){
  const order=edgeOrder(o);
  const isolated=order&&o.reference.matched;
  const semiAt=p=>l=>edgeAt(p,l,order);
  const semi=isolated?searchDimer(o,p=>evaluate(o,semiAt(p)))[0]:null;
  const ranked=searchDimer(o,p=>{
    const model=finiteModel(o,p);
    return model&&evaluate(o,model.at);
  },semi);
  const reason=semi?null:isolated?'No decaying solution in the selected gap covered the required wavelengths.':
    'The selected mode has no matched single-edge reference. We searched the finite waveguide directly.';
  let seed=null;
  if(semi){
    const model=finiteModel(o,semi.p);
    if(model)seed=evaluate(o,model.at,true);
    if(o.task==='bandwidth')Object.assign(semi,evaluate(o,semiAt(semi.p),true));
  }
  const candidates=ranked.slice(0,4);
  for(const p of [o.p,semi?.p]){
    const c=ranked.find(v=>v.p.d2===p?.d2&&v.p.d3===p?.d3);
    if(c&&!candidates.includes(c))candidates.push(c);
  }
  let best=null,missed=Infinity;
  for(const c of [...candidates,...ranked.slice(4)]){
    if(best&&!candidates.includes(c))break;
    const design=selectable(o,c.p);
    if(!design)continue;
    const {at}=finiteModel(o,c.p),final=evaluate(o,at,true);
    if(!final)continue;
    if(o.task==='zeros')Object.assign(final,verifyZeros(o,at));
    const missing=final.found?.filter(x=>x==null).length??0;
    if(!best||missing<missed||(missing===missed&&final.error<best.final.error)){
      best={...design,semi,seed,reason,final};
      missed=missing;
    }
  }
  if(!best)return {noDesign:true,reason:'No selectable finite mode could be tracked in the specified design range. Try a wider thickness range or a narrower wavelength interval.'};
  if(['indexDesign','groupIndex'].includes(o.task)){
    const key=o.task==='groupIndex'?'ng':'neff',ls=plotWavelengths(best.p,o.lambda,.05,31,key==='ng' ? .002 : 0);
    best.final.rows=curve(finiteModel(o,best.p).at,key,ls);
  }
  return best;
}
