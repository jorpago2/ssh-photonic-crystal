import test from 'node:test';
import assert from 'node:assert/strict';
import {act,defaults,layer,mul,tau,weight} from './physics.js';
import {dimerRoot} from './design-dimer.js';
import {example} from './design-materials.js';
import {orderingTool,orderSpacers,dimerSlope,logH} from './design-ordering.js';

const p=example('ordering');
const o={p,lambda:1550,n:9,thinCount:4,thin:120,wide:320,target:0};
const result=orderSpacers(o);
const close=(x,y,tol)=>assert.ok(Math.abs(x-y)<tol,`${x} differs from ${y}`);

// Independent full-stack propagation in the continuous physical state.
function matrices(p,lambda,n){
  const L=p.d2,f=L/lambda,x=n*f;
  const spacer=d=>layer(p,p.nl,d/L,f,x),film=layer(p,p.nh,1,f,x);
  const P=mul(film,mul(spacer(p.d3),film));
  const z=weight(p,p.nl)*tau*f*Math.sqrt(n*n-p.nl*p.nl);
  const [u,v]=act(P,[1,-z]);
  return {P,spacer,z,b:(u+v/z)/2};
}

test('analytical dimer derivative matches the off-diagonal matrix derivative for both field conventions',()=>{
  for(const [p,lambda] of [[o.p,1550],[defaults,1000]]){
    const root=dimerRoot(p,lambda,1),n=root.neff,h=1e-6;
    const b=t=>matrices(p,lambda,t).b;
    close(b(n),0,1e-12);
    close(dimerSlope(p,lambda,root),(b(n+h)-b(n-h))/(2*h),1e-7);
    const widths=[120,130,170,135];
    const A=[1];
    for(const d of widths)A.push(-A.at(-1)*Math.exp(root.gamma*(d-p.d3)));
    let H=0;
    for(let i=0;i<A.length;i++)for(let j=i+1;j<A.length;j++)H+=(A[i]/A[j])**2;
    close(logH(widths,root),Math.log(H),1e-12);
  }
});

test('all six nine-dimer orders preserve width and give two roots of the two-boundary TMM equation',()=>{
  assert.equal(result.count,6);
  assert.equal(result.best,'nnwwwwnn');
  close(result.rows[0].L_TMM_um,143.268,.001);
  close(result.rows.at(-1).L_TMM_um,198.343,.001);
  let prev=0;
  for(const s of result.rows){
    assert.equal(s.width_nm,9900);
    assert.equal(s.order,[...s.order].reverse().join(''));
    assert.ok(s.L_TMM_um>prev);
    prev=s.L_TMM_um;
    assert.ok(Math.abs(s.kappa_error_percent)<.256);
    assert.ok(s.in_reference_gaps&&s.n_S>s.isolated_neff&&s.n_A<s.isolated_neff);
    for(const n of [s.n_S,s.n_A]){
      const {P,spacer,z}=matrices(p,o.lambda,n);
      let state=act(P,[1,z]);
      for(const symbol of s.order)state=act(P,act(spacer(symbol==='n'?120:320),state));
      close(state[1]+z*state[0],0,1e-10);
    }
  }
  const model=orderSpacers({...o,target:198});
  assert.equal(model.best,'wwnnnnww');
  assert.match(orderingTool.report(model,o,()=>''),/198\.343/);
});

test('an even dimer count reverses parity order and uses the odd spacer count at the centre',()=>{
  const r=orderSpacers({...o,n:10,thinCount:5});
  assert.equal(r.count,6);
  assert.ok(r.rows.every(s=>s.order[4]==='n'&&s.n_A>s.n_S));
  assert.equal(r.rows[0].order,'nnwwnwwnn');
  assert.equal(r.rows.at(-1).order,'wwnnnnnww');
});

test('moving an adjacent narrow pair towards the ends always shortens the predicted length',()=>{
  const r=orderSpacers({...o,n:17,thinCount:8});
  const byOrder=new Map(r.rows.map(s=>[s.order,s.L_est_um]));
  assert.equal(byOrder.size,70);
  for(const [order,L] of byOrder){
    for(let i=0;i<7;i++){
      if(order.slice(i,i+2)!=='wn')continue;
      const half=order.slice(0,i)+'nw'+order.slice(i+2,8);
      assert.ok(byOrder.get(half+[...half].reverse().join(''))<L);
    }
  }
});

test('an unresolved doublet cannot win, and a large search distinguishes unchecked estimates',()=>{
  const r=orderSpacers({...o,p:defaults,lambda:1000,thin:30,wide:60,n:23,thinCount:10});
  assert.equal(r.rows.length,462);
  assert.ok(r.checked<r.rows.length);
  assert.equal(r.count,0);
  assert.equal(r.best,null);
  assert.equal(r.rows.filter(s=>s.status==='Estimate only').length,r.rows.length-r.checked);
  assert.match(orderingTool.report(r,o,()=>''),/No edge pair/);
});

test('invalid symmetry, mismatched cladding and an inverted spacer are rejected',()=>{
  assert.throws(()=>orderSpacers({...o,thinCount:3}),/even/);
  assert.throws(()=>orderSpacers({...o,p:{...p,nc:1}}),/cladding/);
  assert.throws(()=>orderSpacers({...o,wide:450}),/smaller/);
});
