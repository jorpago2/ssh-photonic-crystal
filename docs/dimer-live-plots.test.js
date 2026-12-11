import test from 'node:test';
import assert from 'node:assert/strict';
import {residual,bands} from './dimer-live-plots.js';

test('effective-index axes retain decimal tick labels at narrow ranges',()=>{
  const graph=residual({residual:[[1.6000001,-1],[1.6000011,1]],root:null});
  const ticks=[...graph.matchAll(/<text x="[^"]+" y="180" text-anchor="middle"[^>]*>([^<]+)<\/text>/g)].map(m=>m[1]);
  assert.ok(ticks.length>1);
  assert.equal(new Set(ticks).size,ticks.length);
  assert.ok(ticks.every(t=>!/[eE]/.test(t)));
  const bandPlot=bands({bands:[[[0,1.6000001],[1,1.6000011]]],root:null});
  assert.doesNotMatch(bandPlot,/>[0-9.]+e[+-][0-9]+<\/text>/i);
});
