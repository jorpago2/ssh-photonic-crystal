import test from 'node:test';
import assert from 'node:assert/strict';
import {cell,defaults,period,spectrum} from './physics.js';
import {interfaceStack,defectStack} from './design-engine.js';
import {solveStack} from './design-physics.js';
import {interfaceEstimates} from './design-interface.js';

const p=defaults,lambda=1000;
const domain={interfaceKind:'domain',cell:4};
const defect={interfaceKind:'defect',cell:5,defect:100};

test('a continuous periodic crystal has no localized junction mode',()=>{
  assert.deepEqual(interfaceEstimates({...p,d3:p.d1},lambda,domain),[]);
  assert.deepEqual(interfaceEstimates(p,lambda,{...defect,defect:p.d3}),[]);
});

test('junction roots lie in stop bands and decay into both crystals',()=>{
  for(const pol of ['TE','TM']){
    const base={...p,pol},f=period(base)/lambda;
    const {bands,gaps}=spectrum(base,f);
    for(const feature of [domain,defect]){
      const roots=interfaceEstimates(base,lambda,feature);
      assert.equal(roots.filter(r=>r.order===1).length,feature===domain?1:2);
      for(const root of roots){
        const x=f*root.neff;
        assert.ok(gaps.some(g=>g.l.x<x&&x<g.h.x));
        assert.equal(root.order,bands.filter(b=>b.l.x>x).length);
        const u=Math.abs(cell(base,f,x)[0]);
        for(const factor of [root.leftFactor,root.rightFactor]){
          assert.ok(factor>0&&factor<1);
          assert.ok(Math.abs((factor+1/factor)/2-u)<1e-10);
        }
      }
    }
  }
});

test('the ideal junction has no outer cladding or absolute position',()=>{
  for(const feature of [domain,defect]){
    const roots=interfaceEstimates(p,lambda,feature);
    assert.deepEqual(interfaceEstimates({...p,nc:3},lambda,{...feature,cell:1}),roots);
  }
  // This wider gap supports a state below the outer cladding light line
  // in effective index. No guided finite-waveguide counterpart is implied.
  const roots=interfaceEstimates(p,lambda,{...defect,defect:270});
  assert.equal(roots.length,1);
  assert.ok(roots[0].neff<p.nc);
});

test('finite stacks approach the domain and single-gap predictions',()=>{
  for(const feature of [domain,defect]){
    const finite=n=>solveStack(p,feature===domain
      ?interfaceStack(p,n,Math.floor(n/2))
      :defectStack(p,n,Math.ceil(n/2),feature.defect),lambda);
    const short=finite(5),long=finite(21);
    for(const root of interfaceEstimates(p,lambda,feature)){
      const distance=modes=>Math.min(...modes.map(m=>Math.abs(m.neff-root.neff)));
      assert.ok(distance(long)<distance(short));
      assert.ok(distance(long)<3e-8);
    }
  }
});
