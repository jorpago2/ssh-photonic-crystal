import {bisect,layer,tau,weight} from './physics.js?v=9';
import {unit,stack,length} from './design-asym-physics.js?v=43';

// Gauss-Legendre on each material interval. With beta^2 as the eigenvalue
// the scalar Sturm-Liouville weight is s, i.e. 1 for Ex, 1/n^2 for Hx.
const nodes=[
  [.1488743389816312,.2955242247147529],
  [.4333953941292472,.2692667193099963],
  [.6794095682990244,.2190863625159820],
  [.8650633666889845,.1494513491505806],
  [.9739065285171717,.0666713443086881]
];
const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));

function halfCells(p,f){
  const [a,b,[n,t],d,e]=stack(p);
  // March from both cuts towards the central spacer. Never propagate
  // a nearly vanishing Bloch field across the full evanescent cell.
  return [[a,b,[n,t/2]],[e,d,[n,t/2]]].map(side=>side.map(([index,w])=>{
    const panels=Math.max(1,Math.ceil(tau*f*p.nh*w/8)),points=[];
    for(let i=0;i<panels;i++)for(const [x,g] of nodes)for(const sign of [-1,1]){
      points.push([(i+(1+sign*x)/2)*w/panels,Math.sqrt(weight(p,index)*g*w/(2*panels))]);
    }
    return {index,w,points};
  }));
}

function bloch(p,f,lo,hi,sides,theta){
  const co=Math.cos(theta),si=theta===Math.PI?0:Math.sin(theta);
  const edgeDistance=theta===Math.PI?0:4*Math.cos(theta/2)**2;
  const mismatch=x=>{
    const [a,b,c,d]=unit(p,f,x);
    // det(M+I) = tr(M)+2 resolves small splittings near a folded band.
    return Math.abs(a+d+2)<1e-6 ? (a+1)*(d+1)-b*c-edgeDistance : a+d-2*co;
  };
  const x=theta===0?hi:theta===Math.PI?lo:bisect(mismatch,lo,hi);
  const [a,b,c,d]=unit(p,f,x);
  if(!(Math.abs(a+d-2*co)<2e-6))return null;
  // Null vector of M-exp(i theta)I using the better conditioned row.
  const initial=Math.hypot(a-co,si,b)>=Math.hypot(c,d-co,si)
    ?[b,0,co-a,si]:[co-d,si,c,0];
  const values=[],end=[];
  let norm=0;
  for(let side=0;side<2;side++){
    const dir=side?-1:1;
    let [u,v,r,s]=initial,z=-dir/2; // real and imaginary parts of field and slope
    if(side)[u,v,r,s]=[co*u-si*v,si*u+co*v,co*r-si*s,si*r+co*s];
    for(const {index,w,points} of sides[side]){
      for(const [t,g] of points){
        const [A,B]=layer(p,index,dir*t,f,x);
        const re=g*(A*u+B*r),im=g*(A*v+B*s);
        // z in periods is measured from the geometric midpoint of the cell.
        const alpha=theta*(z+dir*t),cs=Math.cos(alpha),sn=Math.sin(alpha);
        values.push(re*cs+im*sn,im*cs-re*sn);
        norm+=re*re+im*im;
      }
      const [A,B,C,D]=layer(p,index,dir*w,f,x);
      [u,v,r,s]=[A*u+B*r,A*v+B*s,C*u+D*r,C*v+D*s];
      z+=dir*w;
    }
    end.push([u,v,r,s]);
  }
  const jump=Math.hypot(...end[0].map((x,i)=>x-end[1][i]));
  if(!(jump<1e-5*(Math.hypot(...end[0])+Math.hypot(...end[1]))&&norm>0&&Number.isFinite(norm)))return null;
  norm=Math.sqrt(norm);
  for(let i=0;i<values.length;i++)values[i]/=norm;
  return values;
}

function loop(fields,stride){
  let angle=0,weakest=1;
  for(let j=stride;j<fields.length;j+=stride){
    const u=fields[j-stride],v=fields[j];
    let re=0,im=0;
    for(let k=0;k<u.length;k+=2){
      re+=u[k]*v[k]+u[k+1]*v[k+1];
      im+=u[k]*v[k+1]-u[k+1]*v[k];
    }
    weakest=Math.min(weakest,Math.hypot(re,im));
    angle-=Math.atan2(im,re);
  }
  // Real coefficients give u(-theta)=conj(u(theta)). At 0 and pi we
  // chose real total fields, hence u(-pi)=exp(i 2pi z)u(pi). This sews
  // the zone boundary exactly. The negative half contributes the same
  // phase as the positive half for the i<u|du> convention.
  return {angle:wrap(2*angle),weakest};
}

// First-band Zak phase in [0,2pi), referred to the fixed geometric cell
// midpoint. Refine the positive half-zone near the avoided crossing.
export function zakPhase(p,lambda,gap,steps=32){
  if(!gap||![gap.low,gap.high,gap.top].every(Number.isFinite)||
    !(gap.low<gap.high&&gap.high<gap.top&&lambda>0))return null;
  const f=length(p)/lambda,lo=f*gap.high,hi=f*gap.top;
  if(!(f>0&&Number.isFinite(f)&&hi>lo&&lo>0))return null;
  if(!Number.isInteger(steps)||steps<4||steps%2!==0)throw Error('Use an even half-zone sample count of at least four.');
  const sides=halfCells(p,f);
  let fields=[];
  for(let n=steps;n<=Math.max(512,steps);n*=2){
    const next=[];
    for(let j=0;j<=n;j++){
      const theta=Math.PI*(1-(1-j/n)**2);
      const u=(j%2===0&&fields[j/2])||bloch(p,f,lo,hi,sides,theta);
      if(!u)return null;
      next.push(u);
    }
    fields=next;
    const fine=loop(fields,1),coarse=loop(fields,2);
    const diff=wrap(fine.angle-coarse.angle);
    if(fine.weakest>.95&&coarse.weakest>.85&&Math.abs(diff)<.001){
      // The leading overlap discretization error is quadratic.
      const angle=wrap(fine.angle+diff/3);
      if(Math.abs(angle)<1e-10)return 0;
      if(Math.abs(Math.abs(angle)-Math.PI)<1e-10)return Math.PI;
      return angle<0?angle+tau:angle;
    }
  }
  return null;
}
