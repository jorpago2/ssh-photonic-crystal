import {act,bisect,layer,period,tau,weight} from './physics.js?v=9';
import {nodeCount} from './design-physics.js?v=2';

export function guidedRange(p,stack,lambda,low=0,high=Infinity){
  const lo=Math.max(p.nc+1e-9,low),hi=Math.min(Math.max(...stack.map(a=>a.index))-1e-10,high);
  if(!(hi>lo))return [];
  const count=x=>nodeCount(p,stack,lambda,x);
  const first=count(hi)+1,last=count(lo),modes=[];
  if(last-first>=80)throw Error('More than 80 modes lie in the search interval. Reduce the stack size.');
  for(let level=first;level<=last;level++)
    modes.push({level,neff:bisect(x=>count(x)>=level?1:-1,lo,hi,1)});
  return modes;
}

export function guidedLevel(p,stack,lambda,level){
  const lo=p.nc+1e-9,hi=Math.max(...stack.map(a=>a.index))-1e-10;
  const side=x=>nodeCount(p,stack,lambda,x)>=level?1:-1;
  if(!(hi>lo)||side(lo)<0||side(hi)>0)return null;
  return {level,neff:bisect(side,lo,hi,1)};
}

// For a surface state the field at the stack midpoint can be exponentially
// small. Join the two cladding solutions where their normalized states agree
// best, keeping amplitudes logarithmic during each transfer.
export function resolvedMode(p,stack,lambda,mode){
  const L=period(p),f=L/lambda,x=mode.neff*f;
  const gamma=tau*Math.sqrt(mode.neff**2-p.nc**2)/lambda;
  const slope=weight(p,p.nc)*gamma*L;
  const advance=(a,d,v)=>act(layer(p,a.index,d/L,f,x),v);
  const z=[0];
  for(const a of stack)z.push(z.at(-1)+a.thickness);
  function walk(dir){
    const states=[];
    let i=dir===1?0:stack.length,v=[1,dir*slope],log=0;
    for(;;){
      const norm=Math.hypot(...v);
      if(!(norm>0&&Number.isFinite(norm)))return null;
      log+=Math.log(norm);
      v=v.map(a=>a/norm);
      states[i]={v,log};
      const a=stack[dir===1?i:i-1];
      if(!a)return states;
      v=advance(a,dir*a.thickness,v);
      i+=dir;
    }
  }
  const left=walk(1),right=walk(-1);
  if(!left||!right)return null;
  let join=0,residual=Infinity,sign=1;
  for(let i=0;i<z.length;i++){
    const [a,b]=left[i].v,[c,d]=right[i].v,error=Math.abs(a*d-b*c);
    if(error<residual){join=i;residual=error;sign=Math.sign(a*c+b*d);}
  }
  if(!(residual<1e-6))return null;
  const field=[],power=[];
  let peak=0;
  for(let i=0;i<stack.length;i++){
    const a=stack[i],forward=i<join,states=forward?left:right;
    const state=states[forward?i:i+1];
    const scale=(forward?1:sign)*Math.exp(state.log-states[join].log);
    // Composite Simpson quadrature, resolving both fringes and evanescent tails.
    const q=tau*Math.sqrt(Math.abs(a.index**2-mode.neff**2))/lambda;
    const n=2*Math.max(32,Math.ceil(5*q*a.thickness));
    if(n>20000)return null;
    let sum=0;
    for(let j=0;j<=n;j++){
      const t=a.thickness*j/n;
      const y=scale*advance(a,forward?t:t-a.thickness,state.v)[0];
      if(!Number.isFinite(y))return null;
      peak=Math.max(peak,Math.abs(y));
      if(!i||j)field.push([z[i]+t,y]);
      sum+=y*y*(!j||j===n?1:j%2?4:2);
    }
    // The common prefactor in the longitudinal Poynting flux cancels.
    power.push(weight(p,a.index)*sum*a.thickness/(3*n));
  }
  const a=field[0][1],b=field.at(-1)[1];
  const tails=[a,b].map(y=>weight(p,p.nc)*y*y/(2*gamma));
  const total=power.reduce((s,v)=>s+v,tails[0]+tails[1]);
  if(!(total>0&&Number.isFinite(total)))return null;
  for(let i=1;i<=128;i++){
    const t=1.5*L*i/128,e=Math.exp(-gamma*t);
    field.unshift([-t,a*e]);
    field.push([z.at(-1)+t,b*e]);
  }
  return {...mode,lambda,field:field.map(([z,y])=>[z,y/peak]),power:power.map(v=>v/total),
    tails:tails.map(v=>v/total),residual};
}
