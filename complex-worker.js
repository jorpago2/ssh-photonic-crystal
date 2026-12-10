import {solveComplexMode} from './complex-modes.js?v=56';

// A failed continuation is local to one reference mode. Never substitute
// the real seed for a complex root that could not be established.
self.onmessage=({data:{p,N,seeds,kappa}})=>{
  const modes=seeds.map(seed=>{
    try{return solveComplexMode(p,p.f,N,seed,kappa);}
    catch(e){return {error:e.message||'Mode continuation failed.'};}
  });
  self.postMessage(modes);
};
