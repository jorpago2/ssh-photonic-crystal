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
