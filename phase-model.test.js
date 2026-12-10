import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults,period} from './physics.js?v=9';
import {phaseGrid,phasePoint,parityFields,bandCurve} from './phase-model.js?v=67';
import {phaseMap,fieldPlot,transverseBands} from './phase-plots.js?v=67';

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9, a+' differs from '+b);

test('Exchanging the spacers preserves the bulk bands and reverses the zone-edge parity',()=>{
  const a=phasePoint(defaults,-.05,1000), b=phasePoint(defaults,.05,1000);
  assert.deepEqual([a.phase,b.phase],['0','π']);
  assert.deepEqual(parityFields(a).map(f=>f.parity),['even','even']);
  assert.deepEqual(parityFields(b).map(f=>f.parity),['even','odd']);
  for(const i of [0,1])for(const end of ['l','h'])close(a.bands[i][end].x,b.bands[i][end].x);
  close(a.width,b.width);
  assert.equal(a.mode,undefined);
  close(b.mode.x/b.q.f,2.6188484177654034);
  assert.ok(Math.abs(b.mode.factor)<1 && b.mode.x>b.q.nc*b.q.f);
});

test('At equal spacers the bands touch and both zone-edge parities are available',()=>{
  const p=phasePoint(defaults,0,1000);
  assert.equal(p.phase,'closed');
  assert.equal(p.width,0);
  assert.equal(p.mode,undefined);
  const fields=parityFields(p).filter(f=>f.k===1);
  assert.deepEqual(fields.map(f=>f.parity).sort(),['even','odd']);
  for(const {points,parity} of fields){
    const sign=parity==='even'?1:-1;
    for(let i=0;i<points.length;i+=13)close(points[i][1],sign*points[points.length-1-i][1]);
  }
});

test('For both polarizations a cladding change can move or eliminate the bound mode at fixed Zak phase',()=>{
  for(const pol of ['TE','TM']){
    const sample=nc=>phasePoint({...defaults,pol,nc,linked:false},.05,1000);
    const a=sample(1.6),b=sample(1.3),c=sample(3.3);
    assert.deepEqual([a.phase,b.phase,c.phase],['π','π','π']);
    assert.ok(a.mode.x>b.mode.x);
    assert.equal(c.mode,undefined);
    assert.deepEqual(c.bands,a.bands);
  }
  assert.match(fieldPlot(phasePoint({...defaults,pol:'TE'},.05,1000),true).svg,/Normalized H/);
});

test('A partial first band is distinct from a crossing and its plotted branches stay separate',()=>{
  const p=phasePoint(defaults,0,2800);
  assert.equal(p.phase,'partial');
  assert.equal(p.width,null);
  assert.equal(p.mode,undefined);
  assert.equal(parityFields(p).length,1);
  const [left,right]=bandCurve(p.q,p.bands[0]);
  assert.ok(left.every(([k])=>k<=0) && right.every(([k])=>k>=0));
  assert.ok(Math.max(...right.map(([k])=>k))<1);
});

test('The map includes the exact design and the closure, holds period fixed and uses the material law at each wavelength',()=>{
  const p={...defaults,d1:107,d3:193,materials:{nh:{kind:'table',points:[[800,3.6],[1200,3.2]]}}};
  const grid=phaseGrid(p);
  assert.ok(grid.delta.includes(.043) && grid.delta.includes(0));
  assert.ok(grid.lambda.includes(1000));
  assert.deepEqual([grid.lambda[0],grid.lambda.at(-1)],[800,1200]);
  for(const d of [grid.delta[0],0,grid.delta.at(-1)]){
    const {q}=phasePoint(p,d,1100);
    close(period(q),period(p));
    close(q.f,period(p)/1100);
    close(q.nh,3.3);
  }
  assert.equal(phasePoint(p,0,1500).phase,'invalid');
});

test('Map, transverse bands and signed fields render at the crossing and in partial bands',()=>{
  const grid={delta:[-.05,0,.05],lambda:[1000,2500,2800]};
  const rows=grid.lambda.map(w=>grid.delta.map(d=>phasePoint(defaults,d,w)));
  const map=phaseMap(grid,rows);
  assert.match(map,/data-marker/);
  assert.doesNotMatch(map,/NaN|Infinity|undefined/);
  for(const row of rows)for(const p of row){
    const plots=[transverseBands(p,row),fieldPlot(p,false).svg,fieldPlot(p,true).svg];
    assert.doesNotMatch(plots.join(''),/NaN|Infinity|undefined/);
    assert.equal(Boolean(plots[2]),Boolean(p.mode));
  }
});
