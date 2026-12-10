import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyLocalization} from './finite2d-classify.js';
const edges=[-2,-1,0,1,2], y=[-1,0,1];
function mode(a){const real=[a,a],imaginary=[a.map(()=>0),a.map(()=>0)];return {fields:Object.fromEntries(['Ex','Ey','Ez'].map(k=>[k,{real,imaginary}]))};}
test('localization integrates complex field intensity in outer quarters and centre',()=>{
 let m=classifyLocalization(mode([4,1,1,4]),edges,y,4,2);assert.equal(m.kind,'edge-localized');assert.equal(m.ratio,16);
 m=classifyLocalization(mode([1,4,4,1]),edges,y,4,2);assert.equal(m.kind,'bulk-like');assert.equal(m.ratio,1/16);
 m=classifyLocalization(mode([0,0,0,0]),edges,y,4,2);assert.equal(m.kind,'undetermined');
});
test('classification accounts for cell widths and imaginary field components',()=>{
 const zero=[[0,0,0,0],[0,0,0,0]], one=[[1,1,1,1],[1,1,1,1]];
 const m={fields:Object.fromEntries(['Ex','Ey','Ez'].map(k=>[k,{real:zero,imaginary:one}]))};
 const result=classifyLocalization(m,[-2,-1.7,-.3,1.1,2],y,4,2);
 assert.ok(Math.abs(result.ratio-1)<1e-12);
});
