import test from 'node:test';
import assert from 'node:assert/strict';
import {zeroSegments} from './scan-map.js';

test('zero dispersion is interpolated in physical coordinates on a nonuniform grid',()=>{
  const lines=zeroSegments([80,90,120],[160,200],[-4,-1,2,-4,-1,2]);
  assert.deepEqual(lines,[[[100,160],[100,200]]]);
});

test('a missing corner prevents extrapolation across an unresolved region',()=>{
  const lines=zeroSegments([0,1,2],[0,1],[-1,-1,-1,1,1,null]);
  assert.deepEqual(lines,[[[1,.5],[0,.5]]]);
  assert.deepEqual(zeroSegments([0,1],[0,1],[0,0,0,0]),[]);
});

test('a bilinear saddle joins the correct edges, including an exact crossing',()=>{
  const saddle=z=>zeroSegments([0,1],[0,1],z);
  assert.deepEqual(saddle([1,-1,-1,1]),[[[.5,0],[.5,1]],[[1,.5],[0,.5]]]);
  assert.deepEqual(saddle([3,-1,-1,3]),[[[.25,1],[0,.75]],[[.75,0],[1,.25]]]);
  assert.deepEqual(saddle([1,-3,-3,1]),[[[1,.75],[.75,1]],[[0,.25],[.25,0]]]);
});

test('exact zeros do not create a diagonal across a same-sign cell',()=>{
  const contour=z=>zeroSegments([0,1],[0,1],z);
  assert.deepEqual(contour([0,1,1,0]),[]);
  assert.deepEqual(contour([0,0,-1,1]),[[[0,0],[1,0]],[[.5,0],[.5,1]]]);
});
