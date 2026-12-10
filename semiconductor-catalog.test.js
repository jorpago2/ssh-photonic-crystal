import test from 'node:test';
import assert from 'node:assert/strict';
import {materialIndex,materialProperties,validateMaterial} from './material-laws.js';
import {semiconductors,semiconductorInfo} from './semiconductor-catalog.js';

const byId=id=>semiconductors.find(m=>m.id===id);
const near=(actual,expected,tol)=>assert.ok(Math.abs(actual-expected)<tol,actual+' vs '+expected);

test('semiconductor laws match the source equations at 1550 nm',()=>{
  // Independent evaluations of the published formulas in their original
  // conventions. Extra digits test transcription, not measurement accuracy.
  const expected={
    silicon:3.478785824725,gaas:3.370168766677,inp:3.164928764400,gap:3.055084323103,
    alas:2.892365939644,'gan-o':2.285431350613,'gan-e':2.318218859725,'sic-4h-o':2.564359488634
  };
  for(const [id,n] of Object.entries(expected))near(materialIndex(byId(id),1550),n,1e-11);
});

test('silicon reproduces the 295 K column of Frey et al., Table 2',()=>{
  for(const [lambda,n] of [[1200,3.52253],[1300,3.50616],[1500,3.48314],[2000,3.45352],[3000,3.43293]])
    near(materialIndex(byId('silicon'),lambda),n,5e-6);
});

test('semiconductor sources, derivatives and wavelength limits survive a project round trip',()=>{
  for(const model of semiconductors){
    const m=validateMaterial(JSON.parse(JSON.stringify(model)));
    const info=semiconductorInfo[m.id];
    assert.ok(info.citation&&info.note&&info.url.startsWith('https://'));
    for(const lambda of [m.min,1550,m.max]){
      const {n,ng,D}=materialProperties(m,lambda);
      assert.ok(n>1&&n<=4.2&&Number.isFinite(ng)&&Number.isFinite(D),m.name);
    }
    for(const lambda of [m.min-1,m.max+1])assert.throws(()=>materialIndex(m,lambda),/requires wavelengths/);
  }
});
