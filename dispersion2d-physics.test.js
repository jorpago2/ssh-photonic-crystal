import test from 'node:test';
import assert from 'node:assert/strict';
import {chooseMatch,differentiate,zeroCrossings} from './dispersion2d-physics.js';
import {solveEIM} from './finite2d-eim.js';

const close=(a,b,tol=1e-12)=>assert.ok(Math.abs(a-b)<tol,`${a} vs ${b}`);
const component=(re=[0,0],im=[0,0])=>({real:[re],imaginary:[im]});
const mode=(Ex=component(),Ey=component(),Ez=component())=>({
  neff:2,residual:1e-10,polarization:'quasi-TE',fields:{Ex,Ey,Ez}
});
const section=(...modes)=>({xEdgesUm:[0,1,4],yEdgesUm:[0,1],modes});

test('vector overlap follows the whole complex field through a phase and polarization-label change',()=>{
  const a=mode(component([1,1]),component(undefined,[1,1]),component([2,2]));
  const b=mode(component(undefined,[2,2]),component([-2,-2]),component(undefined,[4,4]));
  b.polarization='quasi-TM';
  const other=mode(a.fields.Ex,a.fields.Ey,component([-2,-2]));
  const match=chooseMatch(section(a),0,section(other,b));
  assert.equal(match.index,1);
  close(match.overlap,1);
  close(match.runnerUp,1/9);
});

test('vector overlap weights cell areas and rejects different meshes or incomplete fields',()=>{
  const a=section(mode(component([1,1]))),b=section(mode(component([0,1])));
  close(chooseMatch(a,0,b).overlap,.75);
  assert.equal(chooseMatch(a,0,{...b,xEdgesUm:[0,2,4]}).index,-1);
  delete b.modes[0].fields.Ez.imaginary;
  assert.equal(chooseMatch(a,0,b).index,-1);
});

test('weak, ambiguous and high-residual matches stop the branch',()=>{
  const a=mode(component([1,1])),weak=mode(component([1,0])),similar=mode(component([.5,1]));
  const match=(...modes)=>chooseMatch(section(a),0,section(...modes));
  assert.match(match(weak).reason,/below/);
  assert.match(match(a,similar).reason,/ambiguous/);
  assert.equal(match(a,similar).index,-1);
  const bad={...a,residual:1e-4};
  assert.match(match(bad,weak).reason,/residual/);
  assert.equal(chooseMatch(section(bad),0,section(a)).index,-1);
  assert.equal(match({...a,residual:undefined}).index,-1);
});

test('EIM compares physical profiles on different grids, with matching family and parity',()=>{
  const m={neff:2,polarization:'quasi-TM',parity:'odd',field:[-1,1],vertical:[1,1]};
  const a={modes:[m],xEdgesUm:[0,1,2],yEdgesUm:[0,1,2]};
  const n={...m,field:[2,0,-2],vertical:[3]};
  const b={modes:[{...n,polarization:'quasi-TE'},{...n,parity:'even'},n],
    xEdgesUm:[0,.5,1.5,2],yEdgesUm:[0,2]};
  // The new outer sample centres are 0.25 and 1.75, so the two
  // interpolants differ slightly between the central and outer samples.
  const match=chooseMatch(a,0,b);
  assert.equal(match.index,2);
  close(match.overlap,1681/1728);
  assert.equal(match.runnerUp,null);
  close(chooseMatch(b,2,a).overlap,match.overlap);
});

test('an actual close EIM pair stays on its original parity branch when reordered',()=>{
  const v={n:9,lambda:1,height:.8,padding:1,d1:.1,d2:.1,d3:.2,
    nh:3.5,nl:1.6,nc:1.6,count:2,target:2.619,family:'both'};
  const a=solveEIM(v),b=solveEIM({...v,lambda:1.001});
  assert.ok(Math.abs(a.modes[0].neff-a.modes[1].neff)<1e-5);
  b.modes.reverse();
  for(const i of [0,1]){
    const match=chooseMatch(a,i,b);
    assert.equal(b.modes[match.index].parity,a.modes[i].parity);
    assert.ok(match.overlap>.99);
  }
});

test('five-point derivatives recover quartic group index and dispersion in fs/(nm cm), including endpoints',()=>{
  const rows=Array.from({length:9},(_,i)=>{
    const x=(i-4)/4;
    return {lambda:1550+100*x,neff:2-.02*x+.001*x*x+.0002*x**3-.0001*x**4};
  });
  const out=differentiate(rows);
  assert.ok(!('D' in rows[0]));
  for(const {lambda,neff,ng,D} of out){
    const x=(lambda-1550)/100;
    close(ng,neff-lambda*(-.02+.002*x+.0006*x*x-.0004*x**3)/100);
    const curvatureSI=(.002+.0012*x-.0012*x*x)*1e14;
    close(D,-lambda*1e-9*curvatureSI/299792458*1e4,1e-8);
  }
  assert.match(out[0].derivativeNote,/One-sided/);
  assert.match(out[7].derivativeNote,/Off-centre/);
  assert.match(out[4].derivativeNote,/Centred/);
});

test('derivatives never bridge missing data, use short runs or silently accept uneven spacing',()=>{
  const rows=Array.from({length:10},(_,i)=>({lambda:1000+i,neff:i===5?null:i<5?2:3}));
  const out=differentiate(rows);
  assert.ok(out.slice(0,5).every(r=>r.ng===2&&r.D===0));
  assert.ok(out.slice(5).every(r=>r.ng===null&&r.D===null));
  assert.throws(()=>differentiate(rows.filter(r=>r.neff!=null)),/equally spaced/);
});

test('zero wavelengths include isolated exact zeros and interpolated crossings, excluding gaps and plateaus',()=>{
  const rows=[-1,3,0,-1,null,1,0,0,-1].map((D,i)=>({lambda:1000+i,D}));
  assert.deepEqual(zeroCrossings(rows),[1000.25,1002]);
});
