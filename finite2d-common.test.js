import test from 'node:test';
import assert from 'node:assert/strict';
import {meshSize,vectorConfig} from './finite2d-common.js';

const v={n:3,lambda:1,height:.8,padding:1,d1:.1,d2:.1,d3:.2,
 nh:3.5,nl:1.6,nc:1.6,count:2,target:1.840123456,dz:.07,dx:.1};

test('2D vector inputs preserve the physical axes, search precision and finite termination',()=>{
 const c=vectorConfig(v);
 assert.equal(c.targetEffectiveIndex,v.target);
 assert.equal(c.meshStepXUm,v.dz);
 assert.equal(c.meshStepYUm,v.dx);
 assert.equal(c.widthUm,1.5);
 assert.equal(c.polygonRegions.length,6);
 const first=c.polygonRegions[0].vertices[0],last=c.polygonRegions.at(-1).vertices[2];
 assert.ok(Math.abs(first.xUm+.7)<1e-12&&Math.abs(last.xUm-.7)<1e-12);
 assert.equal(first.yUm,-.4);
 assert.equal(last.yUm,.4);
 assert.equal(meshSize(v).nz,50);
 assert.equal(meshSize(v).nx,28);
 const unmatched=vectorConfig({...v,n:40,nc:1.4});
 assert.equal(unmatched.polygonRegions.length,161);
 assert.equal(unmatched.polygonRegions[0].index,v.nl);
});

test('2D validation is independent of the form and keeps mesh previews available',()=>{
 for(const change of [{n:41},{n:1.5},{count:21},{count:1.1},{lambda:NaN},
  {padding:0},{d3:0},{target:Infinity},{nc:v.nh},{nl:v.nh},{dx:0},{dz:undefined}]){
  assert.throws(()=>vectorConfig({...v,...change}));
 }
 const limit={...v,dz:3.5/2048};
 assert.equal(meshSize(limit).nz,2048);
 assert.doesNotThrow(()=>vectorConfig(limit));
 const oversized={...v,dz:3.5/2049};
 assert.throws(()=>vectorConfig(oversized),/2048/);
 assert.doesNotThrow(()=>vectorConfig(oversized,true));
 assert.throws(()=>vectorConfig({...oversized,dx:NaN},true));
});
