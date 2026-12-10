import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaults} from './physics.js';
import {periodicStack,stackFromSpacers} from './design-physics.js';
import {modes} from './design-engine.js';
import {centers,gaps,runProfile,runAlgebraic} from './design-profile-physics.js';
import {family} from './design-family.js';
import {runWorkflow} from './design-workflow.js';
import {envelopeStage,envelopeStageReport} from './design-envelope-stage.js';

// Equal spacers close the reference gap. A dimer resonance still defines
// the transfer of amplitude through a newly designed sequence.
const p={...defaults,d1:defaults.d3},n=5,lambda=1000;
const base={p,n,lambda,stack:periodicStack(p,n),estimate:{order:1},
  reference:{type:'edge',matched:true,p,list:[]},min:10,max:800};
const close=(a,b,tol=1e-10)=>assert.ok(Math.abs(a-b)<tol,`${a} vs ${b}`);
function continueWith(o,preliminary,which=0){
  const v=preliminary.data.variants[0];
  const stack=o.task==='family'?o.stack:v.stack;
  const level=v.levels[which];
  const selected=modes(p,stack,lambda).find(m=>m.level===level);
  assert.ok(selected);
  return {...o,preliminary,selected,mode:which+1};
}

test('inverse spacings, normalized peaks and CSV precede the finite selection, including at a closed input gap',()=>{
  const o={...base,task:'inverse',target:'1 2 4 2 1'};
  const r=structuredClone(envelopeStage(o)),v=r.data.variants[0],step=Math.log(2)/r.data.gamma;
  assert.equal(v.selected,undefined);
  assert.equal(r.rows.length,n);
  assert.equal(r.rows.at(-1).next_spacer_nm,null);
  assert.deepEqual(v.target,[.25,.5,1,.5,.25]);
  close(v.rms,0);
  gaps(v.stack).forEach((d,i)=>close(d,p.d3+(i<2?step:-step)));
  assert.deepEqual(v.x,centers(v.stack));
  assert.deepEqual(r.rows.map(row=>row.predicted_amplitude),v.predicted);
  for(const which of [0,1]){
    const request=continueWith(o,r,which);
    const initial=runWorkflow(request);
    assert.deepEqual(initial.stack,v.stack);
    assert.deepEqual(initial.workflow.predicted,v.predicted);
    assert.equal(initial.selected.level,request.selected.level);
    const adjusted=runWorkflow({...request,refine:true});
    assert.equal(adjusted.selected.level,request.selected.level);
  }
});

test('a physical envelope uses the new dimer positions, reports clipping and follows the requested finite level',()=>{
  const o={...base,task:'profile',shape:'gaussian',center:1.55,width:2.4};
  const r=envelopeStage(o),v=r.data.variants[0];
  close(v.rms,0);
  assert.notDeepEqual(v.x,centers(o.stack));
  const clipped=envelopeStage({...o,min:198,max:202}).data.variants[0];
  assert.ok(clipped.limited>0&&clipped.rms>0);
  const request=continueWith(o,r,1),fit=runProfile({...request,refine:true});
  assert.deepEqual(fit.seed.stack,v.stack);
  assert.equal(fit.selected.level,request.selected.level);
  assert.match(envelopeStageReport(o,r,()=>''),/samples alone do not establish confinement/);
});

test('a prescribed sequence uses its own spacers and does not imply a bound infinite continuation',()=>{
  const spacers=[60,120,200,260,150,90];
  const o={...base,task:'apodization',stack:stackFromSpacers(p,spacers)};
  const r=envelopeStage(o),v=r.data.variants[0];
  assert.equal(v.target,null);
  assert.equal(r.data.theory,undefined);
  gaps(v.stack).forEach((d,i)=>close(v.predicted[i+1]/v.predicted[i],Math.exp(r.data.gamma*(d-p.d3))));
  const request=continueWith(o,r,1);
  const result=runWorkflow(request);
  assert.equal(result.selected.level,request.selected.level);
  assert.deepEqual(result.workflow.predicted,v.predicted);
  assert.throws(()=>envelopeStage({...o,p:{...p,nc:1.4}}),/Match/);
});

test('only an explicit tail law determines normalizability, including clipping beyond the sample',()=>{
  const o={...base,task:'algebraic',power:.5,logPower:0,offset:4};
  const r=envelopeStage(o);
  assert.equal(r.data.theory.summable,false);
  assert.equal(envelopeStage({...o,logPower:1}).data.theory.bic,true);
  const clipped=envelopeStage({...o,max:195}).data.theory;
  assert.equal(clipped.regime,'exponential');
  assert.equal(clipped.summable,true);
  assert.equal(clipped.bic,false);
  const finite=runAlgebraic(continueWith(o,r));
  assert.deepEqual(finite.stack,r.data.variants[0].stack);
  assert.deepEqual(finite.predicted,r.data.variants[0].predicted);
});

test('a family predicts distinct layer sequences before a finite reference exists',()=>{
  const profiles=[{kind:'edge',shape:'exponential',center:0,width:1},
    {kind:'gaussian',shape:'gaussian',center:1.5,width:2}];
  const o={...base,task:'family',profiles,referenceType:'finite',band:0};
  const r=envelopeStage(o);
  assert.ok(Number.isFinite(r.data.D));
  assert.equal(r.rows.length,2*n);
  assert.notDeepEqual(...r.data.variants.map(v=>v.stack));
  assert.equal(r.data.met,undefined);
  const request=continueWith(o,r);
  const fit=family({...request,tolN:.1,tolD:20,tolA:.6,radius:0});
  assert.equal(fit.variants.length,2);
  close(fit.reference[0].neff,request.selected.neff);
  const isolated=family({...o,preliminary:r,referenceType:'isolated',tolN:.1,tolD:20,tolA:.6,radius:0});
  assert.equal(isolated.variants.length,2);
  close(isolated.reference[0].D,r.data.D);
});
