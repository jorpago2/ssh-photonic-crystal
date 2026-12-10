import {act,layer,period,spectrum,tau,traceK,weight} from '../physics.js?v=9';
import {amplitudeRatio,dimerRoot} from '../design-dimer.js?v=36';

// Plot the same F as in the derivation. The first interval has 0 < q_h d₂ < π.
// The lower endpoint can be the light line, where tanh(γd₃)/γ tends to d₃.
function firstInterval(p,lambda,root){
  const k=tau/lambda,{nh,nl,d2,d3}=p;
  const low=Math.max(nl,Math.sqrt(Math.max(0,nh*nh-(lambda/(2*d2))**2)));
  const lightLine=k*d2*Math.sqrt((nh-nl)*(nh+nl))<Math.PI;
  const s=weight(p,nh)/weight(p,nl);
  const samples=new Set();
  if(lightLine)samples.add(nl);
  if(root)samples.add(root.neff);
  for(let i=1;i<320;i++){
    const n=low+(nh-low)*Math.sin(Math.PI*i/640)**2;
    if(n>low&&n<nh)samples.add(n);
  }
  return [...samples].sort((a,b)=>a-b).map(n=>{
    const q=k*Math.sqrt((nh-n)*(nh+n)),g=k*Math.sqrt((n-nl)*(n+nl));
    const v=s*q,h=g?Math.tanh(g*d3)/g:d3;
    return [n,1/Math.tan(q*d2)-(v*v-g*g)*h/(2*v)];
  });
}

// The half-cell eigensolver resolves both parities even when the gap closes.
// Preserve the exact zone-edge coordinates rather than taking acos at ±1.
function firstBands(p,f){
  const pair=spectrum(p,f).bands.slice(0,2);
  const [upper,lower]=pair;
  const gap=upper?.l.k===1&&lower?.h.k===1
    ? (p.d1===p.d3?0:(upper.l.x-lower.h.x)/f) : null;
  const bands=pair.map(({l,h})=>{
    const samples=[];
    for(let i=0;i<=120;i++){
      const x=l.x+(h.x-l.x)*Math.sin(Math.PI*i/240)**2;
      const edge=i===0?l.k:i===120?h.k:undefined;
      samples.push([edge??traceK(p,f,x),x/f]);
    }
    return samples[0][0]>samples.at(-1)[0]?samples.reverse():samples;
  });
  return {bands,gap};
}

// Work from the known field at each outer face of the dimer. This avoids
// amplifying roundoff by propagating an unwanted exponential across a long
// gap or through many cells. Distances inside the cell are in nm.
function matchedField(p,lambda,L,root,ratio){
  const {d1,d2,d3,nh,nl}=p,{gamma:g,neff}=root;
  const entrance=[1,weight(p,nl)*g],a=-Math.exp(-g*d3);
  const film=z=>act(layer(p,nh,z,1/lambda,neff/lambda),entrance)[0];
  const left=film(d2),right=a*film(-d2);
  const gap=z=>(left*Math.sinh(g*(d3-z))+right*Math.sinh(g*z))/Math.sinh(g*d3);
  const cell=[];
  function sample(start,width,value){
    for(let j=0;j<64;j++){
      const z=width*j/64;
      cell.push([(start+z)/L,value(z)]);
    }
  }
  const half=d1/2;
  sample(0,half,z=>Math.exp(g*(z-half)));
  sample(half,d2,film);
  sample(half+d2,d3,gap);
  sample(half+d2+d3,d2,z=>a*film(z-d2));
  sample(L-half,half,z=>a*Math.exp(g*z));

  const field=[];
  for(let j=-128;j<0;j++)field.push([j/128,Math.exp(g*(L*j/128-half))]);
  // Keep the formal solution at and beyond closure for comparison. Only
  // ratio < 1 is a normalizable mode at this termination.
  for(let m=0;m<6;m++){
    const scale=(-ratio)**m;
    for(const [z,y] of cell)field.push([m+z,scale*y]);
  }
  field.push([6,ratio**6*cell[0][1]]);
  const peak=field.reduce((max,[,y])=>Math.max(max,Math.abs(y)),0);
  return field.map(([z,y])=>[z,y/peak]);
}

export function solveDimer(input,lambda){
  const p={...input,nc:input.nl,linked:true};
  if(!(p.nh>p.nl&&p.nl>0&&p.d1>0&&p.d2>0&&p.d3>0&&lambda>0))
    throw new RangeError('Use positive thicknesses and wavelength, with the film index above the spacer index.');
  const L=period(p),f=L/lambda,root=dimerRoot(p,lambda,1);
  const result={p,lambda,L,f,root,ratio:null,winding:null,depth:null,field:[],
    residual:firstInterval(p,lambda,root),...firstBands(p,f)};
  if(!root)return result;
  const ratio=amplitudeRatio(root,p.d1);
  return {...result,ratio,
    winding:p.d1===p.d3?null:Number(p.d1<p.d3),
    depth:p.d1<p.d3?1/(root.gamma*(p.d3-p.d1)):null,
    field:matchedField(p,lambda,L,root,ratio)};
}
