import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults as p,period} from './physics.js';
import {periodicStack} from './design-physics.js';
import {modes} from './design-engine.js';
import {referenceFor,sameGap} from './design-reference.js';
import {tools} from './design-boundary-tools.js';
import {designCutoff} from './design-cutoff-target.js';
import {boundaryStage,boundaryStageReport} from './design-boundary-stage.js';

const base={p,lambda:1000,order:1};
const coating={...base,p:{...p,nc:1.8},delta:10,tMin:1,tMax:1000};
const threshold={...base,task:'cutoffDesign',limit:'localization',localLambda:1400,
  ratioTarget:.6,d1min:10,d1max:400};
function stage(o){
  const result=structuredClone(boundaryStage(o));
  assert.ok(result.rows.length);
  assert.equal(result.data.stack,undefined);
  assert.equal(result.data.selected,undefined);
  assert.doesNotMatch(boundaryStageReport(o,result,()=>'<plot>'),/NaN|undefined|Infinity/);
  return result;
}

test('one isolated coating solution is retained exactly for different finite cell counts',()=>{
  const o={...coating,task:'coating',index:3.5,solution:2},preliminary=stage(o);
  const film=preliminary.data.best.film;
  for(const n of [5,9]){
    const r=tools.coating.run({...o,n,preliminary});
    assert.ok(!r.noDesign,r.reason);
    assert.equal(r.stack[0].thickness,film.t);
    assert.equal(r.stack[0].index,film.index);
    assert.equal(r.best,preliminary.data.best);
  }
  assert.throws(()=>stage({...o,solution:1000}),/matching thicknesses/);
  assert.throws(()=>tools.coating.run({...o,n:9,preliminary,p:{...o.p,nc:2}}),/changed/);
});

test('broadband coating reports the isolated sensitivity and passes the film to the finite solver',()=>{
  const o={...coating,task:'broadCoating',width:40,indexMin:1,indexMax:3.5},preliminary=stage(o);
  assert.equal(preliminary.rows.length,17);
  const mid=preliminary.rows[8];
  assert.ok(Math.abs(mid.coated_n_eff-mid.matched_n_eff)<1e-8);
  assert.ok(preliminary.data.best.rms<preliminary.data.bare.rms);
  const r=tools.broadCoating.run({...o,n:9,preliminary});
  assert.equal(r.stack[0].thickness,mid.coating_nm);
  assert.ok(r.selected.neff>o.p.nc);
});

test('a junction needs no exterior material or cell count until the finite power search',()=>{
  const o={task:'topoInterface',lambda:1000,p:{pol:p.pol,nl:p.nl,nh:p.nh,d2:p.d2,d3:p.d3},lo:80,hi:130};
  const preliminary=stage(o),s=preliminary.data;
  assert.notEqual(s.left.zak,s.right.zak);
  assert.ok(s.ideal.neff>s.low&&s.ideal.neff<s.high);
  assert.equal(s.depth,-period(s.p)/(1000*Math.log(Math.max(s.ideal.leftFactor,s.ideal.rightFactor))));
  assert.equal(s.depth,Math.min(...preliminary.rows.filter(r=>r.n_eff!=null).map(r=>Math.max(r.left_decay_um,r.right_decay_um))));
  assert.deepEqual(stage({...o,p:{...o.p,nc:3.45,d1:700}}).rows,preliminary.rows);
  const r=tools.topoInterface.run({...o,p:{...s.p,nc:p.nc},n:9,cut:4,minPower:.4,preliminary});
  assert.ok(r.fraction>=.4);
  assert.ok(r.rows.some(row=>row.d1===s.p.d1));
  assert.throws(()=>stage({...o,lo:p.d3,hi:p.d3}),/No matching/);
});

test('the isolated threshold sets the spacer before a finite mode is chosen, with or without index matching',()=>{
  for(const nc of [p.nl,1.45]){
    const o={...threshold,p:{...p,nc,d1:undefined}},preliminary=stage(o);
    const q=preliminary.data.p;
    assert.equal(preliminary.data.localization.matchedLaw,nc===p.nl);
    assert.ok(Math.abs(Math.abs(preliminary.data.threshold.factor)-o.ratioTarget)<1e-6);
    const finite={...o,p:q,n:9,stack:periodicStack(q,9),preliminary};
    finite.reference=referenceFor(finite);
    finite.selected=modes(q,finite.stack,o.lambda).find(m=>sameGap(finite.reference,m)?.order===o.order);
    finite.estimate=sameGap(finite.reference,finite.selected);
    const r=designCutoff(finite);
    assert.ok(!r.noDesign,r.reason);
    assert.equal(r.p.d1,q.d1);
    assert.equal(r.final.localization.ratio,preliminary.data.localization.ratio);
    assert.ok(designCutoff({...finite,estimate:{order:3}}).noDesign);
  }
});

test('the semi-infinite threshold cannot substitute for a finite light-line cutoff',()=>{
  const outside=stage({...threshold,lambda:4000});
  assert.equal(outside.data.operating,null);
  assert.ok(Math.abs(outside.data.localization.ratio-threshold.ratioTarget)<1e-6);
  for(const limit of ['guidance','both'])assert.throws(()=>stage({...threshold,limit}),/finite guidance/);
  assert.throws(()=>stage({...threshold,d1max:11}),/No crossing/);
  assert.throws(()=>stage({...threshold,ratioTarget:1}),/amplitude ratio/);
});
