import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults,period,profile} from './physics.js';
import {runOrigin} from './design-topology-origin-core.js';

const run=(p={},lambda=1000,steps=21)=>runOrigin({p:{...defaults,...p},lambda,steps});
const near=(x,y)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<1e-8,`${x} vs ${y}`);

for(const pol of ['TM','TE']){
  test(pol+' first-gap branch reaches the parity exchange with unit limiting amplitude ratio',()=>{
    const r=run({pol});
    assert.equal(r.verdict,'ssh');
    assert.ok(r.closure&&r.inversion&&r.reference&&r.connected);
    assert.equal(r.selected,r.rows.length-1);
    const design=r.rows[r.selected],centre=r.rows[10];
    near(design.neff,pol==='TM'?2.618848417765:1.83763818494);
    near(centre.dimer_neff,centre.gap_high_neff);
    assert.equal(centre.dimer_ratio,1);
    assert.equal(centre.neff,null);
    assert.equal(centre.zak,null);
    for(const [i,row] of r.rows.entries()){
      near(row.period_nm,period(r.p));
      near(row.gap_low_neff,r.rows.at(-1-i).gap_low_neff);
      if(i<10){
        assert.equal(row.zak,'0');
        assert.equal(row.neff,null);
        assert.ok(row.dimer_ratio>1);
      }else if(i>10){
        assert.equal(row.zak,'π');
        near(row.neff,row.dimer_neff);
        near(-row.factor,row.dimer_ratio);
        assert.ok(row.neff>r.p.nc&&row.ratio<1);
      }
    }
    assert.ok(r.rows[11].ratio>design.ratio);
    const mode={...design,x:design.neff*r.p.f};
    assert.ok(profile(r.p,r.p.f,mode).every(pair=>pair.every(Number.isFinite)));
  });
}

test('swapping the gaps keeps the same bulk spectrum but selects the other termination',()=>{
  const r=run({d1:200,d3:100});
  assert.equal(r.selected,0);
  assert.ok(r.reference&&!r.connected);
  assert.equal(r.verdict,'none');
  assert.equal(r.rows[0].neff,null);
  assert.equal(r.rows.at(-1).zak,'π');
});

test('equal spacing has no isolated first band and no edge classification',()=>{
  const r=run({d1:200});
  assert.equal(r.rows.length,1);
  assert.equal(r.verdict,'closed');
  assert.ok(r.closure&&!r.inversion&&!r.reference);
  assert.equal(r.rows[0].zak,null);
});

test('independent cladding is traced back at fixed geometry and can remove a mode without changing the bulk',()=>{
  const r=run({nc:1.55,linked:false}),lost=run({nc:3.2,linked:false});
  assert.equal(r.verdict,'connected');
  assert.ok(r.continuation.every(t=>t.neff>t.nc&&t.ratio<1));
  near(r.continuation[0].neff,r.rows.at(-1).matched_neff);
  near(r.continuation.at(-1).neff,2.61758846469);
  assert.equal(lost.verdict,'none');
  assert.ok(lost.reference&&!lost.connected);
  assert.ok(lost.continuation.some(t=>t.neff===null));
  assert.deepEqual(r.rows.map(t=>t.zak),lost.rows.map(t=>t.zak));
});

test('a guided mode alone is insufficient if the reference path meets cutoff before the crossing',()=>{
  const r=run({pol:'TE'},1450),design=r.rows[r.selected];
  assert.equal(design.zak,'π');
  assert.ok(design.neff>r.p.nc&&design.ratio<1);
  assert.equal(r.verdict,'inconclusive');
  assert.equal(r.reference,false);
});

test('unresolved bands are distinct from an absent mode, and invalid grids are rejected',()=>{
  const r=run({},4000);
  assert.equal(r.verdict,'inconclusive');
  assert.equal(r.rows[r.selected].neff,null);
  assert.throws(()=>run({},1000,6),/odd/);
  assert.throws(()=>run({nc:4}),/index/);
  assert.throws(()=>run({},0),/wavelength/);
});

import {circlePoint} from './design-topology-winding.js';
import {cell,weight} from './physics.js';
import {parityFigure} from './design-topology-parity.js';
import {originTool} from './design-topology-origin.js';

test('a full turn, parity product and Zak phase agree in the first gap for both polarizations',()=>{
  for(const pol of ['TM','TE']){
    const r=run({pol});
    for(const s of r.rows){
      const a=s.dimer_ratio;
      if(a===1){
        assert.equal(circlePoint(a,1).phase,null);
        for(const k of ['winding','parity_product','polarization_mod_1','reflection_high','reflection_low'])
          assert.equal(s[k],null);
        continue;
      }
      const w=a<1?1:0;
      assert.equal(s.winding,w);
      near(circlePoint(a,0).phase,0);
      near(circlePoint(a,2).phase,2*w);
      near(circlePoint(a,1).phase,w);
      assert.equal(s.parity_product,(-1)**w);
      assert.equal(s.polarization_mod_1,w/2);
      assert.equal(s.zak,w?'π':'0');
      // At each antiperiodic band edge, the transfer matrix itself
      // identifies which component vanishes at the cut.
      const p={...r.p,d1:s.d1_nm,d3:s.d3_nm},f=s.normalized_frequency;
      for(const [neff,sign] of [[s.gap_high_neff,s.reflection_high],[s.gap_low_neff,s.reflection_low]]){
        const [u,b,c]=cell(p,f,neff*f);
        near(u,-1);
        assert.equal(sign,Math.abs(c)<Math.abs(b)?1:-1);
      }
    }
  }
});

test('the circle represents the matched reference even when the actual cladding removes the mode',()=>{
  const r=run({nc:3.2,linked:false}),s=r.rows[r.selected];
  assert.equal(s.winding,1);
  assert.equal(s.neff,null);
  assert.equal(r.verdict,'none');
  for(const result of [r,run({d1:200}),run({},4000),run()]){
    const html=originTool.report(result,{},()=>'<div></div>');
    assert.match(html,/winding number/i);
    assert.doesNotMatch(html,/NaN|Infinity|\[object Object\]/);
  }
});

test('the cell transfer at the dimer root links the leftmost circle point to band parity',()=>{
  for(const pol of ['TE','TM']){
    for(const s of run({pol}).rows){
      const p={...defaults,pol,d1:s.d1_nm,d3:s.d3_nm},f=s.normalized_frequency;
      const gammaL=2*Math.PI*f*Math.sqrt(s.dimer_neff**2-p.nl**2);
      const rho=s.dimer_ratio;
      const [,m12]=cell(p,f,s.dimer_neff*f);
      near(2*weight(p,p.nl)*gammaL*m12,1/rho-rho);
      if(rho!==1){
        assert.ok(s.dimer_neff>s.gap_low_neff&&s.dimer_neff<s.gap_high_neff);
        assert.equal(Math.sign(circlePoint(rho,1).x),s.parity_product);
        assert.equal(-Math.sign(m12),s.parity_product);
      }
    }
  }
});

test('the two standing waves show the calculated parity and avoid assigning a field at a degeneracy',()=>{
  for(const pol of ['TE','TM']){
    const r=run({pol},1000,5);
    for(const s of r.rows){
      const svg=parityFigure(s);
      assert.doesNotMatch(svg,/NaN|Infinity|undefined/);
      const curves=[...svg.matchAll(/<polyline points="([^"]+)"/g)];
      assert.equal(curves.length,s.zak===null?1:2);
      if(s.zak===null)assert.match(svg,/Both parities at the crossing/);
      for(const [i,curve] of curves.entries()){
        const y=curve[1].split(' ').map(pair=>Number(pair.split(',')[1]));
        const sign=(i?s.boundary_parity:s.centre_parity)==='even'?1:-1;
        const zero=(Math.max(...y)+Math.min(...y))/2;
        for(let j=0;j<y.length;j++)
          assert.ok(Math.abs((y[j]-zero)-sign*(y.at(-1-j)-zero))<.01);
      }
    }
  }
});
