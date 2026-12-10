import test from 'node:test';
import assert from 'node:assert/strict';
import {act,defaults,layer,tau,weight} from './physics.js';
import {atWavelength,example} from './design-materials.js';
import {dimerRoot} from './design-dimer.js';
import {perturbedEdge,trimTool} from './design-trim.js';

const p=example('trim'),o={p,lambda:1550,material:'nitride',target:.2,maxChange:5,band:40,refine:true};
const close=(x,y,tol)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<tol,'Expected '+y+', received '+x);

// Start at the cladding and march forwards in the physical field basis to
// the next film entrance. The next unmodified dimer must reproduce the
// same field direction with an amplitude strictly below unity.
function checkBoundary(row,changes){
  const l=row.lambda_nm,n=row.nominal_neff+row.tmm_delta_neff,q=atWavelength(p,l,'nitride');
  let v=[1,tau*weight(q,q.nc)*Math.sqrt(n*n-q.nc*q.nc)];
  const move=(index,width)=>{v=act(layer(q,index,width/l,1,n),v);};
  function pair(delta){
    move(q.nh,q.d2+delta);
    move(q.nl,q.d3);
    move(q.nh,q.d2+delta);
    move(q.nl,q.d1);
  }
  changes.forEach(pair);
  const a=v;
  pair(0);
  assert.ok(Math.hypot(...v)<Math.hypot(...a));
  close((a[0]*v[1]-a[1]*v[0])/Math.hypot(...a)/Math.hypot(...v),0,1e-10);
}

test('the three thickness coefficients have a double zero and control the curvature',()=>{
  const r=trimTool.run({...o,refine:false}),[a,b,c]=r.changes,x=r.plan.r;
  close(a+b*x+c*x*x,0,1e-14);
  close(b+2*c*x,0,1e-14);
  close(r.centre.predicted.ng,0,1e-9);
  close(r.centre.predicted.D,o.target,1e-7);
  close(r.centre.shift.D,.2032387,1e-6);
  assert.equal(r.fit,null);
});

test('both signs of dispersion can be reached with the same phase and group indices',()=>{
  for(const target of [.2,-.2]){
    const r=trimTool.run({...o,target});
    assert.ok(r.fit.met);
    assert.ok(r.changes.every(x=>Math.abs(x)<o.maxChange));
    close(r.check.shift.neff,0,1e-10);
    close(r.check.shift.ng,0,1e-9);
    close(r.check.shift.D,target,1e-6);
    close(r.centre.n.D,0,1e-6);
    assert.equal(r.rows.length,41);
    for(const row of r.rows){
      assert.ok(Number.isFinite(row.tmm_delta_D));
      assert.equal(row.trim_1_nm,r.changes[0]);
      checkBoundary(row,r.changes);
    }
    const html=trimTool.report(r,{...o,target},()=>'<div></div>');
    assert.match(html,/double root/);
    assert.doesNotMatch(html,/NaN|undefined/);
  }
});

test('the other field convention also supports a refined trim at fixed material indices',()=>{
  const r=trimTool.run({...o,p:defaults,lambda:1000,material:'constant'});
  assert.ok(r.fit.met);
  close(r.check.shift.D,o.target,1e-6);
  close(r.check.shift.ng,0,1e-9);
});

test('fabrication limits scale all offsets together and prevent a false success',()=>{
  const r=trimTool.run({...o,maxChange:.5});
  assert.equal(r.fit,null);
  assert.ok(r.plan.scale<1);
  close(Math.max(...r.changes.map(Math.abs)),.5,1e-12);
  close(r.centre.predicted.D,r.plan.scale*o.target,1e-7);
  assert.match(trimTool.report(r,o,()=>''),/limit reduces/);
});

test('the independent boundary solution recovers the matched law in an apodized prefix',()=>{
  const gaps=Array(8).fill(p.d3),base=dimerRoot(p,1550,1);
  close(perturbedEdge(p,1550,[],gaps),base.neff,1e-13);
  const local=(j,d)=>perturbedEdge(p,1550,[...Array(j).fill(0),d],gaps);
  const slope=j=>(local(j,.01)-local(j,-.01))/.02;
  close(slope(0),9.28577e-5,1e-10);
  close(slope(5),slope(0),1e-10);
  close(slope(10)/slope(0),Math.exp(4*base.gamma*(p.d1-p.d3)),1e-7);
});

test('reject a nondecaying tail, unmatched cladding or an unavailable branch',()=>{
  assert.throws(()=>trimTool.run({...o,p:{...p,d1:p.d3}}),/decay/);
  assert.throws(()=>trimTool.run({...o,p:{...p,nc:1}}),/cladding/);
  assert.equal(perturbedEdge({...p,d1:p.d3},1550,[1]),null);
  assert.equal(perturbedEdge(p,2500,[1]),null);
});
