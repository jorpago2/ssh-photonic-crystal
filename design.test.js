import {test} from 'node:test';
import assert from 'node:assert/strict';
import {period,finiteModes} from './physics.js';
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
