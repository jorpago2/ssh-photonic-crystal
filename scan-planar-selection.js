import {period,spectrum,edges,finiteModes,finiteResidual,classifyFiniteMode} from './physics.js?v=9';
import {guidedLevel} from './design-boundary-field.js?v=34';
import {periodicStack} from './design-physics.js?v=2';
import {planarAt} from './scan-input.js?v=59';

// The finite view normally lists edge modes only. A sweep can follow a mode
// into a band, or resolve a narrow root missed by the finite index scan.
// Retain its node order so a shared link can recover that same solution.
function includeLevel(p,n,level,roots){
  if(!Number.isSafeInteger(level)||level<1)return null;
  const mode=guidedLevel(p,periodicStack(p,n),period(p)/p.f,level);
  if(!mode)return null;
  const x=mode.neff*p.f,parity=level%2?'even':'odd';
  if(!(Math.abs(finiteResidual(p,p.f,x,n,parity))<1e-5))return null;
  const matches=roots.filter(m=>m.parity===parity&&Math.abs(m.x-x)<1e-10*p.f);
  if(matches.length>1)return null;
  const tracked=matches[0]??{x,parity};
  if(!matches.length){
    roots.push(tracked);
    roots.sort((a,b)=>b.x-a.x);
  }
  tracked.level=level;
  return tracked;
}

export function planarSolutions(view,p,n,level=null){
  const sp=spectrum(p,p.f),ms=edges(p,p.f,sp);
  if(view==='finite'){
    const roots=finiteModes(p,p.f,n);
    includeLevel(p,n,level,roots);
    const finiteAll=roots.map((m,i)=>({...classifyFiniteMode(p,p.f,n,m,sp),number:i+1}));
    const modeData=finiteAll.filter(m=>m.kind==='edge-localized'||m.level!=null);
    return {sp,ms,finiteAll,modeData};
  }
  const modeData=view==='edge'?ms:sp.bands.flatMap((b,i)=>
    [b.l,b.h].filter(e=>e.parity).map(e=>({...e,band:i+1})));
  return {sp,ms,finiteAll:[],modeData};
}

export function selectedPlanarPoint(options,row){
  if(!Number.isFinite(row?.neff))throw Error('Choose a point with a resolved mode.');
  const {p,n}=planarAt(options,row.value,row.valueY);
  if(p.materials&&!Object.values(p.materials).some(Boolean))delete p.materials;
  const axes=[options.key,options.keyY];
  const hold=axes.includes('lambda')?'lambda':axes.includes('f')?'f':options.hold;
  const solutions=planarSolutions(options.view,p,n,row.level);
  const matches=solutions.modeData.filter(m=>{
    if(Math.abs(m.x/p.f-row.neff)>1e-9)return false;
    if(options.view==='edge')return m.order===row.gap;
    if(options.view==='finite')return m.level===row.level&&m.parity===row.parity;
    return m.parity===row.parity&&m.cut===row.cut&&m.k===row.k;
  });
  if(matches.length!==1)throw Error('The selected solution could not be identified uniquely. The structure is unchanged.');
  return {p,n,hold,solutions,pick:solutions.modeData.indexOf(matches[0])};
}
