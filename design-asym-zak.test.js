import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults,spectrum,tau} from './physics.js';
import {length,solveGap} from './design-asym-physics.js';
import {zakPhase} from './design-asym-zak.js';

const lambda=1000;
const phase=(p,n)=>zakPhase(p,lambda,solveGap(p,lambda),n);
function near(actual,expected,tol=1e-8){
  assert.ok(Number.isFinite(actual)&&actual>=0&&actual<tau);
  assert.ok(Number.isFinite(expected));
  const delta=actual-expected;
  assert.ok(Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta)))<tol,
    `${actual} vs ${expected} rad`);
}

for(const pol of ['TM','TE']){
  test(pol+' first-band Wilson phase agrees with both endpoint parity products',()=>{
    for(const d1 of [100,200]){
      const p={...defaults,pol,d1,d3:300-d1};
      const parity=spectrum(p,length(p)/lambda).bands[0].zak;
      assert.equal(parity,d1===100?'π':'0');
      near(phase(p),parity==='π'?Math.PI:0);
    }
    assert.equal(phase({...defaults,pol,d1:150,d3:150}),null);
  });

  test(pol+' equal spacers restore inversion about the thick film, displaced from the origin',()=>{
    const p={...defaults,pol,d1:150,d3:150,d2a:110,d2b:90};
    const centre=(p.d1+p.d2a)/2-length(p)/2;
    near(phase(p),tau*centre/length(p));
    near(phase({...p,d2a:90,d2b:110}),-tau*centre/length(p));
    near(phase(p),phase(p,512));
  });

  test(pol+' reflection reverses the phase and moving the cut shifts it by the origin offset',()=>{
    const p={...defaults,pol,d1:125,d3:175,d2a:110,d2b:90};
    const mirror={...p,d2a:p.d2b,d2b:p.d2a},angle=phase(p);
    near(phase(mirror),-angle);
    const shift=p.d1/2+p.d2a+p.d3/2;
    near(phase({...mirror,d1:p.d3,d3:p.d1}),angle-tau*shift/length(p));
    near(angle,phase(p,512),1e-6);
  });

  test(pol+' adaptive Wilson loop resolves a narrow avoided crossing',()=>{
    const p={...defaults,pol,d1:149.9,d3:150.1,d2a:100.1,d2b:99.9};
    near(phase(p),phase(p,512),1e-6);
  });
}

test('a missing band or unresolved branch has no reported phase',()=>{
  assert.equal(zakPhase(defaults,lambda,null),null);
  assert.equal(zakPhase(defaults,lambda,{low:2,high:2.1,top:null}),null);
});
