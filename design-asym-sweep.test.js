import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults as p,profile} from './physics.js';
import {stack} from './design-asym-physics.js';
import {geometry,sweep} from './design-asym-sweep.js';
import {asymmetryTool} from './design-asymmetry.js';

const options={p,lambda:1000,steps:16,offset:10};
const r=sweep(options);
const at=(r,path,t)=>r.rows.find(x=>x.path===path&&x.t===t);
const close=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<tol,`${a} differs from ${b}`);

test('both paths preserve the period, share endpoints and exchange the spacers',()=>{
  for(const s of r.rows){
    close(s.d1_nm+s.d3_nm+s.film_A_nm+s.film_B_nm,500);
    close(s.film_A_nm+s.film_B_nm,200);
    assert.ok(s.zak_over_pi!=null||s.status==='closed');
  }
  for(const t of [0,1]){
    const a=at(r,'equal',t),b=at(r,'offset',t);
    assert.equal(a.neff,b.neff);
    assert.equal(a.plot_phase,b.plot_phase);
    assert.equal(b.d1_nm,t?200:100);
  }
  assert.equal(at(r,'equal',.5).zak_over_pi,null);
  assert.equal(at(r,'equal',.5).width,0);
  const mid=at(r,'offset',.5);
  close(mid.width,.16128525);
  close(mid.zak_over_pi,1.52);
  assert.equal(mid.status,'none');
  assert.match(asymmetryTool.report(r,{},()=>''),/148.26 nm/);
});

test('the edge branch reaches opposite bands when the film order is reversed',()=>{
  for(const [result,limit,spacing] of [[r,'upper band',148.257],[sweep({...options,offset:-10}),'lower band',150.65]]){
    const e=result.events.find(e=>e.path==='offset');
    assert.equal(e.limit,limit);
    const s=at(result,'offset',e.t);
    close(s.d1_nm,spacing,.002);
    assert.ok(s.width>.16&&s.ratio>.9999&&s.ratio<1);
    const cell=geometry(p,s.t,result.offset);
    const points=profile(cell,.5,{...s,x:s.neff*.5},2,stack(cell));
    const a=points.find(([z])=>z===0)[1],b=points.at(-1)[1];
    close(b/a,s.factor**2);
  }
});

test('zero offset reproduces closure, and invalid layer thicknesses are rejected',()=>{
  const same=sweep({...options,offset:0,steps:4});
  assert.equal(at(same,'offset',.5).status,'closed');
  assert.throws(()=>sweep({...options,offset:100}),/offset/);
  assert.throws(()=>sweep({...options,p:{...p,d1:p.d3}}),/different/);
});

test('an unresolved spectrum is never reported as an open gap',()=>{
  const partial=sweep({...options,lambda:1,steps:4});
  assert.match(asymmetryTool.report(partial,{},()=>''),/could not be resolved/);
  assert.equal(partial.events.length,0);
});
