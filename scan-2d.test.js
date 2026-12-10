import test from 'node:test';
import assert from 'node:assert/strict';
import {run2D,resolveScan2D} from './scan-2d.js';
import {solveEIM} from './finite2d-eim.js';
import {vectorConfig} from './finite2d-common.js';

const v={n:9,lambda:1,height:.8,padding:1,d1:.1,d2:.1,d3:.2,
  nh:3.5,nl:1.6,nc:1.6,count:2,target:2.619,dx:.1,dz:.07,family:'both'};
const options={view:'2d',method:'eim',v,result:solveEIM(v),index:0,linked:true};

function install(t,solve){
  const saved=globalThis.Worker,calls=[];
  t.after(()=>{globalThis.Worker=saved;});
  globalThis.Worker=class{
    async postMessage(input){
      calls.push(input);
      try{this.onmessage({data:{result:await solve(input)}});}
      catch(error){this.onmessage({data:{error:error.message}});}
    }
    terminate(){calls.stopped=true;}
  };
  return calls;
}

test('2D cell-count sweep aligns both ends and tracks parity through odd and even stacks',async t=>{
  const calls=install(t,solveEIM),progress=[];
  const values=[7,8,9,10,11];
  const rows=await run2D({...options,key:'n',values},n=>progress.push(n));
  assert.deepEqual(calls.map(c=>c.n),[8,7,10,11]);
  assert.deepEqual(progress,[1,2,3,4,5]);
  assert.equal(calls.stopped,true);
  for(const [i,r] of rows.entries()){
    assert.equal(r.n,values[i]);
    assert.equal(r.parity,'even',r.reason);
    assert.ok(r.overlap>.95);
    assert.equal(r.kind,'edge-localized');
    assert.ok(r.fraction>.8);
    assert.ok(Math.abs(r.beta-2*Math.PI*r.neff)<1e-12);
  }
});

test('2D wavelength scans update linked indices and return dispersion only on a resolved grid',async t=>{
  install(t,solveEIM);
  const nl={kind:'table',min:995,max:1005,points:[[995,1.601],[1005,1.599]]};
  const rows=await run2D({...options,v:{...v,materials:{nl}},key:'lambda',values:[997,999,1001,1003,1005]});
  for(const r of rows){
    assert.equal(r.lambda,r.value);
    assert.equal(r.nl,r.nc);
    assert.ok(Number.isFinite(r.D)&&Number.isFinite(r.ng),r.reason);
    assert.ok(Math.abs(r.beta-2000*Math.PI*r.neff/r.lambda)<1e-12);
  }
  assert.ok(rows[0].nl>rows.at(-1).nl);
});

test('ambiguous matches stop only the affected direction',async t=>{
  const calls=install(t,input=>{
    const r=solveEIM(input);
    if(input.d1<v.d1)r.modes.push(...r.modes);
    return r;
  });
  const rows=await run2D({...options,key:'d1',values:[98,99,100,101]});
  assert.deepEqual(calls.map(c=>c.d1),[.099,.101]);
  assert.match(rows[1].reason,/ambiguous/);
  assert.match(rows[0].reason,/Not sampled/);
  assert.equal(rows[1].neff,null);
  assert.equal(rows[2].neff,options.result.modes[0].neff);
  assert.ok(Number.isFinite(rows[3].neff));
});

test('abort terminates the active worker and rejects the sweep',async t=>{
  const controller=new AbortController();
  const calls=install(t,()=>{controller.abort();return new Promise(()=>{});});
  await assert.rejects(run2D({...options,key:'height',values:[790,810]},null,controller.signal),{name:'AbortError'});
  assert.equal(calls.length,1);
  assert.equal(calls.stopped,true);
});

test('full-vector scan follows a real WASM solution across a height and mesh change',async t=>{
  const saved=globalThis.self;
  t.after(()=>{globalThis.self=saved;});
  globalThis.self={};
  await import('./finite2d-worker.js');
  function solve(data){
    return new Promise((resolve,reject)=>{
      self.postMessage=r=>r.error?reject(Error(r.error)):resolve(r.result);
      self.onmessage({data});
    });
  }
  const guide={...v,n:3,target:1.84,count:4};
  const result=await solve(vectorConfig(guide));
  let replay=false;
  const calls=install(t,async input=>{
    const solved=await solve(input);
    if(replay){
      solved.modes.reverse();
      // Changing the arbitrary global sign must not change the match.
      for(const m of solved.modes)for(const f of Object.values(m.fields)){
        for(const z of [f.real,f.imaginary])for(const line of z)
          for(let i=0;i<line.length;i++)line[i]*=-1;
      }
    }
    return solved;
  });
  const rows=await run2D({...options,method:'vector',v:guide,result,key:'height',values:[800,801]});
  assert.equal(calls[0].heightUm,.801);
  assert.equal(rows[1].height,801);
  assert.ok(rows[1].overlap>.75,rows[1].reason);
  assert.ok(rows[1].residual<1e-6);
  const map=await run2D({...options,method:'vector',v:guide,result,key:'height',values:[800,801],
    keyY:'d3',valuesY:[199.5,200,200.5],dispersion:true});
  assert.equal(map.length,6);
  assert.equal(map[3].neff,rows[1].neff);
  for(const sample of map.slice(0,4)){
    assert.ok(sample.overlap>.75,sample.reason);
    assert.ok(Number.isFinite(sample.D)&&Number.isFinite(sample.ng),sample.derivativeNote);
  }
  // Increasing d3 adds a horizontal mesh cell in this coarse example.
  // The available candidates have insufficient overlap with the seed.
  assert.match(map[4].reason,/overlap/);
  assert.equal(map[4].D,null);
  replay=true;
  const scan={...options,method:'vector',v:guide,result,key:'height',keyY:'d3'};
  const before=calls.length;
  const point=await resolveScan2D(scan,map[3]);
  assert.equal(calls.length,before+1);
  assert.equal(point.v.height,.801);
  assert.equal(point.v.d3,.2);
  assert.ok(Math.abs(point.result.modes[point.index].neff-map[3].neff)<1e-8);
  await assert.rejects(resolveScan2D(scan,map[4]),/resolved mode/);
  assert.equal(calls.length,before+1);
});

test('a geometry map matches a local spectrum, reuses the seed and reports one update per pixel',async t=>{
  const calls=install(t,solveEIM),progress=[];
  const scan={...options,key:'d2',values:[96,100,104],keyY:'d3',valuesY:[192,200],dispersion:true};
  const rows=await run2D(scan,n=>progress.push(n));
  assert.deepEqual(progress,[1,2,3,4,5,6]);
  assert.equal(calls.length,6*5-1);
  assert.deepEqual(rows.map(r=>[r.value,r.valueY]),[[96,192],[100,192],[104,192],[96,200],[100,200],[104,200]]);
  const spectrum=await run2D({...options,key:'lambda',values:[998,999,1000,1001,1002]});
  assert.equal(rows[4].D,spectrum[2].D);
  assert.equal(rows[4].ng,spectrum[2].ng);
  const reversed=await run2D({...scan,key:scan.keyY,values:scan.valuesY,keyY:scan.key,valuesY:scan.values});
  for(const row of rows){
    const other=reversed.find(r=>r.value===row.valueY&&r.valueY===row.value);
    assert.ok(Number.isFinite(row.D),row.reason||row.derivativeNote);
    assert.equal(row.D,other.D);
    assert.equal(row.neff,other.neff);
  }
});

test('a wavelength axis uses the map samples on either axis and never differentiates across holes',async t=>{
  const calls=install(t,input=>{
    if(input.height>.8&&Math.abs(input.lambda-.999)<1e-10)throw Error('Missing test mode');
    return solveEIM(input);
  });
  const values=[998,999,1000,1001,1002];
  const rows=await run2D({...options,key:'height',values:[800,802],keyY:'lambda',valuesY:values,dispersion:true});
  assert.equal(calls.length,8);
  assert.match(rows[3].reason,/Missing test mode/);
  for(let i=0;i<rows.length;i+=2){
    assert.ok(Number.isFinite(rows[i].D));
    assert.equal(rows[i+1].D,null);
    assert.equal(rows[i].lambda,values[i/2]);
  }
  const reversed=await run2D({...options,key:'lambda',values,keyY:'height',valuesY:[800,802]});
  assert.deepEqual(reversed.slice(0,5).map(r=>r.D),rows.filter((_,i)=>!(i%2)).map(r=>r.D));
});

test('local derivatives preserve dispersive layers and freeze a swept index even at the seed',async t=>{
  const calls=install(t,solveEIM);
  const nh={kind:'table',min:995,max:1005,points:[[995,3.51],[1005,3.49]]};
  const nl={kind:'table',min:995,max:1005,points:[[995,1.601],[1005,1.599]]};
  const rows=await run2D({...options,v:{...v,materials:{nh,nl}},key:'nh',values:[3.5,3.501],
    keyY:'height',valuesY:[800,801],dispersion:true});
  assert.ok(rows.every(r=>Number.isFinite(r.D)));
  assert.ok(calls.every(q=>q.nh===3.5||q.nh===3.501));
  assert.ok(calls.every(q=>q.nc===q.nl));
  assert.ok(calls.some(q=>q.nl>1.6)&&calls.some(q=>q.nl<1.6));
});

test('a local derivative failure preserves the centre mode and other map pixels',async t=>{
  const calls=install(t,input=>{
    if(input.height===.8&&input.lambda>1)throw Error('Missing side wavelength');
    return solveEIM(input);
  });
  const scan={...options,key:'height',values:[800,802],keyY:'d3',valuesY:[199,201]};
  const basic=await run2D(scan);
  assert.ok(basic.every(r=>r.neff&&r.D===null));
  assert.ok(calls.every(q=>q.lambda===1));
  const map=await run2D({...scan,dispersion:true});
  assert.deepEqual(map.map(r=>r.neff),basic.map(r=>r.neff));
  assert.match(map[0].derivativeNote,/Missing side wavelength/);
  assert.equal(map[0].D,null);
  assert.ok(Number.isFinite(map[1].D));
});

test('aborting an auxiliary wavelength stops the map and its worker',async t=>{
  const controller=new AbortController();
  const calls=install(t,()=>{controller.abort();return new Promise(()=>{});});
  const scan={...options,key:'d2',values:[100,102],keyY:'d3',valuesY:[200,202],dispersion:true};
  await assert.rejects(run2D(scan,null,controller.signal),{name:'AbortError'});
  assert.ok(calls[0].lambda<1);
  assert.equal(calls.stopped,true);
});

test('a selected EIM pixel restores the tracked parity and the exact local material laws',async t=>{
  let action='sweep';
  const calls=install(t,input=>{
    const result=solveEIM(input);
    if(action==='reverse')result.modes.reverse();
    if(action==='duplicate')result.modes.push(...result.modes);
    return result;
  });
  const film={kind:'constant',n:v.nh,min:900,max:1100};
  const spacer={kind:'constant',n:v.nl,min:900,max:1100};
  const scan={...options,v:{...v,materials:{nh:film,nl:spacer}},key:'nh',values:[3.5,3.501],
    keyY:'height',valuesY:[800,801]};
  const rows=await run2D(scan);
  const initialCalls=calls.length;
  const seed=await resolveScan2D(scan,rows[0]);
  assert.equal(seed.result,options.result);
  assert.equal(seed.v.materials.nh,undefined);
  assert.equal(calls.length,initialCalls);
  action='reverse';
  const point=await resolveScan2D(scan,rows[3]);
  assert.equal(calls.length,initialCalls+1);
  assert.equal(point.v.nh,3.501);
  assert.equal(point.v.height,.801);
  assert.equal(point.v.linked,true);
  assert.deepEqual(point.v.materials,{nl:spacer});
  assert.equal(scan.v.materials.nh,film);
  assert.equal(point.result.modes[point.index].parity,rows[3].parity);
  action='duplicate';
  await assert.rejects(resolveScan2D(scan,rows[3]),/uniquely/);
});

test('applying a wavelength sample supports cancellation and releases the worker',async t=>{
  const controller=new AbortController();
  let cancel=false;
  const calls=install(t,input=>{
    if(cancel){controller.abort();return new Promise(()=>{});}
    return solveEIM(input);
  });
  const scan={...options,key:'lambda',values:[998,999,1000,1001,1002]};
  const rows=await run2D(scan);
  const point=await resolveScan2D(scan,rows[1]);
  assert.equal(point.v.lambda,.999);
  cancel=true;
  calls.stopped=false;
  await assert.rejects(resolveScan2D(scan,rows[1],controller.signal),{name:'AbortError'});
  assert.equal(calls.stopped,true);
});
