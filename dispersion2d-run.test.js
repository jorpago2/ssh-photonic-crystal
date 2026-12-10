import test from 'node:test';
import assert from 'node:assert/strict';
import {atLambda,makeSession,sweep} from './dispersion2d-run.js';

const v={n:3,lambda:1,height:.8,padding:1,d1:.1,d2:.1,d3:.2,
  nh:3.5,nl:1.6,nc:1.6,count:2,target:1.84,dx:.1,dz:.07,family:'both'};

test('wavelength updates use nm for Sellmeier fits and µm for both solvers',()=>{
  assert.deepEqual(atLambda(v,1550),{...v,lambda:1.55});
  const a=atLambda(v,1550,'nitride',true),b=atLambda(v,1600,'nitride',false);
  assert.equal(a.d1,v.d1);
  assert.ok(a.nh>1.98&&a.nh<2.01&&a.nl>1.44&&a.nl<1.45);
  assert.equal(a.nc,a.nl);
  assert.equal(b.nc,v.nc);
  assert.ok(b.nh<a.nh&&b.nl<a.nl);
  assert.throws(()=>atLambda(v,300,'nitride'),/310/);
});

test('stopping a session rejects the pending solve and prevents reuse',async t=>{
  let terminations=0;
  const worker=globalThis.Worker;
  t.after(()=>{globalThis.Worker=worker;});
  globalThis.Worker=class{postMessage(){} terminate(){terminations++;}};
  const session=makeSession('eim'),pending=session.solve(v);
  await assert.rejects(session.solve(v),/already running/);
  session.stop();
  session.stop();
  assert.equal(terminations,1);
  await assert.rejects(pending,{name:'AbortError'});
  await assert.rejects(session.solve(v),{name:'AbortError'});
});

test('2D library indices apply independently to the cladding and stop at the tabulated range',()=>{
  const materials={
    nl:{kind:'constant',n:1.55,min:900,max:1100},
    nc:{kind:'table',min:990,max:1010,points:[[990,1.42],[995,1.41],[1000,1.4],[1005,1.39],[1010,1.38]]}
  };
  const a=atLambda({...v,materials},1005,'library',false);
  assert.equal(a.nh,v.nh);
  assert.equal(a.nl,1.55);
  assert.equal(a.nc,1.39);
  assert.throws(()=>atLambda(a,1011,'library',false));
  assert.equal(atLambda(a,1011,'library',true).nc,1.55);
});

test('vector shift retries preserve the physical problem and expose the actual search index',async t=>{
  const original=globalThis.Worker,calls=[];
  t.after(()=>{globalThis.Worker=original;});
  let error='Rust/WASM failed to solve eigenpairs (status 37).';
  globalThis.Worker=class{
    postMessage(input){
      calls.push(input);
      this.onmessage({data:calls.length===2?{result:{modes:[]}}:{error}});
    }
    terminate(){}
  };
  const session=makeSession('vector');
  t.after(()=>session.stop());
  const r=await session.solve(v);
  assert.deepEqual(calls[1],{...calls[0],targetEffectiveIndex:v.target+.001});
  assert.equal(r.searchTarget,calls[1].targetEffectiveIndex);
  assert.match(r.warnings[0],/retried/);
  error='unrelated solver failure';
  await assert.rejects(session.solve(v),/unrelated/);
  assert.equal(calls.length,3);
});

const mode={neff:2,polarization:'quasi-TM',parity:'even',field:[1,1],vertical:[1,1]};
const centre={xEdgesUm:[0,1,2],yEdgesUm:[0,1,2],modes:[mode]};
const options={method:'eim',v,centre,index:0,span:8,points:9};

test('a lost branch stops only one side and the predictor restarts at the centre',async()=>{
  const calls=[],progress=[],accepted=[];
  const session={async solve(p){
    calls.push(p);
    if(p.lambda<1)return {...centre,modes:[]};
    // The branch changes position in the candidate list.
    return {...centre,modes:[{...mode,parity:'odd'},{...mode,neff:2-(p.lambda-1)}]};
  }};
  const {rows,warnings}=await sweep({...options,session,onProgress:r=>progress.push(r),
    onMode:({lambda,v,result,index})=>{
      assert.equal(lambda/1000,v.lambda);
      assert.equal(result.modes[index].parity,'even');
      accepted.push(lambda);
    }});
  assert.deepEqual(calls.map(p=>p.lambda),[.999,1.001,1.002,1.003,1.004]);
  assert.ok(calls.every(p=>p.family==='quasi-TM'));
  assert.equal(calls[1].target,mode.neff);
  assert.ok(Math.abs(calls[2].target-1.998)<1e-12);
  assert.deepEqual(accepted,[1000,1001,1002,1003,1004]);
  assert.deepEqual(progress.map(p=>p.done),[1,2,3,4,5,6,7,8,9]);
  assert.ok(progress.every(p=>p.total===9));
  assert.deepEqual(rows.map(r=>r.lambda),[996,997,998,999,1000,1001,1002,1003,1004]);
  assert.ok(rows.slice(0,4).every(r=>r.index===-1&&r.reason&&r.neff===null&&r.D===null));
  assert.ok(rows.slice(5).every(r=>r.index===1&&r.overlap===1&&Math.abs(r.ng-3)<1e-9));
  assert.match(warnings.join(' '),/999 nm/);
});

test('cancellation propagates and invalid grids or reference modes fail before solving',async()=>{
  let calls=0;
  const session={async solve(){calls++;throw new DOMException('Cancelled','AbortError');}};
  await assert.rejects(sweep({...options,session,points:6}),/odd/);
  await assert.rejects(sweep({...options,session,centre:{...centre,modes:[{...mode,neff:1.5}]}}),/guided/);
  await assert.rejects(sweep({...options,session,method:'vector',
    centre:{...centre,modes:[{neff:2,residual:.1,fields:{}}]}}),/residual/);
  await assert.rejects(sweep({...options,session}),{name:'AbortError'});
  assert.equal(calls,1);
});

// Node supplies the worker messaging shim only. Both real worker entry
// points execute the same solver code and receive the same inputs as the UI.
for(const method of ['eim','vector'])test(method+' worker follows a guided branch over five wavelengths',{timeout:60000},async t=>{
  const worker=globalThis.Worker,self=globalThis.self;
  t.after(()=>{globalThis.Worker=worker;globalThis.self=self;});
  let created=0;
  globalThis.self={};
  globalThis.Worker=class{
    constructor(url){created++;this.ready=import(url);}
    async postMessage(data){
      await this.ready;
      globalThis.self.postMessage=reply=>this.onmessage({data:reply});
      globalThis.self.onmessage({data});
    }
    terminate(){}
  };
  const session=makeSession(method);
  t.after(()=>session.stop());
  const centre=await session.solve(v);
  if(method==='vector')assert.equal(centre.backend,'Rust/WASM');
  const {rows,zeros}=await sweep({session,method,v,centre,index:0,span:4,points:5});
  assert.equal(created,1);
  assert.equal(rows[2].neff,centre.modes[0].neff);
  assert.ok(rows.every(r=>r.ng>r.neff&&Number.isFinite(r.D)&&r.D<0));
  assert.ok(rows.every((r,i)=>i===2||r.overlap>.99));
  assert.ok(rows.every(r=>method==='vector'?r.residual<1e-8:r.parity==='even'));
  assert.deepEqual(zeros,[]);
  assert.ok(!JSON.stringify(rows).includes('"fields"'));
  // The same centre index isolates the effect of the material derivatives.
  const nh={kind:'cauchy',A:3.47,B:.03,C:0,min:990,max:1010};
  const dispersive=await sweep({session,method,v:{...v,materials:{nh}},material:'library',centre,index:0,span:4,points:5});
  assert.ok(dispersive.rows.every(r=>Math.abs(r.nh-(3.47+.03/(r.lambda/1000)**2))<1e-12));
  assert.equal(dispersive.rows[2].neff,rows[2].neff);
  assert.ok(Math.abs(dispersive.rows[2].D-rows[2].D)>.01);
});
