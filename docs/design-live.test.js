import test from 'node:test';
import assert from 'node:assert/strict';
import {gaussianSpacers,verticalSlab} from './design-live.js';

test('Gaussian spacer law reproduces every requested amplitude ratio',()=>{
 for(const m0 of [1,4,7])for(const sigma of [3,5]){
  const {amplitudes:a,spacers:d}=gaussianSpacers(m0,sigma);
  assert.ok(d.every(x=>x>0));
  d.forEach((v,i)=>assert.ok(Math.abs(Math.exp(5*(v/1000-.2))-a[i+1]/a[i])<1e-12));
 }
 assert.ok(gaussianSpacers(1,1).spacers.some(x=>x<=0));
});

test('fundamental slab roots obey the TE and TM dispersion equations',()=>{
 const n=3.5,nc=1.6,h=.8,lambda=1,k=2*Math.PI/lambda;
 for(const tm of [false,true]){
  const neff=verticalSlab(n,nc,h,lambda,tm);
  assert.ok(neff>nc&&neff<n);
  const q=k*Math.sqrt(n*n-neff*neff),g=k*Math.sqrt(neff*neff-nc*nc);
  assert.ok(Math.abs(q*Math.tan(q*h/2)-(tm?(n/nc)**2:1)*g)<1e-9);
 }
});
