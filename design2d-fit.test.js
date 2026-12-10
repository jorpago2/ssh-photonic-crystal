import test from 'node:test';
import assert from 'node:assert/strict';
import {fit2D,plan2D} from './design2d-fit.js';
import {solveEIM} from './finite2d-eim.js';
import {makeSession} from './dispersion2d-run.js';

const v={n:9,lambda:1,height:.8,padding:1,d1:.1,d2:.1,d3:.2,
  nh:3.5,nl:1.6,nc:1.6,count:4,target:2.619,dx:.1,dz:.07,family:'both'};
const goal={target:-16,tolerance:.1,band:0,step:2,budget:10,bounds:{d2:[75,125],d3:[160,260]}};

test('the design grid includes the exact band boundaries and two guard wavelengths per side',()=>{
  assert.deepEqual(plan2D(goal),{points:5,span:8,step:2,inBandPoints:1});
  assert.deepEqual(plan2D({...goal,band:9}),{points:11,span:15,step:1.5,inBandPoints:7});
  assert.throws(()=>plan2D({...goal,band:200}),/97/);
  assert.throws(()=>plan2D({...goal,step:0}),/positive/);
});

test('a real EIM fit follows the same edge parity and reaches the point target',async()=>{
  const centre=solveEIM(v),progress=[];
  const {initial,best,met,history}=await fit2D({session:{solve:solveEIM},method:'eim',v,centre,index:0,goal,
    onProgress:p=>progress.push(p)});
  assert.ok(met&&best.score<=goal.tolerance&&initial.score>goal.tolerance);
  assert.ok(Math.abs(initial.D+16.818)<.001);
  assert.equal(best.centre.modes[best.index].parity,centre.modes[0].parity);
  assert.equal(best.v.d1,v.d1);
  assert.equal(best.v.height,v.height);
  assert.ok(history.length<=goal.budget&&history.every(r=>r.d2>=75&&r.d2<=125&&r.d3>=160&&r.d3<=260));
  assert.deepEqual(best.rows.map(r=>r.inBand),[false,false,true,false,false]);
  assert.ok(progress.some(p=>p.trial>1&&p.done===5&&Number.isFinite(p.bestScore)));
  assert.ok(history.every(r=>!('centre' in r)&&!('rows' in r)));
});

// Synthetic scalar branch with D = (λ / 1000) [A + B (λ − 1000)].
// The film controls the offset while the gap controls its spectral slope.
function synthetic(s){
  const x=s.lambda*1000-1000,A=1000*s.d2-102,B=(1000*s.d3-197)/4;
  const neff=2-299792458/1e16*(A*x*x/2+B*x*x*x/6);
  const mode={neff,polarization:'quasi-TM',parity:'even',field:[1,1],vertical:[1,1]};
  return {xEdgesUm:[0,1,2],yEdgesUm:[0,1,2],modes:[mode]};
}
const setup={session:{solve:synthetic},method:'eim',v,centre:synthetic(v),index:0};
test('2D design preserves material laws across trials and checks derivative samples',async()=>{
  const nh={kind:'cauchy',A:3.47,B:.03,C:0,min:996,max:1004};
  const calls=[];
  const options={...setup,v:{...v,materials:{nh}},material:'library',goal:{...goal,budget:2},
    session:{solve:p=>{calls.push(p);return synthetic(p);}}};
  const {history}=await fit2D(options);
  assert.equal(history.length,2);
  assert.ok(calls.some(p=>p.d2!==v.d2||p.d3!==v.d3));
  assert.ok(calls.every(p=>Math.abs(p.nh-(3.47+.03/p.lambda**2))<1e-12));
  const count=calls.length;
  await assert.rejects(fit2D({...options,goal:{...goal,step:3}}));
  assert.equal(calls.length,count);
});
test('broadband design minimizes the worst sampled error, including both endpoints',async()=>{
  const bandGoal={...goal,target:0,band:9,tolerance:.01};
  const {initial,best,met}=await fit2D({...setup,goal:bandGoal});
  const targetRows=best.rows.filter(r=>r.inBand);
  assert.equal(targetRows[0].lambda,995.5);
  assert.equal(targetRows.at(-1).lambda,1004.5);
  assert.ok(targetRows.every(r=>r.derivativeNote.startsWith('Centred')));
  assert.ok(initial.score>Math.abs(initial.D));
  assert.equal(best.score,Math.max(...targetRows.map(r=>Math.abs(r.D))));
  assert.ok(met&&Math.abs(best.d2-102)<.02&&Math.abs(best.d3-197)<.02);
});

test('a missing guard sample disqualifies a trial, and an unmet target stays unmet',async()=>{
  const session={solve:s=>s.d2!==v.d2&&s.lambda<.997?{...synthetic(s),modes:[]}:synthetic(s)};
  const {initial,best,history,met}=await fit2D({...setup,session,goal:{...goal,budget:2}});
  assert.equal(best,initial);
  assert.equal(met,false);
  assert.equal(history[1].score,null);
  assert.match(history[1].reason,/lost/);
  await assert.rejects(fit2D({...setup,session:{solve:()=>({...setup.centre,modes:[]})},goal}),/lost/);
});

test('a single evaluation checks a fixed geometry and cancellation is never a failed trial',async()=>{
  const {initial,best,history}=await fit2D({...setup,goal:{...goal,budget:1,bounds:{}}});
  assert.equal(initial,best);
  assert.equal(history.length,1);
  const session={solve:s=>{
    if(s.d2!==v.d2)throw new DOMException('Cancelled','AbortError');
    return synthetic(s);
  }};
  await assert.rejects(fit2D({...setup,session,goal}),{name:'AbortError'});
  await assert.rejects(fit2D({...setup,goal:{...goal,bounds:{height:[100,200]}}}),/starting value/);
});

test('the vector fit solves and matches a new geometry on a different physical mesh',{timeout:60000},async t=>{
  const worker=globalThis.Worker,self=globalThis.self;
  t.after(()=>{globalThis.Worker=worker;globalThis.self=self;});
  // Only the browser message transport is mocked. The worker runs Rust/WASM.
  globalThis.self={};
  globalThis.Worker=class{
    constructor(url){this.ready=import(url);}
    async postMessage(data){
      await this.ready;
      globalThis.self.postMessage=reply=>this.onmessage({data:reply});
      globalThis.self.onmessage({data});
    }
    terminate(){}
  };
  const session=makeSession('vector'),small={...v,n:3,count:2,target:1.84};
  t.after(()=>session.stop());
  const centre=await session.solve(small);
  const {history,best,met}=await fit2D({session,method:'vector',v:small,centre,index:0,
    goal:{...goal,target:0,tolerance:0,budget:2,bounds:{height:[700,900]}}});
  assert.equal(centre.backend,'Rust/WASM');
  assert.equal(history.length,2);
  assert.notEqual(history[1].height,history[0].height);
  assert.ok(history[1].overlap>.75&&Number.isFinite(history[1].D));
  assert.equal(best.score,Math.min(...history.map(r=>r.score)));
  assert.equal(met,false);
});
