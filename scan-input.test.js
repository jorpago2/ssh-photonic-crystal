import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults,period} from './physics.js';
import {currentValue,directions,planarAt,vectorAt,sampleValues} from './scan-input.js';

test('sample positions include both ends, count whole cells and visit each side from the reference',()=>{
 const values=sampleValues('n',3,10,5,7);
 assert.deepEqual(values,[3,5,7,8,10]);
 assert.deepEqual(directions(values,7),[[1,0],[3,4]]);
 assert.deepEqual(directions(values,11),[[4,3,2,1,0],[]]);
 assert.throws(()=>sampleValues('n',3,5,4,4));
 assert.throws(()=>sampleValues('lambda',1000,900,20,950));
 assert.equal(sampleValues('delta',.1,.5,5,.3)[2],.3);
});

test('scanning a material replaces only its local law and respects cladding matching',()=>{
 const nl={kind:'constant',n:1.6,min:500,max:1500};
 const p={...defaults,materials:{nl}};
 const source={p,n:9,view:'edge',hold:'lambda'};
 const spacer=planarAt({...source,key:'nl'},1.55).p;
 assert.equal(spacer.nc,1.55);
 assert.equal(spacer.nl,1.55);
 assert.equal(spacer.materials.nl,undefined);
 const clad=planarAt({...source,key:'nc'},1.45).p;
 assert.equal(clad.nc,1.45);
 assert.equal(clad.nl,1.6);
 assert.equal(clad.linked,false);
 assert.equal(p.materials.nl,nl);
 assert.equal(p.linked,true);
});

test('fixed-period dimerization changes only the two spacers',()=>{
 const o={p:defaults,n:9,key:'delta',view:'bulk',hold:'f'};
 assert.equal(currentValue(o),.05);
 const {p}=planarAt(o,-.05);
 assert.equal(period(p),period(defaults));
 assert.equal(p.f,defaults.f);
 assert.equal(p.d1,defaults.d3);
 assert.equal(p.d3,defaults.d1);
 assert.throws(()=>planarAt(o,1));
});

test('2D inputs use nm in the sweep and micrometres in both solvers',()=>{
 const v={d1:.1,d2:.1,d3:.2,n:9,height:.8,lambda:1,nh:3.5,nl:1.6,nc:1.6};
 const o={v,key:'height',linked:true};
 assert.equal(currentValue(o),800);
 assert.equal(vectorAt(o,920).height,.92);
 assert.equal(vectorAt({...o,key:'lambda'},1550).lambda,1.55);
 assert.equal(vectorAt({...o,key:'nl'},1.5).nc,1.5);
 assert.equal(vectorAt({...o,key:'nc'},1.45).nl,1.6);
});

test('a map sets both dimensions before evaluating the wavelength and material indices',()=>{
 const nh={kind:'table',min:995,max:1005,points:[[995,3.49],[1005,3.51]]};
 const o={p:{...defaults,materials:{nh}},view:'edge',hold:'f',key:'d2',keyY:'d3'};
 // Either dimension alone would move the wavelength outside the table.
 const {p}=planarAt(o,120,160);
 assert.ok(Math.abs(period(p)/p.f-1000)<1e-10);
 assert.equal(p.nh,3.5);
 assert.deepEqual(planarAt({...o,key:'d3',keyY:'d2'},160,120).p,p);
 assert.equal(planarAt({...o,keyY:'lambda'},120,1005).p.nh,3.51);
 assert.throws(()=>planarAt({...o,key:'lambda',keyY:'f'},1000,.5),/independent/);
 assert.throws(()=>planarAt({...o,keyY:'d2'},120,160),/independent/);
});

test('dimerization remains consistent with either spacer or film as the other coordinate',()=>{
 for(const key of ['d1','d2','d3']){
   const {p}=planarAt({p:defaults,key,keyY:'delta',hold:'lambda'},130,.025);
   assert.equal(p[key],130);
   assert.ok(Math.abs((p.d3-p.d1)/(4*period(p))-.025)<1e-14);
   assert.ok(Math.abs(period(p)/p.f-1000)<1e-10);
 }
});

test('two index axes can vary matched spacer and cladding independently without editing the guide',()=>{
 const o={p:defaults,key:'nl',keyY:'nc'};
 const {p}=planarAt(o,1.52,1.45);
 assert.equal(p.linked,false);
 assert.deepEqual([p.nl,p.nc],[1.52,1.45]);
 assert.equal(defaults.linked,true);
});
