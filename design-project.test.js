import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults,period} from './physics.js';
import {periodicStack} from './design-physics.js';
import {sharedCell,plotRows,rowsCSV} from './design-project.js';
import {normalizedField} from './finite2d-common.js';

test('project transfers use the solved repeating cell at the physical wavelength',()=>{
  const fitted={...defaults,d1:176.123456,d2:110,d3:260,nc:1.55};
  const stack=periodicStack(fitted,4);
  const source={p:{...defaults,nc:1.55},stack,n:4,lambda:1320};
  const {p,n,lambda}=sharedCell(source);
  assert.equal(p.d1,fitted.d1);
  assert.equal(p.f,period(fitted)/lambda);
  assert.equal(p.linked,false);
  assert.equal(n,4);
  assert.equal(sharedCell({...source,n:5}),null);
  assert.equal(sharedCell({...source,feature:{cell:2}}),null);
  stack[4].thickness+=1;
  assert.equal(sharedCell(source),null);
});

test('design CSV keeps series, units, gaps and unrounded values',()=>{
  const rows=plotRows([{title:'A, B',xlabel:'λ (nm)',ylabel:'D',series:[
    {label:'"edge"',data:[[1000,1.123456789]]},{data:[[1010,null]]}
  ]}]);
  assert.equal(rowsCSV(rows),[
    '"plot","series","x_axis","y_axis","x","y"',
    '"A, B","""edge""","λ (nm)","D","1000","1.123456789"',
    '"A, B","2","λ (nm)","D","1010",""'
  ].join('\r\n'));
});

test('field export uses the same component mapping and normalization as mode maps',()=>{
  const eim=normalizedField({field:[-2,1],vertical:[3,1]});
  assert.equal(eim(0,0),-1);
  assert.equal(eim(1,1),1/6);
  const vector=normalizedField({fields:{Ey:{real:[[0,1],[-4,2]]}}},'Ex');
  assert.equal(vector(1,0),.25);
  assert.equal(vector(0,1),-1);
});
