import {period,weight,layer,act} from './physics.js';

// A full dimer per cell, bounded by half-spacers. Internal spacers are
// specified independently; their values are physical thicknesses in nm.
export function periodicStack(p,n) { return stackFromSpacers(p,Array(n+1).fill(p.d1)); }
export function stackFromSpacers(p,spacers) {
 if(!Array.isArray(spacers)||spacers.length<2||spacers.some(x=>!Number.isFinite(x)||x<=0)) throw Error('All spacer thicknesses must be positive.');
 const n=spacers.length-1, ls=[];
 const add=(thickness,index,kind)=>{if(thickness<=0)return;const last=ls.at(-1);if(last&&last.index===index&&last.kind===kind)last.thickness+=thickness;else ls.push({thickness,index,kind});};
 add(spacers[0]/2,p.nl,'spacer');
 for(let m=0;m<n;m++){
  add(p.d2,p.nh,'film');add(p.d3,p.nl,'dimer gap');add(p.d2,p.nh,'film');
  add(m===n-1?spacers[n]/2:spacers[m+1],p.nl,'spacer');
 }
 return ls;
}
const endState=(p,nm,lambda,neff,v)=>act(layer(p,nm.index,nm.thickness/period(p),period(p)/lambda,neff*period(p)/lambda),v);
function unit(v) { const a=Math.hypot(v[0],v[1]); if(!(a>0)||!Number.isFinite(a))throw Error('Transfer matrix overflow; use fewer layers or a different geometry.');return [v[0]/a,v[1]/a]; }
function oscZeros(v,q,s,t) {
 const theta=Math.atan2(v[0],v[1]/(s*q));
 return Math.max(0,Math.floor((theta+q*t+1e-13)/Math.PI)-Math.floor((theta+1e-13)/Math.PI));
}
// Sturm node count of the left-decaying solution, including its right tail.
export function nodeCount(p,stack,lambda,neff) {
 const L=period(p),f=L/lambda,x=neff*f,k=Math.sqrt(x*x-(p.nc*f)**2);
 if(!(k>0))throw Error('A guided mode must lie above the cladding light line.');
 let v=unit([1,weight(p,p.nc)*2*Math.PI*k]),nodes=0;
 for(const a of stack){
  const t=a.thickness/L,s=weight(p,a.index),q2=(2*Math.PI)**2*((a.index*f)**2-x*x);
  const next=unit(endState(p,a,lambda,neff,v));
  if(q2>1e-14)nodes+=oscZeros(v,Math.sqrt(q2),s,t);
  else if(v[0]*next[0]<0)nodes++;
  v=next;
 }
 const g=weight(p,p.nc)*2*Math.PI*k;
 if(v[0]*(v[0]+v[1]/g)<0)nodes++;
 return nodes;
}
export function solveStack(p,stack,lambda,{maxModes=80}={}) {
 const nmax=Math.max(p.nc,...stack.map(a=>a.index));
 if(!(lambda>0)||nmax<=p.nc) return [];
 const lo0=p.nc+Math.max(1e-9,Math.abs(p.nc)*1e-10), hi0=nmax-1e-10;
 const n=nodeCount(p,stack,lambda,lo0);
 if(n>maxModes)throw Error('More than '+maxModes+' guided modes are present. Reduce the stack size or increase the mode limit.');
 const modes=[];
 for(let level=1;level<=n;level++){
  let lo=lo0,hi=hi0;
  for(let i=0;i<55;i++){const m=(lo+hi)/2;if(m===lo||m===hi)break;if(nodeCount(p,stack,lambda,m)>=level)lo=m;else hi=m;}
  const neff=(lo+hi)/2;
  if(!modes.some(m=>Math.abs(m.neff-neff)<1e-12))modes.push({neff,level});
 }
 return modes;
}
// Reconstruct from the two claddings towards the centre; logarithmic scaling
// prevents the growing transfer-matrix solution from overflowing.
export function fieldStack(p,stack,lambda,neff,{samples=8,padding=1.5,tailSamples=30}={}) {
 const L=period(p),total=stack.reduce((x,a)=>x+a.thickness,0),mid=total/2;
 const left=[],right=[];let z=0;
 for(const a of stack){const end=z+a.thickness;
  if(z<mid)left.push({...a,thickness:Math.min(end,mid)-z});
  if(end>mid)right.push({...a,thickness:end-Math.max(z,mid)});
  z=end;
 }
 const g=weight(p,p.nc)*2*Math.PI*L/lambda*Math.sqrt(neff*neff-p.nc*p.nc), decay=2*Math.PI/lambda*Math.sqrt(neff*neff-p.nc*p.nc);
 const walk=(segments,direction)=>{
  let pos=direction>0?0:total,v=unit([1,direction*g]),log=0;
  const records=[{z:pos,value:v[0],log}];
  // Cladding amplitude is referenced to the normalized boundary state.
  for(let i=1;i<=tailSamples;i++)records.push({z:pos-direction*padding*L*i/tailSamples,value:v[0],log:-decay*padding*L*i/tailSamples});
  for(const a of segments){
   for(let j=1;j<=samples;j++){
    const t=direction*a.thickness*j/samples, raw=act(layer(p,a.index,t/L,L/lambda,neff*L/lambda),v);
    records.push({z:pos+t,value:raw[0],log});
   }
   const raw=act(layer(p,a.index,direction*a.thickness/L,L/lambda,neff*L/lambda),v),norm=Math.hypot(...raw);
   if(!(norm>0)||!Number.isFinite(norm))throw Error('Field reconstruction failed.');
   v=[raw[0]/norm,raw[1]/norm];log+=Math.log(norm);pos+=direction*a.thickness;
  }
  return {records,v,log};
 };
 const a=walk(left,1),b=walk(right.reverse(),-1);
 const dot=a.v[0]*b.v[0]+a.v[1]*b.v[1], sign=dot<0?-1:1, quality=Math.abs(dot);
 const all=[...a.records.map(r=>({...r,side:1})),...b.records.map(r=>({...r,side:sign,log:r.log+a.log-b.log}))];
 const magnitude=r=>r.value===0?-Infinity:Math.log(Math.abs(r.value))+r.log;
 const max=all.reduce((v,r)=>Math.max(v,magnitude(r)),-Infinity);
 const points=all.map(r=>[r.z,(Math.sign(r.value)||0)*r.side*Math.exp(magnitude(r)-max)]).sort((a,b)=>a[0]-b[0]);
 return {points,total,quality};
}
export function overlapFields(a,b) {
 const lo=Math.max(a[0][0],b[0][0]),hi=Math.min(a.at(-1)[0],b.at(-1)[0]);
 if(!(hi>lo))return 0;
 let j=0,k=0,ab=0,aa=0,bb=0;
 for(let i=0;i<600;i++){
  const x=lo+(hi-lo)*(i+.5)/600;
  while(j+1<a.length-1&&a[j+1][0]<x)j++;
  while(k+1<b.length-1&&b[k+1][0]<x)k++;
  const val=(v,n)=>{const [x0,y0]=v[n],[x1,y1]=v[n+1];return x1===x0?y0:y0+(y1-y0)*(x-x0)/(x1-x0)};
  const u=val(a,j),v=val(b,k);ab+=u*v;aa+=u*u;bb+=v*v;
 }
 return aa>0&&bb>0?Math.abs(ab)/Math.sqrt(aa*bb):0;
}
