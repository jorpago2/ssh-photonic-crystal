import test from 'node:test';
import assert from 'node:assert/strict';
import {solveEIM} from './finite2d-eim.js';
import {act,finiteResidual,layer,layers,period,tau,weight} from './physics.js';

const v={n:9,lambda:1,height:.8,padding:1,d1:.1,d2:.1,d3:.2,
  nh:3.5,nl:1.6,nc:1.6,count:2,target:2.619,family:'both'};
const close=(a,b,tol=1e-10)=>assert.ok(Math.abs(a-b)<tol,`${a} vs ${b}`);
const mid=(edges,i)=>(edges[i]+edges[i+1])/2;

test('the vertical TE and TM roots satisfy the fundamental slab equations',()=>{
  const {slabs,warnings}=solveEIM(v);
  assert.equal(slabs.length,2);
  for(const s of slabs){
    const q=tau*Math.sqrt(v.nh**2-s.film**2)/v.lambda;
    const g=tau*Math.sqrt(s.film**2-v.nc**2)/v.lambda;
    assert.ok(q*v.height/2<Math.PI/2);
    close(q*Math.tan(q*v.height/2),g*(s.polarization==='quasi-TE'?1:(v.nh/v.nc)**2));
    assert.equal(s.spacer,v.nc);
  }
  assert.ok(slabs[0].film>slabs[1].film);
  assert.match(warnings.join(' '),/higher vertical orders/);
});

test('nearest nine-cell doublet agrees with independent TMM roots and has opposite parity',()=>{
  const r=solveEIM(v);
  assert.deepEqual(r.modes.map(m=>m.polarization),['quasi-TM','quasi-TM']);
  assert.deepEqual(r.modes.map(m=>m.parity),['even','odd']);
  close(r.modes[0].neff,2.571657862677);
  close(r.modes[1].neff,2.571654628407);
  const p={...v,nh:r.slabs[1].film,pol:'TM'},f=period(p)/v.lambda;
  for(const m of r.modes){
    close(finiteResidual(p,f,m.neff*f,v.n,m.parity),0,1e-7);
    assert.equal(m.field.length,r.xEdgesUm.length-1);
    assert.equal(m.vertical.length,r.yEdgesUm.length-1);
    for(let i=0;i<m.field.length;i++)close(m.field[i],m.field.at(-1-i)*(m.parity==='even'?1:-1));
    for(let j=0;j<m.vertical.length;j++)close(m.vertical[j],m.vertical.at(-1-j));
    close(Math.max(...m.field.map(Math.abs)),1);
    close(Math.max(...m.vertical.map(Math.abs)),1);
  }
  const te=solveEIM({...v,family:'quasi-TE'});
  assert.ok(te.modes.every(m=>m.polarization==='quasi-TE'));
  close(te.modes[0].neff,2.083291766238);
});

test('the quasi-TE map converts lateral Hx to Ez across films, spacers and cladding',()=>{
  const o={...v,n:1,nl:2.1,nc:1.45,family:'quasi-TE'};
  const {slabs:[s],modes:[m],xEdgesUm}=solveEIM(o);
  assert.ok(o.nc<s.spacer&&s.spacer<o.nl);
  const p={...o,nh:s.film,nl:s.spacer,pol:'TE'},f=period(p)/o.lambda,x=f*m.neff;
  const g=tau*Math.sqrt(x*x-(p.nc*f)**2);
  // Independent left-to-right propagation from unit Hx in the left exterior.
  const direct=m.field.map((_,i)=>{
    let z=mid(xEdgesUm,i)/period(p)+.5;
    if(z<0)return Math.exp(g*z)/p.nc**2;
    let state=[1,g*weight(p,p.nc)];
    for(const [index,t] of layers(p)){
      state=act(layer(p,index,Math.min(z,t),f,x),state);
      if(z<t)return state[0]/index**2;
      z-=t;
    }
    return state[0]*Math.exp(-g*z)/p.nc**2;
  });
  const scale=direct[m.field.indexOf(1)];
  for(let i=0;i<m.field.length;i++)close(m.field[i]*scale,direct[i],1e-8);
});

test('parity resolves end profiles even when the 40-cell splitting is below precision',()=>{
  const r=solveEIM({...v,n:40,target:2.57165});
  assert.deepEqual(r.modes.map(m=>m.parity).sort(),['even','odd']);
  close(r.modes[0].neff,r.modes[1].neff,1e-12);
  for(const m of r.modes)assert.ok(Math.abs(m.field[m.field.length/2])<1e-8);
  assert.match(r.warnings.join(' '),/splitting/);
});

test('padding changes only the display, and a taller film raises its slab index',()=>{
  const a=solveEIM(v),b=solveEIM({...v,padding:2}),c=solveEIM({...v,height:2});
  assert.notEqual(a.xEdgesUm[0],b.xEdgesUm[0]);
  assert.deepEqual(a.modes.map(m=>m.neff),b.modes.map(m=>m.neff));
  assert.ok(c.slabs.every((s,i)=>s.film>a.slabs[i].film&&s.film<v.nh));
});

test('both families share one count limit, and unsupported spacer slabs fail explicitly',()=>{
  const r=solveEIM({...v,n:1,count:20});
  assert.equal(r.modes.length,4);
  assert.equal(new Set(r.modes.map(m=>m.polarization)).size,2);
  assert.match(r.warnings.join(' '),/Fewer/);
  assert.throws(()=>solveEIM({...v,nc:1.7}),/no guided mode/);
  assert.throws(()=>solveEIM({...v,height:0}),/dimensions/);
});
