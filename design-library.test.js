import test from 'node:test';
import assert from 'node:assert/strict';
import {fitDimers,modes,dispersion} from './design-engine.js';
import {dimerRoot} from './design-dimer.js';
import {spectrumCSV} from './design-dispersion-flow.js';
import {fitSpectralDimers} from './design-spectrum-stage.js';
import {isolatedEdges} from './design-reference.js';
import {periodicStack} from './design-physics.js';
import {atWavelength,sampleStack} from './design-materials.js';
import {sharedCell} from './design-project.js';
import {lightLineCutoff} from './design-cutoff-target.js';

const law=(name,A,B)=>({name,A,B,C:0,min:900,max:1100,kind:'cauchy'});
const materials={nh:law('Film',3.47,.03),nl:law('Spacer',1.59,.01)};
const fixed={pol:'TM',d1:100,d2:100,d3:200,nh:3.5,nl:1.6,nc:1.6,linked:true};
const p={...fixed,materials},waves=[998,999,1000,1001,1002];
const bounds={p,lambda:1000,d2min:100,d2max:100,d3min:200,d3max:200};
const close=(a,b,tol=1e-10)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);
function manual(lambda){
  const u=(1000/lambda)**2,nl=1.59+.01*u;
  return {...fixed,nh:3.47+.03*u,nl,nc:nl};
}
function derivatives([a,b,c,d,e]){
  return {ng:c-1000*(a-8*b+8*d-e)/12,D:-1000*1e13/299792458*(-a+16*b-30*c+16*d-e)/12};
}

test('matched dimer design and gap matching include dispersion of both materials',()=>{
  const indices=waves.map(l=>{
    const n=dimerRoot(manual(l),l,1).neff;
    close(isolatedEdges(p,l).find(e=>e.order===1).neff,n);
    return n;
  });
  const expected=derivatives(indices);
  const fit=fitDimers({...bounds,objective:'point'})[0];
  const group=fitSpectralDimers({...bounds,task:'groupIndex',target:3.4})[0];
  close(fit.D,expected.D,1e-6);
  close(group.ng,expected.ng,1e-8);
  assert.deepEqual(group.p.materials,materials);
});

test('optional plots stay within tabulated limits and export each wavelength with its own indices',()=>{
  const bounded={...p,materials:{...materials,nh:{...materials.nh,min:985,max:1020}}};
  const o={...bounds,p:bounded,task:'groupIndex',target:3.4};
  const c=fitSpectralDimers(o)[0];
  const [header,...rows]=spectrumCSV(o,c,null).trim().split('\n').map(s=>s.trim().split(','));
  assert.ok(rows.length>1);
  for(const row of rows){
    const l=Number(row[header.indexOf('lambda_nm')]);
    assert.ok(l*.998>=985-1e-10&&l*1.002<=1020+1e-10);
    for(const [key,name] of [['nh','n_film'],['nl','n_spacer'],['nc','n_cladding']])
      close(Number(row[header.indexOf(name)]),manual(l)[key]);
  }
});

test('finite dispersion agrees with rebuilding every layer at each wavelength',()=>{
  const stack=periodicStack(p,3),ref={...modes(p,stack,1000)[0],lambda:1000};
  const rows=dispersion(p,stack,998,1002,5,ref);
  const indices=waves.map((l,i)=>{
    const q=manual(l),n=modes(q,periodicStack(q,3),l)[0].neff;
    close(rows[i].neff,n);
    return n;
  });
  const expected=derivatives(indices);
  close(rows[2].ng,expected.ng,1e-9);
  close(rows[2].D,expected.D,1e-6);
  assert.ok(Math.abs(rows[2].D-dispersion(fixed,stack,998,1002,5,ref)[2].D)>1);
  assert.deepEqual(sharedCell({p,n:3,lambda:1000,stack}).p.materials,materials);
});

test('independent cladding, local index offsets and a separate coating survive resampling',()=>{
  const q={...p,linked:false,nc:1.4,materials:{...materials,nc:law('Exterior',1.38,.02)}};
  const stack=periodicStack(q,2);
  stack[1].index+=.001;
  stack.unshift({kind:'coating',index:2,thickness:45});
  const [r,layers]=sampleStack(q,stack,950);
  close(r.nc,1.38+.02/.95**2);
  close(layers[0].index,2);
  close(layers[2].index,manual(950).nh+.001);
  close(layers[3].index,manual(950).nl);
  close(atWavelength({...q,linked:true},950).nc,manual(950).nl);
  assert.equal(atWavelength(q,950,'nitride').materials,undefined);
});

test('derivative samples outside the material range and unsupported inverse cutoffs are rejected',()=>{
  assert.throws(()=>fitDimers({...bounds,lambda:900,objective:'point'}),/900/);
  assert.throws(()=>lightLineCutoff(p,periodicStack(p,3),2,1000),/requires fixed indices/);
});
