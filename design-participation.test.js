import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults,layer,act,weight} from './physics.js';
import {example,atWavelength} from './design-materials.js';
import {resonance,distribution,filmSlope,moments,tailForWidth,intensity,envelopeOverlap} from './design-participation.js';
import {participationTools as tools} from './design-participation-tools.js';

const p=example(),o={p,lambda:1550,material:'nitride',plateau:8,shown:36,sigma:1,common:0,span:80,minOverlap:.99};
const close=(a,b,tol=1e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<tol,`${a} versus ${b}`);
const run=(task,extra={})=>tools[task].run({...o,task,...extra});
test('dispersive example uses the two published Sellmeier fits and matched cladding',()=>{
  close(p.nh,1.99627973);close(p.nl,1.44402362);assert.equal(p.nc,p.nl);
  assert.throws(()=>atWavelength(p,4000,'nitride'),/310/);
  assert.equal(atWavelength({...p,nc:1,linked:false},1500,'nitride').nc,1);
});
test('equal-width designs retain the index variance and have different dispersion variance',()=>{
  const r=run('sensitivity'),[a,b]=r.designs;
  close(r.root.neff,1.48242190763);close(r.D,0,1e-5);
  close(a.tail,436.30168646);close(a.width,b.width);close(b.width,9.20549,1e-5);
  close(a.sigmaN,b.sigmaN);close(b.sigmaN,2.8377885e-4,1e-10);
  close(a.sigmaD,.069769,2e-6);close(b.sigmaD,.035336,2e-6);
  close(r.change,-49.353,.002);
  assert.equal(r.best.plateau,9);
  for(const [i,checks] of r.checks.entries())for(const x of checks){
    const y=r.designs[i].samples[x.m-1];
    close(x.dn,y.dn,2e-9);close(x.dD,y.dD,5e-6);
  }
  for(const c of r.candidates)close(distribution(r.root,Array(c.plateau).fill(p.d3),c.tail).count,b.count);
  assert.equal(tailForWidth(r.root,b.count,12),null);
});
test('a shared thickness bias cannot be averaged away by apodization',()=>{
  const [a,b]=run('widthLaw',{common:1}).designs;
  close(a.sigmaD,b.sigmaD);close(a.sigmaN,b.sigmaN);
});
for(const pol of ['TE','TM'])test(pol+' moment identity agrees with independent layer integration for an inverted spacer',()=>{
  const P={...p,pol},root=resonance({...o,p:P},1550),g=root.gamma;
  const delta=.001,dn=t=>resonance({...o,p:{...P,d2:p.d2+t}},1550).neff;
  close(filmSlope(root),(dn(delta)-dn(-delta))/(2*delta),1e-10);
  const seq=[610,210,520,380],s=distribution(root,seq),m=moments(root);
  let two=1/(2*g),four=1/(4*g),film=0,power=two*weight(P,p.nl);
  for(let i=0;i<100;i++){
    let state=[Math.sqrt(intensity(s,i)),0];
    state[1]=state[0]*g*weight(P,p.nl);
    for(const [n,t] of [[p.nh,p.d2],[p.nl,p.d3],[p.nh,p.d2],[p.nl,seq[i]??p.d1]]){
      const h=t/250,M=layer(P,n,h,1/1550,root.neff/1550);
      for(let j=0;j<250;j++){
        const a=state[0]**2;state=act(M,state);
        const b=state[0]**2,area=h*(a+b)/2;
        two+=area;four+=h*(a*a+b*b)/2;power+=area*weight(P,n);
        if(n===p.nh)film+=area*weight(P,n);
      }
    }
  }
  // The direct integration uses unit entrance intensity for the exterior.
  two+=(s.w[0]-1)/(2*g);four+=(s.w[0]**2-1)/(4*g);power+=(s.w[0]-1)*weight(P,p.nl)/(2*g);
  close(two**2/four/1000,m.widthPerDimer*s.count,5e-5);
  close(film/power,m.filmFraction,1e-5);
});
test('chromatic scaling preserves the peak and includes the whole tail in the overlap',()=>{
  const r=run('chromatic',{manual:'610 600 100'});
  assert.equal(r.rows.length,81);
  assert.ok(r.rows.every(x=>x.peak_dimer===3&&x.overlap<=1));
  close(r.rows[40].overlap,1);
  const s=r.designs[1],t=distribution(resonance(o,1510),s.prefix);
  close(envelopeOverlap(s,t),r.rows[0].overlap);
  close(intensity(t,3)/t.w[0],(intensity(s,3)/s.w[0])**r.rows[0].exponent);
});
test('optional finite check keeps the analytical comparison and exports the search and finite results',()=>{
  const r=run('sensitivity',{checkFinite:true,finiteN:40,draws:0});
  assert.equal(r.finite.N,40);
  assert.ok(r.rows.some(x=>x.record==='equal-width search'&&x.plateau===r.best.plateau));
  assert.ok(r.rows.some(x=>x.record==='finite waveguide'&&x.finite_linear_sigma_D>0));
  assert.match(tools.sensitivity.report(r,o,()=>''),/second boundary/);
});
test('invalid tail and unphysical spacing inputs fail explicitly',()=>{
  assert.throws(()=>run('materialPower',{p:{...p,d1:p.d3}}),/decaying/);
  assert.throws(()=>run('widthLaw',{manual:'-1 200'}),/spacer/);
  assert.throws(()=>run('chromatic',{minOverlap:2}),/overlap/);
});
test('all four reports work with the original constant-index geometry',()=>{
  for(const [task,t] of Object.entries(tools)){
    const r=run(task,{p:defaults,lambda:1000,material:'constant'});
    assert.ok(r.rows.length);
    assert.doesNotMatch(t.report(r,o,()=>''),/NaN|undefined|Infinity/);
  }
});
