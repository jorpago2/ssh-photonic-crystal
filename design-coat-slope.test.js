import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults,bisect} from './physics.js';
import {dimerRoot} from './design-dimer.js';
import {coatingSolutions} from './design-coating.js';
import {example,atWavelength} from './design-materials.js';
import {coatSlopeTool as tool} from './design-coat-slope.js';

const web={p:{...defaults,linked:false,nc:1},lambda:1000,material:'constant',index:3.5,branch:1,other:150,span:40};
const p=example('coatSlope');
const paper={p,lambda:1550,material:'nitride',index:p.nh,branch:1,other:(p.d1+p.d3)/2,span:62};
const near=(x,y,t)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<t,x+' vs '+y);

test('one thickness restores the centre index for two spacings and the quadratic index restores both derivatives',()=>{
  const r=tool.run(paper),[target,a,b,qa,qb]=r.centreModes;
  near(r.film.t,152.493204,1e-6);
  near(target.neff,1.48242190763,1e-10);
  for(const mode of [a,b,qa,qb])near(mode.neff,target.neff,1e-10);
  for(const mode of [qa,qb]){
    near(mode.ng,target.ng,1e-8);
    near(mode.D,target.D,2e-6);
  }
  near(a.D,1.625533,1e-5);
  near(b.D,.606420,1e-5);
  const last=r.rows.at(-1);
  assert.ok(Math.abs(last.delta_D_quadratic_A)>.001); // local, not broadband equality
  assert.ok(Math.abs(last.shift_quadratic_A)<.01*Math.abs(last.shift_constant_A));
  assert.match(tool.report(r,paper,()=>''),/strictly transparent interval/);
});

test('implicit material derivatives agree with independently rematching the fixed thickness at nearby wavelengths',()=>{
  const r=tool.run(paper);
  function required(l){
    const q=atWavelength(p,l,paper.material),n=dimerRoot(q,l,1).neff;
    const error=k=>coatingSolutions(q,l,n,k,0,5000)[0].t-r.film.t;
    assert.ok(error(p.nh-.01)*error(p.nh+.01)<0);
    return bisect(error,p.nh-.01,p.nh+.01);
  }
  const h=.0005,plus=required(1550+1000*h),minus=required(1550-1000*h);
  near(r.slope,(plus-minus)/(2*h),1e-5);
  near(r.curvature,(plus-2*p.nh+minus)/h**2,1e-4);
});

test('the first and second propagating solutions and an evanescent coating recover the web reference',()=>{
  for(const options of [web,{...web,branch:2},{...web,index:2}]){
    const r=tool.run(options),m=r.rows[20];
    near(m.mismatch_quadratic,0,1e-10);
    near(m.delta_D_quadratic_B,0,2e-5);
    assert.ok(Math.abs(m.delta_D_constant_B)>.01);
    assert.equal(r.rows.length,41);
    assert.ok(r.rows.every(x=>Number.isFinite(x.D_quadratic_A)));
  }
});

test('rejects a matched exterior, an unbound target, a missing coating order and a nondecaying second crystal',()=>{
  assert.throws(()=>tool.run({...web,p:defaults}),/independent cladding/);
  assert.throws(()=>tool.run({...web,p:{...web.p,nc:2.9}}),/above both/);
  assert.throws(()=>tool.run({...web,index:2,branch:2}),/positive matching/);
  assert.throws(()=>tool.run({...web,other:200}),/below/);
});
