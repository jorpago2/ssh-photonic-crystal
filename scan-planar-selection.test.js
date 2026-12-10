import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults as p,period} from './physics.js';
import {runPlanar} from './scan-planar.js';
import {planarSolutions,selectedPlanarPoint} from './scan-planar-selection.js';

const source=(view,index=0)=>({view,p,n:5,hold:'lambda',mode:planarSolutions(view,p,5).modeData[index]});
const chosen=point=>point.solutions.modeData[point.pick];

test('a surface map point restores both coordinates, frequency, linked cladding and gap at full precision',()=>{
  const o={...source('edge'),key:'d2',values:[69.456789],keyY:'d3',valuesY:[140]};
  const [row]=runPlanar(o),point=selectedPlanarPoint(o,row);
  assert.equal(point.p.d2,69.456789);
  assert.equal(point.p.d3,140);
  assert.ok(Math.abs(period(point.p)/point.p.f-1000)<1e-10);
  assert.equal(point.p.linked,true);
  assert.equal(chosen(point).order,row.gap);
  assert.throws(()=>selectedPlanarPoint(o,{...row,neff:null}),/resolved mode/);
  assert.throws(()=>selectedPlanarPoint(o,{...row,gap:99}),/identified uniquely/);
});

test('a swept cladding is independent and all other material laws remain intact',()=>{
  const nl={kind:'constant',min:800,max:1200,n:p.nl};
  const o={...source('edge'),p:{...p,materials:{nl}},key:'nc',values:[1.55],keyY:'f',valuesY:[.49]};
  const [row]=runPlanar(o),point=selectedPlanarPoint(o,row);
  assert.equal(point.p.linked,false);
  assert.equal(point.p.nc,1.55);
  assert.equal(point.p.materials.nl,nl);
  assert.equal(point.hold,'f');
  assert.equal(o.p.linked,true);
});

test('crystal selection follows both parities through coincident band edges',()=>{
  const o={...source('bulk'),key:'delta',values:[-.05,0,.05]};
  for(const row of runPlanar(o)){
    const mode=chosen(selectedPlanarPoint(o,row));
    assert.equal(mode.parity,o.mode.parity);
    assert.equal(mode.cut,o.mode.cut);
    if(row.band!=null)assert.equal(mode.band,row.band);
  }
});

test('an applied finite mode remains visible when it becomes bulk-like and can be reopened by level',()=>{
  const o={...source('finite'),key:'d1',values:[240]};
  const [row]=runPlanar(o),point=selectedPlanarPoint(o,row);
  const mode=chosen(point);
  assert.equal(mode.kind,'bulk-like');
  assert.equal(mode.parity,row.parity);
  assert.ok(Math.abs(mode.x/point.p.f-row.neff)<1e-10);
  const reopened=planarSolutions('finite',point.p,point.n,row.level);
  assert.deepEqual(reopened.modeData[point.pick],mode);
  assert.ok(planarSolutions('finite',point.p,point.n).modeData.every(m=>m.kind==='edge-localized'));
});

test('the finite parity survives a reversal of the edge pair when the cell count changes',()=>{
  for(const index of [0,1]){
    const o={...source('finite',index),key:'n',values:[4,5]};
    for(const row of runPlanar(o)){
      const point=selectedPlanarPoint(o,row);
      assert.equal(point.n,row.n);
      assert.equal(chosen(point).parity,o.mode.parity);
      assert.ok(Math.abs(chosen(point).x/point.p.f-row.neff)<1e-10);
    }
  }
});
