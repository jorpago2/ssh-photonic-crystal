import test from 'node:test';
import assert from 'node:assert/strict';
import {fitDimers,runTask,dimerGapModes} from './design-engine.js';
import {isolatedEdges} from './design-reference.js';
import {curvature} from './design-pair.js';
import {periodicStack} from './design-physics.js';

const p={pol:'TM',nh:3.5,nl:1.6,nc:1.6};
const base={p,lambda:1000,objective:'point',targetD:0,d2min:50,d2max:150,d3min:140,d3max:260};
const fixed={...base,d2min:100,d2max:100,d3min:200,d3max:200};
function finite(o,dimer,mode=5){
 return {...o,task:'optimize',p:{...o.p,d1:100,d2:dimer.d2,d3:dimer.d3},n:5,mode,dimer};
}

test('the first fit is independent of the inherited period, cell count and finite mode',()=>{
 const candidates=fitDimers(base);
 assert.ok(candidates[0].score<1e-5);
 assert.deepEqual(fitDimers({...base,n:0,mode:999,p:{...p,d1:800,d2:5,d3:5}}),candidates);
 assert.throws(()=>fitDimers({...base,p:{...p,nc:1.4}}),/matched/);
 assert.deepEqual(fitDimers({...base,d3min:10,d3max:10}),[]);
});

test('a wide search lists independent resonance orders and ranks them by joint fit',()=>{
 const targets={...base,targetD:-17,targetIndex:2.68,indexScale:.01,dispersionScale:2};
 const [match]=fitDimers(targets);
 assert.ok(match.loss<1e-5);
 const results=fitDimers({...targets,d2max:350});
 assert.ok(results.some(r=>r.order===1)&&results.some(r=>r.order===3));
 assert.equal(new Set(results.map(r=>r.order)).size,results.length);
 for(const [i,r] of results.entries()){
  assert.ok(!i||r.loss>=results[i-1].loss);
  assert.equal(r.limit,r.d3);
  assert.ok(Math.abs(r.loss-Math.hypot((r.neff-targets.targetIndex)/targets.indexScale,r.score/targets.dispersionScale))<1e-10);
 }
});

test('fixed dimer band dispersion agrees with independent periodic transfer matrices at two spacings',()=>{
 for(const pol of ['TE','TM']){
  const o={...fixed,p:{...p,pol},objective:'band',band:40};
  const [c]=fitDimers(o);
  assert.equal(c.d2,100);
  assert.equal(c.d3,200);
  assert.equal(c.samples.length,17);
  for(const s of [c.samples[0],c.samples[8],c.samples[16]]){
   assert.equal(s.neff,s.root.neff);
   for(const d1 of [80,140]){
    const q={...o.p,d1,d2:c.d2,d3:c.d3};
    const n=[-2,-1,0,1,2].map(j=>isolatedEdges(q,s.lambda*(1+j*.001)).find(e=>e.order===c.order).neff);
    assert.ok(Math.abs(s.neff-n[2])<1e-11);
    assert.ok(Math.abs(s.D-curvature(s.lambda,n))<1e-5);
   }
  }
 }
});

test('the unrefined finite calculation keeps exactly the dimer and distinguishes both branches',()=>{
 const o={...fixed,objective:'band',band:50},[dimer]=fitDimers(o);
 const pair=[5,6].map(mode=>runTask({...finite(o,dimer,mode),refineFinite:false}));
 for(const [i,r] of pair.entries()){
  assert.deepEqual(r.stages.semi,dimer);
  assert.deepEqual(r.stages.finite,r.best);
  assert.deepEqual(r.stack,periodicStack(finite(o,dimer).p,5));
  assert.equal(r.selected.level,i+5);
  assert.equal(r.best.samples.length,dimer.samples.length);
  assert.deepEqual(r.best.samples.map(s=>s.root),dimer.samples.map(s=>s.root));
  assert.ok(Math.abs(r.best.neff-r.selected.neff)<1e-10);
 }
 assert.ok(Math.abs(pair[0].best.D-pair[1].best.D)>1);
});

test('optional refinement starts at the exact dimer and preserves the selected branch, gap and fixed spacer',()=>{
 const [dimer]=fitDimers(base),o=finite(base,dimer,6);
 const r=runTask({...o,refineFinite:true});
 assert.equal(r.stages.finite.d2,dimer.d2);
 assert.equal(r.stages.finite.d3,dimer.d3);
 assert.ok(r.best.loss<r.stages.finite.loss&&r.best.loss<1e-5);
 assert.equal(r.selected.level,6);
 assert.equal(r.stack[0].thickness,o.p.d1/2);
 assert.equal(r.best.limit,r.best.d3);
 const q={...o.p,d2:r.best.d2,d3:r.best.d3};
 const e=isolatedEdges(q,o.lambda).find(e=>e.order===dimer.order);
 assert.ok(e.low<r.selected.neff&&r.selected.neff<e.high);
 assert.ok(Math.abs(e.neff-r.best.root.neff)<1e-11);
});

test('an unrelated mode, a closed gap or an inconsistent stack cannot trigger a fallback finite fit',()=>{
 const [dimer]=fitDimers(fixed),o={...finite(fixed,dimer),refineFinite:true};
 assert.throws(()=>runTask({...o,mode:1}),/same gap/);
 assert.throws(()=>runTask({...o,p:{...o.p,d1:dimer.limit}}),/localization interval/);
 assert.throws(()=>runTask({...o,stack:periodicStack({...o.p,d2:102},5)}),/selected dimer/);
});

test('the finite continuation solves only the selected gap and keeps the physical mode number above 80',()=>{
 const o={...base,d2min:240,d2max:240,d3min:200,d3max:200};
 const dimer=fitDimers(o).find(c=>c.order===3);
 const q={...p,d2:dimer.d2,d3:dimer.d3,d1:190},n=30,stack=periodicStack(q,n);
 const modes=dimerGapModes(q,stack,o.lambda,dimer);
 assert.deepEqual(modes.map(m=>m.level),[90,91]);
 const r=runTask({...o,p:q,n,stack,dimer,mode:91,task:'optimize',refineFinite:false});
 assert.equal(r.selected.level,91);
 assert.ok(Math.abs(r.selected.neff-modes[1].neff)<1e-10);
});
