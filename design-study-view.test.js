import test from 'node:test';
import assert from 'node:assert/strict';
import {setupStudy,studyTransfer,studyCladdingIssue,syncMaterials} from './design-study-view.js';
import {readParameter,setParameter} from './parameter-input.js?v=2';

function form(t,p){
  const ids=['labNc','labNl','labNh','labLambda','labLinked','loadExample','studyMaterial','materialNote','studyCladding'];
  const fields=Object.fromEntries(ids.map(id=>[id,{
    closest(){return this;},insertAdjacentHTML(){},addEventListener(){},setAttribute(){},
    get valueAsNumber(){return Number(this.value);}
  }]));
  const original=globalThis.document;
  globalThis.document={getElementById:id=>fields[id]};
  t.after(()=>{if(original)globalThis.document=original;else delete globalThis.document;});
  fields.studyMaterial.value='constant';
  setParameter(fields.labNc,p.nc);
  setParameter(fields.labNl,p.nl);
  setParameter(fields.labLambda,1550);
  return fields;
}

test('a saved exterior remains unchanged until matching is selected and is restored at full precision',t=>{
  const p={nc:1.23456789,nl:1.6},f=form(t,p);
  setupStudy('widthLaw',()=>{});
  syncMaterials('widthLaw',p);
  assert.equal(f.labLinked.checked,false);
  assert.equal(f.labLinked.disabled,false);
  assert.equal(readParameter(f.labNc),p.nc);
  assert.match(f.studyCladding.textContent,/Match cladding/);
  assert.equal(studyCladdingIssue('widthLaw',{...p,linked:true,nc:p.nl}),'');
  f.labLinked.checked=true;
  f.studyMaterial.value='nitride';
  syncMaterials('widthLaw',p);
  assert.match(f.studyCladding.textContent,/starting waveguide is unchanged/);
  setParameter(f.labNc,readParameter(f.labNl)); // Simulate the linked field saved by the wizard.
  f.labLinked.checked=false;
  syncMaterials('widthLaw',p);
  assert.equal(readParameter(f.labNc),p.nc);
});

test('a coating keeps even a matched starting exterior and requests an independent value',t=>{
  const p={nc:1.61234567,nl:1.61234567},f=form(t,p);
  setupStudy('coatSlope',()=>{});
  syncMaterials('coatSlope',p);
  assert.equal(readParameter(f.labNc),p.nc);
  assert.equal(f.labNc.readOnly,false);
  assert.equal(f.labLinked.checked,false);
  assert.match(f.studyCladding.textContent,/already matches/);
  setParameter(f.labNc,1.31);
  syncMaterials('coatSlope',p);
  assert.equal(readParameter(f.labNc),1.31);
  assert.equal(f.studyCladding.hidden,true);
});

test('the continuation describes the new branch and which exterior is used',()=>{
  const source={p:{nc:1,nl:1.6}};
  assert.match(studyTransfer('ordering',source),/finite mode pair/);
  assert.match(studyTransfer('coatSlope',source),/edited independently/);
  assert.match(studyTransfer('widthLaw',source),/first dimer resonance.*match the cladding/);
});
