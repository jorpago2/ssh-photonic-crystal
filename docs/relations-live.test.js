import test from 'node:test';
import assert from 'node:assert/strict';
import {couplingLength,participation,sensitivity,coatingResidual} from './relations-live.js';

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,`${a} differs from ${b}`);

test('coupling length uses wavelength in nm and reports µm',()=>{
 near(couplingLength(1000,.001),500);
 assert.equal(couplingLength(1000,0),Infinity);
});

test('infinite geometric participation and correlated-error limits',()=>{
 near(participation(0),1);
 near(participation(.7),1.49/.51);
 near(sensitivity(4,0),.5);
 near(sensitivity(4,1),1);
});

test('a matched uniform coating preserves the required decaying field ratio',()=>{
 for(const pol of ['TE','TM']){
  const c={ne:2.6,nc:1.6,nl:1.6,nf:1.6,thickness:200,lambda:1000};
  near(coatingResidual(c,pol),0);
  const mismatched={...c,nc:1.45,nf:2,thickness:0};
  const k=2*Math.PI/c.lambda,sc=pol==='TE'?1/mismatched.nc**2:1,sl=pol==='TE'?1/c.nl**2:1;
  const u=sc*k*Math.sqrt(c.ne**2-mismatched.nc**2),v=sl*k*Math.sqrt(c.ne**2-c.nl**2);
  near(coatingResidual(mismatched,pol),(u-v)/Math.hypot(u,v));
  assert.equal(coatingResidual({...c,ne:1.5},pol),null);
 }
});
