import {sampleIndices} from './design-materials.js?v=54';
import {bisect,tau,weight} from './physics.js?v=9';

// Matched exterior (nc = nl), identical films. All lengths are in nm.
// In the growing/decaying spacer basis a film has diagonal entries
// a,d = cos(q d2) ± (r - 1/r) sin(q d2)/2, r = s_l gamma/(s_h q).
// The dimer returns the growing cladding field to the same basis vector
// when a exp(gamma d3) + d exp(-gamma d3) = 0. Unit determinant then
// gives the signed cell multiplier -exp[gamma (d1 - d3)]. The other
// possibility, sin(q d2) = 0, grows into the crystal and is excluded.
export function amplitudeRatio(root,d1){
  return Math.exp(root.gamma*(d1-root.limit));
}

export function dimerRoot(p,lambda,order){
  const {nh,nl,d2,d3}=sampleIndices(p,lambda);
  if(!(nh>nl&&nl>0&&lambda>0&&d2>0&&d3>0) ||
     !Number.isSafeInteger(order)||order<1||order%2===0)return null;
  const k=tau/lambda, max=k*d2*Math.sqrt((nh-nl)*(nh+nl));
  const lo=(order-1)*Math.PI/2,hi=Math.min(lo+Math.PI,max);
  if(!(hi>lo&&Number.isFinite(max)))return null;
  const s=weight(p,nh)/weight(p,nl);

  // For t = q d2 the resonance reads
  // cot(t) = (1/r - r) tanh(gamma d3)/2.
  // Its right side increases with t. There is at most one solution on
  // m pi < t < (m+1) pi, corresponding to gap 2m+1. Use the continuous
  // arccot phase and the light-line limit to avoid poles and 0/0.
  const gamma=t=>Math.sqrt((max-t)*(max+t))/d2;
  function phase(t){
    if(t===0)return -Math.PI;
    const g=gamma(t),h=g?Math.tanh(g*d3)/g:d3;
    const v=s*t/d2;
    return t-lo-Math.atan2(2*v,(v*v-g*g)*h);
  }
  if(phase(hi)<=0)return null;
  const g=gamma(bisect(phase,lo,hi));
  const neff=Math.hypot(nl,g/k);
  return neff>nl&&neff<nh?{order,neff,gamma:g,limit:d3}:null;
}

export function dimerRoots(p,lambda){
  const roots=[];
  for(let order=1;;order+=2){
    const root=dimerRoot(p,lambda,order);
    if(!root)return roots;
    roots.push(root);
  }
}
