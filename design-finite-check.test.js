import assert from 'node:assert/strict';
import test from 'node:test';
import {defaults} from './physics.js';
import {guidedLevel} from './design-boundary-field.js';
import {example} from './design-materials.js';
import {spectrum,response,sameWidth} from './design-participation.js';
import {finiteCheck,finiteReport} from './design-finite-check.js';

function fixture(options={}){
  const o={p:example('sensitivity'),material:'nitride',lambda:1550,finiteN:40,draws:0,sigma:1,common:0,...options};
  const spec=spectrum(o),root=spec.roots[2];
  const b=response(spec,Array(8).fill(o.p.d3),o.p.d1,o.sigma,o.common);
  const a=response(spec,[],sameWidth(root,b.count),o.sigma,o.common);
  return [o,{root,D:spec.D,designs:[a,b]}];
}
const near=(x,y,tol)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<tol,`${x} differs from ${y}`);

test('a finite single-film termination shifts the periodic reference more at 40 dimers',()=>{
  const check=finiteCheck(...fixture()),[a,b]=check.designs;
  // Independent two-cladding shooting, 2 nm wavelength step and ±0.01 nm perturbations.
  near(a.finite_neff,1.4824245308737418,2e-12);
  near(a.finite_D,-.062572662,2e-6);
  near(b.finite_D,0,2e-6);
  near(a.finite_linear_sigma_D,.061066275,3e-6);
  near(b.finite_linear_sigma_D,.035336637,3e-6);
  assert.equal(check.rows.length,82);
  assert.equal(check.bounds,null);
  assert.doesNotMatch(finiteReport(check),/paired Gaussian/);
});

test('80 dimers retain the predicted reduction and track all paired draws',()=>{
  const check=finiteCheck(...fixture({finiteN:80,draws:256})),[a,b]=check.designs;
  near(a.finite_D,-.000138646,1e-6);
  near(b.finite_D,0,1e-6);
  near(a.finite_linear_sigma_D,.069732385,3e-6);
  near(b.finite_linear_sigma_D,.035335787,3e-6);
  assert.equal(check.paired,256);
  assert.equal(check.rows.length,2*(1+80+256));
  assert.ok(check.bounds[0]<-49.3&&check.bounds[1]>-49.3);
  assert.ok(b.finite_sample_sigma_D<a.finite_sample_sigma_D);
  assert.match(finiteReport(check),/256 of 256/);
});

test('constant-index Ex agrees with independent forward Sturm counting',()=>{
  const [o,r]=fixture({p:defaults,material:'constant',lambda:1000,finiteN:8});
  const {p}=o,check=finiteCheck(o,r);
  for(const [i,s] of r.designs.entries()){
    const film={index:p.nh,thickness:p.d2},gap={index:p.nl,thickness:p.d3};
    const stack=Array.from({length:8},(_,j)=>[film,gap,film,{index:p.nl,thickness:s.prefix[j]??s.tail}]).flat();
    stack.push(film);
    near(check.designs[i].finite_neff,guidedLevel(p,stack,o.lambda,9).neff,1e-11);
  }
});

test('shared variance combines signed derivatives and identical profiles see identical paired draws',()=>{
  const [o,r]=fixture({common:1,finiteN:12,draws:32});
  r.designs[1]=r.designs[0];
  const check=finiteCheck(o,r),[a,b]=check.designs;
  const sum=check.rows.filter(x=>x.design==='periodic'&&x.finite_record==='local derivative')
    .reduce((v,x)=>v+x.finite_dD_per_nm,0);
  near(a.finite_linear_sigma_D,Math.abs(sum),1e-9);
  assert.equal(a.finite_sample_sigma_D,b.finite_sample_sigma_D);
  assert.deepEqual(check.bounds,[0,0]);
});

test('invalid draws stay in the CSV and zero variance has no percentage interval',()=>{
  const [o,r]=fixture({finiteN:8,draws:32,sigma:0});
  const fixed=finiteCheck(o,r);
  assert.equal(fixed.designs[0].finite_linear_sigma_D,0);
  assert.equal(fixed.designs[1].finite_sample_sigma_D,0);
  assert.equal(fixed.bounds,null);
  const missing=finiteCheck({...o,sigma:1e4},r);
  assert.ok(missing.paired<o.draws);
  assert.equal(missing.rows.filter(x=>x.draw).length,2*o.draws);
  assert.match(finiteReport(missing),/Missing solutions/);
  assert.throws(()=>finiteCheck({...o,finiteN:81},r),/8–80/);
  assert.throws(()=>finiteCheck({...o,draws:3},r),/paired draws/);
});
