import test from 'node:test';
import assert from 'node:assert/strict';
import {fitDimers} from './design-engine.js';
import {matchedDispersion} from './design-routes.js';
import {decayValue,initialSpacing,spacingFor,spectrumCSV} from './design-dispersion-flow.js';
const o={p:{pol:'TM',nh:3.5,nl:1.6,nc:1.6},lambda:1000,targetD:0,objective:'band',band:50,
  d2min:50,d2max:150,d3min:50,d3max:400};
const [c]=fitDimers(o);
test('the first spectrum and localization precede all finite inputs',()=>{
  const at=k=>matchedDispersion.findIndex(s=>s.parts.includes(k)||s.kind===k);
  assert.ok(at('materials')<at('spectrum')&&at('spectrum')<at('localization'));
  assert.ok(at('localization')<at('count')&&at('count')<at('mode'));
  assert.equal(at('layers'),-1);
});
test('all four localization inputs recover the same physical spacer, including the fabrication floor',()=>{
  for(const d of [10,initialSpacing(c),c.limit*.99]){
    for(const unit of ['spacer','ratio','periods','length']){
      assert.ok(Math.abs(spacingFor(c,decayValue(c,d,unit),unit)-d)<1e-9);
    }
  }
  assert.throws(()=>spacingFor(c,c.limit,'spacer'));
  assert.throws(()=>spacingFor(c,1,'ratio'));
  assert.throws(()=>spacingFor(c,0,'length'));
  assert.throws(()=>spacingFor(c,9,'spacer'));
});
test('only the localized CSV includes a spacer and wavelength-dependent penetration',()=>{
  const first=spectrumCSV(o,c,null).trim().split(/\r?\n/);
  const second=spectrumCSV(o,c,10).trim().split(/\r?\n/);
  assert.equal(first.length,c.samples.length+1);
  assert.ok(!first[0].split(',').includes('d1_nm'));
  assert.ok(second[0].includes('d1_nm,amplitude_ratio_magnitude,decay_periods,decay_um'));
  for(const [i,s] of c.samples.entries()){
    const row=second[i+1].split(',');
    assert.equal(+row[9],s.neff);
    assert.equal(+row[10],s.D);
    assert.equal(+row.at(-1),decayValue({...c,root:s.root},10,'length'));
  }
});
