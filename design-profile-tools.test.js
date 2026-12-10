import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaults as p} from './physics.js';
import {periodicStack,solveStack} from './design-physics.js';
import {isolatedEdges} from './design-reference.js';
import {tools} from './design-profile-tools.js';
import {centers,gaps,logShape,peakWidth,targetAt} from './design-profile-physics.js';
import {align,beam,canTune,coherentOverlap,parseProfile} from './design-profile-overlap.js';
import {envelopeRms} from './design-envelope.js';

const lambda=1000,n=9,stack=periodicStack(p,n);
const selected=solveStack(p,stack,lambda).find(m=>m.level===9);
const base={p,n,lambda,stack,selected,reference:{p},estimate:isolatedEdges(p,lambda)[0],min:10,max:800};
const gaussian={...base,shape:'gaussian',center:1.8,width:1.89};
const algebraic={...base,power:1,logPower:0,offset:4};
const close=(actual,expected,tol=1e-10)=>assert.ok(Math.abs(actual-expected)<tol,actual+' vs '+expected);

test('width is the amplitude FWHM in physical units, including a weighted second Gaussian',()=>{
  for(const shape of ['gaussian','exponential','super','algebraic']){
    const o={...gaussian,shape,order:6,exponent:.75};
    close(logShape(o,o.center),0);
    close(Math.exp(logShape(o,o.center+o.width/2)),.5);
  }
  const pair={...gaussian,shape:'double',second:2.9,ratio:.45};
  close(Math.exp(logShape(pair,pair.center)),1+pair.ratio*Math.exp(logShape(gaussian,pair.second)));
  assert.deepEqual(peakWidth([0,1,2],[0,1,0]),{peak:1,width:1});
  assert.equal(peakWidth([0,1,2],[1,.3,0]).width,null);
});

test('the physical design solves the moving sample positions and reports infeasible ratios',()=>{
  const r=tools.profile.run({...gaussian,width:3.7});
  assert.equal(r.seed.limited,0);
  assert.deepEqual(r.x,centers(r.stack));
  assert.ok(envelopeRms(r.seed.predicted,r.seed.target)<1e-10);
  assert.notDeepEqual(r.x,centers(stack));
  const limited=tools.profile.run({...gaussian,min:195,max:205});
  assert.ok(limited.seed.limited>0);
  assert.ok(gaps(limited.stack).every(d=>d>=195&&d<=205));
});

test('finite adjustment improves the physical target, preserves boundaries and returns a selectable branch',()=>{
  const r=tools.profile.run({...gaussian,refine:true});
  assert.ok(r.loss<r.initial.loss&&r.loss<.15);
  assert.deepEqual(r.target,targetAt(gaussian,centers(r.stack)));
  close(r.loss,envelopeRms(r.actual,r.target));
  assert.deepEqual(r.stack[0],stack[0]);
  assert.deepEqual(r.stack.at(-1),stack.at(-1));
  assert.equal(solveStack(r.p,r.stack,lambda).find(m=>m.level===r.selected.level).neff,r.selected.neff);
});

test('spectral correction checks the target again after moving the dimer centres',()=>{
  const spectral={pol:p.pol,lambda,targetD:0,d2min:95,d2max:105,d3min:185,d3max:215};
  const r=tools.profile.run({...gaussian,joint:true,spectral});
  assert.ok(r.joint.after.loss<=r.joint.before.loss);
  close(r.joint.after.rms,envelopeRms(r.actual,targetAt(gaussian,centers(r.stack))));
  assert.equal(r.stack[1].thickness,r.p.d2);
  assert.equal(r.stack[2].thickness,r.p.d3);
});

test('critical power depends on the logarithmic correction, independently of the finite truncation',()=>{
  for(const [power,logPower,bound] of [[1,0,true],[.5,0,false],[.5,.5,false],[.5,1,true],[.45,3,false]]){
    const r=tools.algebraic.run({...algebraic,power,logPower});
    assert.equal(r.theory.bic,bound);
    assert.equal(r.theory.summable,bound);
    assert.equal(r.theory.band,'interior');
    close(r.theory.trace,0);
    close(r.theory.limit,p.d3);
    assert.equal(r.theory.uniform,true);
    if(!r.theory.clipped)close(r.predicted[1],1.25**(-power)*(1+Math.log(1.25))**(-logPower));
  }
});

test('spacing limits can preserve the algebraic law, open a gap or remove confinement',()=>{
  for(const [min,max,regime,bic] of [[199,220,'power',true],[10,170,'exponential',false],[200,220,'constant',false],[230,250,'growing',false]]){
    const r=tools.algebraic.run({...algebraic,min,max});
    assert.equal(r.theory.regime,regime);
    assert.equal(r.theory.bic,bic);
    if(regime==='exponential')assert.equal(r.theory.band,'gap');
  }
  assert.throws(()=>tools.algebraic.run({...algebraic,estimate:null}),/cladding/);
});

test('coherent overlap retains sign, relative phase, support and global phase invariance',()=>{
  const field=[[0,1],[1,1]];
  close(coherentOverlap(field,[[0,0,1],[1,0,1]]).eta,1);
  close(coherentOverlap(field,[[0,-1],[1,1]]).eta,0);
  close(coherentOverlap(field,[[0,1,0],[1,0,1]]).eta,.75);
  close(coherentOverlap(field,[[0,1],[2,1]]).eta,.5);
  close(align(field,[[1,1],[2,1]],2).shift,-1);
  assert.throws(()=>parseProfile('1 0; 0 1'),/increasing/);
  assert.deepEqual(parseProfile('0, 0, 2; 1, -2'),[[0,0,1],[1,-1,0]]);
  assert.ok(beam({center:0,width:1,slope:2}).some(([,a,b])=>Math.abs(b)>.1));
});

test('overlap tuning keeps the selected order and protects a coating or interface',()=>{
  assert.equal(canTune(base),true);
  assert.equal(canTune({...base,feature:{cell:2}}),false);
  assert.equal(canTune({...base,stack:[{kind:'coating'},...stack]}),false);
  const r=tools.overlap.run({...base,center:.25,width:.5,slope:0,adjust:true,align:true,span:1});
  assert.ok(r.overlap.eta>=r.aligned.eta&&r.aligned.eta>=r.initial.eta);
  assert.equal(r.selected.level,selected.level);
});
