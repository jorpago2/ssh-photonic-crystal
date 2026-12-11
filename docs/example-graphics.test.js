import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults, spectrum, edges} from '../physics.js';
import {bandDiagram} from './example-graphics.js';

test('band diagram identifies calculated intervals and a selected mode with decimal ticks',()=>{
  const p={...defaults},sp=spectrum(p,p.f),mode=edges(p,p.f,sp)[0];
  assert.ok(mode);
  const svg=bandDiagram({p,sp,mode,kind:'edge'});
  assert.equal((svg.match(/<title>Band \d+:/g)||[]).length,sp.bands.length);
  assert.match(svg,/Allowed band/);
  assert.match(svg,/Selected mode/);
  assert.match(svg,/Cladding index/);
  assert.match(svg,/Effective index/);
  assert.equal((svg.match(/text-anchor="middle">\d+(?:\.\d+)?<\/text>/g)||[]).length,5);
  assert.doesNotMatch(svg,/NaN|Infinity|\d[eE][+-]\d/);
});

test('band diagram handles a missing mode and omits the cladding marker for a bulk state',()=>{
  const p={...defaults},sp=spectrum(p,p.f);
  const edge=bandDiagram({p,sp,mode:undefined,kind:'edge'});
  assert.match(edge,/Allowed band/);
  assert.match(edge,/Cladding index/);
  assert.doesNotMatch(edge,/Selected mode/);
  const bulk=bandDiagram({p,sp,mode:sp.bands[0].l,kind:'bulk'});
  assert.match(bulk,/Selected state/);
  assert.doesNotMatch(bulk,/Cladding index/);
  assert.doesNotMatch(bulk,/NaN|Infinity/);
});
