import test from 'node:test';
import assert from 'node:assert/strict';
import {fitSpectralDimers,runSpectralFinite,spectralDimerReport} from './design-spectrum-stage.js';
import {tools} from './design-spectrum-tools.js';
import {dimerGapModes,modes} from './design-engine.js';
import {periodicStack} from './design-physics.js';
import {isolatedEdges} from './design-reference.js';
import {completedDesign} from './design-chain.js';
import {reusableDispersion,spectrumCSV,spectrumSummary} from './design-dispersion-flow.js';

const p={pol:'TM',nh:3.5,nl:1.6,nc:1.6};
const base={p,lambda:1000,d2min:30,d2max:140,d3min:120,d3max:280};
const fixed={...base,d2min:100,d2max:100,d3min:200,d3max:200};
const objectives=[
  {task:'indexDesign',target:2.55},
  {task:'groupIndex',target:3.405},
  {task:'zeros',targets:[1000],window:40},
  {task:'bandwidth',targetD:0,tolerance:3,window:300}
];
const plot=()=>'<figure></figure>';
function finite(o,dimer,d1=100,n=5){
  const q={...o.p,d1,d2:dimer.d2,d3:dimer.d3};
  const stack=periodicStack(q,n),selected=dimerGapModes(q,stack,o.lambda,dimer)[0];
  assert.ok(selected);
  return {...o,p:q,n,stack,selected,mode:selected.level,dimer,refineFinite:false};
}

test('all four matched spectra are designed without a finite geometry and provide exportable wavelength samples',()=>{
  for(const objective of objectives){
    const o={...base,...objective},[c]=fitSpectralDimers(o);
    assert.deepEqual(c,fitSpectralDimers({...o,p:{...p,d1:750,d2:400,d3:20},n:0,mode:999})[0]);
    assert.equal(c.limit,c.d3);
    assert.ok(c.samples.length>1&&c.samples.some(s=>s.lambda===o.lambda));
    for(const s of c.samples){
      assert.equal(s.neff,s.root.neff);
      assert.ok(Number.isFinite(s.D)&&Number.isFinite(s.ng));
    }
    if(c.value!=null)assert.ok(c.error<1e-6);
    if(c.found)assert.ok(Math.abs(c.found[0]-o.lambda)<.01);
    if(c.width!=null)assert.ok(c.width>0&&c.low<=o.lambda&&c.high>=o.lambda);
    assert.doesNotMatch(spectralDimerReport(o,c,plot),/undefined|NaN|Infinity/);
  }
});

test('fixed dimensions give the same group delay as a transfer-matrix derivative at two spacings',()=>{
  const o={...fixed,...objectives[1]},[c]=fitSpectralDimers(o);
  assert.equal(c.d2,100);
  assert.equal(c.d3,200);
  for(const d1 of [80,140]){
    const q={...p,d1,d2:c.d2,d3:c.d3};
    const [a,b,n,d,e]=[-2,-1,0,1,2].map(j=>isolatedEdges(q,o.lambda+j).find(x=>x.order===c.order).neff);
    assert.ok(Math.abs(c.value-(n-o.lambda*(a-8*b+8*d-e)/12))<1e-8);
  }
});

test('a fixed dimer may miss a crossing or bandwidth target without inventing a solution',()=>{
  const [z]=fitSpectralDimers({...fixed,...objectives[2],targets:[1000,1010],window:5});
  assert.deepEqual(z.found,[null,null]);
  const [b]=fitSpectralDimers({...fixed,...objectives[3]});
  assert.equal(b.width,0);
  assert.equal(b.low,null);
  assert.equal(b.high,null);
});

test('checking the finite mode retains the exact original dimer and yields a reusable result for each objective',()=>{
  for(const objective of objectives){
    const o={...fixed,...objective},[c]=fitSpectralDimers(o),input=finite(o,c);
    const r=tools[o.task].run(input);
    assert.deepEqual(r.stack,input.stack);
    assert.deepEqual(r.semi,c);
    assert.deepEqual(r.final,r.seed);
    assert.equal(r.selected.level,input.selected.level);
    assert.ok(Math.abs(r.selected.neff-r.final.neff)<1e-10);
    const saved=completedDesign(input,r);
    assert.deepEqual(saved.stack,input.stack);
    assert.equal(saved.mode.level,input.selected.level);
    const html=tools[o.task].report(r,input,plot);
    assert.match(html,/kept the dimer/);
    assert.doesNotMatch(html,/After finite refinement|undefined|NaN|Infinity/);
  }
});

test('refinement preserves the selected branch and spacer, uses the original fit as a baseline and can improve it',()=>{
  const o={...base,...objectives[0]},[c]=fitSpectralDimers(o),input=finite(o,c,175);
  const checked=runSpectralFinite(input),r=runSpectralFinite({...input,refineFinite:true});
  assert.deepEqual(r.seed,checked.final);
  assert.equal(r.p.d1,175);
  assert.equal(r.selected.level,input.selected.level);
  assert.ok(r.final.loss<r.seed.loss&&r.final.loss<1e-6);
  assert.equal(r.final.root.limit,r.p.d3);
  assert.match(tools[o.task].report(r,input,plot),/After finite refinement/);
});

test('no finite-only fallback is allowed for changed materials, a closed gap or an unrelated branch',()=>{
  const o={...fixed,...objectives[0]},[c]=fitSpectralDimers(o),input=finite(o,c);
  assert.throws(()=>fitSpectralDimers({...o,p:{...p,nc:1.5}}),/matched/);
  assert.throws(()=>runSpectralFinite({...input,p:{...input.p,d1:c.limit}}),/admissible/);
  const selected=modes(input.p,input.stack,o.lambda)[0];
  assert.throws(()=>runSpectralFinite({...input,selected,refineFinite:true}),/selected gap/);
  const multiple=fitSpectralDimers({...base,...objectives[0],d2max:350});
  assert.ok(multiple.some(c=>c.order===3));
  assert.ok(multiple.every((c,i)=>!i||c.loss>=multiple[i-1].loss));
});

test('CSV preserves each objective and only compatible dispersion targets transfer to envelope design',()=>{
  for(const objective of objectives){
    const o={...base,...objective},[c]=fitSpectralDimers(o);
    const [names,first]=spectrumCSV(o,c,10).trim().split(/\r?\n/);
    const columns=names.split(','),values=first.split(',');
    assert.equal(columns.length,values.length);
    const row=Object.fromEntries(columns.map((key,i)=>[key,values[i]]));
    assert.equal(row.objective,o.task);
    assert.equal(+row.group_index,c.samples[0].ng);
    assert.equal(+row.d1_nm,10);
    assert.doesNotMatch(spectrumSummary(o,c),/undefined|NaN|Infinity/);
    const target=reusableDispersion(o,c);
    if(o.task==='indexDesign'){
      assert.equal(+row.target_index_at_center,o.target);
      assert.equal(target,undefined);
    }else if(o.task==='groupIndex'){
      assert.equal(+row.target_group_index_at_center,o.target);
      assert.equal(target,undefined);
    }else if(o.task==='zeros'){
      assert.equal(+row.target_zero_1_nm,o.lambda);
      assert.equal(+row.crossing_1_nm,c.found[0]);
      assert.equal(target.targetD,0);
      assert.equal(reusableDispersion({...o,targets:[1000,1100]},c),undefined);
    }else{
      assert.equal(+row.usable_bandwidth_nm,c.width);
      assert.equal(target.low,c.low);
      assert.equal(target.high,c.high);
      assert.equal(target.tolerance,o.tolerance);
    }
  }
});
