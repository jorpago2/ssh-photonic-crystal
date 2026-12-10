import test from 'node:test';
import assert from 'node:assert/strict';
import {periodicStack} from './design-physics.js';
import {modes,interfaceStack} from './design-engine.js';
import {referenceFor,sameGap} from './design-reference.js';
import {suggestedMode} from './design-model-report.js';
import {runWorkflow} from './design-workflow.js';
import {completedDesign} from './design-chain.js';

const p={nl:1.6,nh:3.5,nc:1.6,d1:100,d2:100,d3:200,pol:'TM'};
const base={p,n:5,lambda:1000,stack:periodicStack(p,5)};
function choose(options,preferred){
 const o={...base,...options},list=modes(o.p,o.stack,o.lambda);
 const reference=referenceFor(o);
 const i=suggestedMode(reference,list,preferred??-1);
 return {...o,mode:i+1,reference,estimate:sameGap(reference,list[i])};
}
const sweep={start:980,end:1020,points:9,threshold:.5};

test('both sweeps compare the selected mode at the same physical wavelengths',()=>{
 const a=runWorkflow(choose({task:'dispersion',...sweep}));
 const q={...p,d1:120};
 const b=runWorkflow(choose({task:'cutoff',p:q,stack:periodicStack(q,5),...sweep}));
 const x=a.workflow.sweep[4],y=b.workflow.sweep[4];
 assert.ok(Math.abs(x.neff-y.neff)<1e-10);
 assert.ok(Math.abs(x.D-y.D)<1e-5);
 assert.ok(y.ratio>x.ratio);
 assert.deepEqual(a.workflow.sweep.map(r=>r.lambda),a.data.map(r=>r.lambda));
 assert.equal(x.lambda,1000);
 assert.equal(a.workflow.sweep[0].D,null);
 assert.ok(Number.isFinite(b.data[4].edge));
 const bulk=choose({task:'dispersion',...sweep},0);
 assert.equal(bulk.estimate,null);
 assert.equal(runWorkflow(bulk).workflow.sweep,undefined);
});

test('systematic spacer sensitivity vanishes at matching, random errors still use the finite stack',()=>{
 const o=choose({task:'disorder',amount:.1,realizations:4,seed:42,disorderKind:'thickness'});
 const result=runWorkflow(o);
 assert.equal(result.workflow.slopes.find(s=>s.key==='d1').shift,0);
 assert.ok(result.workflow.slopes.some(s=>Math.abs(s.shift)>1e-5));
 assert.equal(result.data.length,4);
 assert.ok(result.data.some(s=>Number.isFinite(s.neff)&&s.neff!==result.selected.neff));
});

test('an inherited junction keeps its two-sided reference and avoids an unrelated edge sweep',()=>{
 const feature={interfaceKind:'domain',cell:2};
 const o=choose({task:'dispersion',feature,stack:interfaceStack(p,5,2),...sweep});
 assert.equal(o.reference.type,'junction');
 assert.ok(o.estimate.leftFactor<1&&o.estimate.rightFactor<1);
 assert.equal(runWorkflow(o).workflow.sweep,undefined);
});

test('chaining keeps the physical dimensions and spectral targets after both refinements',()=>{
 const o=choose({task:'optimize',objective:'point',targetD:-17,targetIndex:2.68,indexScale:.001,
  dispersionScale:1,d2min:70,d2max:130,d3min:140,d3max:260});
 const first=runWorkflow(o);
 assert.ok(first.stages.semi&&first.stages.finite);
 const source=completedDesign(o,first);
 const next=choose({task:'inverse',p:source.p,stack:source.stack,spectral:source.spectral,
  target:'1 .9 .7 .4 .2',min:10,max:800,refine:true,joint:true,envelopeScale:.05,jointDScale:1},o.mode-1);
 const result=runWorkflow(next);
 assert.ok(result.refinement.after<=result.refinement.before);
 assert.ok(result.joint.after.loss<=result.joint.before.loss);
 const saved=completedDesign(next,result);
 assert.equal(saved.p.d2,result.stack[1].thickness);
 assert.equal(saved.p.d3,result.stack[2].thickness);
 assert.equal(saved.spectral.targetD,-17);
 assert.equal(saved.spectral.targetIndex,2.68);
 assert.equal(saved.mode.neff,result.selected.neff);
});
