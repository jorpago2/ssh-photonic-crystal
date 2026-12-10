import test from 'node:test';
import assert from 'node:assert/strict';

test('finite 2D vector modes satisfy the eigenproblem', { timeout: 60000 }, async () => {
 let resolveReply;
 globalThis.self = { postMessage: value => resolveReply(value) };
 await import('./finite2d-worker.js');
 const d1=.1,d2=.1,d3=.2,n=3,L=d1+2*d2+d3,regions=[];
 let x=-n*L/2;
 for(let i=0;i<n;i++) for(const [len,index] of [[d1/2,1.6],[d2,3.5],[d3,1.6],[d2,3.5],[d1/2,1.6]]) {
  if(index!==1.6) regions.push({name:'Film '+regions.length,material:'custom',index,vertices:[{xUm:x,yUm:-.4},{xUm:x+len,yUm:-.4},{xUm:x+len,yUm:.4},{xUm:x,yUm:.4}]});
  x+=len;
 }
 const answer = new Promise(resolve=>resolveReply=resolve);
 self.onmessage({data:{geometry:'polygon',wavelengthUm:1,widthUm:n*L,heightUm:.8,coreIndex:3.5,claddingIndex:1.6,paddingUm:1,gridResolution:24,meshStepXUm:.07,meshStepYUm:.1,modeCount:2,polygonRegions:regions,meshBias:0,boundary:'hard',targetEffectiveIndex:1.84}});
 const {result,error}=await answer;
 assert.equal(error,undefined);
 assert.equal(result.backend,'Rust/WASM');
 assert.equal(result.modes.length,2);
 assert.equal(result.nx,50);
 assert.equal(result.ny,28);
 assert.ok(Math.abs(result.dxUm-.07)<1e-12);
 assert.ok(Math.abs(result.dyUm-.1)<1e-12);
 for(const m of result.modes){assert.ok(m.neff>1.6&&m.neff<3.5);assert.ok(m.residual<1e-8);assert.ok(m.fields.Ex.real.flat().every(Number.isFinite));}
 delete globalThis.self;
});
