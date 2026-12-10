import test from 'node:test';
import assert from 'node:assert/strict';
import {recoverSpectrum} from './design-joint.js';
import {groups,goals} from './design-setup.js';
import {tools} from './design-tools.js';
import {goalGraphic} from './design-icons.js';
import {completedDesign,compatible} from './design-chain.js';
import {periodicStack} from './design-physics.js';
import {defaults as p} from './physics.js';
import {modes} from './design-engine.js';
import {referenceFor,sameGap} from './design-reference.js';

const lambda=1000,n=9,stack=periodicStack(p,n);
const selected=modes(p,stack,lambda)[8],reference=referenceFor({p,lambda,stack});
const base={p,n,lambda,stack,selected,reference,estimate:sameGap(reference,selected)};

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
