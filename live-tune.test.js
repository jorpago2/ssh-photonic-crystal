import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults} from './physics.js';
import {projectedRows} from './projected.js';
import {tuningBounds} from './live-tune.js';

test('holding λ limits the period change and counts both films', () => {
  // λ = 1000 nm. At Λ/λ = 0.85 the period can grow by 350 nm.
  assert.deepEqual(tuningBounds('d1',defaults,'lambda',10,800),[10,450]);
  assert.deepEqual(tuningBounds('d2',defaults,'lambda',10,800),[10,275]);
  assert.deepEqual(tuningBounds('d2',{...defaults,d2:150,f:.6},'lambda',10,800),[10,275]);
  assert.deepEqual(tuningBounds('d2',defaults,'f',10,800),[10,800]);
});

test('at fixed normalized frequency the slider respects the material wavelength interval', () => {
  const p = {...defaults,materials:{nh:{min:900,max:1100}}};
  assert.deepEqual(tuningBounds('d3',p,'f',10,800),[150,250]);
  assert.deepEqual(tuningBounds('d2',p,'f',10,800),[75,125]);
  assert.deepEqual(tuningBounds('d2',p,'lambda',10,800),[10,275]);
});

test('independent refractive index controls keep the film above the spacer', () => {
  assert.deepEqual(tuningBounds('nl',defaults,'f',1,4.2),[1,3.499]);
  assert.deepEqual(tuningBounds('nh',defaults,'f',1,4.2),[1.601,4.2]);
});

test('live preview uses the same band and edge solver at shared frequencies', () => {
  const p = {...defaults,d1:150};
  const preview = projectedRows(p,1,true,0,64);
  const full = projectedRows(p,1,true);
  assert.equal(full.length,320);
  assert.equal(preview.length,64);
  preview.forEach((row,i) => assert.deepEqual(row,full[5*i+2]));
});
