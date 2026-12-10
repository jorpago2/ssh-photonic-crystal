import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults,layer,act,weight} from './physics.js';
import {example,atWavelength} from './design-materials.js';
import {resonance,distribution,filmSlope,moments,tailForWidth,intensity,envelopeOverlap,spectrum,curvature} from './design-participation.js';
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
  const s=r.profile,t=distribution(resonance(o,1510),s.prefix);
  close(envelopeOverlap(s,t),r.rows[0].overlap);
  close(intensity(t,3)/t.w[0],(intensity(s,3)/s.w[0])**r.rows[0].exponent);
});
test('equal-width search includes the entered profile at the fabrication limit',()=>{
  const base={p:{...defaults,d1:10},lambda:1000,material:'constant'};
  for(const plateau of [0,8]){
    const r=run('sensitivity',{...base,plateau}),b=r.designs[1];
    assert.equal(tailForWidth(r.root,b.count,plateau),10);
    assert.ok(r.candidates.some(c=>c.plateau===plateau&&c.tail===10));
    assert.ok(r.best.sigmaD<=b.sigmaD);
    if(!plateau)assert.equal(r.designs[0].tail,10);
  }
  const root={p:{d3:900},gamma:.001};
  assert.equal(tailForWidth(root,distribution(root,[900],800).count,1),800);
  assert.equal(tailForWidth(root,distribution(root,[900],801).count,1),null);
});
test('power and envelope overlap use the infinite geometric tail close to delocalization',()=>{
  const near={p:{...p,d1:505}};
  const r=run('materialPower',near);
  close(r.m.filmFraction,.24842,1e-5);
  assert.ok(r.designs[1].count>10000);
  const c=run('chromatic',near);
  assert.equal(c.rows[40].overlap,1);
  assert.ok(c.rows.every(x=>x.overlap>0&&x.overlap<=1));
});
test('infinite dispersion variance agrees with a direct sum over a long tail',()=>{
  const near={...o,p:{...p,d1:505},manual:'600 300 500',shown:10};
  const s=run('widthLaw',near).designs[1],spec=spectrum(near);
  const states=spec.roots.map(r=>distribution(r,s.prefix));
  let variance=0;
  for(let i=0;i<500000;i++){
    const shifts=states.map((x,j)=>spec.S[j]*intensity(x,i));
    variance+=curvature(spec.l,shifts)**2;
  }
  close(s.sigmaD,Math.sqrt(variance),1e-7*Math.sqrt(variance));
  close(run('widthLaw',{...near,shown:100}).designs[1].sigmaD,s.sigmaD,1e-13);
});
test('equal maxima are reported together and do not move in a wavelength sweep',()=>{
  const r=run('chromatic',{p:defaults,lambda:1000,material:'constant',manual:'180 170 250'});
  assert.deepEqual(r.profile.peaks,[1,4]);
  assert.ok(r.rows.every(x=>x.peak_dimer===1&&x.peak_dimers==='1 4'&&x.n_film===defaults.nh&&x.n_spacer===defaults.nl));
  assert.match(tools.chromatic.report(r,{...o,lambda:1000},()=>''),/Dimers 1 and 4 share the maximum/);
});
test('overlap threshold stays distinct from unity in the report, graph and CSV',()=>{
  const minOverlap=.9999,r=run('chromatic',{minOverlap}),charts=[];
  assert.deepEqual([r.lo,r.hi],[1536,1563]);
  assert.ok(r.rows.every(x=>x.minimum_overlap===minOverlap&&x.reference_nm===1550&&x.in_band===(x.overlap>=minOverlap)));
  const report=tools.chromatic.report(r,{...o,minOverlap},(...args)=>{charts.push(args);return '';});
  assert.match(report,/99.99% threshold/);
  close(charts[1][3][1].data[0][1],.01);
  const exact=run('chromatic',{minOverlap:1});
  assert.deepEqual([exact.lo,exact.hi],[1550,1550]);
});
test('field plots use the requested number of dimers and a shared spatial scale',()=>{
  for(const task of ['materialPower','widthLaw'])for(const shown of [10,100]){
    const r=run(task,{shown}),fields=[];
    tools[task].report(r,o,(title,x,y,lines,stack)=>{if(stack)fields.push({line:lines[0],stack});return '';});
    assert.equal(fields.length,2);
    assert.deepEqual(fields[0].line.xDomain,fields[1].line.xDomain);
    for(const {line,stack} of fields){
      assert.equal(stack.filter(x=>x.kind==='film').length,2*shown);
      assert.ok(line.data.at(-1)[0]<=line.xDomain[1]+1e-9);
      assert.ok(line.data.every(([,y])=>Number.isFinite(y)&&Math.abs(y)<=1.00001));
    }
  }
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
