import test from 'node:test';
import assert from 'node:assert/strict';
import {
  alphaFromKappa,builtins,extinctionAt,hasExtinction,kappaFromAlpha,materialIndex,
  materialKappa,parseComplexMaterialCSV,parseMaterialCSV,validateMaterial
} from './material-laws.js';

const constant={kind:'constant',n:1.55,min:500,max:2000};
const withLoss=extinction=>({...constant,extinction});
const find=id=>builtins.find(m=>m.id===id);
const near=(a,b,tolerance=1e-12)=>assert.ok(Math.abs(a-b)<tolerance,a+' vs '+b);

test('power attenuation and gain use opposite signs, with wavelength in nm and distance in cm',()=>{
  const absorbing=withLoss({kind:'constant',kappa:1e-4});
  const amplifying=withLoss({kind:'alpha',alpha:-100});
  near(alphaFromKappa(materialKappa(absorbing,1000),1000),4*Math.PI);
  for(const wavelength of [500,1550,2000]){
    const k=materialKappa(amplifying,wavelength);
    assert.ok(k<0);
    near(alphaFromKappa(k,wavelength),-100);
    near(k,kappaFromAlpha(-100,wavelength));
    near(k,-100*wavelength*1e-7/(4*Math.PI));
  }
  assert.throws(()=>materialKappa(absorbing,2001),/requires wavelengths/);
});

test('signed tables support zero crossings, exact knots, inclusive limits and matched cladding',()=>{
  const m=validateMaterial(withLoss({kind:'table',points:[[500,-.01],[1500,.01],[2000,0]]}));
  const guide={linked:true,materials:{nl:m,nc:find('mapbi3')}};
  assert.ok(hasExtinction(guide));
  assert.deepEqual(extinctionAt(guide,1000),{nh:0,nl:0,nc:0});
  assert.deepEqual(extinctionAt(guide,1500),{nh:0,nl:.01,nc:.01});
  near(materialKappa(m,1750),.005);
  assert.equal(materialKappa(m,500-1e-13),-.01);
  assert.equal(materialKappa(m,2000),0);
  assert.equal(hasExtinction({linked:true,materials:{nc:m}}),false);
  assert.equal(hasExtinction({linked:false,materials:{nc:m}}),true);
  assert.equal(hasExtinction({materials:{nh:withLoss({kind:'alpha',alpha:0})}}),false);
  assert.equal(materialKappa(undefined,1000),0);
});

test('CSV import retains signed extinction, converts units and rejects inconsistent columns',()=>{
  const csv='wavelength;n;κ\n1,55;2,1;-2e-5\n1;2,2;0';
  const data=parseComplexMaterialCSV(csv,'µm');
  assert.deepEqual(data,{points:[[1000,2.2],[1550,2.1]],extinction:{kind:'table',points:[[1000,0],[1550,-2e-5]]}});
  const m=validateMaterial({kind:'table',...data});
  near(materialKappa(m,1275),-1e-5);
  assert.deepEqual(parseComplexMaterialCSV('1,2\n2,3'),{points:[[1,2],[2,3]]});
  const exported='wavelength_nm,n,kappa,alpha_cm_inv,group_index,D_fs_per_nm_cm\n1000,2.2,0,0,2.4,0\n1550,2.1,-2e-5,-1.62,2.4,0';
  assert.deepEqual(parseComplexMaterialCSV(exported),data);
  assert.throws(()=>parseComplexMaterialCSV(exported,'µm'),/Choose nm/);
  assert.throws(()=>parseComplexMaterialCSV('lambda,n,alpha_cm_inv\n1,2,3\n2,2,4'),/signed κ/);
  assert.throws(()=>parseMaterialCSV(csv,'µm'));
  for(const bad of ['1,2,\n2,2,1','1,2,1\n2,2','1,2\n2,2,1','1,2,NaN\n2,2,1',
    '1,2,1\n1,3,1','lambda,n,k\n1,2\n2,2','1,-1,0\n2,2,1'])
    assert.throws(()=>parseComplexMaterialCSV(bad));
});

test('validation rejects invalid coefficients, incomplete coverage and duplicate extinction samples',()=>{
  for(const invalid of [{kind:'constant',kappa:Infinity},{kind:'alpha',alpha:'1'},{kind:'unknown'},
    {kind:'table',points:[[500,0],[1999,.1]]},{kind:'table',points:[[501,0],[2000,.1]]},
    {kind:'table',points:[[500,0],[500,0],[2000,0]]},{kind:'table',points:[[500,NaN],[2000,0]]}])
    assert.throws(()=>validateMaterial(withLoss(invalid)));
});

test('published passive data cover visible absorption and retain the original signs and sample identity',()=>{
  for(const [id,w,n,k] of [
    ['cspbbr3',530,2.317626,.03188],['cspbbr3',1550,1.990349,3e-6],
    ['cspbcl3',1550,1.717777,0],['cspbi3',550,2.099888,.106912],
    ['mapbcl3',1550,1.83954,2.6e-5],['mapbbr3',1550,2.01430,1.76e-5],
    ['mapbi3-film',600.653931,2.446873,.365017]
  ]){
    const m=validateMaterial(JSON.parse(JSON.stringify(find(id))));
    near(materialIndex(m,w),n);
    near(materialKappa(m,w),k);
    assert.deepEqual(m.points.map(p=>p[0]),m.extinction.points.map(p=>p[0]));
    for(let i=0;i<500;i++)assert.ok(materialKappa(m,m.min+(m.max-m.min)*i/499)>=0);
  }
  assert.equal(find('mapbi3').extinction,undefined);
  const saved={...find('cspbbr3')};
  delete saved.extinction;
  assert.equal(materialKappa(saved,530),0);
});
