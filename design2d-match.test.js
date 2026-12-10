import test from 'node:test';
import assert from 'node:assert/strict';
import {matchGeometry} from './design2d-match.js';
import {solveEIM} from './finite2d-eim.js';

const section=(xEdgesUm,...modes)=>({xEdgesUm,yEdgesUm:[0,1],modes});
const component=(re,im=re.map(()=>0))=>({real:[re],imaginary:[im]});
function vector(re,im){
  const zero=component(re.map(()=>0));
  return {neff:2,residual:1e-10,fields:{Ex:component(re,im),Ey:zero,Ez:zero}};
}
const scalar={neff:2,polarization:'quasi-TE',parity:'even',field:[1,1],vertical:[1]};
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-12,a+' vs '+b);

test('a changing dimer size preserves the parity assignment of a near-degenerate EIM pair',()=>{
  const v={n:9,lambda:1,height:.8,padding:1,d1:.1,d2:.1,d3:.2,
    nh:3.5,nl:1.6,nc:1.6,count:2,target:2.619,family:'both'};
  const a=solveEIM(v),b=solveEIM({...v,d2:.101,height:.805});
  b.modes.reverse();
  for(const i of [0,1]){
    const m=matchGeometry(a,i,b);
    assert.equal(b.modes[m.index].parity,a.modes[i].parity);
    assert.ok(m.overlap>.9);
    assert.equal(m.runnerUp,null);
  }
});

test('physical cell intersections preserve the complex vector overlap across remeshing',()=>{
  const a=vector([1,-1]),b=vector([0,0,0],[1,1,-1]);
  a.fields.Ez=component([0,0],[1,1]);
  b.fields.Ez=component([-1,-1,-1]);
  const x=section([0,2,3],a),y=section([0,.7,2,3],b);
  close(matchGeometry(x,0,y).overlap,1);
  close(matchGeometry(y,0,x).overlap,1);
  // Moving the Ex sign change from 2 to 1 subtracts 2 from the integral.
  y.xEdgesUm=[0,.7,1,3];
  const m=matchGeometry(x,0,y);
  close(m.overlap,4/9);
  assert.equal(m.index,-1);
});

test('a cropped field cannot get a perfect match by dropping the energy outside the intersection',()=>{
  const m=matchGeometry(section([0,1,4],scalar),0,section([0,.5,1],scalar));
  close(m.overlap,.25);
  assert.equal(m.index,-1);
});

test('EIM projection respects solver axes, arbitrary phase and total electric norm',()=>{
  const a=section([0,1,2],scalar);
  const te=vector([0],[2]),tm=vector([1]);
  te.fields.Ez=component([1]);
  tm.fields.Ey=component([3]);
  const b=section([0,2],tm,te);
  let m=matchGeometry(a,0,b);
  assert.equal(m.index,1);
  close(m.overlap,.8);
  close(m.runnerUp,.1);
  a.modes[0]={...scalar,polarization:'quasi-TM'};
  m=matchGeometry(a,0,b);
  assert.equal(m.index,0);
  close(m.overlap,.9);
});

test('ambiguous, malformed and high-residual matches are rejected',()=>{
  const a=section([0,1],vector([1]));
  const b=section([0,1],vector([1]),vector([-1]));
  assert.match(matchGeometry(a,0,b).reason,/ambiguous/);
  b.modes[0].fields.Ez=undefined;
  b.modes[1].residual=.01;
  assert.match(matchGeometry(a,0,b).reason,/residual/);
  assert.equal(matchGeometry(b,1,a).index,-1);
  b.xEdgesUm=[1,1];
  assert.match(matchGeometry(a,0,b).reason,/coordinates/);
});
