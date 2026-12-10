import {test} from 'node:test';
import assert from 'node:assert/strict';
import {runTask, designBranch, designDispersion} from './design-engine.js?v=34';
import {refineEnvelope, measuredEnvelope, envelopeRms} from './design-envelope.js?v=1';
import {solveStack} from './design-physics.js';
import {recoverSpectrum} from './design-joint.js';

const p = {nl:1.6, nh:3.5, nc:1.6, d1:100, d2:100, d3:200, pol:'TM'};
const spectral = {
  lambda:1000, pol:p.pol, targetD:-17, targetIndex:2.68, indexScale:.01, dispersionScale:1,
  objective:'point', d2min:70, d2max:130, d3min:140, d3max:260
};
const input = {
  task:'inverse', p, lambda:1000, n:5, mode:5, target:'1 .9 .8 .7 .6',
  min:20, max:300, spectral, joint:true, envelopeScale:.05, jointDScale:1
};
const spacers = stack => stack.filter(a => a.kind === 'spacer');

test('measurement without recovery reports the actual finite dispersion and leaves the design intact', () => {
  const source = runTask(input);
  const r = recoverSpectrum({...input, joint:false}, source);
  assert.deepEqual(r.stack, source.stack);
  assert.deepEqual(r.selected, source.selected);
  assert.deepEqual(r.joint.before, r.joint.after);
  assert.equal(r.joint.reason, null);
  const sweep = runTask({...input, task:'dispersion', stack:r.stack, mode:r.selected.level,
    start:998, end:1002, points:5});
  const value = r.joint.after;
  assert.equal(value.neff, sweep.data[2].neff);
  assert.ok(Math.abs(value.D - sweep.data[2].D) < 1e-6);
  assert.equal(value.score, Math.abs(value.D - spectral.targetD));
});

test('spectral design, envelope refinement and joint correction retain every spacer and the selected mode', () => {
  const design = runTask({...spectral, task:'optimize', p, n:5, mode:5, edgeOrder:1});
  const o = {...input, p:{...p, d2:design.best.d2, d3:design.best.d3}, stack:design.stack};
  const source = refineEnvelope(o, runTask(o)), original = structuredClone(source);
  const r = recoverSpectrum(o, source);
  const {before, after} = r.joint;
  assert.deepEqual(source, original);
  assert.deepEqual(r.refinement, source.refinement);
  assert.deepEqual(spacers(r.stack), spacers(source.stack));
  assert.deepEqual(r.spacers, source.spacers);
  assert.equal(r.selected.level, source.selected.level);
  assert.ok(after.loss < before.loss);
  assert.ok(after.d2 >= spectral.d2min && after.d2 <= spectral.d2max);
  assert.ok(after.d3 >= spectral.d3min && after.d3 <= spectral.d3max);
  assert.equal(r.stack[1].thickness, after.d2);
  assert.equal(r.stack[2].thickness, after.d3);
  const q = {...p, d2:after.d2, d3:after.d3};
  const all = solveStack(q, r.stack, o.lambda);
  assert.deepEqual(r.modes, all.map(m => m.neff));
  assert.equal(after.neff, all.find(m => m.level === r.selected.level).neff);
  assert.equal(after.rms, envelopeRms(measuredEnvelope(r.selected.field, r.stack), r.target));
  for (const v of [before, after]) {
    const loss = Math.hypot(v.rms / o.envelopeScale, v.score / o.jointDScale,
      (v.neff - spectral.targetIndex) / spectral.indexScale);
    assert.ok(Math.abs(loss - v.loss) < 1e-12);
  }
});

test('band recovery compares both designs at 17 wavelengths and omits an absent index target', () => {
  const o = {...input, spectral:{...spectral, objective:'band', band:50, targetIndex:null},
    envelopeScale:.03, jointDScale:2};
  const source = runTask(o), r = recoverSpectrum(o, source);
  assert.ok(r.joint.after.loss <= r.joint.before.loss);
  for (const [result, v] of [[source, r.joint.before], [r, r.joint.after]]) {
    const q = {...p, d2:v.d2, d3:v.d3};
    const errors = Array.from({length:17}, (_,i) => {
      const l = o.lambda + o.spectral.band * (i - 8) / 16;
      const m = designBranch(q, result.stack, l, result.selected);
      return designDispersion(q, result.stack, l, m) - spectral.targetD;
    });
    assert.ok(Math.abs(v.score - Math.hypot(...errors) / Math.sqrt(17)) < 1e-6);
    assert.equal(v.loss, Math.hypot(v.rms / o.envelopeScale, v.score / o.jointDScale));
  }
});

test('fixed bounds retain the input, and incompatible references are never compared', () => {
  const source = runTask(input);
  const fixed = {...spectral, d2min:p.d2, d2max:p.d2, d3min:p.d3, d3max:p.d3};
  const r = recoverSpectrum({...input, spectral:fixed}, source);
  assert.deepEqual(r.stack, source.stack);
  assert.deepEqual(r.joint.before, r.joint.after);
  assert.match(r.joint.reason, /retained/);
  for (const mismatch of [{pol:'TE'}, {lambda:1010}]) {
    const skip = recoverSpectrum({...input, spectral:{...spectral, ...mismatch}}, source);
    assert.equal(skip.joint.after, null);
    assert.match(skip.joint.reason, /different/);
  }
  assert.equal(recoverSpectrum({...input, spectral:null}, source), source);
  assert.throws(() => recoverSpectrum({...input, jointDScale:0}, source), /positive/);
});
