import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults,edges,profile} from './physics.js';
import {solveDimer} from './docs/dimer-live-model.js';

const near=(x,y,tol=1e-10)=>assert.ok(Math.abs(x-y)<tol,`${x} differs from ${y}`);

test('the first dimer root and signed field agree with full boundary matching for both polarizations',()=>{
  for(const pol of ['TE','TM']){
    const r=solveDimer({...defaults,pol,nc:1.9,linked:false},1000);
    assert.equal(r.p.nc,r.p.nl);
    const mode=edges(r.p,r.f).find(m=>m.order===1);
    near(r.root.neff,mode.x/r.f);
    near(r.residual.find(([n])=>n===r.root.neff)[1],0);
    near(r.ratio,-mode.factor);
    near(r.depth,mode.depth);
    const reference=profile(r.p,r.f,mode,6).filter(([z])=>z>=0);
    // Both traces include the same 64 points per layer. The full solver
    // also includes a duplicate sample at every shared cell boundary.
    const actual=r.field.filter(([z])=>z>=0);
    let j=0;
    for(let i=0;i<reference.length;i++){
      if(i%321===320&&i+1<reference.length)continue;
      near(actual[j][0],reference[i][0]);
      near(actual[j++][1],reference[i][1]);
    }
    assert.equal(j,actual.length);
  }
});

test('changing only the spacer closes and reopens the first gap at fixed wavelength',()=>{
  const [bound,closed,growing]=[100,200,300].map(d1=>solveDimer({...defaults,d1},1000));
  assert.deepEqual(bound.residual,growing.residual);
  assert.deepEqual([bound.winding,closed.winding,growing.winding],[1,null,0]);
  assert.equal(closed.depth,null);
  assert.equal(growing.depth,null);
  assert.equal(closed.gap,0);
  for(const r of [bound,closed,growing]){
    near(r.root.neff,bound.root.neff);
    const [upper,lower]=r.bands.map(b=>b.at(-1));
    assert.equal(upper[0],1);
    assert.equal(lower[0],1);
    near(r.gap,upper[1]-lower[1]);
    if(r===closed)near(upper[1],r.root.neff);
    else assert.ok(lower[1]<r.root.neff&&r.root.neff<upper[1]);
    const cuts=r.field.filter(([z])=>Number.isInteger(z)&&z>=0);
    assert.equal(cuts.length,7);
    for(let i=1;i<cuts.length;i++)near(cuts[i][1]/cuts[i-1][1],-r.ratio);
  }
});

test('the residual and available bulk bands remain visible beyond light-line cutoff',()=>{
  const r=solveDimer(defaults,2500);
  for(const key of ['root','ratio','depth','winding'])assert.equal(r[key],null);
  assert.deepEqual(r.field,[]);
  assert.ok(r.residual.length&&r.residual.every(([,y])=>y>0&&Number.isFinite(y)));
  assert.ok(r.bands.length);
});

test('the residual excludes higher cotangent intervals and the narrow bands still meet at closure',()=>{
  const r=solveDimer({...defaults,d1:400,d3:400,d2:220,nl:1,nh:4.2},700);
  for(const [n,y] of r.residual){
    const t=2*Math.PI*r.p.d2*Math.sqrt(r.p.nh**2-n**2)/r.lambda;
    assert.ok(t>0&&t<Math.PI&&Number.isFinite(y));
  }
  for(const b of r.bands)near(b.at(-1)[1],r.root.neff);
  near(Math.max(...r.field.map(([,y])=>Math.abs(y))),1);
});
