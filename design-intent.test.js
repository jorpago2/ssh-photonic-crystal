import {test} from 'node:test';
import assert from 'node:assert/strict';
import {intentPreview} from './design-intent.js';
import {setParameter,setParameterList} from './parameter-input.js?v=2';

const guide={p:{d1:100,d2:100,d3:200,nc:1.6,nh:3.5},lambda:1000,n:3};
const fields=new Map();
globalThis.document={getElementById:id=>fields.get(id)};
function form(values){
  fields.clear();
  for(const [id,v] of Object.entries(values)){
    fields.set(id,{value:String(v),valueAsNumber:Number(v),checked:v===true,addEventListener(){}});
  }
}
function preview(task){
  const result=intentPreview(task,guide);
  assert.ok(result?.title,task);
  assert.match(result.html,/role="img" aria-label="[^"]+"/);
  assert.doesNotMatch(result.html,/undefined|NaN|Infinity|<script/);
  return result.html;
}

test('spectral targets follow the exact editable values and show only the requested bounds',()=>{
  form({specAim:2.55});
  setParameter(fields.get('specAim'),2.553);
  assert.equal(fields.get('specAim').value,'2.55');
  assert.match(preview('indexDesign'),/Target 2.553/);
  assert.match(preview('groupIndex'),/8.516 ps/);
  form({labObjective:'band',labTargetD:-5,labBand:80,labFitIndex:true,labTargetIndex:2.6});
  assert.match(preview('optimize'),/960 to 1040 nm.*2.6/);
  form({specWindow:300,specD:0,specTol:3});
  assert.match(preview('bandwidth'),/0 ± 3/);
  form({specZeroCount:2,specZero1:1000,specZero2:1100,specRadius:40});
  assert.match(preview('zeros'),/1000 nm.*1100 nm/);
  form({specLimit:'both',specGuide:2200,specLocal:1400,specRatio:.6});
  assert.match(preview('cutoffDesign'),/2200 nm.*60%.*1.958 periods/);
});

test('physical profiles, discrete targets and complex comparison fields redraw with the inputs',()=>{
  form({pfShape:'gaussian',pfCentre:.5,pfWidth:1});
  const initial=preview('profile');
  fields.get('pfCentre').valueAsNumber=1;
  assert.notEqual(preview('profile'),initial);
  form({labTarget:''});
  setParameterList(fields.get('labTarget'),[1,.197,.191]);
  assert.equal((preview('inverse').match(/<circle /g)||[]).length,3);
  form({tailPower:.5,tailLog:0,tailOffset:4});
  assert.match(preview('algebraic'),/divergent/);
  fields.get('tailLog').valueAsNumber=1;
  assert.match(preview('algebraic'),/finite/);
  form({ovSource:'samples',ovSamples:'0 0\n1 1 -1\n2 0'});
  assert.match(preview('overlap'),/Imaginary part/);
  form({familyList:'edge 0 1\ngaussian 1 1',familyRef:'isolated',familyBand:50});
  assert.match(preview('family'),/2. Gaussian/);
  fields.get('familyList').closest=()=>({hidden:true});
  assert.match(preview('family'),/nine dots/);
});

test('coupling, penetration and size show the prescribed quantities in the chosen units',()=>{
  form({pairMetric:'L',lengthAim:100});
  assert.match(preview('coupling'),/splitting of 0.005/);
  form({couplingWidth:50,pairRef:'target',lengthAim:100});
  assert.match(preview('couplingBand'),/4.875 × 10⁻³ to 5.125 × 10⁻³/);
  form({depthUnit:'cells',depthAim:1});
  assert.match(preview('penetration'),/ratio is 0.368/);
  form({minCells:2,maxCells:12,tolN:.001,checkD:true,tolD:.1});
  assert.match(preview('minimum'),/Dispersion difference/);
});

test('missing, incomplete and pasted nonnumeric input does not throw or inject markup',()=>{
  form({});
  assert.equal(intentPreview('unknown',guide),null);
  assert.equal(intentPreview('profile',guide),null);
  form({ovSource:'samples',ovSamples:'<script>alert(0)</script>'});
  assert.equal(intentPreview('overlap',guide),null);
  form({familyList:'edge 0 1\n<img> 1 1'});
  assert.equal(intentPreview('family',guide),null);
});
