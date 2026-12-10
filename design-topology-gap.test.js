import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults as p,period,cell} from './physics.js';
import {projectedGap,fitGap} from './design-topology-gap.js';

const base={p,lambda:1000,order:1,centre:2.6,width:.2,tolerance:.001,phase:'any',bounds:[[50,160],[50,160],[100,320]]};
const fixed=q=>[q.d1,q.d2,q.d3].map(d=>[d,d]);
const close=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,`${a} vs ${b}`);
test('inverse design meets both targets and its plotted bands obey the Bloch relation',()=>{
  const r=fitGap(base),f=period(r.p)/base.lambda;
  assert.ok(r.met);
  close(r.gap.centre,base.centre,base.tolerance);
  close(r.gap.width,base.width,base.tolerance);
  assert.ok(Math.abs(cell(r.p,f,r.gap.centre*f)[0])>1);
  for(const row of r.rows){
    close(cell(r.p,f,row.neff*f)[0],Math.cos(Math.PI*row.kz_Lambda_over_pi));
    assert.ok(row.neff>=r.gap.hi-1e-10||row.neff<=r.gap.lo+1e-10);
  }
});
test('swapping gaps preserves edges and reverses the phase constraint for both polarizations',()=>{
  for(const pol of ['TE','TM']){
    const a={...p,pol},b={...a,d1:a.d3,d3:a.d1};
    const ga=projectedGap(a,1000,1),gb=projectedGap(b,1000,1);
    close(ga.lo,gb.lo);close(ga.hi,gb.hi);
    assert.deepEqual(new Set([ga.zak,gb.zak]),new Set(['0','π']));
    const r=fitGap({...base,p:a,bounds:fixed(a),phase:ga.zak,tolerance:1e-10});
    assert.equal(r.met,false);
    assert.throws(()=>fitGap({...base,p:a,bounds:fixed(a),phase:gb.zak}),/No resolved gap/);
  }
});
test('a folded degeneracy, missing order or invalid interval cannot be reported as a designed gap',()=>{
  const equal={...p,d1:p.d3};
  assert.equal(projectedGap(equal,1000,1),null);
  assert.equal(projectedGap(p,1000,8),null);
  assert.throws(()=>fitGap({...base,bounds:fixed(equal)}),/No resolved/);
  assert.throws(()=>fitGap({...base,width:0}),/target edges/);
});
