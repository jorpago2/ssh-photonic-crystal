import {act,bisect,cell,layer,period,spectrum,tau,weight} from './physics.js?v=9';

// At a mirror plane the cell matrix is [u,b;c,u]. In a stop band bc>0.
// Match both tangential fields directly, so a field node cannot produce a pole.
function tail(p,f,x,side){
  const [u,b,c]=cell(p,f,x);
  if(!(b*c>0))return null;
  const a=Math.sqrt(Math.abs(b)),d=Math.sqrt(Math.abs(c));
  const factor=1/(Math.abs(u)+a*d);
  if(!(factor>0&&factor<1))return null;
  return {state:[a,side*Math.sign(u)*Math.sign(b)*d],factor};
}

function determinant([a,b],[c,d]){
  const left=Math.hypot(a,b),right=Math.hypot(c,d);
  return (a/left)*(d/right)-(b/left)*(c/right);
}

// Propagate an even or odd state back from the modified gap centre to
// the reference plane. Dividing by cosh avoids overflow in thick spacers.
function centreState(p,f,x,t,parity){
  const q=tau*Math.sqrt(Math.max(0,x*x-(p.nl*f)**2));
  if(Math.abs(q*t)<20)return act(layer(p,p.nl,t,f,x),parity);
  const z=weight(p,p.nl)*q,h=Math.tanh(q*t);
  return act([1,h/z,h*z,1],parity);
}

export function interfaceEstimates(p,lambda,feature){
  const domain=feature.interfaceKind==='domain';
  if(!(lambda>0)||(!domain&&feature.interfaceKind!=='defect'))return [];
  if(domain&&p.d1===p.d3)return [];
  if(!domain&&(!Number.isFinite(feature.defect)||feature.defect<=0||feature.defect===p.d3))return [];

  // Exchanging the gaps translates the infinite crystal by half a period.
  // Both sides therefore have the same bands. Neither the outer cladding
  // nor the interface position enters this semi-infinite problem.
  const L=period(p),f=L/lambda,shifted={...p,d1:p.d3,d3:p.d1};
  const {bands,gaps}=spectrum(p,f),result=[];
  const t=domain?0:(p.d3-feature.defect)/(2*L);
  function match(x,parity){
    // Domain wall: the two half-spacers meet directly. Single defect:
    // reflection supplies the right tail for either parity at its centre.
    const left=tail(domain?p:shifted,f,x,1);
    const right=domain?tail(shifted,f,x,-1):left;
    if(!left||!right)return null;
    const target=domain?right.state:centreState(p,f,x,t,parity);
    return {error:determinant(left.state,target),leftFactor:left.factor,rightFactor:right.factor};
  }

  for(const gap of gaps){
    const order=bands.filter(b=>b.l.x>=gap.h.x-1e-9).length;
    const span=gap.h.x-gap.l.x;
    const pad=Math.max(16*Number.EPSILON*Math.max(1,gap.h.x),span*1e-13);
    const lo=gap.l.x+pad,hi=gap.h.x-pad;
    if(hi<=lo)continue;
    // Cluster samples near band edges. Resolve additional phase winding
    // when the modified spacer supports several oscillations.
    const samples=[];
    for(let j=1;j<=64;j++)samples.push(lo+(hi-lo)*Math.sin(Math.PI*j/128)**2);
    const q=x=>Math.sqrt(Math.max(0,(p.nl*f)**2-x*x));
    const q0=q(lo),dq=q0-q(hi),steps=Math.ceil(12*tau*Math.abs(t)*dq/Math.PI);
    if(steps>1e5)throw Error('The defect spans too many wavelengths. Reduce its thickness.');
    for(let j=1;j<steps;j++)samples.push(Math.sqrt((p.nl*f)**2-(q0-dq*j/steps)**2));
    if(steps>1&&lo<p.nl*f&&p.nl*f<hi)samples.push(p.nl*f);
    samples.sort((a,b)=>a-b);
    for(const parity of domain?[null]:[[1,0],[0,1]]){
      const error=x=>match(x,parity)?.error??NaN;
      let a=lo,fa=error(a);
      for(const b of samples){
        const fb=error(b);
        if(fb===0||fa*fb<0){
          const x=fb===0?b:bisect(error,a,b,fa),root=match(x,parity);
          if(root&&Math.abs(root.error)<1e-7){
            result.push({neff:x/f,leftFactor:root.leftFactor,rightFactor:root.rightFactor,order});
          }
        }
        a=b;fa=fb;
      }
    }
  }
  return result.sort((a,b)=>b.neff-a.neff);
}
