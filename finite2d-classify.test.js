import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyLocalization} from './finite2d-classify.js';

const y=[-1,0,1];
function mode(a){
  const real=[a,a],imaginary=[a.map(()=>0),a.map(()=>0)];
  return {fields:Object.fromEntries(['Ex','Ey','Ez'].map(k=>[k,{real,imaginary}]))};
}
function classify(a){
  const n=a.length,edges=Array.from({length:n+1},(_,i)=>i-n/2);
  return classifyLocalization(mode(a),edges,y,n,2,n);
}

test('strong end peaks and inward decay identify single and paired edge profiles',()=>{
  const pair=classify([4,3,2,1,1,2,3,4]);
  assert.equal(pair.kind,'edge-localized');
  assert.deepEqual(pair.peaks,[1,8]);
  assert.equal(pair.ratio,5);
  assert.equal(pair.fraction,5/6);
  assert.equal(classify([4,2,1,.5,.25,.125]).kind,'edge-localized');
  assert.equal(classify([4,2,1,2,4]).kind,'edge-localized');
});

test('weak edge contrast, displaced peaks and renewed growth are ambiguous',()=>{
  const weak=classify([1.12,1.06,1,1,1,1,1.06,1.12]);
  assert.ok(weak.ratio>1&&weak.ratio<1.2);
  assert.equal(weak.kind,'ambiguous');
  assert.equal(classify([1,4,1,.1,.1,1,4,1]).kind,'ambiguous');
  // The unpaired central cell must not be divided by two.
  assert.equal(classify([5,2,2.4,2,5]).kind,'ambiguous');
  assert.equal(classify([4,1,1,4]).kind,'ambiguous');
});

test('uniform and centre-dominated fields are bulk-like, invalid data remain undetermined',()=>{
  assert.equal(classify([1,1,1,1,1]).kind,'bulk-like');
  assert.equal(classify([1,2,4,4,2,1]).kind,'bulk-like');
  assert.equal(classify([0,0,0,0,0]).kind,'undetermined');
  assert.equal(classify([1,2,NaN,2,1]).kind,'undetermined');
  assert.equal(classifyLocalization(mode([4,1,4]),[-3,-1,1,3],y,6,2,6).kind,'undetermined');
});

test('nonuniform cells, partial height and imaginary fields use the actual overlap area',()=>{
  const zero=[[0,0,0,0],[0,0,0,0]],one=[[1,1,1,1],[1,1,1,1]];
  const m={fields:Object.fromEntries(['Ex','Ey','Ez'].map(k=>[k,{real:zero,imaginary:one}]))};
  const r=classifyLocalization(m,[-2,-1.7,-.3,1.1,2],y,4,1,2);
  assert.ok(Math.abs(r.ratio-1)<1e-12);
  assert.deepEqual(r.peaks,[1,2]);
  const a=classifyLocalization(mode([0,2,0]),[-1,-.8,.4,1],y,2,1,5);
  assert.ok(Math.abs(a.fraction-.25)<1e-12);
});

test('separable EIM and explicitly sampled fields give the same localization',()=>{
  const x=[-4,-3,-2,-1,0,1,2,3,4],y=[-2,-.25,.25,1,2];
  const vertical=Float64Array.of(-.25,1,.5,20);
  for(const field of [[0,4,-2,1,-1,2,-4,0],[0,1,3,-1,1,-3,1,0],[0,1,-1,4,4,-1,1,0]]){
    const real=Array.from(vertical,v=>field.map(a=>a*v));
    const zero=real.map(row=>row.map(()=>0)),absent={real:zero,imaginary:zero};
    const full={fields:{Ex:absent,Ey:{real,imaginary:zero},Ez:absent}};
    const expected=classifyLocalization(full,x,y,6,1,6);
    assert.deepEqual(classifyLocalization({field:Float64Array.from(field),vertical},x,y,6,1,6),expected);
  }
  // A nonzero field entirely outside the waveguide height gives no evidence.
  const outside={field:new Float64Array(8).fill(1),vertical:[0,0,0,1]};
  assert.equal(classifyLocalization(outside,x,y,6,1,6).kind,'undetermined');
});
