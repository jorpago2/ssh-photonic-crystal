import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults, period, spectrum, finiteModes, classifyFiniteMode, classifyBandAndField} from './physics.js';
import {modes, interfaceStack, defectStack, apodized} from './design-engine.js';
import {periodicStack, stackFromSpacers} from './design-physics.js';
import {classifyDesignModes} from './design-classify.js';

const p = defaults, n = 9, lambda = 1000;

function compareWithFiniteGuide(base, actual, stack) {
  const f = period(actual) / lambda, spec = spectrum(actual, f);
  const expected = finiteModes(actual, f, n).map(m => classifyFiniteMode(actual, f, n, m, spec));
  const result = classifyDesignModes(base, stack, lambda, modes(base, stack, lambda));
  assert.equal(result.reference, 'periodic');
  assert.equal(result.f, f);
  assert.equal(period(result.cell), period(actual));
  assert.equal(result.list.length, expected.length);
  result.list.forEach((mode, i) => {
    assert.ok(Math.abs(mode.neff - expected[i].x / f) < 1e-8);
    assert.equal(mode.kind, expected[i].kind);
  });
  return result.list;
}

test('Design Tools and the finite waveguide agree on every reference mode in both polarizations', () => {
  for (const pol of ['TM', 'TE']) {
    const q = {...p, pol};
    const list = compareWithFiniteGuide(q, q, periodicStack(q, n));
    assert.equal(list.filter(m => m.kind === 'edge-localized').length, 2);
    assert.ok(list.some(m => m.kind === 'bulk-like'));
  }
});

test('uniform custom spacers use the actual period, including the half-spacer terminations', () => {
  const stack = stackFromSpacers(p, Array(n+1).fill(200));
  const list = compareWithFiniteGuide(p, {...p, d1: 200}, stack);
  assert.ok(list.every(m => m.kind === 'bulk-like'));
});

test('modified guides use reference bands and keep interior gap modes separate from edge modes', () => {
  const domain = interfaceStack(p, n, 4);
  for (const stack of [domain, defectStack(p, n, 4, 270), stackFromSpacers(p, apodized(p,n,'linear',70,160,''))]) {
    const result = classifyDesignModes(p, stack, lambda, modes(p, stack, lambda));
    assert.equal(result.reference, 'reference');
    assert.equal(result.f, period(p)/lambda);
    assert.deepEqual(result.cell, p);
    assert.ok(result.list.some(m => m.kind === 'bulk-like'));
    if (stack === domain) {
      assert.ok(result.list.some(m => m.kind === 'gap mode' && m.middle > m.outer));
      assert.ok(result.list.some(m => m.kind === 'edge-localized' && m.outer > m.middle));
    }
  }
});

test('quarter integrals clip to the physical stack and interpolate across region boundaries', () => {
  const spec = {gaps: [{l:{x:1, parity:'even'}, h:{x:2, parity:'odd'}}], bands:[]};
  const result = classifyBandAndField(spec, 1.5, 0, 4, () => [[-1,100],[0,0],[4,4],[5,100]]);
  assert.equal(result.kind, 'edge-localized');
  assert.ok(Math.abs(result.outer - 38/3) < 1e-12);
  assert.ok(Math.abs(result.middle - 26/3) < 1e-12);
});
