import test from 'node:test';
import assert from 'node:assert/strict';
import {builtins,materialInfo} from './material-catalog.js';
import {indicesAt,materialIndex,materialProperties,rangeOf,validateMaterial} from './material-laws.js';

const byId=id=>builtins.find(m=>m.id===id);
const close=(a,b,tol=1e-10)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);

test('catalog entries have unique labels, source information and bounded real indices',()=>{
  for(const key of ['id','name'])assert.equal(new Set(builtins.map(m=>m[key])).size,builtins.length);
  for(const m of builtins){
    const info=materialInfo[m.id];
    assert.ok(info.note,m.id);
    if(m.id!=='air')assert.ok(info.citation&&info.url.startsWith('https://'),m.id);
    const copy=validateMaterial(JSON.parse(JSON.stringify(m)));
    for(const w of [m.min,(m.min+m.max)/2,m.max]){
      const {n,ng,D}=materialProperties(copy,w);
      assert.ok(n>=1&&Number.isFinite(ng)&&Number.isFinite(D),m.id);
    }
    assert.throws(()=>materialIndex(copy,m.max+1),/requires wavelengths/);
  }
});

test('film, nitride and infrared models retain the published wavelength conventions',()=>{
  const x=1.55**2;
  const n=id=>materialIndex(byId(id),1550);
  close(n('alumina-ald')**2,1.31838+1.32052*x/(x-.121594**2));
  close(n('hafnia'),1.875+.00628/x+.00058/x**2);
  close(n('tantala')**2,1+.033*x/(x-.368**2)+3.212*x/(x-.1639**2)+3.747*x/(x-14.5**2));
  close(n('aln-o'),2.11993,5e-6);
  close(n('aln-e'),2.16021,5e-6);
  close(materialIndex(byId('ge'),2000),4.10845,5e-6);
  close(materialIndex(byId('rutile-o'),1600),2.4413);
  close(materialIndex(byId('rutile-e'),1600),2.6902);
});

test('halide tables preserve source samples and reject unsupported telecom wavelengths',()=>{
  for(const [id,n] of Object.entries({cspbcl3:1.717777,cspbbr3:1.990349,mapbcl3:1.83954,mapbbr3:2.01430}))
    close(materialIndex(byId(id),1550),n);
  close(materialIndex(byId('cspbi3'),1000),1.921617);
  for(const id of ['mapbi3','cspbi3'])assert.throws(()=>materialIndex(byId(id),1550),/requires wavelengths/);
  // He et al., Table 1. Check the fit against the crystal measurements.
  for(const [w,n] of [[840,2.391],[940,2.328],[1040,2.293]])close(materialIndex(byId('mapbi3'),w),n,.002);
});

test('independent perovskite cladding limits a silicon and silica stack to the common range',()=>{
  const materials={nh:byId('silicon'),nl:byId('silica'),nc:byId('mapbbr3')};
  assert.deepEqual(rangeOf(materials),[1200,1800]);
  const p=indicesAt({materials,linked:false},1550);
  close(p.nc,2.01430);
  assert.ok(p.nh>p.nc&&p.nc>p.nl);
  assert.deepEqual(rangeOf(materials,true),[1200,3700]);
});
