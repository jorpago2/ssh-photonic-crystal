import {period} from './physics.js?v=9';
import {indicesAt,rangeOf} from './material-laws.js?v=57';

const indices=['nh','nl','nc'];
const lengths=['d1','d2','d3','height','lambda'];
export const parameters={
 d1:'Intercell spacer d₁ (nm)',d2:'Film thickness d₂ (nm)',d3:'Intracell gap d₃ (nm)',
 delta:'Dimerization Δ/Λ',height:'Height h (nm)',n:'Unit cells N',
 lambda:'Wavelength λ (nm)',f:'Normalized frequency Λ/λ',
 nh:'Film index',nl:'Spacer index',nc:'Cladding index'
};
export function keysFor(view){
 return ['d1','d2','d3',...(view==='2d'?['height']:['delta']),
   ...(['finite','2d'].includes(view)?['n']:[]),'lambda',...(view==='2d'?[]:['f']),
   'nh','nl',...(view==='bulk'?[]:['nc'])];
}
export function currentValue({p,v,n,key}){
 if(v)return v[key]*(lengths.includes(key)?1000:1);
 if(key==='n')return n;
 if(key==='lambda')return period(p)/p.f;
 if(key==='delta')return (p.d3-p.d1)/(4*period(p));
 return p[key];
}

// Keep both sides independent. A cutoff on one side must not hide the other.
export function directions(values,reference){
 const lower=[],upper=[];
 values.forEach((value,i)=>{
   if(value<reference)lower.push(i);
   if(value>reference)upper.push(i);
 });
 return [lower.reverse(),upper];
}

export function sampleValues(key,lo,hi,count,ref){
 if(!Number.isFinite(lo)||!Number.isFinite(hi)||hi<=lo)throw Error('Enter a start value below the end value.');
 if(key==='n'&&(!Number.isInteger(lo)||!Number.isInteger(hi)||lo<1||hi>40))
   throw Error('Use integer cell counts from 1 to 40.');
 if(!Number.isInteger(count)||count<2||count>501)throw Error('Choose between 2 and 501 points, including both endpoints.');
 if(key==='n'&&count>hi-lo+1)throw Error('Reduce the point count to avoid repeating the same number of cells.');
 const values=Array.from({length:count},(_,i)=>{
   const x=i===count-1?hi:lo+(hi-lo)*i/(count-1);
   if(key==='n')return Math.round(x);
   return Math.abs(x-ref)<=16*Number.EPSILON*Math.max(1,Math.abs(ref))?ref:x;
 });
 if(values.some((x,i)=>!Number.isFinite(x)||i&&x<=values[i-1]))throw Error('Increase the range or reduce the point count.');
 return values;
}

function check(q,n,bulk=false){
 if(!Number.isInteger(n)||n<1||n>40)throw Error('Use 1 to 40 complete cells.');
 if(!['nh','nl',...(bulk?[]:['nc'])].every(k=>q[k]>=1&&q[k]<=4.2))throw Error('Indices must lie between 1 and 4.2.');
 if(q.nh<=q.nl||!bulk&&q.nh<=q.nc)throw Error('The film index must exceed the spacer and cladding indices.');
}
function applyIndex(q,key,value){
 if(!indices.includes(key))return;
 // Replace only the swept material. Do not edit the source or its library.
 if(q.materials){
   q.materials={...q.materials};
   delete q.materials[key];
 }
 if(key==='nc')q.linked=false;
 q[key]=value;
}
export function compatibleAxes(a,b){
 return a!==b&&!(a==='lambda'&&b==='f'||a==='f'&&b==='lambda');
}
function coordinates(key,x,keyY,y){
 if(!keyY)return {[key]:x};
 if(!compatibleAxes(key,keyY))throw Error('Choose two independent parameters.');
 if(!Number.isFinite(y))throw Error('Enter a finite value for the second parameter.');
 return {[key]:x,[keyY]:y};
}

export function planarAt({p,n=1,key,keyY,hold,view},value,valueY){
 const t=coordinates(key,value,keyY,valueY),q={...p};
 n=t.n??n;
 for(const k of ['d1','d2','d3'])if(k in t)q[k]=t[k];
 for(const k of indices)if(k in t)applyIndex(q,k,t[k]);
 // Impose 4Δ/Λ = (d3-d1)/Λ after applying the other dimension.
 if('delta' in t){
   const a=4*t.delta;
   if('d1' in t)q.d3=((1+a)*q.d1+2*a*q.d2)/(1-a);
   else if('d3' in t)q.d1=((1-a)*q.d3-2*a*q.d2)/(1+a);
   else{
     const mid=(p.d1+p.d3)/2,shift=a*(mid+q.d2);
     q.d1=mid-shift;
     q.d3=mid+shift;
   }
 }
 if(![q.d1,q.d2,q.d3].every(x=>x>=10-1e-10&&x<=800+1e-10))throw Error('Layer thicknesses must lie between 10 and 800 nm.');
 // Evaluate all material laws only once, at the wavelength of the final cell.
 const lambda=t.lambda??('f' in t?period(q)/t.f:hold==='f'?period(q)/p.f:period(p)/p.f);
 q.f=period(q)/lambda;
 if(!(q.f>=.08-1e-12&&q.f<=.85+1e-12))throw Error('Λ/λ is outside the 1D range of 0.08 to 0.85.');
 const updated=indicesAt(q,lambda);
 check(updated,n,view==='bulk');
 return {p:updated,n};
}
export function vectorAt({v,linked,key,keyY},value,valueY){
 const q={...v,linked};
 for(const [k,x] of Object.entries(coordinates(key,value,keyY,valueY))){
   if(lengths.includes(k))q[k]=x/1000;
   else if(k==='n')q.n=x;
   else applyIndex(q,k,x);
 }
 if(![q.d1,q.d2,q.d3].every(x=>x>=.01&&x<=10))throw Error('Layer thicknesses must lie between 10 and 10 000 nm.');
 if(!(q.height>=.05&&q.height<=1000&&q.lambda>=.2&&q.lambda<=1000))throw Error('Use the height and wavelength ranges of the 2D solver.');
 const updated=indicesAt(q,q.lambda*1000);
 check(updated,q.n);
 return updated;
}

export function suggestedRange(o){
 const {key,p,v}=o,x=currentValue(o),q=v??p;
 let lo=x*.8,hi=x*1.2;
 if(key==='n')return [Math.max(1,x-4),Math.min(40,x+4)];
 if(key==='delta'){
   const mid=(p.d1+p.d3)/2,b=Math.min(mid-10,800-mid)/(2*period(p));
   return [Math.max(-b,x-.04),Math.min(b,x+.04)];
 }
 if(indices.includes(key)){
   lo=Math.max(1,x-.05);hi=Math.min(4.2,x+.05);
   if(key==='nh')lo=Math.max(lo,(x+Math.max(q.nl,q.nc))/2);
   else hi=Math.min(hi,(x+q.nh)/2);
 }else if(key==='lambda'||key==='f'){
   const [a,b]=rangeOf(q.materials,v?o.linked:p.linked);
   const min=Math.max(a,v?200:period(p)/.85),max=Math.min(b,v?1e6:period(p)/.08);
   lo=Math.max(x*.95,key==='lambda'?min:period(p)/max);
   hi=Math.min(x*1.05,key==='lambda'?max:period(p)/min);
 }else{
   lo=Math.max(lo,key==='height'?50:10);
   hi=Math.min(hi,key==='height'?1e6:v?10000:800);
 }
 return [lo,hi];
}
