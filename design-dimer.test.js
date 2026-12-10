import test from 'node:test';
import assert from 'node:assert/strict';
import {act,cell,period,tau,weight} from './physics.js';
import {isolatedEdges} from './design-reference.js';
import {amplitudeRatio,dimerRoot,dimerRoots} from './design-dimer.js';

const dimer={nh:3.5,nl:1.6,d2:100,d3:200};
const close=(a,b,tol=1e-10)=>assert.ok(Math.abs(a-b)<tol,`${a} vs ${b}`);

test('dimer roots agree with independent gap and boundary matching for TE and TM',()=>{
  for(const pol of ['TE','TM']){
    const p={...dimer,pol};
    for(const lambda of [425,1000,1700]){
      const roots=dimerRoots(p,lambda);
      if(lambda===425)assert.deepEqual(roots.map(r=>r.order),[1,3]);
      for(const d1 of [50,100]){
        const edges=isolatedEdges({...p,nc:p.nl,d1},lambda);
        assert.deepEqual(roots.map(r=>r.order),edges.map(e=>e.order));
        for(const [i,root] of roots.entries()){
          close(root.neff,edges[i].neff);
          close(amplitudeRatio(root,d1),-edges[i].factor);
        }
      }
    }
    assert.equal(dimerRoot(p,425,2),null);
  }
});

test('changing d1 through d3 switches from decay to growth at the same dimer index',()=>{
  const lambda=1000;
  for(const pol of ['TE','TM']){
    const p={...dimer,pol};
    const root=dimerRoot(p,lambda,1);
    assert.equal(root.limit,p.d3);
    for(const d1 of [95,200,270]){
      const q={...p,d1},L=period(q),f=L/lambda;
      const ratio=amplitudeRatio(root,d1);
      assert.equal(Math.sign(ratio-1),Math.sign(d1-p.d3));
      const slope=weight(p,p.nl)*L*root.gamma;
      const [u,v]=act(cell(q,f,f*root.neff),[1,slope]);
      close(u,-ratio);
      close(v,-ratio*slope);
    }
  }
});

test('the cladding light line itself is excluded, even when d1 could be below d3',()=>{
  for(const pol of ['TE','TM']){
    const {d2,nh,nl}=dimer,t=Math.PI/4;
    const s=weight({pol},nh)/weight({pol},nl);
    const p={...dimer,pol,d3:2*d2/(s*t)};
    const cutoff=tau*d2*Math.sqrt(nh*nh-nl*nl)/t;
    assert.ok(dimerRoot(p,cutoff*.999,1).neff>nl);
    assert.equal(dimerRoot(p,cutoff,1),null);
    assert.equal(dimerRoot(p,cutoff*1.001,1),null);
  }
});
