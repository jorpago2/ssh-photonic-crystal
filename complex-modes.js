// Guided modes continued from the real 1D spectrum at fixed vacuum wavelength.
// exp(i beta y - i omega t), z in periods. Complex numbers are [real, imaginary].
// The continuous state is [phi, s dphi/dz], as in physics.js.
import {period,tau} from './physics.js?v=9';

const zero=[0,0],one=[1,0];
const add=([a,b],[c,d])=>[a+c,b+d];
const sub=([a,b],[c,d])=>[a-c,b-d];
const mul=([a,b],[c,d])=>[a*c-b*d,a*d+b*c];
const scale=([a,b],t)=>[a*t,b*t];
const abs=([a,b])=>Math.hypot(a,b);
const norm2=([a,b])=>a*a+b*b;
const div=([a,b],[c,d])=>[(a*c+b*d)/(c*c+d*d),(b*c-a*d)/(c*c+d*d)];
const exp=([a,b])=>scale([Math.cos(b),Math.sin(b)],Math.exp(a));
const square=a=>mul(a,a);
function sqrt([a,b]){
  if(a===0&&b===0)return zero;
  const t=Math.sqrt((Math.hypot(a,b)+Math.abs(a))/2);
  if(a>=0)return [t,b/(2*t)];
  return [Math.abs(b)/(2*t),b<0?-t:t];
}
const norm=([u,v])=>Math.hypot(...u,...v);
const act=([a,b,c],[u,v])=>[add(mul(a,u),mul(b,v)),add(mul(c,u),mul(a,v))];

// Differentiate the boundary equation in either n_eff or the continuation
// parameter r, which multiplies all signed material extinction coefficients.
// This avoids subtracting nearly equal residuals when |Im n_eff| is tiny.
function stack(p,f,kappa,neff,r,alongLoss=false){
  const k=tau*f,te=p.pol==='TE',L=period(p);
  function medium(key){
    const loss=kappa[key]??0,n=[p[key],r*loss],eps=square(n);
    const de=alongLoss?mul(n,[0,2*loss]):zero;
    const s=te?div(one,eps):one,ds=te?scale(mul(square(s),de),-1):zero;
    const q2=scale(sub(eps,square(neff)),k*k);
    const dq2=scale(alongLoss?de:scale(neff,-2),k*k);
    return {eps,s,ds,q2,dq2,q:sqrt(q2)};
  }
  const h=medium('nh'),l=medium('nl'),c=medium('nc');
  const gamma=sqrt(scale(c.q2,-1)),dg=div(scale(c.dq2,-.5),gamma);
  const g=mul(c.s,gamma),dgState=add(mul(c.ds,gamma),mul(c.s,dg));
  const half=[[l,p.d1/(2*L)],[h,p.d2/L],[l,p.d3/(2*L)]];
  return {half,c,gamma,g,dg:dgState,k,te,neff};
}

// M = [a,b;c,a]. Use the series for sin(qt)/q and its derivative at q=0.
function layer({q,q2,dq2,s,ds},t,differentiate=false){
  const [x,y]=scale(q,t);
  let a,h,dh;
  if(Math.hypot(x,y)<.001){
    const v=scale(q2,t*t);
    a=add(one,mul(v,add([-.5,0],scale(v,1/24))));
    h=scale(add(one,mul(v,add([-1/6,0],scale(v,1/120)))),t);
    if(differentiate)dh=scale(add([-1/6,0],scale(v,1/60)),t**3);
  }else{
    a=[Math.cos(x)*Math.cosh(y),-Math.sin(x)*Math.sinh(y)];
    h=div([Math.sin(x)*Math.cosh(y),Math.cos(x)*Math.sinh(y)],q);
    if(differentiate)dh=div(sub(scale(a,t),h),scale(q2,2));
  }
  const b=div(h,s),c=scale(mul(s,mul(q2,h)),-1);
  if(!differentiate)return [a,b,c];
  const da=scale(mul(h,dq2),-t/2),dH=mul(dh,dq2);
  const db=div(sub(dH,mul(b,ds)),s);
  const dc=scale(add(mul(ds,mul(q2,h)),mul(s,add(mul(dq2,h),mul(q2,dH)))),-1);
  return [[a,b,c],[da,db,dc]];
}

function rightHalf(half,N){
  const reverse=half.slice().reverse(),parts=N%2?[...reverse]:[];
  for(let i=0;i<Math.floor(N/2);i++)parts.push(...half,...reverse);
  return parts;
}

// A finite mode starts at the symmetry plane. For a semi-infinite mode
// propagate the cladding state BACK by one period. It must reproduce itself
// times 1/zeta. This avoids subtractive cancellation in a small Bloch factor.
function boundary(s,N,parity){
  const {half,g,dg,gamma}=s;
  const matrices=half.map(([m,t])=>layer(m,N?t:-t,true));
  const parts=N?rightHalf(matrices,N):[...matrices,...matrices.slice().reverse()];
  let state=N?(parity==='even'?[one,zero]:[zero,one]):[one,g];
  let tangent=N?[zero,zero]:[zero,dg];
  let logScale=0;
  for(const [M,dM] of parts){
    const next=act(M,state),a=act(M,tangent),b=act(dM,state);
    const size=norm(next);
    // F and its derivative are divided by the same positive factor. Their
    // ratio is unchanged. No derivative of the numerical scaling is needed.
    state=[scale(next[0],1/size),scale(next[1],1/size)];
    tangent=[scale(add(a[0],b[0]),1/size),scale(add(a[1],b[1]),1/size)];
    if(!N)logScale+=Math.log(size);
  }
  const [u,v]=state,[du,dv]=tangent,sign=N?1:-1;
  const F=add(v,scale(mul(g,u),sign));
  const dF=add(dv,scale(add(mul(dg,u),mul(g,du)),sign));
  const residual=abs(F)/Math.hypot(1,...g);
  return {F,dF,residual,gamma,factor:N?null:div([Math.exp(-logScale),0],u)};
}

const guided=b=>b.gamma[0]>0&&(!b.factor||abs(b.factor)<1-1e-12);
function correct(evaluate,guess,r){
  let n=guess,best=null;
  for(let i=0;i<12;i++){
    const b=evaluate(n,r),step=div(b.F,b.dF);
    if(!Number.isFinite(abs(step))||!(n[0]>0))break;
    if(abs(step)<1e-10*Math.max(1,abs(n))&&guided(b)&&(!best||b.residual<best.residual))
      best={...b,n};
    // Take at least one Newton step even if the dimensionless mismatch is
    // already small. Its imaginary part may carry the entire attenuation.
    if(i>0&&b.residual<1e-10&&abs(step)<2e-14*Math.max(1,abs(n)))break;
    n=sub(n,step);
  }
  return best&&best.residual<2e-8?best:null;
}

export function solveComplexMode(p,f,N,seed,kappa){
  if(!Number.isInteger(N)||N<0||!(f>0)||!(seed?.x>0)||
      (N&&!['even','odd'].includes(seed.parity))||
      !['nh','nl','nc'].every(k=>Number.isFinite(kappa?.[k]??0)))
    throw Error('A real guided mode, finite extinction coefficients and a valid stack are required.');
  kappa=kappa??{};
  const evaluate=(n,r,alongLoss=false)=>boundary(stack(p,f,kappa,n,r,alongLoss),N,seed.parity);
  const start=[seed.x/f,0],loss=Math.max(...['nh','nl','nc'].map(k=>Math.abs(kappa[k]??0)));
  let root=correct(evaluate,start,0);
  if(!root||abs(sub(root.n,start))>1e-7)
    throw Error('The reference mode does not satisfy the decaying boundary conditions.');
  let r=0,dr=loss?Math.min(1,.01/loss):1,attempts=0;
  while(loss&&r<1){
    if(++attempts>256||dr<1e-8)
      throw Error('Could not follow this guided mode to the requested loss or gain. Reduce the extinction coefficient or move away from cutoff.');
    const nextR=Math.min(1,r+dr);
    // The implicit derivative dn/dr = -F_r/F_n predicts the same branch.
    const slope=div(evaluate(root.n,r,true).dF,root.dF);
    const move=scale(slope,r-nextR),prediction=add(root.n,move);
    const trial=correct(evaluate,prediction,nextR);
    // Limit curvature of each accepted step so a Newton iteration cannot
    // quietly jump to a distant root of the same parity.
    const allowance=.2*abs(move)+1e-8+1e-3*loss*(nextR-r);
    // A jump between opposite cladding square-root sheets can leave n_eff
    // nearly unchanged just above cutoff. Resolve that rotation in smaller steps.
    if(!trial||abs(sub(trial.n,prediction))>allowance||
        abs(sub(trial.gamma,root.gamma))>.75*Math.max(abs(trial.gamma),abs(root.gamma))){
      dr*=.5;continue;
    }
    root=trial;r=nextR;dr*=1.6;
  }
  return {neff:root.n,factor:root.factor,residual:root.residual,parity:seed.parity};
}

// q is proportional to Im(epsilon)|E|². For Hx the electric components
// are proportional to s*dHx/dz and i*k*n_eff*s*Hx, with a common constant.
// Keep coincident interface samples so jumps in absorbed power stay visible.
function sample(s,z,m,[u,v]){
  const intensity=s.te?norm2(v)+s.k*s.k*norm2(mul(s.neff,mul(m.s,u))):norm2(u);
  return [z,...u,m.eps[1]*intensity];
}

function traverse(s,parts,z,state,sign){
  const points=[];
  for(const [m,t] of parts){
    if(t===0)continue;
    for(let i=0;i<=64;i++){
      const dz=sign*t*i/64;
      points.push(sample(s,z+dz,m,act(layer(m,dz),state)));
    }
    state=act(layer(m,sign*t),state);
    z+=sign*t;
  }
  return {points,state};
}

function tail(s,z,state,sign){
  return Array.from({length:161},(_,i)=>{
    const d=1.5*i/160,a=exp(scale(s.gamma,-d));
    return sample(s,z+sign*d,s.c,state.map(v=>mul(a,v)));
  });
}

export function complexProfile(p,f,N,mode,kappa,count=7){
  const s=stack(p,f,kappa??{},mode.neff,1);
  let points;
  if(N){
    const parity=mode.parity==='even'?1:-1;
    const part=traverse(s,rightHalf(s.half,N),0,parity===1?[one,zero]:[zero,one],1);
    const a=part.state[0];
    const right=part.points.concat(tail(s,N/2,[a,scale(mul(s.g,a),-1)],1));
    points=right.slice(1).reverse().map(([z,u,v,q])=>[-z,parity*u,parity*v,q]).concat(right);
  }else{
    const initial=[one,s.g],end=initial.map(v=>mul(v,mode.factor));
    const cell=traverse(s,[...s.half,...s.half.slice().reverse()],1,end,-1).points.reverse();
    points=tail(s,0,initial,-1).reverse();
    let a=one;
    for(let i=0;i<count;i++){
      for(const [z,u,v,q] of cell)points.push([i+z,...mul(a,[u,v]),norm2(a)*q]);
      a=mul(a,mode.factor);
    }
  }
  let peak=0,power=0;
  for(const [,u,v,q] of points){
    peak=Math.max(peak,Math.hypot(u,v));power=Math.max(power,Math.abs(q));
  }
  if(!(peak>0)||!Number.isFinite(peak+power))throw Error('The field exceeded numerical range for this mode.');
  return points.map(([z,u,v,q])=>[z,u/peak,v/peak,power?q/power:0]);
}
