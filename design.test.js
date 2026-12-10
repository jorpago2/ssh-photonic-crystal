import {test} from 'node:test';
import assert from 'node:assert/strict';
import {period,finiteModes,edges} from './physics.js';
import {periodicStack,solveStack,fieldStack,stackFromSpacers,overlapFields} from './design-physics.js';
import {runTask,inverse,randomStack} from './design-engine.js';
const p={nl:1.6,nh:3.5,nc:1.6,d1:100,d2:100,d3:200,pol:'TM'},lambda=1000,n=9;
test('finite stack modes agree with the existing periodic solver',()=>{
 const stack=periodicStack(p,n),actual=solveStack(p,stack,lambda).map(m=>m.neff),expected=finiteModes(p,period(p)/lambda,n).map(m=>m.x/(period(p)/lambda)).sort((a,b)=>b-a);
 assert.equal(actual.length,expected.length);for(let i=0;i<actual.length;i++)assert.ok(Math.abs(actual[i]-expected[i])<1e-7);
 const field=fieldStack(p,stack,lambda,actual[9]);assert.ok(field.quality>.9999);assert.ok(field.points.every(x=>Number.isFinite(x[1])));
});
test('custom spacer geometry preserves each dimer and half boundaries',()=>{
 const a=stackFromSpacers(p,[80,90,120]);assert.equal(a.filter(x=>x.kind==='film').length,4);assert.equal(a[0].thickness,40);assert.equal(a.at(-1).thickness,60);
});
test('all seven design calculations return finite results',()=>{
 const base={p,n,lambda,mode:10,start:900,end:1100,points:21,min:10,max:800};
 const d=runTask({...base,task:'dispersion'});assert.ok(Number.isFinite(d.data[10].D));assert.ok(Number.isFinite(d.data[10].ng));
 assert.ok(Number.isFinite(runTask({...base,task:'cutoff'}).data[10].edge));
 assert.ok(runTask({...base,task:'apodization',kind:'linear',manual:''}).selected);
 const v=runTask({...base,task:'inverse',target:'1 .9 .8 .7 .6 .5 .4 .3 .2'});assert.equal(v.spacers.length,10);
 assert.ok(runTask({...base,task:'interface',interfaceKind:'domain',cell:4,defect:220}).selected);
 const q=runTask({...base,task:'disorder',disorderKind:'thickness',amount:0,seed:42,realizations:2});assert.ok(q.data.every(x=>Math.abs(x.neff-q.selected.neff)<1e-10));
 const r=runTask({...base,task:'optimize',d2min:90,d2max:110,d3min:180,d3max:220,objective:'zero',band:100});assert.ok(Number.isFinite(r.best.D));
});
test('inverse design identifies growing segments and respects spacing bounds',()=>{
 const result=inverse(p,3,lambda,{neff:2.61885},'1 2 3',10,800);assert.equal(result.growing,2);assert.ok(result.spacers.every(x=>x>0));
});
test('inverse design recovers the uniform spacing from its edge multiplier',()=>{
 const result=inverse(p,3,lambda,{neff:2.61885},'1 .2718073823 .073879253',1,800);assert.ok(Math.abs(result.spacers[1]-100)<0.001);assert.ok(Math.abs(result.spacers[2]-100)<0.01);
});
test('disorder generator is reproducible and stays within the requested bounds',()=>{
 const stack=periodicStack(p,n),a=randomStack(stack,2,17,false),b=randomStack(stack,2,17,false);assert.deepEqual(a,b);a.forEach((v,i)=>assert.ok(Math.abs(v.thickness/stack[i].thickness-1)<=.02000001));
});
test('dispersion design keeps the even reference branch and compares fields at equal fractional positions',()=>{
 const r=runTask({task:'optimize',p,n,lambda,mode:9,d2min:70,d2max:130,d3min:140,d3max:260,objective:'zero',band:100});
 const q={...p,d2:r.best.d2,d3:r.best.d3},f=period(q)/lambda;
 const match=finiteModes(q,f,n).find(m=>Math.abs(m.x/f-r.best.neff)<1e-8);
 assert.equal(match?.parity,'even');
 assert.equal(r.selected.level,9);
 assert.equal(r.selected.neff,r.best.neff);
 const stack=periodicStack(p,n),ref=solveStack(p,stack,lambda)[8];
 const field=fieldStack(p,stack,lambda,ref.neff,{samples:4}).points;
 const scale=(points,L)=>points.map(([z,a])=>[z/L-.5,a]);
 const expected=overlapFields(scale(field,n*period(p)),scale(r.selected.field,n*period(q)));
 assert.ok(Math.abs(r.selected.overlap-expected)<1e-10);
});
test('fabrication samples use consecutive blocks of one reproducible random stream',()=>{
 const stack=periodicStack(p,1);
 for(const disorderKind of ['thickness','index']){
  const o={task:'disorder',p,n:1,lambda,mode:1,amount:.1,seed:42,realizations:2,disorderKind};
  const {data}=runTask(o);
  assert.deepEqual(runTask({...o,realizations:3}).data.slice(0,2),data);
  const stream=randomStack([...stack,...stack],o.amount,o.seed,disorderKind==='index');
  data.forEach(({neff},i)=>{
   const perturbed=stream.slice(i*stack.length,(i+1)*stack.length);
   assert.equal(neff,solveStack(p,perturbed,lambda)[0].neff);
  });
 }
});

const targetDesign={
 task:'optimize',p,n:1,mode:2,lambda,objective:'point',
 d2min:70,d2max:130,d3min:140,d3max:260
};
test('point design resolves positive, negative and zero targets on the same mode',()=>{
 for(const targetD of [-5,0,5]){
  const {best,selected}=runTask({...targetDesign,targetD});
  assert.equal(selected.level,2);
  assert.deepEqual(best.samples,[{lambda,D:best.D}]);
  assert.equal(best.score,Math.abs(best.D-targetD));
  assert.ok(best.score<1e-4);
  // Compare with the independent wavelength sweep on the returned geometry.
  const q={...p,d2:best.d2,d3:best.d3};
  const sweep=runTask({task:'dispersion',p:q,n:1,mode:2,lambda,start:996,end:1004,points:9});
  assert.ok(Math.abs(sweep.data[4].D-best.D)<1e-5);
 }
});
test('band design reports the signed target error over the full plotted interval',()=>{
 const targetD=5,band=100;
 const {best}=runTask({...targetDesign,objective:'band',targetD,band});
 assert.equal(best.searchSamples,5);
 assert.equal(best.samples.length,17);
 assert.equal(best.samples[0].lambda,lambda-band/2);
 assert.equal(best.samples.at(-1).lambda,lambda+band/2);
 assert.deepEqual(best.samples[8],{lambda,D:best.D});
 assert.ok(best.samples.every((s,i)=>Number.isFinite(s.D)&&(!i||s.lambda>best.samples[i-1].lambda)));
 const rms=Math.sqrt(best.samples.reduce((sum,s)=>sum+(s.D-targetD)**2,0)/best.samples.length);
 assert.ok(Math.abs(best.score-rms)<1e-12);
 assert.ok(best.score<1);
 assert.throws(()=>runTask({...targetDesign,objective:'band',band:2*lambda}),/positive wavelengths/);
});
test('an unreachable target returns the achieved dispersion and its nonzero error',()=>{
 const {best}=runTask({...targetDesign,n,mode:9});
 assert.equal(best.targetD,0);
 assert.ok(best.D<0);
 assert.equal(best.score,Math.abs(best.D));
 assert.throws(()=>runTask({...targetDesign,targetD:NaN}),/finite dispersion target/);
});
test('the initial geometry competes even off grid, and the point derivative ignores the bandwidth',()=>{
 const exact=runTask({...targetDesign,d2min:p.d2,d2max:p.d2,d3min:p.d3,d3max:p.d3}).best;
 const {best}=runTask({...targetDesign,d2min:79,d3min:147,targetD:exact.D,band:777});
 assert.equal(best.d2,p.d2);
 assert.equal(best.d3,p.d3);
 assert.equal(best.score,0);
});

test('an interface feeds its actual layers and chosen mode into the three analysis tools',()=>{
 const base={p,n:7,lambda,mode:4,start:998,end:1002,points:5};
 const source=runTask({...base,task:'interface',interfaceKind:'domain',cell:2});
 const stack=structuredClone(source.stack);
 // A supplied stack already includes any edits made before mode selection.
 assert.deepEqual(runTask({...base,stack,task:'interface',cell:1,defect:10}).stack,source.stack);
 for(const task of ['dispersion','cutoff','disorder']){
  const result=runTask({...base,task,stack,amount:0,seed:1,realizations:5});
  assert.deepEqual(result.stack,source.stack);
  assert.deepEqual(result.selected,source.selected);
  assert.equal(result.data[2].neff,source.selected.neff);
 }
});

test('cutoff uses physical cell boundaries and includes the sampled cladding in the denominator',()=>{
 // The joining spacer comprises 50 nm on the left and 100 nm on the right.
 for(const [count,regions] of [[7,[[0,1000],[2500,3500]]],[4,[[0,2000]]]]){
  const base={p,n:count,lambda,mode:4};
  const {stack}=runTask({...base,task:'interface',interfaceKind:'domain',cell:2});
  const {selected,data}=runTask({...base,stack,feature:{interfaceKind:'domain',cell:2},task:'cutoff',start:998,end:1002,points:5});
  const field=selected.field;
  const integral=(a,b)=>field.slice(1).reduce((sum,[x,y],i)=>{
   const [u,v]=field[i];
   const left=Math.max(a,u),right=Math.min(b,x);
   if(right<=left)return sum;
   const intensity=z=>v*v+(y*y-v*v)*(z-u)/(x-u);
   return sum+(right-left)*(intensity(left)+intensity(right))/2;
  },0);
  const expected=regions.reduce((sum,[a,b])=>sum+integral(a,b),0)/integral(-Infinity,Infinity);
  assert.ok(Math.abs(data[2].edge-expected)<1e-12);
  assert.ok(data[2].edge<1);
 }
});

test('dispersion design preserves asymmetric apodization throughout the search and in a new sweep',()=>{
 const base={p,n,lambda,mode:9};
 const source=runTask({...base,task:'apodization',kind:'linear',min:80,max:140});
 const stack=structuredClone(source.stack);
 assert.deepEqual(runTask({...base,stack,task:'apodization',kind:'manual',manual:''}).stack,source.stack);
 const r=runTask({...base,stack,task:'optimize',objective:'point',d2min:80,d2max:120,d3min:170,d3max:250});
 assert.deepEqual(stack,source.stack);
 const q={...p,d2:r.best.d2,d3:r.best.d3};
 assert.deepEqual(r.stack,stack.map(a=>a.kind==='spacer'?a:{...a,thickness:a.kind==='film'?q.d2:q.d3}));
 assert.equal(r.selected.level,source.selected.level);
 const normalize=(points,layers)=>{
  const L=layers.reduce((sum,a)=>sum+a.thickness,0);
  return points.map(([z,a])=>[z/L-.5,a]);
 };
 const expected=overlapFields(normalize(source.selected.field,stack),normalize(r.selected.field,r.stack));
 assert.ok(Math.abs(r.selected.overlap-expected)<1e-10);
 const sweep=runTask({...base,p:q,stack:r.stack,task:'dispersion',start:998,end:1002,points:5});
 assert.ok(Math.abs(sweep.data[2].D-r.best.D)<1e-5);
 assert.ok(Math.abs(sweep.selected.neff-r.best.neff)<1e-10);
});

test('inverse design changes only internal spacers and its selected mode can be used again',()=>{
 const base={p,n,lambda,mode:9};
 const source=runTask({...base,task:'apodization',kind:'linear',min:80,max:140});
 const stack=structuredClone(source.stack);
 const r=runTask({...base,stack,task:'inverse',target:'1 .9 .8 .7 .6 .5 .4 .3 .2',min:30,max:300});
 assert.deepEqual(stack,source.stack);
 assert.equal(r.spacers[0],80);
 assert.equal(r.spacers.at(-1),140);
 assert.deepEqual(r.stack,stackFromSpacers(p,r.spacers));
 assert.notEqual(r.stack[4].thickness,stack[4].thickness);
 const mode=r.modes.indexOf(r.selected.neff)+1;
 const next=runTask({...base,mode,stack:r.stack,task:'dispersion',start:998,end:1002,points:5});
 assert.equal(next.data[2].neff,r.selected.neff);
 assert.ok(Number.isFinite(next.data[2].D));
});

const edgeDesign={...targetDesign,n:5,mode:5,edgeOrder:1,targetD:-17};
test('the decaying edge solution seeds a finite calculation at exactly the same dimensions',()=>{
 const {best,stages:{semi,finite,reason},selected}=runTask(edgeDesign);
 assert.equal(reason,null);
 assert.equal(finite.d2,semi.d2);
 assert.equal(finite.d3,semi.d3);
 const q={...p,d2:semi.d2,d3:semi.d3};
 const index=l=>{
  const f=period(q)/l,m=edges(q,f).find(m=>m.order===edgeDesign.edgeOrder);
  assert.ok(m.x>q.nc*f&&Math.abs(m.factor)<1);
  return m.x/f;
 };
 assert.equal(semi.neff,index(lambda));
 const [a,b,c,d,e]=[-2,-1,0,1,2].map(j=>index(lambda+j));
 const D=-lambda*1e13/299792458*(-a+16*b-30*c+16*d-e)/12;
 assert.ok(Math.abs(semi.D-D)<1e-6);
 const check=runTask({...edgeDesign,p:q,task:'dispersion',start:998,end:1002,points:5}).data[2];
 assert.ok(Math.abs(check.neff-finite.neff)<1e-10);
 assert.ok(Math.abs(check.D-finite.D)<1e-6);
 assert.ok(Math.abs(finite.D-semi.D)>.1);
 assert.equal(selected.level,edgeDesign.mode);
 assert.ok(best.score<finite.score&&best.score<1e-4);
});
test('the joint target uses dimensionless errors and preserves the dispersion error in physical units',()=>{
 const options={...edgeDesign,targetIndex:2.68,indexScale:.01,dispersionScale:2};
 const {best,stages}=runTask(options);
 for(const r of [stages.semi,stages.finite,best]){
  assert.equal(r.score,Math.abs(r.D-options.targetD));
  const expected=Math.hypot(r.score/options.dispersionScale,(r.neff-options.targetIndex)/options.indexScale);
  assert.ok(Math.abs(r.loss-expected)<1e-12);
 }
 assert.ok(best.loss<stages.finite.loss&&best.loss<1e-4);
 for(const invalid of [{indexScale:0},{dispersionScale:Infinity},{targetIndex:NaN}]){
  assert.throws(()=>runTask({...options,...invalid}),/positive/);
 }
});
test('both stages report the full band and keep a better input design if necessary',()=>{
 const options={...edgeDesign,objective:'band',band:50,targetIndex:2.62};
 const input=runTask({...options,d2min:p.d2,d2max:p.d2,d3min:p.d3,d3max:p.d3}).best;
 const {best,stages}=runTask(options);
 for(const r of [stages.semi,stages.finite,best]){
  assert.equal(r.searchSamples,5);
  assert.equal(r.samples.length,17);
  assert.equal(r.samples[0].lambda,975);
  assert.equal(r.samples.at(-1).lambda,1025);
  assert.equal(r.samples[8].D,r.D);
  const rms=Math.sqrt(r.samples.reduce((sum,s)=>sum+(s.D-options.targetD)**2,0)/17);
  assert.ok(Math.abs(rms-r.score)<1e-12);
 }
 assert.ok(best.loss<=stages.finite.loss&&best.loss<=input.loss);
});
test('unmatched cladding or an unavailable gap triggers an explicit finite-only search',()=>{
 const fixed={...edgeDesign,d2min:p.d2,d2max:p.d2,d3min:p.d3,d3max:p.d3};
 for(const [changes,reason] of [[{p:{...p,nc:1.55}},/cladding/],[{edgeOrder:99},/gap/],[{edgeOrder:null},/reference/]]){
  const {best,stages}=runTask({...fixed,...changes});
  assert.match(stages.reason,reason);
  assert.equal(stages.semi,null);
  assert.equal(stages.finite,null);
  assert.ok(Number.isFinite(best.D));
 }
});
test('a semi-infinite seed that loses the selected finite branch is reported and discarded',()=>{
 const {best,stages,selected}=runTask({...edgeDesign,mode:6,d2min:5,d2max:100,d3min:103,d3max:225,targetD:0,targetIndex:1.601});
 assert.ok(stages.semi);
 assert.equal(stages.finite,null);
 assert.match(stages.reason,/could not be tracked/);
 assert.equal(selected.level,6);
 assert.ok(Number.isFinite(best.D));
});
