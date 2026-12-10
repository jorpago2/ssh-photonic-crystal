import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults,period,cell} from './physics.js';
import {bulkTools,bandSample} from './design-topology-bulk.js';

const p={...defaults},lambda=1000;
const map={p,lambda,x0:50,x1:250,y0:50,y1:250,band:1,size:9};
const sweep={p,lambda,span:.1,steps:21};
const near=(a,b)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<1e-8,`${a} vs ${b}`);

for(const pol of ['TE','TM']){
  test(pol+' phase map compares inversion parities at fixed physical wavelength',()=>{
    const r=bulkTools.phase.run({...map,p:{...p,pol}});
    assert.equal(r.rows.length,map.size**2);
    near(r.p.d1,p.d1);near(r.p.d3,p.d3);
    for(const row of r.rows){
      const {d1_nm:d1,d3_nm:d3,normalized_frequency:f}=row;
      near(f,period({...p,d1,d3})/lambda);
      if(d1===d3){
        assert.equal(row.status,'degenerate');
        assert.equal(row.zak,null);
        assert.equal(row.boundary_parity,null);
        near(row.gap_width_neff,0);
      }else{
        assert.equal(row.zak,d1<d3?'π':'0');
        assert.equal(row.centre_parity,'even');
        assert.equal(row.boundary_parity,d1<d3?'odd':'even');
        assert.ok(row.gap_width_neff>0);
      }
    }
  });
  test(pol+' fixed-period sweep tracks both parity branches through the folded crossing',()=>{
    const o={...sweep,p:{...p,pol}};
    const {rows}=bulkTools.transition.run(o);
    assert.equal(rows.length,o.steps);
    const mid=rows[(rows.length-1)/2];
    near(mid.delta_over_period,0);
    near(mid.even_gap_edge_neff,mid.odd_gap_edge_neff);
    assert.equal(mid.zak,null);
    for(const [i,row] of rows.entries()){
      const q={...o.p,d1:row.d1_nm,d3:row.d3_nm},f=period(q)/lambda;
      near(period(q),period(p));
      near(row.delta_over_period,(2*i/(o.steps-1)-1)*o.span);
      near(row.gap_width_neff,rows.at(-1-i).gap_width_neff);
      near(row.odd_gap_edge_neff,rows.at(-1-i).even_gap_edge_neff);
      for(const index of [row.odd_gap_edge_neff,row.even_gap_edge_neff]){
        // The Bloch multiplier is −1 at the Brillouin zone boundary.
        near(cell(q,f,index*f)[0],-1);
      }
    }
  });
}

test('higher bands, incomplete bands and unresolved near-degeneracies are distinguished',()=>{
  const second=bandSample(p,lambda,2);
  assert.equal(second.centre_parity,'odd');
  assert.equal(second.boundary_parity,'even');
  assert.equal(second.zak,'π');
  assert.equal(second.gap_width_neff,null);
  const incomplete=bandSample(p,lambda,3);
  assert.equal(incomplete.status,'incomplete');
  assert.equal(incomplete.zak,null);
  const narrow=bandSample({...p,d1:200+1e-8},lambda,1);
  assert.equal(narrow.status,'unresolved');
  assert.equal(narrow.zak,null);
  assert.equal(narrow.gap_width_neff,null);
});
test('limits reject invalid grids and sweeps that would alter the period',()=>{
  assert.throws(()=>bulkTools.phase.run({...map,x1:map.x0}),/limits/);
  assert.throws(()=>bulkTools.phase.run({...map,size:200}),/samples/);
  assert.throws(()=>bulkTools.transition.run({...sweep,steps:20}),/odd/);
  assert.throws(()=>bulkTools.transition.run({...sweep,span:.16}),/thicknesses/);
});
test('the inspected geometry follows the sliders and retains the physical wavelength',()=>{
  for(const [tool,o,ids] of [[bulkTools.phase,map,['phaseX','phaseY']],[bulkTools.transition,sweep,['transitionPoint']]]){
    const r=tool.run(o);
    const html=tool.report(r,o,()=>'<figure></figure>');
    assert.doesNotMatch(html,/NaN|undefined nm|Infinity/);
    const nodes=new Map();
    const host={querySelector:key=>{
      if(!nodes.has(key))nodes.set(key,{value:0,setAttribute(){}});
      return nodes.get(key);
    }};
    let selected;
    tool.bind(host,r,o,q=>{selected=q;});
    for(const id of ids){
      assert.ok(html.includes('id="'+id+'"'));
      const control=host.querySelector('#'+id);
      control.value=(o.size??o.steps)-1;
      control.oninput();
    }
    near(selected.d1,r.rows.at(-1).d1_nm);
    near(selected.d3,r.rows.at(-1).d3_nm);
    near(period(selected)/selected.f,o.lambda);
  }
});
