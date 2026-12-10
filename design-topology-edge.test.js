import test from 'node:test';
import assert from 'node:assert/strict';
import {act,defaults,layer,match,period,tau,weight} from './physics.js';
import {dimerRoot,amplitudeRatio} from './design-dimer.js';
import {edgeTools} from './design-topology-edge.js';

const p={...defaults};
const base={p,lambda:1000,gap:1,count:41,tolerance:.001};
function sweep(task,axis,overrides={}){
  const tool=edgeTools[task],g={...base,...overrides},d=tool.defaults(g);
  const o={...base,task,axis,lo:d['edgeLo'+axis],hi:d['edgeHi'+axis],...overrides};
  const r=structuredClone(tool.run(o));
  const html=tool.report(r,o,(_,x,y,series)=>{
    for(const s of series)for(const [a,b] of s.data){
      assert.ok(Number.isFinite(a),x);
      assert.ok(b===null||Number.isFinite(b),y);
    }
    return '<figure/>';
  });
  assert.doesNotMatch(html,/NaN|undefined|Infinity/);
  return r;
}
const close=(a,b,tol=1e-8)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<tol,`${a} vs ${b}`);

test('a matched-edge sweep samples the gap closure and recovers the dimer index and decay for both polarizations',()=>{
  for(const pol of ['TE','TM']){
    const q={...p,pol};
    const r=sweep('existence','d1',{p:q});
    const d=dimerRoot(q,1000,1);
    assert.ok(r.rows.some(a=>a.neff!=null));
    for(const a of r.rows){
      if(a.value<p.d3){
        close(a.neff,d.neff);
        assert.equal(a.zak,'π');
        close(a.ratio,amplitudeRatio(d,a.value));
        close(a.crystal_um,-period({...q,d1:a.value})/1000/Math.log(a.ratio));
        close(a.cladding_um,1/(tau*Math.sqrt(d.neff**2-p.nc**2)));
      }else if(a.value===p.d3){
        assert.equal(a.gap_open,false);
        assert.equal(a.neff,null);
        assert.equal(a.zak,null);
      }else{
        assert.equal(a.gap_open,true);
        assert.equal(a.zak,'0');
        assert.equal(a.neff,null);
      }
    }
  }
});

test('index tolerance, existence and an open gap are distinct under a change in cladding',()=>{
  const {rows,centre,branch}=sweep('protection','nc');
  assert.equal(centre,branch[0]);
  assert.ok(rows.some(a=>a.connected_samples&&!a.within_tolerance));
  assert.ok(rows.some(a=>a.n_cladding>=a.high&&a.neff===null));
  assert.ok(rows.every(a=>a.zak===rows[0].zak&&a.gap_width===rows[0].gap_width));
  const varying=sweep('protection','d1',{p:{...p,nc:1.75,linked:false}});
  assert.ok(varying.rows.some(a=>a.connected_samples&&Math.abs(a.shift)>1e-4));
  const matched=sweep('protection','d1');
  assert.ok(matched.rows.filter(a=>a.connected_samples).every(a=>a.shift===0));
});

test('a local film preserves the bulk but the original branch ends, and its matched fields obey both boundary conditions',()=>{
  for(const pol of ['TE','TM']){
    const q={...p,pol},f=period(q)/1000;
    const r=sweep('protection','cap',{p:q,hi:220,count:111});
    assert.ok(r.rows.some(a=>a.cap_nm>0&&a.connected_samples));
    assert.ok(r.rows.some(a=>!a.connected_samples&&a.gap_open));
    assert.ok(r.rows.every(a=>a.zak===r.rows[0].zak&&a.gap_width===r.rows[0].gap_width));
    for(const a of r.rows.filter(a=>a.connected_samples)){
      const x=a.neff*f;
      const leftSlope=weight(q,q.nc)*tau*Math.sqrt(x*x-(q.nc*f)**2);
      const state=act(layer(q,q.nh,a.cap_nm/period(q),f,x),[1,leftSlope]);
      close(state[1]/state[0],match(q,f,x).right,1e-6);
    }
    // A thick cap can support a different phase branch. Do not silently
    // substitute it as a continuation when the original solution is lost.
    assert.equal(r.rows.at(-1).shift,null);
  }
});

test('linked spacer indices follow the sweep, and changing wavelength leaves all dimensions fixed',()=>{
  for(const linked of [true,false]){
    const r=sweep('existence','nl',{p:{...p,linked}});
    assert.ok(r.rows.every(a=>a.n_cladding===(linked?a.n_l:p.nc)));
  }
  const r=sweep('existence','lambda');
  assert.ok(r.rows.every(a=>a.value===a.wavelength_nm&&a.d1_nm===p.d1));
  assert.equal(r.lambda,1000);
  assert.deepEqual(r.p,p);
});

test('unavailable gaps and unbound reference designs never acquire a spurious tolerance interval',()=>{
  const high=sweep('protection','d2',{gap:18});
  assert.equal(high.branch,null);
  assert.ok(high.rows.every(a=>a.neff===null&&!a.within_tolerance&&a.zak===null));
  const closed=sweep('protection','d1',{p:{...p,d1:p.d3}});
  assert.equal(closed.branch,null);
  assert.ok(closed.rows.some(a=>a.neff!==null));
  assert.ok(closed.rows.every(a=>a.shift===null));
});

test('invalid ranges and perturbations that exclude the reference are rejected',()=>{
  assert.throws(()=>sweep('protection','d1',{lo:180,hi:240}),/unperturbed/);
  assert.throws(()=>sweep('protection','cap',{tolerance:0}),/positive/);
  assert.throws(()=>sweep('existence','nh',{lo:1,hi:4}),/film index/);
  assert.throws(()=>sweep('existence','d2',{count:2}),/samples/);
  assert.throws(()=>sweep('existence','cap'),/variable/);
});

test('sample selection transfers the actual wavelength and never drops a nonzero boundary film silently',()=>{
  const control={value:'0'},panel={},host={querySelector:id=>id==='#edgeSample'?control:panel};
  let selected;
  const pick=(p,lambda)=>{selected={p,lambda};};
  const cap=sweep('protection','cap');
  edgeTools.protection.bind(host,cap,{...base,axis:'cap'},pick);
  assert.deepEqual(selected,{p,lambda:1000});
  control.value='1';
  control.onchange();
  assert.equal(selected.p,null);
  assert.match(panel.innerHTML,/boundary film/);
  const waves=sweep('existence','lambda');
  edgeTools.existence.bind(host,waves,{...base,axis:'lambda'},pick);
  assert.equal(selected.lambda,waves.rows[1].wavelength_nm);
  assert.deepEqual(selected.p,p);
});
