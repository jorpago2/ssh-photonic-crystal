import test from 'node:test';
import assert from 'node:assert/strict';
import {dielectrics,dielectricInfo} from './dielectric-catalog.js';
import {validateMaterial,materialProperties} from './material-laws.js';

const byId=id=>dielectrics.find(m=>m.id===id);
function near(actual,expected,tol){
  assert.ok(Math.abs(actual-expected)<tol,actual+' differs from '+expected);
}

test('each dielectric has a source and enforces both wavelength limits',()=>{
  for(const m of dielectrics){
    validateMaterial(m);
    const info=dielectricInfo[m.id];
    assert.ok(info.citation&&info.note&&info.url.startsWith('https://'));
    for(const lambda of [m.min,m.max,1550])
      assert.ok(materialProperties(m,lambda).n>1);
    for(const lambda of [m.min-1,m.max+1])
      assert.throws(()=>materialProperties(m,lambda),/requires wavelengths/);
  }
});

test('sapphire and congruent lithium niobate match the published principal indices and dispersion',()=>{
  // Rounded values displayed by the linked database near the helium d line.
  // Convert its ps/(nm km) to the app's fs/(nm cm).
  for(const [id,n,ng,D] of [
    ['sapphire-o',1.7682,1.8007,-497.41],
    ['sapphire-e',1.7601,1.7920,-486.21],
    ['linbo3-o',2.3003,2.5034,-3973.8],
    ['linbo3-e',2.2140,2.3875,-3364.9]
  ]){
    const p=materialProperties(byId(id),587.6);
    near(p.n,n,.00005);
    near(p.ng,ng,.00005);
    near(p.D,D/100,.001);
  }
});

test('infrared indices agree with tabulated glass, fluoride and YAG values',()=>{
  // SCHOTT N-BK7 data sheet (1060 nm) and ndispers material tables (1064 nm).
  near(materialProperties(byId('n-bk7'),1060).n,1.50669,.000005);
  for(const [id,n] of [['caf2',1.4285],['mgf2-o',1.3732],['mgf2-e',1.3848],['yag',1.8147]])
    near(materialProperties(byId(id),1064).n,n,.00005);
});
