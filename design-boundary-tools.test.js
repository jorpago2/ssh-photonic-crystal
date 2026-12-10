import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults as p,tau,weight} from './physics.js';
import {solveStack} from './design-physics.js';
import {guidedLevel,resolvedMode} from './design-boundary-field.js';
import {coatingSolutions} from './design-coating.js';
import {tools} from './design-boundary-tools.js';

const base={p,n:9,lambda:1000,order:1,delta:10,tMin:1,tMax:1000,index:3.5,solution:1};
const example={...base,p:{pol:'TE',nl:1.45,nh:2.014,nc:1.5,d1:150,d2:160,d3:200},index:1.4,delta:40};
const close=(a,b,eps=1e-8)=>assert.ok(Math.abs(a-b)<eps,`${a} vs ${b}`);

test('the first-gap interface changes parity and localizes the guided field at the physical cut',()=>{
  const o={...base,cut:4,lo:80,hi:130,minPower:.4};
  const r=tools.topoInterface.run(o);
  assert.notEqual(r.left.zak,r.right.zak);
  assert.equal(r.left.centre,r.right.centre);
  assert.notEqual(r.left.boundary,r.right.boundary);
  assert.ok(r.selected.neff>r.low&&r.selected.neff<r.high&&r.fraction>=.4);
  close(r.stack[4*o.cut].thickness,(r.p.d1+r.p.d3)/2);
  assert.ok(r.ideal.leftFactor<1&&r.ideal.rightFactor<1);
  assert.ok(tools.topoInterface.run({...o,lo:p.d3,hi:p.d3}).noDesign);
  assert.ok(tools.topoInterface.run({...o,minPower:1}).noDesign);
});

test('the Hx coating reproduces the 155.252 nm example and preserves the isolated index',()=>{
  // The web calls Hx polarization TE. The coating notes call the same field TM.
  const r=tools.coating.run(example);
  close(r.best.film.t,155.252351,1e-6);
  close(r.edge.neff,1.513172347);
  for(const s of r.sweep)close(s.coated,r.edge.neff);
  assert.ok(r.sweep.at(-1).ratio>r.sweep[0].ratio);
  assert.ok(r.sweep[0].raw>r.sweep.at(-1).raw);
  assert.equal(r.stack[0].kind,'coating');
  close(solveStack(r.p,r.stack,example.lambda)[r.selected.level-1].neff,r.selected.neff);
  assert.ok(tools.coating.run({...example,index:1.47}).noDesign);
});

test('oscillatory coatings repeat every half transverse wavelength, including higher branches',()=>{
  const o={...base,p:{...p,nc:1.8},solution:2},r=tools.coating.run(o);
  const list=coatingSolutions(o.p,o.lambda,r.edge.neff,o.index,1,1000);
  close(list[1].t-list[0].t,o.lambda/(2*Math.sqrt(o.index**2-r.edge.neff**2)));
  close(r.best.film.t,list[1].t);
  close(r.best.rows[0].plus,r.edge.neff);
  assert.ok(r.selected.residual<1e-7);
});

test('band design retains the centre match and reduces RMS sensitivity for mismatched cladding',()=>{
  const o={...base,p:{...p,nc:1.8},width:40,indexMin:1,indexMax:3.5};
  const r=tools.broadCoating.run(o);
  assert.ok(r.best.rms<r.bare.rms);
  const rows=r.best.rows;
  assert.equal(rows.length,17);
  close(rows[8].centre,r.edge.neff);
  close(r.best.rms,Math.hypot(...rows.map(s=>(s.plus-s.minus)/(2*o.delta)))/Math.sqrt(rows.length));
  assert.ok(tools.broadCoating.run({...o,indexMin:1.7,indexMax:1.8}).noDesign);
});

test('power uses the longitudinal flux and infinite tails for both slab polarizations',()=>{
  for(const pol of ['TE','TM']){
    const q={...p,pol},d=180,stack=[{kind:'film',index:p.nh,thickness:d}];
    const m=resolvedMode(q,stack,1000,guidedLevel(q,stack,1000,1));
    const h=tau*Math.sqrt(p.nh**2-m.neff**2)/1000,g=tau*Math.sqrt(m.neff**2-p.nc**2)/1000;
    const core=weight(q,p.nh)*(d+Math.sin(h*d)/h)/2;
    const tails=weight(q,p.nc)*Math.cos(h*d/2)**2/g;
    close(m.power[0],core/(core+tails),1e-7);
    close(m.tails[0]+m.tails[1]+m.power[0],1);
  }
});

test('a coated stack can be reused to optimize power in one layer without changing the selected order',()=>{
  const r=tools.coating.run(example);
  const o={...example,...r,region:'layer',layerNumber:1,variable:'coating',lo:130,hi:185};
  const c=tools.confinement.run(o);
  assert.ok(c.fraction>=c.initial);
  close(c.fraction,c.selected.power[0]);
  close(c.stack[0].thickness,c.t);
  assert.equal(c.selected.level,r.selected.level);
  close(c.initial,r.selected.power[0]);
});
