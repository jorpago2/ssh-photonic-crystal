import {test} from 'node:test';
import assert from 'node:assert/strict';
import {act, defaults, edges, layer, period} from './physics.js';
import {fieldStack, solveStack, stackFromSpacers} from './design-physics.js';
import {runTask} from './design-engine.js';
import {envelopeLevels, envelopeRms, measuredEnvelope, predictEnvelope, refineEnvelope} from './design-envelope.js';

const p = defaults, lambda = 1000;
const options = {task:'inverse', p, lambda, n:9, mode:9, min:30, max:320,
  target:'1 .9 .8 .7 .6 .5 .4 .3 .2'};

test('analytical dimer amplitudes agree with direct TE and TM propagation across unequal spacers', () => {
  for (const pol of ['TE', 'TM']) {
    const q = {...p, pol}, L = period(q), f = L / lambda;
    const e = edges(q, f)[0], edge = {neff:e.x / f, factor:e.factor};
    const stack = stackFromSpacers(q, [80, 125, 250, 160, 300]);
    const predicted = predictEnvelope(q, lambda, stack, edge);
    // At a fixed point in every identical dimer the magnitude scales
    // by the same factor as the peak, even when the field changes sign.
    let v = [1, e.left];
    const samples = [];
    for (const [i, a] of stack.entries()) {
      if (i % 4 === 1) samples.push(Math.abs(v[0]));
      v = act(layer(q, a.index, a.thickness / L, f, e.x), v);
    }
    assert.ok(envelopeRms(predicted, samples) < 1e-10);
    assert.deepEqual(envelopeLevels(q, lambda, stack, edge.neff), [4, 5]);
    const modes = solveStack(q, stack, lambda);
    assert.ok(modes[3].neff > edge.neff && modes[4].neff < edge.neff);
  }
});

test('prediction excludes end spacers, handles strong growth, and rejects mismatched or nonidentical dimers', () => {
  const edge = {neff:2.6, factor:-0.3};
  const stack = stackFromSpacers(p, [40, 100000, 100000, 500]);
  assert.deepEqual(predictEnvelope(p, lambda, stack, edge), [0, 0, 1]);
  assert.throws(() => predictEnvelope({...p, nc:1}, lambda, stack, edge), /matching/);
  stack[5].thickness++;
  assert.throws(() => predictEnvelope(p, lambda, stack, edge), /identical/);
});

test('measured peaks include film boundaries and exclude both claddings and internal spacers', () => {
  const stack = stackFromSpacers(p, [100, 100, 100]);
  const field = [[-1, 10], [50, -2], [450, 1], [500, 7], [550, 0], [950 + 1e-12, -1], [1100, 10]];
  assert.deepEqual(measuredEnvelope(field, stack), [1, 0.5]);
});

test('finite refinement improves the RMS, preserves terminations, and returns a reusable guided mode', () => {
  const stack = stackFromSpacers(p, [42, ...Array(8).fill(100), 670]);
  const o = {...options, stack};
  const input = runTask(o), copy = structuredClone(input);
  const r = refineEnvelope(o, input);
  assert.deepEqual(input, copy);
  assert.ok(r.refinement.after < r.refinement.before);
  assert.deepEqual(r.refinement.levels, [9, 10]);
  assert.ok(r.refinement.levels.includes(r.selected.level));
  assert.equal(r.spacers[0], 42);
  assert.equal(r.spacers.at(-1), 670);
  assert.ok(r.spacers.slice(1, -1).every(d => d >= o.min && d <= o.max));
  assert.deepEqual(r.stack, stackFromSpacers(p, r.spacers));
  assert.equal(r.refinement.after, envelopeRms(measuredEnvelope(r.selected.field, r.stack), r.target));
  const all = solveStack(p, r.stack, lambda);
  assert.deepEqual(r.modes, all.map(m => m.neff));
  assert.equal(all.find(m => m.level === r.selected.level).neff, r.selected.neff);
});

test('the other member of the pair can fit a centred target better', () => {
  const o = {...options, target:'.1 .2 .4 .8 1 .8 .4 .2 .1', min:10, max:800};
  const input = runTask(o);
  const mode = solveStack(p, input.stack, lambda).find(m => m.level === 9);
  const r = refineEnvelope(o, {...input, selected:mode});
  assert.equal(r.refinement.initialLevel, 9);
  assert.equal(r.selected.level, 10);
  assert.ok(r.refinement.after < 0.05);
});

test('a perfect finite fit is retained even when both branches are available', () => {
  const o = {...options, min:190, max:190};
  const input = runTask(o);
  const field = fieldStack(p, input.stack, lambda, input.selected.neff, {samples:64}).points;
  const target = measuredEnvelope(field, input.stack);
  const r = refineEnvelope(o, {...input, target});
  assert.equal(r.refinement.before, 0);
  assert.equal(r.refinement.after, 0);
  assert.deepEqual(r.stack, input.stack);
  assert.equal(r.selected.level, input.selected.level);
});
