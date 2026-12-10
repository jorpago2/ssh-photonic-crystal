import test from 'node:test';
import assert from 'node:assert/strict';
import {completedDesign,compatible,spacerInputs,matchMode,dispersionSeed2D} from './design-chain.js';
import {periodicStack,stackFromSpacers} from './design-physics.js';
import {interfaceStack,modes,runTask} from './design-engine.js';

const p={nl:1.6,nh:3.5,nc:1.6,d1:100,d2:100,d3:200,pol:'TM'};
const base={p,n:4,lambda:1000};
const selected={neff:2.618849552,level:4,field:[[0,1],[1,0]]};

test('a saved optimization carries its actual dimensions and distinguishes close modes',()=>{
 const best={d2:127.78998765,d3:234.8197654};
 const stack=periodicStack({...p,...best},4);
 const source=completedDesign({...base,task:'optimize'},{stack,selected,best});
 assert.equal(source.uniform,true);
 assert.equal(source.p.d2,best.d2);
 assert.equal(source.p.d3,best.d3);
 assert.equal(compatible(source,'inverse'),true);
 assert.equal(matchMode([{...selected,level:3,neff:2.618849553},selected],source.mode),1);
});

test('2D design starts from the actual finite dimensions, index and spectral target',()=>{
 const stack=periodicStack({...p,d2:127.78998765,d3:209.123456},4);
 const options={...base,task:'optimize',targetD:-12.6789,objective:'band',band:83.25,
   d2min:80,d2max:180,d3min:209.123456,d3max:209.123456,dispersionScale:4};
 const source=completedDesign(options,{stack,selected});
 const seed=dispersionSeed2D(source);
 assert.deepEqual(seed.p,{...p,d2:127.78998765,d3:209.123456});
 assert.equal(seed.n,4);
 assert.equal(seed.lambda,1000);
 assert.deepEqual(seed.mode,{neff:selected.neff});
 assert.deepEqual(seed.goal,{target:-12.6789,band:83.25,bounds:{d2:[80,180],d3:[209.123456,209.123456]}});
 assert.equal(dispersionSeed2D({...source,uniform:false}),null);
 assert.equal(dispersionSeed2D({...source,task:'inverse'}),null);
 const point=completedDesign({...options,objective:'point',targetD:0},{stack,selected});
 assert.equal(dispersionSeed2D(point).goal.band,0);
 assert.equal(dispersionSeed2D(point).goal.target,0);
});

test('apodized results retain unequal half-spacers through manual editing and analysis',()=>{
 const widths=[73.337,86.2,92.63,117,131];
 const stack=stackFromSpacers(p,widths);
 const source=completedDesign({...base,task:'apodization'},{stack,selected});
 assert.deepEqual(spacerInputs(source.stack),widths);
 assert.equal(source.uniform,false);
 for(const task of ['dispersion','cutoff','disorder','optimize','inverse','apodization'])
   assert.equal(compatible(source,task),true);
 assert.equal(compatible(source,'interface'),false);
});

test('an inherited interface stays marked and only compatible analyses are offered',()=>{
 const stack=interfaceStack(p,4,2);
 const source=completedDesign({...base,task:'interface',interfaceKind:'domain',cell:2},{stack,selected});
 const next=completedDesign({...base,task:'disorder',feature:source.feature},{stack,selected});
 assert.deepEqual(next.feature,{interfaceKind:'domain',cell:2});
 for(const task of ['dispersion','cutoff','disorder'])assert.equal(compatible(next,task),true);
 for(const task of ['inverse','optimize','apodization','interface'])assert.equal(compatible(next,task),false);
});

test('dispersion to envelope to tolerances carries the designed mode and physical stack',()=>{
 const start={...base,n:9,mode:9,task:'optimize',objective:'point',targetD:-12,
   d2min:70,d2max:130,d3min:140,d3max:260};
 const optimized=completedDesign(start,runTask(start));
 const next=(source,options)=>({
   ...options,p:source.p,n:source.n,lambda:source.lambda,stack:source.stack,
   mode:1+matchMode(modes(source.p,source.stack,source.lambda),source.mode)
 });
 const request=next(optimized,{task:'inverse',target:'1 .942 .787 .583 .383 .223 .115 .053 .021',min:10,max:800});
 const shaped=completedDesign(request,runTask(request));
 assert.equal(shaped.uniform,false);
 assert.equal(shaped.stack[1].thickness,optimized.p.d2);
 assert.notEqual(shaped.stack[4].thickness,optimized.stack[4].thickness);
 const analysis=runTask(next(shaped,{task:'disorder',amount:0,seed:42,realizations:2,disorderKind:'thickness'}));
 assert.deepEqual(analysis.stack,shaped.stack);
 assert.equal(analysis.selected.level,shaped.mode.level);
 assert.equal(analysis.selected.neff,shaped.mode.neff);
 assert.ok(analysis.data.every(m=>Math.abs(m.neff-shaped.mode.neff)<1e-10));
});
