import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults as p} from './physics.js';
import {isolatedEdges} from './design-reference.js';
import {tools} from './design-edge-tools.js';
import {edgeStart,edgeOptions} from './design-edge-start.js';

const base={p,lambda:1000,widths:[70,155],counts:[4,6]};
const closed={...p,d1:p.d3};

test('one isolated solution per gap, retaining the exact input spacer when admissible',()=>{
  const o={...base,p:{...p,d1:104.123456},lambda:500,task:'coupling'};
  const {choices,reason}=edgeStart(o);
  assert.equal(reason,null);
  assert.deepEqual(choices.map(e=>e.order),[1,3]);
  assert.deepEqual(choices,isolatedEdges(o.p,o.lambda).map(e=>({...e,d1:o.p.d1})));
});

test('spacer discovery includes the endpoint, fixed bounds and an empty interval of admissible modes',()=>{
  const o={...base,task:'penetration',p:closed,n:1};
  // Only the left endpoint of this grid lies below the gap closure.
  const {choices}=edgeStart({...o,widths:[199.99,204]});
  assert.equal(choices.length,1);
  assert.equal(choices[0].d1,199.99);
  assert.equal(edgeStart({...o,widths:[120,120]}).choices[0].d1,120);
  const empty=edgeStart({...o,widths:[200,260]});
  assert.deepEqual(empty.choices,[]);
  assert.match(empty.reason,/spacer/i);
  assert.throws(()=>edgeOptions({...o,widths:[90,130]},choices[0],true),/range/);
});

test('coupling searches start without a finite mode, even at a closed input gap and an unusable input cell count',()=>{
  assert.deepEqual(isolatedEdges(closed,base.lambda),[]);
  for(const task of ['coupling','couplingBand']){
    const o={...base,task,p:closed,n:0,metric:'L',aim:150,width:30};
    const [choice]=edgeStart(o).choices;
    assert.ok(choice.low<choice.neff&&choice.neff<choice.high&&Math.abs(choice.factor)<1);
    for(const even of [true,false]){
      const request=edgeOptions(o,choice,even);
      assert.equal(request.p.d1,choice.d1);
      const r=tools[task].run(request);
      assert.ok(r.n>=4&&r.n<=6);
      assert.equal(r.selected.level%2,even?1:0);
      assert.equal(r.selected.neff,even?r.best.pair.S:r.best.pair.A);
    }
    assert.equal(o.p.d1,p.d3);
    assert.equal(o.selected,undefined);
  }
});

test('penetration starts from the isolated gap and only needs the finite count to measure the final decay',()=>{
  const o={...base,task:'penetration',p:closed,n:7,depth:1,units:'cells',refine:true};
  const [choice]=edgeStart({...o,n:1}).choices;
  assert.deepEqual(choice,edgeStart(o).choices[0]);
  const r=tools.penetration.run(edgeOptions(o,choice,false));
  assert.equal(r.selected.level%2,0);
  assert.ok(r.last.error<1e-5);
});

test('minimum N uses only the fixed spacer and recomputes its reference rather than trusting an old index',()=>{
  const o={...base,task:'minimum',n:1,widths:[200,250],counts:[1,9],tolN:1e-4,tolD:null};
  const [choice]=edgeStart(o).choices;
  assert.equal(choice.d1,p.d1);
  const request=edgeOptions(o,{...choice,d1:150,neff:0},false);
  assert.deepEqual(request.estimate,choice);
  const r=tools.minimum.run(request);
  assert.equal(r.n,6);
  assert.equal(r.selected.neff,r.first.pair.A);
  assert.equal(r.selected.level%2,0);
  const unavailable={...o,p:closed,widths:[80,100]};
  assert.deepEqual(edgeStart(unavailable).choices,[]);
  assert.throws(()=>edgeOptions(unavailable,choice,true),/decaying edge/);
});
