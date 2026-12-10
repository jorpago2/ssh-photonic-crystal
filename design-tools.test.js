import test from 'node:test';
import assert from 'node:assert/strict';
import {recoverSpectrum} from './design-joint.js';
import {groups,goals} from './design-setup.js';
import {tools} from './design-tools.js';
import {goalGraphic} from './design-icons.js';
import {startingMethod,startLabels,matchesMethod} from './design-start.js';
import {completedDesign,compatible} from './design-chain.js';
import {periodicStack} from './design-physics.js';
import {defaults as p} from './physics.js';
import {modes} from './design-engine.js';
import {referenceFor,sameGap} from './design-reference.js';

const lambda=1000,n=9,stack=periodicStack(p,n);
const selected=modes(p,stack,lambda)[8],reference=referenceFor({p,lambda,stack});
const base={p,n,lambda,stack,selected,reference,estimate:sameGap(reference,selected)};

test('every design card and its first step identify the starting calculation',()=>{
 for(const task of groups.flatMap(g=>g.tools)){
  const [kind]=startingMethod(task);
  assert.ok(startLabels[kind],task);
  for(const single of [true,false]){
   const [active,detail]=startingMethod(task,{single,limit:'guidance'});
   assert.ok(startLabels[active]&&detail,task);
  }
 }
});

test('objective groups have stable links and the method filters include both-route tools',()=>{
 assert.equal(new Set(groups.map(g=>g.id)).size,groups.length);
 assert.ok(groups.every(g=>g.id&&g.id!=='analytical'));
 for(const method of ['analytical','numerical','either']){
  assert.ok(matchesMethod(method,'all'));
  assert.ok(matchesMethod(method,method));
  assert.equal(matchesMethod(method,'either'),method==='either');
  assert.equal(matchesMethod(method,'analytical'),method!=='numerical');
  assert.equal(matchesMethod(method,'numerical'),method!=='analytical');
 }
 assert.ok(groups.find(g=>g.id==='tolerances').tools.includes('sensitivity'));
 assert.ok(groups.find(g=>g.id==='spectral').tools.includes('trim'));
});

test('the starting method follows the available geometry and selected model',()=>{
 for(const task of ['optimize','indexDesign','groupIndex','zeros','bandwidth','apodization']){
  assert.equal(startingMethod(task)[0],'either');
  assert.equal(startingMethod(task,{single:true})[0],'analytical');
  assert.equal(startingMethod(task,{single:false})[0],'numerical');
  assert.equal(startingMethod(task,{custom:true})[0],'numerical');
 }
 assert.equal(startingMethod('dispersion',{single:true})[0],'numerical');
 assert.equal(startingMethod('inverse')[0],'analytical');
 assert.equal(startingMethod('origin')[0],'numerical');
 assert.equal(startingMethod('cutoffDesign',{limit:'guidance'})[0],'numerical');
 assert.equal(startingMethod('cutoffDesign',{limit:'localization',matchedCladding:true})[0],'either');
 assert.equal(startingMethod('cutoffDesign',{limit:'localization',matchedCladding:false})[0],'numerical');
});

test('every design objective is reachable once, illustrated and has a complete strategy',()=>{
 const ids=groups.flatMap(g=>g.tools);
 assert.deepEqual(ids.slice().sort(),Object.keys({...goals,...tools}).sort());
 assert.equal(new Set(ids.map(goalGraphic)).size,ids.length);
 for(const id of ids){
  const t=tools[id]||goals[id];
  assert.match(goalGraphic(id),/^<svg/);
  assert.equal(t.method.length,3);
  assert.ok(t.title&&t.hint&&t.step);
  if(!tools[id])continue;
  assert.ok(t.fields&&['uniform','identical','any'].includes(t.scope));
  assert.ok(t.skipMode||t.mode);
  for(const key of ['read','run','report'])assert.equal(typeof t[key],'function');
 }
});

test('the continuation uses the new cell count, spacing, and branch without rounding',()=>{
 const task='coupling',r=tools[task].run({...base,task,counts:[2,12],widths:[40,188],metric:'L',aim:100});
 const saved=completedDesign({...base,task},r);
 assert.equal(saved.n,r.best.n);
 assert.equal(saved.p.d1,r.best.d);
 assert.equal(saved.mode.neff,r.selected.neff);
 assert.deepEqual(saved.stack,periodicStack(saved.p,saved.n));
 assert.ok(compatible(saved,'minimum',tools.minimum.scope));
});

test('a coating remains an explicit layer when passed to power confinement',()=>{
 const q={...p,nc:1.45,linked:false};
 const o={...base,p:q,task:'coating',order:1,delta:10,tMin:1,tMax:1000,index:3.5,solution:1};
 const r=tools.coating.run(o),saved=completedDesign(o,r);
 assert.equal(saved.stack[0].kind,'coating');
 assert.ok(!compatible(saved,'coupling',tools.coupling.scope));
 assert.ok(compatible(saved,'confinement',tools.confinement.scope));
 const t=saved.stack[0].thickness;
 const c=tools.confinement.run({...o,stack:saved.stack,selected:saved.mode,lo:t*.8,hi:t*1.2,region:'coating',variable:'coating'});
 assert.ok(c.fraction>=c.initial&&c.fraction<=1);
 assert.deepEqual(c.stack.slice(1),saved.stack.slice(1));
});

test('the complete asymmetric passband is checked after transfer to envelope design',()=>{
 const saved=completedDesign({...base,task:'bandwidth',targetD:-12,tolerance:2},{...base,final:{width:70,low:980,high:1050}});
 assert.equal(saved.spectral.band,70);
 const r=recoverSpectrum({...base,spectral:saved.spectral},{...base,target:Array(n).fill(1)});
 const m=r.joint.after;
 assert.equal(Math.min(...m.wavelengths),980);
 assert.equal(Math.max(...m.wavelengths),1050);
 assert.ok(m.wavelengths.includes(lambda));
 assert.ok(m.score>=Math.abs(m.D+12));
 assert.equal(saved.spectral.targetD,-12);
 assert.equal(saved.spectral.dispersionScale,2);
});
