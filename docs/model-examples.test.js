import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults,spectrum,edges,finiteModes,classifyFiniteMode} from '../physics.js?v=9';
import {modelExampleFigure} from './model-examples.js';

test('the semi-infinite field shows its seven physical cells and cladding marker',()=>{
 const p={...defaults},sp=spectrum(p,p.f),mode=edges(p,p.f,sp)[0];
 assert.ok(mode);
 const svg=modelExampleFigure(p,sp,mode,'edge',9);
 assert.equal((svg.match(/fill="#dfebf4"/g)||[]).length,14);
 assert.match(svg,/Field of the selected solution/);
 assert.match(svg,/stroke="#b84b00"/);
 assert.doesNotMatch(svg,/NaN|Infinity/);
});

test('finite stack uses the number of cells for its film shading and TE field label',()=>{
 const p={...defaults,pol:'TE'},sp=spectrum(p,p.f),n=3;
 const mode=classifyFiniteMode(p,p.f,n,finiteModes(p,p.f,n)[0],sp);
 const svg=modelExampleFigure(p,sp,mode,'finite',n);
 assert.equal((svg.match(/fill="#dfebf4"/g)||[]).length,2*n);
 assert.match(svg,/Normalized Hₓ/);
 assert.doesNotMatch(svg,/NaN|Infinity/);
});

test('no guided solution still shows the crystal intervals without a field plot',()=>{
 const p={...defaults},sp=spectrum(p,p.f);
 const svg=modelExampleFigure(p,sp,undefined,'edge',9);
 assert.match(svg,/Crystal bands at the selected wavelength/);
 assert.doesNotMatch(svg,/Field of the selected solution/);
});
