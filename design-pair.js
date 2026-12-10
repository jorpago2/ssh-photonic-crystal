import {sampleIndices} from './design-materials.js?v=54';
import {match,period,bisect} from './physics.js?v=9';
import {isolatedEdges} from './design-reference.js?v=54';
import {periodicStack,nodeCount,fieldStack} from './design-physics.js?v=2';

export const grid=(a,b,n)=>Array.from({length:n},(_,i)=>a+(b-a)*i/(n-1));
export const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
export function edgeAt(p,lambda,order){
 return isolatedEdges(p,lambda).find(e=>e.order===order);
}

// In a symmetric gap, write the field as the sum of two Bloch waves
// decaying from opposite ends. Reflection fixes their relative sign.
// Matching at the left half-spacer gives R(1-s ζ^N) = L(1+s ζ^N).
// This avoids powers of the growing transfer-matrix eigenvalue.
export function edgePair(p,lambda,n,edge){
 if(!edge)return null;
 p=sampleIndices(p,lambda);
 const f=period(p)/lambda,lo=Math.max(edge.low,p.nc),hi=edge.high;
 const pad=Math.max(2e-14,(hi-lo)*1e-11);
 function root(sign){
  const residual=t=>{
   const {right,left,factor}=match(p,f,t*f),r=sign*factor**n;
   return right*(1-r)-left*(1+r);
  };
  const a=lo+pad,b=hi-pad,fa=residual(a),fb=residual(b);
  if(!(fa*fb<0))return null;
  const x=bisect(residual,a,b,fa);
  return x>lo&&x<hi?x:null;
 }
 const S=root(1),A=root(-1);
 if(S==null||A==null)return null;
 const split=Math.abs(S-A);
 return {S,A,split,L:split>1e-12?lambda/(2000*split):null,isolated:edge.neff,ratio:Math.abs(edge.factor)};
}

export function pairedDesign(p,lambda,n,pair,even){
 if(!pair||pair.L==null)return null;
 const stack=periodicStack(p,n),neff=even?pair.S:pair.A;
 const level=nodeCount(p,stack,lambda,(pair.S+pair.A)/2)+(neff<Math.max(pair.S,pair.A)?1:0);
 if((level%2===1)!==even)return null;
 const {points,total}=fieldStack(p,stack,lambda,neff,{samples:64,tailSamples:160});
 const left=points.filter(([z])=>z<total/2-1e-8);
 const centre=even?points.reduce((a,b)=>Math.abs(a[0]-total/2)<Math.abs(b[0]-total/2)?a:b)[1]:0;
 const field=[...left,[total/2,centre],...left.slice().reverse().map(([z,v])=>[total-z,even?v:-v])];
 return {p,n,stack,selected:{neff,level,field,lambda},resolvedField:true};
}

export function edgeStencil(p,lambda,order){
 const h=lambda*.001;
 return [-2,-1,0,1,2].map(j=>({lambda:lambda+j*h,e:edgeAt(p,lambda+j*h,order)}));
}
export function curvature(lambda,indices){
 if(!indices.every(Number.isFinite))return null;
 const [a,b,,c,d]=indices.map(x=>x-indices[2]);
 return -lambda*1e13/299792458*(16*(b+c)-a-d)/(12*(lambda*.001)**2);
}
