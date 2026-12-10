import {dimerRoot} from './design-dimer.js?v=36';
import {weight} from './physics.js?v=9';
import {atWavelength} from './design-materials.js?v=45';

const sum=a=>a.reduce((x,y)=>x+y,0);
export const offsets=[-2,-1,0,1,2];
export const step=l=>.001*l;
export function curvature(l,y){
  const [a,b,c,d,e]=y.map(v=>v-y[2]);
  return -l*1e13/299792458*(-a+16*b-30*c+16*d-e)/(12*step(l)**2);
}
export function resonance(o,l){
  const p=atWavelength(o.p,l,o.material);
  if(p.nc!==p.nl||!(p.d1<p.d3))throw Error('Match the cladding to the spacer and choose d₁ < d₃ for a decaying periodic tail.');
  const root=dimerRoot(p,l,1);
  if(!root)throw Error('The first dimer resonance is absent at '+Number(l.toFixed(3))+' nm. Shorten the wavelength interval.');
  return {...root,p,l};
}

// Differentiate the dimer condition q d₂ − atan2(2v,(v²−γ²)tanh(γd₃)/γ) = 0.
// Within each wavelength sample the material indices stay fixed.
export function filmSlope({p,l,neff:n,gamma:g}){
  const k=2*Math.PI/l,q=k*Math.sqrt(p.nh**2-n*n),r=weight(p,p.nh)/weight(p,p.nl);
  const v=r*q,dq=-k*k*n/q,dg=k*k*n/g,T=Math.tanh(g*p.d3),h=T/g;
  const dh=dg*(p.d3*(1-T*T)-h)/g;
  const x=(v*v-g*g)*h,dx=2*(v*r*dq-g*dg)*h+(v*v-g*g)*dh;
  return -q/(p.d2*dq-(2*x*r*dq-2*v*dx)/(x*x+4*v*v));
}

// A finite sequence of custom spacers is followed by an infinite periodic tail.
// w[m] contains the normalized reference-plane intensity, including the first
// dimer of the tail. Subsequent intensities form an exact geometric series.
export function distribution(root,prefix,tail=root.p.d1){
  const {p,gamma:g}=root;
  if(!(tail>0&&tail<p.d3)||prefix.some(d=>!(d>0&&Number.isFinite(d))))
    throw Error('All spacers must be positive and the final repeating spacer must be thinner than d₃.');
  const log=[0];
  for(const d of prefix)log.push(log.at(-1)+2*g*(d-p.d3));
  const peak=Math.max(...log),v=log.map(x=>Math.exp(x-peak)),r=Math.exp(2*g*(tail-p.d3));
  if(!(r<1))throw Error('The periodic tail is too close to the localization threshold.');
  const Z=sum(v.slice(0,-1))+v.at(-1)/(1-r),w=v.map(x=>x/Z);
  const count=1/(sum(w.slice(0,-1).map(x=>x*x))+w.at(-1)**2/(1-r*r));
  return {w,r,count,peak:log.indexOf(peak)+1,prefix,tail};
}
export function intensity(s,i){
  return i<s.w.length?s.w[i]:s.w.at(-1)*s.r**(i-s.w.length+1);
}
export function sameWidth(root,count){
  const d=root.p.d3+Math.log((count-1)/(count+1))/(2*root.gamma);
  return d>0&&d<root.p.d3?d:null;
}

// In low-index layers the entrance state is a single exponential. The spacer
// integrals telescope with the cladding. Inside the dimer use the oscillatory
// film solution from each outside face and both boundary values in the gap.
export function fieldParts({p,l,neff,gamma:g}){
  const q=2*Math.PI/l*Math.sqrt(p.nh**2-neff**2);
  const b=-Math.exp(-g*p.d3),v=weight(p,p.nl)*g/(weight(p,p.nh)*q);
  const left=x=>Math.cos(q*x)+v*Math.sin(q*x);
  const right=x=>b*(Math.cos(q*x)-v*Math.sin(q*x));
  const a=left(p.d2),c=right(p.d2);
  const sinhRatio=x=>Math.exp(g*(x-p.d3))*(-Math.expm1(-2*g*x))/(-Math.expm1(-2*g*p.d3));
  const gap=x=>a*sinhRatio(p.d3-x)+c*sinhRatio(x);
  return {b,left,right,gap};
}
export function moments(root){
  const {p,gamma:g}=root,{b,left,right,gap}=fieldParts(root);
  // Composite midpoint quadrature only inside one dimer, dimensions in nm.
  const n=Math.max(1024,Math.ceil(80*g*p.d3));
  let film=0,inner=0,fourth=0;
  for(let i=0;i<n;i++){
    const u=(i+.5)/n,a=left(p.d2*u)**2,c=right(p.d2*u)**2,h=gap(p.d3*u)**2;
    film+=(a+c)*p.d2/n;
    inner+=h*p.d3/n;
    fourth+=((a*a+c*c)*p.d2+h*h*p.d3)/n;
  }
  const low=inner+(1-b*b)/(2*g),C1=film+low,C2=fourth+(1-b**4)/(4*g);
  const highPower=film*weight(p,p.nh),power=highPower+low*weight(p,p.nl);
  return {widthPerDimer:C1*C1/C2/1000,filmFraction:highPower/power,
    claddingScale:weight(p,p.nl)/(2*g*power),C1,C2};
}
export function spectrum(o,l=o.lambda){
  const roots=offsets.map(i=>resonance(o,l+i*step(l)));
  return {l,roots,S:roots.map(filmSlope),D:curvature(l,roots.map(x=>x.neff))};
}
export function response(spec,prefix,tail,sigma=1,common=0,shown=36){
  const {l,roots,S}=spec,states=roots.map(r=>distribution(r,prefix,tail)),s=states[2];
  const count=Math.max(shown,prefix.length+Math.ceil(-38/Math.log(Math.max(...states.map(x=>x.r)))));
  if(count>200000)throw Error('The decay length is too large to resolve the sensitivity. Reduce the tail spacing.');
  let normD=0;
  const samples=[];
  for(let i=0;i<count;i++){
    const w=intensity(s,i),dn=S[2]*w,dD=curvature(l,states.map((x,j)=>S[j]*intensity(x,i)));
    normD+=dD*dD;
    if(i<shown)samples.push({m:i+1,envelope:Math.sqrt(w/Math.max(...s.w)),w,dn,dD});
  }
  const rms=(v,shared)=>sigma*Math.sqrt((1-common)*v+common*shared**2);
  return {...s,samples,sigmaN:rms(S[2]**2/s.count,S[2]),sigmaD:rms(normD,curvature(l,S))};
}

// Match the participation number by choosing the periodic tail of each plateau.
// M equal spacers yield M+1 equal-amplitude dimers. With x=r/(1-r),
// Npart=(M+1+x)^2/(M+1+x^2/(1+2x)).
export function tailForWidth(root,count,m){
  if(count<=m+1)return null;
  let lo=0,hi=root.p.d3;
  const prefix=Array(m).fill(hi);
  for(let j=0;j<52;j++){
    const mid=(lo+hi)/2;
    if(distribution(root,prefix,mid).count<count)lo=mid;
    else hi=mid;
  }
  return lo>=10&&lo<=800&&Math.abs(distribution(root,prefix,lo).count-count)<1e-7*count?lo:null;
}

export function envelopeOverlap(a,b){
  const n=Math.max(a.w.length,b.w.length);
  let inner=0;
  for(let i=0;i<n;i++)inner+=Math.sqrt(intensity(a,i)*intensity(b,i));
  inner+=Math.sqrt(intensity(a,n)*intensity(b,n))/(1-Math.sqrt(a.r*b.r));
  return Math.min(1,inner**2);
}
