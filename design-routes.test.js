import test from 'node:test';
import assert from 'node:assert/strict';
import {groups, fields} from './design-setup.js';
import {tools} from './design-tools.js';
import {topology} from './design-topology.js';
import {studies} from './design-studies.js';
import {routes} from './design-routes.js';
import {firstModel,spectralRoute,spectralTasks,envelopes,pairs} from './design-model-routes.js';

const objectives = groups.flatMap(group => group.tools);
const shared = ['operating','count','materials','layers','dimer','spacer','mode','edge','exterior'];

// The forms use explicitly closed wrappers and void inputs. Read just
// their direct children, since a route moves a whole label or group even
// when its selector names a nested input. No browser or fixture copies.
function children(html) {
  const blocks = [], tags = [];
  for (const token of html.match(/<!--[\s\S]*?-->|<[^>]+>|[^<]+/g) || []) {
    if (token.startsWith('<!--')) continue;
    if (!token.startsWith('<')) continue;
    const tag = token.match(/^<\/?([\w-]+)/)[1];
    if (token.startsWith('</')) {
      assert.equal(tags.pop(),tag,'Unbalanced form markup');
      continue;
    }
    if (!tags.length) blocks.push({ids:[]});
    const id = token.match(/\sid=["']([^"']+)["']/)?.[1];
    if (id) blocks.at(-1).ids.push(id);
    if (!['input','br','hr','img','wbr'].includes(tag) && !token.endsWith('/>')) tags.push(tag);
  }
  assert.deepEqual(tags,[]);
  return blocks;
}

// Map both the guide groups and the real control IDs to step numbers.
// Test dependencies against that map rather than freezing copy or layout.
function positions(task,route=routes[task]) {
  const remaining = new Set(children(fields[task] ?? tools[task].fields));
  const reserved = new Set(route.flatMap(s=>s.parts).filter(p=>p.startsWith('@')).map(p=>p.slice(1)));
  const result = new Map();
  function assign(key,step) {
    assert.ok(!result.has(key),task+' repeats '+key);
    result.set(key,step);
  }
  for (const [step,{title,hint,parts,kind}] of route.entries()) {
    assert.ok(title.trim() && hint.trim() && (parts.length||['preliminary','spectrum','localization'].includes(kind)),task+' has an empty step');
    if(kind)assign(kind,step);
    for (const part of parts) {
      if (shared.includes(part)) {
        assign(part,step);
        continue;
      }
      const blocks = [...remaining].filter(b =>
        part==='all' ? !b.ids.some(id=>reserved.has(id)) : (part.startsWith('@') && b.ids.includes(part.slice(1))));
      assert.ok(part==='all' ? blocks.length>0 : blocks.length===1,task+' has an empty, repeated or ambiguous selector '+part);
      for (const b of blocks) {
        remaining.delete(b);
        for (const id of b.ids) assign(id,step);
      }
    }
  }
  assert.deepEqual([...remaining],[],task+' leaves form elements outside the wizard');
  return result;
}

test('all semi-infinite paths offer a result before a finite cell count or mode is needed',()=>{
  for(const [task,route] of Object.entries(firstModel)){
    const at=positions(task,route),result=at.get('preliminary');
    assert.ok(at.get('operating')<result&&at.get('materials')<result,task);
    if(envelopes.includes(task))assert.ok(at.get('count')<result,task+' needs a number of envelope samples');
    else if(at.has('count'))assert.ok(at.get('count')>result,task);
    if(at.has('mode'))assert.ok(at.get('mode')>result,task);
    if(pairs.includes(task)&&task!=='penetration'){
      assert.ok(at.get('minCells')>result&&at.get('maxCells')>result,task);
    }
    if(['interface','topoInterface'].includes(task))assert.ok(at.get('exterior')>result,task);
  }
});

test('matched spectral design solves the dimer before assigning a spacer, a cell count or a finite branch',()=>{
  for(const task of spectralTasks){
    const at=positions(task,spectralRoute(task));
    const sequence=['operating','bounds','spectrum','localization','count','mode'];
    for(let i=1;i<sequence.length;i++)assert.ok(at.get(sequence[i-1])<at.get(sequence[i]),task);
    assert.equal(at.get('materials'),at.get('bounds'));
    for(const id of task==='optimize'?['labD2min','labD2max','labD3min','labD3max']:['specFilmLo','specFilmHi','specGapLo','specGapHi']){
      assert.equal(at.get(id),at.get('bounds'),task+' '+id);
    }
    assert.ok(!at.has('layers')&&!at.has('spacer')&&!at.has('dimer'),task);
  }
});

test('the first result has all its input controls and postpones finite-only settings',()=>{
  for(const [task,before,after] of [
    ['dispersion',['labStart','labEnd','labPoints'],['count','mode']],
    ['cutoff',['labStart','labEnd','labPoints'],['labThreshold','count','mode']],
    ['disorder',['labDisorder'],['labAmount','labRealizations','labSeed']],
    ['inverse',['labTarget','labMin','labMax'],['labRefine','labJoint']],
    ['profile',['pfShape','pfMin','pfMax'],['pfRefine','pfJoint']],
    ['family',['familyList','familyMin','familyMax'],['familyRadius','mode']],
    ['penetration',['minSpace','maxSpace','depthAim'],['depthFit','count']],
    ['interface',['labInterface','labDefect'],['labCell','exterior']],
    ['topoInterface',['tiLo','tiHi'],['tiCut','tiPower','exterior']],
    ['coating',['smOrder','smDelta','smIndex','smLo','smHi'],['count']],
    ['broadCoating',['bbOrder','bbWidth','bbMin','bbMax','bbDelta'],['count']],
    ['cutoffDesign',['specLimit','specLocal','specRatio','specSpaceLo','specSpaceHi'],['count','mode']]
  ]){
    const at=positions(task,firstModel[task]);
    for(const id of before)assert.ok(at.get(id)<at.get('preliminary'),task+' '+id);
    for(const id of after)assert.ok(at.get(id)>at.get('preliminary'),task+' '+id);
  }
});

test('every listed objective has a route that assigns its actual controls and help exactly once',()=>{
  assert.deepEqual(Object.keys(routes).sort(),[...objectives].sort());
  for (const task of objectives) {
    const at = positions(task);
    assert.ok(at.has('operating') && at.has('materials'),task);
    const searchesCount = ['minimum','coupling','couplingBand'].includes(task);
    assert.equal(at.has('count'),topology[task]||studies[task]?task==='bic':!searchesCount,task);
    if (searchesCount) assert.ok(at.has('minCells') && at.has('maxCells'),task);
    const searchesSpacer = ['penetration','coupling','couplingBand','topoInterface'].includes(task);
    assert.equal(at.has('layers') || at.has('spacer'),!searchesSpacer,task);
    assert.notEqual(at.has('layers'),at.has('dimer'),task);
  }
});

test('each picker is standalone and follows its geometry, with no finite picker for isolated or automatically selected modes',()=>{
  for (const task of objectives) {
    const at = positions(task);
    const isolated = ['minimum','coupling','couplingBand','penetration'].includes(task);
    const automatic = task in topology || task in studies || ['topoInterface','coating','broadCoating'].includes(task);
    assert.equal(at.has('mode'),!isolated && !automatic,task);
    assert.equal(at.has('edge'),isolated,task);
    if (automatic) continue;
    const picker = isolated ? 'edge' : 'mode', step = at.get(picker);
    assert.deepEqual(routes[task][step].parts,[picker],task);
    for (const key of shared.filter(k=>k!=='mode' && k!=='edge' && at.has(k)))
      assert.ok(at.get(key)<step,task+' needs '+key+' before mode selection');
    if (isolated) assert.equal(step,routes[task].length-1,task);
  }
});

test('analysis starts from a selected mode, whereas changes to the physical stack precede mode selection',()=>{
  for (const task of ['dispersion','cutoff','disorder','robust','apodization','interface']) {
    const at = positions(task);
    const changeStack = task==='apodization' || task==='interface';
    for (const [key,step] of at) {
      if (shared.includes(key)) continue;
      assert.ok(changeStack ? step<at.get('mode') : step>at.get('mode'),task+' misplaced '+key);
    }
  }
  for (const task of ['coating','broadCoating']) {
    const at = positions(task);
    assert.ok(at.get('materials')<at.get('layers') && at.get('operating')<at.get('layers'),task);
  }
});

test('inverse targets precede their search bounds and the required branch choice',()=>{
  for (const [task,target,bound] of [
    ['indexDesign','specAim','specFilmLo'],['groupIndex','specAim','specFilmLo'],
    ['optimize','labTargetD','labD2min'],['zeros','specZero1','specRadius'],
    ['bandwidth','specD','specGapLo'],['cutoffDesign','specLimit','specSpaceLo'],
    ['profile','pfShape','pfMin'],['inverse','labTarget','labMin'],
    ['family','familyRef','familyRadius'],['algebraic','tailPower','tailMin'],
    ['coupling','pairMetric','minSpace'],['couplingBand','couplingWidth','minCells'],
    ['penetration','depthAim','minSpace'],['minimum','tolN','maxCells']
  ]) {
    const at = positions(task), picker = at.get('mode') ?? at.get('edge');
    assert.ok(at.get('operating')<=at.get(target) && at.get(target)<=at.get(bound) && at.get(bound)<picker,task);
  }
});

test('variable-length inputs and conditional controls are never requested before their dependencies',()=>{
  for (const [task,source,...dependents] of [
    ['inverse','count','labTarget'],['apodization','count','labManual'],
    ['interface','count','labCell'],['topoInterface','count','tiCut'],
    ['family','count','familyList'],['family','familyRef','familyN','familyD'],
    ['optimize','labObjective','labBand','bandHelp'],['optimize','labFitIndex','labTargetIndex','scaleHelp'],
    ['inverse','labJoint','labEnvelopeScale','labJointDScale'],
    ['zeros','specZeroCount','specZero2','specZero3'],
    ['cutoffDesign','specLimit','specGuide','specLocal','specRatio','specDimensions'],
    ['profile','pfShape','pfOrder','pfExponent','pfSecond','pfRatio','pfPairNote'],
    ['overlap','ovSource','ovSamples','ovSlope'],['overlap','ovAdjust','ovMin','ovMax'],
    ['confinement','pcRegion','pcLayer'],['robust','robD','robValue','robDTol']
  ]) {
    const at = positions(task);
    for (const key of dependents) assert.ok(at.get(source)<=at.get(key),task+' requires '+source+' before '+key);
  }
});
