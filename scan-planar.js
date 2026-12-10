import {tau,period,spectrum,edges,finiteResidual,finiteProfile,classifyBandAndField,quarterIntegrals} from './physics.js?v=58';
import {periodicStack} from './design-physics.js?v=2';
import {guidedLevel,guidedRange} from './design-boundary-field.js?v=34';
import {indicesAt} from './material-laws.js?v=57';
import {currentValue,directions,planarAt} from './scan-input.js?v=59';

const parity=level=>level%2?'even':'odd';
const sameEnd=(a,b)=>a.parity===b.parity&&a.cut===b.cut;
const family=(spec,m)=>spec.roots.filter(e=>sameEnd(e,m)).reverse();
const internalGap=(spec,x)=>spec.gaps.find(g=>g.l.parity&&g.h.parity&&x>g.l.x&&x<g.h.x);
const gapOrder=(spec,gap)=>spec.bands.filter(b=>b.l.x>=gap.h.x-1e-9).length;
const wavelength=p=>period(p)/p.f;

// With reflection symmetry, each pair of half-cell boundary conditions
// defines a simple ordered spectrum. The band number can change when a gap
// closes, while parity and order within this family still identify the root.
function identify({view,p,n,mode,key,keyY}){
  if(!mode||!Number.isFinite(mode.x))throw Error('Select a reference solution before starting the sweep.');
  if(view==='edge')return mode;
  const spec=spectrum(p,p.f);
  if(view==='bulk'){
    const rank=family(spec,mode).findIndex(e=>Math.abs(e.x-mode.x)<1e-9);
    if(rank<0)throw Error('The selected band edge could not be identified.');
    return {...mode,rank};
  }
  if(view!=='finite')throw Error('Choose a planar model.');
  const gap=internalGap(spec,mode.x);
  if((key==='n'||keyY==='n')&&!gap)throw Error('For a cell-count sweep, select a mode in an internal bandgap. The number of bulk modes changes with N.');
  // The plot may miss closely spaced roots, so recover the actual Sturm
  // level instead of using the row number in the guided-mode table.
  const centre=mode.x/p.f;
  const roots=guidedRange(p,periodicStack(p,n),wavelength(p),centre-1e-8,centre+1e-8)
    .filter(r=>parity(r.level)===mode.parity);
  if(roots.length!==1)throw Error('The reference mode could not be uniquely resolved by its parity and index.');
  return {...roots[0],gap,order:gap?gapOrder(spec,gap):null,parity:mode.parity};
}

function bandEdge(p,seed){
  const spec=spectrum(p,p.f),m=family(spec,seed)[seed.rank];
  if(!m)throw Error('This band edge could not be resolved at positive propagation constant.');
  const degenerate=spec.roots.some(r=>r!==m&&Math.abs(r.x-m.x)<1e-9);
  const i=spec.bands.findIndex(b=>b.l===m||b.h===m);
  if(!degenerate&&i<0)throw Error('This band is too narrow to resolve.');
  return {neff:m.x/p.f,parity:m.parity,cut:m.cut,k:m.k,band:degenerate?null:i+1,
    zak:degenerate?'degenerate':spec.bands[i].zak,
    note:degenerate?'Two band edges coincide. The individual Zak phase is undefined.':''};
}

function surface(p,seed){
  const m=edges(p,p.f).find(e=>e.order===seed.order);
  if(!m)throw Error('No guided surface solution was resolved in the selected gap.');
  if(seed.gap&&!sameEnd(m.gap.h,seed.gap.h))throw Error('The upper gap edge changed symmetry. The original gap may have closed.');
  return {neff:m.x/p.f,factor:m.factor,depth:m.depth*period(p)/1000,gap:m.order};
}

// For fixed N, scalar guided modes in this lossless symmetric guide are
// ordered by node count. A change of N instead requires a new spectrum.
// We then use the same gap and parity, even if the pair reverses order.
function finiteRoot(p,n,seed,gap=null){
  const stack=periodicStack(p,n),lambda=wavelength(p);
  let mode;
  if(gap){
    const roots=guidedRange(p,stack,lambda,gap.l.x/p.f,gap.h.x/p.f)
      .filter(m=>parity(m.level)===seed.parity);
    if(roots.length!==1)throw Error('No unique guided mode of the selected parity was resolved in this gap.');
    mode=roots[0];
  }else mode=guidedLevel(p,stack,lambda,seed.level);
  if(!mode)throw Error('This mode order is no longer resolved above the cladding light line.');
  const residual=finiteResidual(p,p.f,mode.neff*p.f,n,seed.parity);
  if(!(Math.abs(residual)<1e-5))throw Error('The finite mode did not satisfy the cladding boundary condition.');
  return {...mode,parity:seed.parity};
}

function finiteMetrics(p,n,mode,spec){
  const x=mode.neff*p.f,left=-n/2,right=n/2;
  const field=finiteProfile(p,p.f,n,{x,parity:mode.parity});
  const label=classifyBandAndField(spec,x,left,right,()=>field);
  const {outer,middle}=label.outer==null?quarterIntegrals(field,left,right):label;
  const fraction=outer/(outer+middle);
  if(!Number.isFinite(fraction))throw Error('The field profile could not be resolved.');
  return {fraction,kind:label.kind};
}

// Local wavelength derivatives always keep dimensions and cell count
// fixed, including in geometry sweeps at fixed normalized frequency.
function dispersion(p,n,mode,seed,view){
  const lambda=wavelength(p),h=lambda*.001;
  const [a,b,c,d]=[-2,-1,1,2].map(j=>{
    const l=lambda+j*h,q=indicesAt({...p,f:period(p)/l},l);
    if(!(q.nh>Math.max(q.nl,q.nc)))throw Error('The film index falls below the guiding range.');
    const m=view==='edge'?surface(q,seed):finiteRoot(q,n,mode);
    return m.neff-mode.neff;
  });
  const first=(a-8*b+8*c-d)/(12*h),second=(16*(b+c)-a-d)/(12*h*h);
  // Wavelength is in nm. Convert −λ n″/c to fs/(nm cm).
  return {ng:mode.neff-lambda*first,D:-lambda*second*1e13/299792458};
}

export function runPlanar(options,onProgress){
  const {view,key,values,keyY,valuesY}=options,seed=identify(options);
  const changeN=key==='n'||keyY==='n';
  const point=coords=>({...coords,neff:null,beta:null,ng:null,D:null,reason:'',note:''});
  const rows=keyY?valuesY.flatMap(valueY=>values.map(value=>point({value,valueY}))):values.map(value=>point({value}));
  let done=0;
  function sample(i,stopped){
    const row=rows[i];
    try{
      const {p,n}=planarAt(options,row.value,row.valueY);
      const {f,nh,nl,nc,d1,d2,d3,pol}=p,lambda=wavelength(p);
      Object.assign(row,{lambda,f,nh,nl,nc,d1,d2,d3,n,pol});
      if(stopped){
        row.reason='Tracking stopped at an earlier sample in this direction.';
        return;
      }
      let m;
      if(view==='finite'){
        const spec=spectrum(p,p.f);
        let gap=null;
        if(changeN){
          // Both band edges move when the other axis changes. Match the
          // gap by order and symmetry before solving the finite guide.
          gap=spec.gaps.find(g=>g.l.parity&&g.h.parity&&gapOrder(spec,g)===seed.order&&
            sameEnd(g.h,seed.gap.h)&&sameEnd(g.l,seed.gap.l));
          if(!gap)throw Error('The reference gap is closed or its band edges no longer match the reference symmetries.');
          row.gap=seed.order;
        }
        m=finiteRoot(p,n,seed,gap);
        Object.assign(row,finiteMetrics(p,n,m,spec));
      }else m=view==='bulk'?bandEdge(p,seed):surface(p,seed);
      Object.assign(row,m,{beta:tau*m.neff*1000/lambda});
      if(view!=='bulk'){
        try{Object.assign(row,dispersion(p,n,m,seed,view));}
        catch(error){row.note='Local wavelength derivatives unavailable. '+error.message;}
      }
    }catch(error){row.reason=error.message;}
    finally{onProgress?.(++done);}
  }
  // The symmetry and order labels identify each point independently.
  // In a map, a missing neighbour need not block an entire row or column.
  if(keyY){
    for(let i=0;i<rows.length;i++)sample(i,false);
    return rows;
  }
  const reference=currentValue(options);
  values.forEach((v,i)=>{if(v===reference)sample(i,false);});
  for(const side of directions(values,reference)){
    let stopped=false;
    for(const i of side){
      sample(i,stopped);
      // N is discrete. Each stack is matched separately to the original gap.
      if(rows[i].reason&&key!=='n')stopped=true;
    }
  }
  return rows;
}
