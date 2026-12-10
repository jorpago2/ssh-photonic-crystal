import test from 'node:test';
import assert from 'node:assert/strict';
import {refinedAxis,nearestMode} from './scan-refine.js';

test('a region is bounded by the current grid and can sample between old points',()=>{
  const old=[50,100,150];
  assert.deepEqual(refinedAxis('d2',old,75,125,5,100),[75,87.5,100,112.5,125]);
  assert.throws(()=>refinedAxis('d2',old,49,100,4,100),/inside/);
  assert.throws(()=>refinedAxis('d2',old,70,70,4,100),/below/);
  assert.throws(()=>refinedAxis('n',[2,5,8],3,5,4,5),/repeating/);
  assert.throws(()=>refinedAxis('n',[2,5,8],3.1,5,2,5),/integer/);
});

test('the tracking anchor is resolved and measured relative to each axis span',()=>{
  const rows=[{value:100,valueY:1.5,neff:null},{value:100,valueY:1.59,neff:2},
    {value:110,valueY:1.51,neff:2.1}];
  assert.equal(nearestMode(rows,100,1.5,100,.1),2);
  assert.equal(nearestMode(rows,100,1.5,10,1),1);
  assert.equal(nearestMode(rows.slice(0,1),100,1.5,10,1),-1);
});
