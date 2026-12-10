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
 const twentyPromise=new Promise(resolve=>resolveReply=resolve);
 self.onmessage({data:{geometry:'polygon',wavelengthUm:1,widthUm:n*L,heightUm:.8,coreIndex:3.5,claddingIndex:1.6,paddingUm:1,gridResolution:24,meshStepXUm:.07,meshStepYUm:.1,modeCount:20,polygonRegions:regions,meshBias:0,boundary:'hard',targetEffectiveIndex:1.84}});
 const twenty=await twentyPromise;
 assert.equal(twenty.error,undefined);
 assert.ok(twenty.result.modes.length>0 && twenty.result.modes.length<=20);
 const invalidPromise=new Promise(resolve=>resolveReply=resolve);
 self.onmessage({data:{geometry:'polygon',wavelengthUm:1,widthUm:n*L,heightUm:.8,coreIndex:3.5,claddingIndex:1.6,paddingUm:1,gridResolution:24,meshStepXUm:.07,meshStepYUm:.1,modeCount:21,polygonRegions:regions,meshBias:0,boundary:'hard',targetEffectiveIndex:1.84}});
 const invalid=await invalidPromise;
 assert.match(invalid.error,/between 1 and 20/);
 // Exercise the full 40-cell geometry with distinct spacer and cladding.
 const many=40, span=many*L, segments=[];
 for(let i=0;i<many;i++) for(const [len,index] of [[d1/2,1.6],[d2,3.5],[d3,1.6],[d2,3.5],[d1/2,1.6]]) {
  if(segments.length && segments.at(-1).index===index)segments.at(-1).len+=len;
  else segments.push({len,index});
 }
 let z=-span/2;
 const manyRegions=segments.map((seg,i)=>{
  const left=Math.max(-span/2,z), right=Math.min(span/2,z+seg.len);
  z+=seg.len;
  return {name:'Layer '+i,material:'custom',index:seg.index,vertices:[{xUm:left,yUm:-.4},{xUm:right,yUm:-.4},{xUm:right,yUm:.4},{xUm:left,yUm:.4}]};
 });
 assert.equal(manyRegions.length,161);
 const second=new Promise(resolve=>resolveReply=resolve);
 self.onmessage({data:{geometry:'polygon',wavelengthUm:1,widthUm:span,heightUm:.8,coreIndex:3.5,claddingIndex:1.4,paddingUm:1,gridResolution:24,meshStepXUm:.1,meshStepYUm:.24,modeCount:1,polygonRegions:manyRegions,meshBias:0,boundary:'hard',targetEffectiveIndex:1.84}});
 const longGuide=await second;
 assert.equal(longGuide.error,undefined);
 assert.equal(longGuide.result.nx,220);
 assert.equal(longGuide.result.ny,12);
 assert.ok(longGuide.result.modes.length>0);
 const oneRegions=regions.slice(0,2).map((region,i)=>({
  ...region,
  vertices:region.vertices.map(vertex=>({...vertex,xUm:vertex.xUm+L}))
 }));
 const wideDomain=2.5;
 const boundaryCase=new Promise(resolve=>resolveReply=resolve);
 self.onmessage({data:{geometry:'polygon',wavelengthUm:1,widthUm:.5,heightUm:.8,coreIndex:3.5,claddingIndex:1.6,paddingUm:1,gridResolution:24,meshStepXUm:wideDomain/2048,meshStepYUm:.24,modeCount:1,polygonRegions:oneRegions,meshBias:0,boundary:'hard',targetEffectiveIndex:1.84}});
 const largest=await boundaryCase;
 assert.equal(largest.error,undefined);
 assert.equal(largest.result.nx,2048);
 assert.equal(largest.result.ny,12);
 const oversizedCase=new Promise(resolve=>resolveReply=resolve);
 self.onmessage({data:{geometry:'polygon',wavelengthUm:1,widthUm:.5,heightUm:.8,coreIndex:3.5,claddingIndex:1.6,paddingUm:1,gridResolution:24,meshStepXUm:wideDomain/2049,meshStepYUm:.24,modeCount:1,polygonRegions:oneRegions,meshBias:0,boundary:'hard',targetEffectiveIndex:1.84}});
 const oversized=await oversizedCase;
 assert.match(oversized.error,/2048/);
 delete globalThis.self;
});
