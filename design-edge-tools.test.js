import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults as p,period} from './physics.js';
import {periodicStack,solveStack,fieldStack,overlapFields} from './design-physics.js';
import {edgeAt,edgePair,pairedDesign} from './design-pair.js';
import {tools} from './design-edge-tools.js';

const lambda=1000,estimate=edgeAt(p,lambda,1);
const base={p,lambda,n:7,estimate,selected:{level:7},counts:[4,6],widths:[65,150]};
const close=(a,b,tol=1e-9)=>assert.ok(Math.abs(a-b)<tol,`${a} vs ${b}`);

// Independent finite-stack eigenvalues from the node count, without using
// the isolated-edge matching equation to set either root or its symmetry.
function direct(q,n,l){
  const edge=edgeAt(q,l,1),stack=periodicStack(q,n);
  const inGap=solveStack(q,stack,l).filter(m=>m.neff>edge.low&&m.neff<edge.high);
  return Object.fromEntries(inGap.map(m=>[m.level%2?'S':'A',m]));
}

test('the pair equation gives the finite eigenvalues and signed field parity for even and odd N',()=>{
  for(const q of [p,{...p,pol:'TE',nc:1.75}])for(const n of [4,5]){
    const pair=edgePair(q,lambda,n,edgeAt(q,lambda,1)),modes=direct(q,n,lambda);
    for(const key of ['S','A']){
      const m=modes[key],even=key==='S';
      close(pair[key],m.neff);
      const r=pairedDesign(q,lambda,n,pair,even);
      assert.equal(r.selected.level,m.level);
      const field=fieldStack(q,r.stack,lambda,m.neff,{samples:64,tailSamples:160}).points;
      assert.ok(overlapFields(field,r.selected.field)>.99999);
      const a=r.selected.field;
      for(let j=0;j<a.length;j++)close(a[j][1],(even?1:-1)*a.at(-j-1)[1]);
    }
    assert.equal(pair.S>pair.A,n%2===1);
  }
});

test('penetration uses amplitude decay in periods or micrometres and refines the finite first-to-second peak ratio',()=>{
  for(const units of ['cells','um']){
    const depth=units==='cells'?1:.55;
    const r=tools.penetration.run({...base,units,depth,refine:true});
    assert.ok(r.last.error<r.initial.error);
    close(r.ideal.index,estimate.neff);
    const scale=q=>units==='cells'?1:period(q)/1000;
    close(-scale({...p,d1:r.ideal.d})/Math.log(r.ideal.factor),depth,1e-6);
    const f=fieldStack(r.p,r.stack,lambda,r.selected.neff,{samples:64}).points;
    const peak=i=>Math.max(...f.filter(([z])=>z>=i*period(r.p)+r.p.d1/2-1e-8&&
      z<=(i+1)*period(r.p)-r.p.d1/2+1e-8).map(([,v])=>Math.abs(v)));
    close(r.last.ratio,peak(1)/peak(0),1e-7);
    close(-scale(r.p)/Math.log(r.last.ratio),r.last.length);
    close(r.last.length,depth,1e-6);
  }
  assert.throws(()=>tools.penetration.run({...base,n:3}),/four cells/);
});

test('either coupling target gives the half-beat length of the direct finite pair and retains the chosen parity',()=>{
  for(const [metric,aim,level] of [['L',100,7],['split',.002,8]]){
    const r=tools.coupling.run({...base,task:'coupling',metric,aim,selected:{level}});
    const {S,A}=direct(r.p,r.n,lambda),split=Math.abs(S.neff-A.neff);
    close(r.best.pair.split,split);
    close(r.best.pair.L,lambda*.001/(2*split),1e-7);
    assert.ok(Math.abs(r.best.pair[metric]/aim-1)<1e-5);
    close(r.selected.neff,level%2?S.neff:A.neff);
  }
});

test('broadband coupling reports the worst relative error against a fixed length or each candidate’s centre value',()=>{
  for(const aim of [400,null]){
    const o={...base,task:'couplingBand',metric:'L',width:40,aim,counts:[4,5]};
    const r=tools.couplingBand.run(o),{samples,target,loss}=r.best;
    assert.equal(samples.length,17);
    assert.equal(samples[0].l,980);
    assert.equal(samples.at(-1).l,1020);
    close(target,aim??samples[8].L);
    close(loss,Math.max(...samples.map(s=>Math.abs(s.L/target-1))));
    for(const s of [samples[0],samples[8],samples.at(-1)]){
      const {S,A}=direct(r.p,r.n,s.l);
      close(s.L*Math.abs(S.neff-A.neff),s.l/2000);
    }
    assert.ok(r.options.every(row=>row[4]>=loss));
  }
});

test('minimum N tests both branches and the optional dispersion limit in fs/(nm cm)',()=>{
  const o={...base,counts:[1,10],tolN:1e-4,tolD:null};
  const indexOnly=tools.minimum.run(o),joint=tools.minimum.run({...o,tolD:.1});
  assert.equal(indexOnly.first.n,6);
  assert.equal(joint.first.n,8);
  for(const n of [7,8]){
    const row=joint.rows[n-1];
    const directModes=[-2,-1,0,1,2].map(j=>direct(p,n,lambda+j));
    const dispersion=v=>{
      // One nm step. Convert the second derivative to SI, then s/m² to fs/(nm cm).
      const d2=(-v[0]+16*v[1]-30*v[2]+16*v[3]-v[4])/(12e-18);
      return -(lambda*1e-9/299792458)*d2*1e4;
    };
    const isolated=dispersion([-2,-1,0,1,2].map(j=>edgeAt(p,lambda+j,1).neff));
    const ds=dispersion(directModes.map(m=>m.S.neff)),da=dispersion(directModes.map(m=>m.A.neff));
    close(joint.D,isolated,1e-6);
    close(row.Ds,ds,1e-6);
    close(row.Da,da,1e-6);
    close(row.dError,Math.max(Math.abs(ds-isolated),Math.abs(da-isolated)),1e-6);
    assert.equal(row.pass,n===8);
  }
  assert.ok(tools.minimum.run({...o,counts:[1,5]}).noDesign);
});

test('absent and unresolved pairs do not yield a coupling length or an exportable branch',()=>{
  assert.equal(edgePair(p,lambda,4,null),null);
  assert.throws(()=>tools.minimum.run({...base,estimate:null}),/isolated edge/);
  const q={...p,d1:150,nc:1.75},e=edgeAt(q,lambda,1);
  assert.ok(e);
  assert.ok(Object.keys(direct(q,1,lambda)).length<2);
  assert.equal(edgePair(q,lambda,1,e),null);
  const pair=edgePair(p,lambda,40,estimate);
  assert.ok(pair.split<=1e-12);
  assert.equal(pair.L,null);
  assert.equal(pairedDesign(p,lambda,40,pair,true),null);
  const o={...base,counts:[40,40],widths:[100,100],metric:'L',aim:100};
  assert.ok(tools.coupling.run({...o,task:'coupling'}).noDesign);
  assert.ok(tools.couplingBand.run({...o,task:'couplingBand',width:30}).noDesign);
  assert.ok(tools.minimum.run({...o,tolN:1e-6}).noDesign);
});
