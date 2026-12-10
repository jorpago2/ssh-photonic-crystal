import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaults as p} from './physics.js';
import {periodicStack,stackFromSpacers,nodeCount,solveStack} from './design-physics.js';
import {modes,runTask} from './design-engine.js';
import {referenceFor,sameGap} from './design-reference.js';
import {tools} from './design-spectrum-tools.js';
import {contiguous,edgeAt} from './design-spectrum-core.js';
import {lightLineCutoff} from './design-cutoff-target.js';

const n=9,lambda=1000;
function setup(task,extra={}){
  const o={task,p,n,lambda,mode:9,stack:periodicStack(p,n),d2min:30,d2max:140,d3min:120,d3max:280,
    d1min:10,d1max:400,guideLambda:2200,localLambda:1400,ratioTarget:.6,...extra};
  o.selected=modes(o.p,o.stack,o.lambda)[o.mode-1];
  o.reference=referenceFor(o);
  o.estimate=sameGap(o.reference,o.selected);
  return o;
}
function solve(o){
  const t=tools[o.task],r=t.run(o);
  const html=t.report(r,o,()=>'<figure></figure>');
  assert.doesNotMatch(html,/NaN|undefined|Infinity/);
  assert.ok(!r.noDesign,r.reason);
  assert.equal(r.selected.level,o.selected.level);
  const solved=solveStack(r.p,r.stack,o.lambda);
  assert.equal(solved.find(m=>m.level===r.selected.level)?.neff,r.selected.neff);
  return r;
}
function sweep(r,l){
  const mode=solveStack(r.p,r.stack,l).findIndex(m=>m.level===r.selected.level)+1;
  return runTask({task:'dispersion',p:r.p,n,stack:r.stack,mode,lambda:l,
    start:l*.998,end:l*1.002,points:5}).data[2];
}

test('effective and group index targets agree with the selectable finite mode and its wavelength sweep',()=>{
  for(const [task,target] of [['indexDesign',2.55],['groupIndex',3.405]]){
    const r=solve(setup(task,{target}));
    assert.ok(r.semi&&r.seed);
    assert.ok(r.final.error<1e-6);
    const value=task==='indexDesign'?r.selected.neff:sweep(r,lambda).ng;
    assert.ok(Math.abs(value-r.final.value)<1e-8);
  }
});

test('index design retains an asymmetric spacer profile and can run without an isolated reference',()=>{
  const stack=stackFromSpacers(p,Array.from({length:n+1},(_,i)=>80+5*i));
  const o=setup('indexDesign',{stack,mode:3,target:2.9});
  const r=solve(o);
  assert.equal(r.semi,null);
  assert.deepEqual(r.stack.filter(a=>a.kind==='spacer'),stack.filter(a=>a.kind==='spacer'));
});

test('the accepted bandwidth never joins separated islands or bridges missing modes',()=>{
  const rows=values=>values.map((value,lambda)=>({lambda,value}));
  assert.deepEqual(contiguous(rows([0,-2,0,0,0,2,0]),0,1),{low:1.5,high:4.5,width:3});
  assert.deepEqual(contiguous(rows([0,null,0,0,0]),0,1),{low:2,high:4,width:2});
  assert.equal(contiguous(rows([0,2,0]),0,1).width,0);
  const r=solve(setup('bandwidth',{window:300,targetD:0,tolerance:3}));
  assert.equal(r.final.rows.length,65);
  assert.ok(r.final.low<=lambda&&r.final.high>=lambda&&r.final.width>0);
  for(const row of r.final.rows.filter(x=>x.lambda>=r.final.low&&x.lambda<=r.final.high))
    assert.ok(Number.isFinite(row.value)&&Math.abs(row.value)<=3);
});

test('two distinct requested zero crossings are confirmed by independent finite sweeps',()=>{
  const targets=[1000,1100];
  const r=solve(setup('zeros',{targets,window:40}));
  assert.equal(r.final.found.length,2);
  r.final.found.forEach((l,i)=>{
    assert.ok(Math.abs(l-targets[i])<.01);
    assert.ok(sweep(r,l-.5).D*sweep(r,l+.5).D<0);
  });
});

test('a dispersion value near a requested wavelength does not count as a crossing without a sign change',()=>{
  const o=setup('zeros',{targets:[1000],window:10,d2min:100,d2max:100,d3min:200,d3max:200});
  assert.deepEqual(solve(o).final.found,[null]);
});

test('light-line extrapolation agrees with the exact first excited slab cutoff for both polarizations',()=>{
  const width=400,slab=[{index:p.nh,thickness:width,kind:'film'}];
  const exact=2*width*Math.sqrt(p.nh**2-p.nc**2);
  for(const pol of ['TE','TM']){
    const q={...p,pol};
    assert.ok(Math.abs(lightLineCutoff(q,slab,2,lambda)-exact)<1e-4);
    assert.equal(lightLineCutoff(q,slab,1,lambda),null);
  }
});

test('combined cutoff design separates the finite light line from an adjustable single-edge ratio',()=>{
  const o=setup('cutoffDesign',{limit:'both'}),r=solve(o);
  assert.ok(Math.abs(r.final.cutoff-o.guideLambda)<.01);
  const count=l=>nodeCount(r.p,r.stack,l,p.nc+1e-11);
  assert.ok(count(r.final.cutoff-.1)>=r.selected.level);
  assert.ok(count(r.final.cutoff+.1)<r.selected.level);
  assert.ok(r.final.localization.matchedLaw);
  assert.equal(r.final.envelope.length,n);
  assert.ok(r.final.localIndex>p.nc);
  const factor=l=>Math.abs(edgeAt(r.p,l,o.estimate.order).factor);
  assert.ok(Math.abs(factor(o.localLambda)-o.ratioTarget)<1e-7);
  assert.ok((factor(o.localLambda-1)-o.ratioTarget)*(factor(o.localLambda+1)-o.ratioTarget)<0);
});

test('a mismatched cladding uses the full edge condition and retains the dimer for penetration only',()=>{
  const q={...p,nc:1.45,linked:false};
  const o=setup('cutoffDesign',{p:q,limit:'localization'});
  const r=solve(o);
  assert.equal(r.p.d2,p.d2);
  assert.equal(r.p.d3,p.d3);
  assert.equal(r.final.localization.matchedLaw,false);
  assert.ok(Math.abs(r.final.localization.ratio-o.ratioTarget)<1e-6);
});

test('impossible guidance or localization requests explain why no geometry is returned',()=>{
  const t=tools.cutoffDesign;
  for(const config of [{limit:'guidance',mode:1},{limit:'localization',mode:1},
    {limit:'localization',d1min:10,d1max:11}]){
    const o=setup('cutoffDesign',config),r=t.run(o);
    assert.equal(r.noDesign,true);
    assert.ok(t.report(r,o).includes(r.reason));
  }
});
