import {dimerRoot} from './design-dimer.js?v=54';
import {weight} from './physics.js?v=9';
import {atWavelength} from './design-materials.js?v=54';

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
  // Compare accumulated lengths before multiplying by gamma. An exact tie
  // between two entrances must not change as we sweep the wavelength.
  const lengths=[0];
  for(const d of prefix)lengths.push(lengths.at(-1)+(d-p.d3));
  const top=Math.max(...lengths),tol=8*Number.EPSILON*(sum(prefix)+prefix.length*p.d3);
  const peaks=lengths.flatMap((x,i)=>top-x<=tol?[i+1]:[]);
  const v=lengths.map(x=>Math.exp(2*g*(x-top))),logR=2*g*(tail-p.d3),r=Math.exp(logR);
  const Z=sum(v.slice(0,-1))+v.at(-1)/(-Math.expm1(logR)),w=v.map(x=>x/Z);
  const count=1/(sum(w.slice(0,-1).map(x=>x*x))+w.at(-1)**2/(-Math.expm1(2*logR)));
  return {w,r,logR,count,peak:peaks[0],peaks,prefix,tail};
}
export function intensity(s,i){
  return i<s.w.length?s.w[i]:s.w.at(-1)*s.r**(i-s.w.length+1);
}
export function sameWidth(root,count){
  return tailForWidth(root,count,0);
}
export function sampledEnvelope(s,shown){
  const peak=Math.max(...s.w);
  return Array.from({length:shown},(_,i)=>{
    const w=intensity(s,i);
    return {m:i+1,envelope:Math.sqrt(w/peak),w};
  });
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
// Beyond the prefix each wavelength contributes a geometric sequence rᵢ^k.
// Their Gram matrix is Gᵢⱼ = 1/(1-rᵢrⱼ). Projecting out sequence t leaves
// Gᵢⱼ multiplied by fᵢ fⱼ, with fᵢ=(rᵢ-rₜ)/(1-rᵢrₜ). Repeating this gives
// the infinite squared norm as five squares. This avoids both truncation
// near delocalization and cancellation in the expanded quadratic form.
function tailNorm(l,S,states){
  const rates=states.map(s=>s.logR);
  let a=states.map((s,i)=>S[i]*s.w.at(-1)),norm=0;
  for(const t of rates){
    const b=a.map((v,i)=>v/(-Math.expm1(rates[i]+t)));
    norm+=(-Math.expm1(2*t))*curvature(l,b)**2;
    a=b.map((v,i)=>{
      const x=rates[i];
      const delta=x>t?-Math.exp(x)*Math.expm1(t-x):Math.exp(t)*Math.expm1(x-t);
      return v*delta;
    });
  }
  return norm;
}
export function response(spec,prefix,tail,sigma=1,common=0,shown=36){
  const {l,roots,S}=spec,states=roots.map(r=>distribution(r,prefix,tail)),s=states[2];
  let normD=tailNorm(l,S,states);
  const samples=sampledEnvelope(s,shown);
  for(let i=0;i<Math.max(prefix.length,shown);i++){
    const dD=curvature(l,states.map((x,j)=>S[j]*intensity(x,i)));
    if(i<prefix.length)normD+=dD*dD;
    if(i<shown)Object.assign(samples[i],{dn:S[2]*samples[i].w,dD});
  }
  const rms=(v,shared)=>sigma*Math.sqrt((1-common)*v+common*shared**2);
  return {...s,samples,sigmaN:rms(S[2]**2/s.count,S[2]),sigmaD:rms(normD,curvature(l,S))};
}

// Match the participation number by choosing the periodic tail of each plateau.
// M equal spacers yield M+1 equal-amplitude dimers. With x=r/(1-r),
// Npart=(M+1+x)^2/(M+1+x^2/(1+2x)).
export function tailForWidth(root,count,m){
  let lo=10,hi=Math.min(800,root.p.d3);
  if(hi<=lo)return null;
  const prefix=Array(m).fill(root.p.d3);
  const width=d=>distribution(root,prefix,d).count;
  // Include both fabrication limits. The upper endpoint is open only at
  // d₃, where an infinite periodic tail is no longer normalizable.
  const tol=32*Number.EPSILON*count,min=width(lo);
  if(Math.abs(count-min)<=tol)return lo;
  if(count<min)return null;
  if(hi<root.p.d3){
    const max=width(hi);
    if(Math.abs(count-max)<=tol)return hi;
    if(count>max)return null;
  }
  for(let j=0;j<64;j++){
    const mid=(lo+hi)/2;
    if(mid===lo||mid===hi)break;
    const n=width(mid);
    if(n===count)return mid;
    if(n<count)lo=mid;
    else hi=mid;
  }
  const best=hi<root.p.d3&&Math.abs(width(hi)-count)<Math.abs(width(lo)-count)?hi:lo;
  return Math.abs(width(best)-count)<1e-7*count?best:null;
}

export function envelopeOverlap(a,b){
  const n=Math.max(a.w.length,b.w.length);
  let inner=0;
  for(let i=0;i<n;i++)inner+=Math.sqrt(intensity(a,i)*intensity(b,i));
  inner+=Math.sqrt(intensity(a,n)*intensity(b,n))/(-Math.expm1((a.logR+b.logR)/2));
  return Math.min(1,inner**2);
}
