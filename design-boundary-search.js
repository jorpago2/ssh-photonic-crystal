import {period,spectrum} from './physics.js?v=9';
import {interfaceStack} from './design-engine.js?v=54';
import {interfaceEstimates} from './design-interface.js?v=1';
import {overlapFields} from './design-physics.js?v=2';
import {guidedLevel,guidedRange,resolvedMode} from './design-boundary-field.js?v=34';

const sum=values=>values.reduce((a,b)=>a+b,0);
const length=stack=>sum(stack.map(a=>a.thickness));
const no=reason=>({noDesign:true,reason});
function checkRange(lo,hi){
  if(!(lo>0&&hi>=lo&&Number.isFinite(hi)))throw Error('Choose positive thickness limits in increasing order.');
}

// Use the midpoint of the central gap of each cell as its inversion centre.
// In the first gap the cumulative Zak phase is just that of the highest band.
function firstGap(p,lambda){
  const f=period(p)/lambda,{bands,gaps}=spectrum(p,f),b=bands[0];
  if(!b||!['0','π'].includes(b.zak))return null;
  const gap=gaps.find(g=>g.h===b.l);
  if(!gap?.l.parity)return null;
  const parity=k=>[b.l,b.h].find(e=>e.k===k)?.parity;
  if(!parity(0)||!parity(1))return null;
  return {low:gap.l.x/f,high:gap.h.x/f,centre:parity(0),boundary:parity(1),zak:b.zak};
}

// Neither the position of the junction nor an external cladding enters
// the matching condition between two semi-infinite periodic domains.
function junction(p,lambda){
  const left=firstGap(p,lambda),right=firstGap({...p,d1:p.d3,d3:p.d1},lambda);
  if(!left||!right||left.zak===right.zak)return null;
  const low=Math.max(left.low,right.low),high=Math.min(left.high,right.high);
  if(!(high>low))return null;
  const ideal=interfaceEstimates(p,lambda,{interfaceKind:'domain'})
    .find(e=>e.order===1&&e.neff>low&&e.neff<high);
  return {left,right,low,high,ideal};
}

export function isolatedJunction(o){
  const {lo,hi,lambda}=o;
  checkRange(lo,hi);
  const rows=[];
  let best=null;
  function trial(d1){
    if(rows.some(r=>r.d1===d1))return;
    const p={...o.p,d1},match=junction(p,lambda);
    const row={d1,neff:null,leftDepth:null,rightDepth:null};
    rows.push(row);
    if(!match?.ideal)return;
    const {neff,leftFactor,rightFactor}=match.ideal;
    const depth=factor=>-period(p)/(1000*Math.log(factor));
    Object.assign(row,{neff,leftDepth:depth(leftFactor),rightDepth:depth(rightFactor)});
    const longest=Math.max(row.leftDepth,row.rightDepth);
    if(!best||longest<best.depth)best={p,lambda,...match,depth:longest};
  }
  for(let i=0;i<=24;i++)trial(lo+(hi-lo)*i/24);
  if(best&&hi>lo){
    const mid=best.p.d1;
    for(let i=-5;i<=5;i++){
      const d=mid+(hi-lo)*i/120;
      if(d>=lo&&d<=hi)trial(d);
    }
  }
  if(!best)throw Error('No matching fields decay into both domains in the first common gap at the sampled spacings. Try a different wavelength or a wider spacer range.');
  return {...best,scan:rows.sort((a,b)=>a.d1-b.d1)};
}

export function designInterface(o){
  const {n,lambda,cut,lo,hi,minPower}=o;
  checkRange(lo,hi);
  if(!Number.isInteger(cut)||cut<2||n-cut<2)throw Error('Leave at least two cells on each side so the junction can be distinguished from the outer edges.');
  if(!(minPower>=0&&minPower<=1))throw Error('The minimum power fraction must lie between 0 and 1.');
  const feature={interfaceKind:'domain',cell:cut},rows=[];
  let best=null,common=0,matched=0;
  function trial(d1){
    if(rows.some(r=>r.d1===d1))return;
    const row={d1,fraction:null};
    rows.push(row);
    const p={...o.p,d1},seed=o.preliminary?.data;
    const match=seed&&seed.lambda===lambda&&['pol','nh','nl','d1','d2','d3'].every(k=>seed.p[k]===p[k])
      ?seed:junction(p,lambda);
    if(!match||!(match.high>p.nc))return;
    const {left,right,low,high,ideal}=match;
    common++;
    if(!ideal||ideal.neff<=p.nc)return;
    matched++;
    const stack=interfaceStack(p,n,cut);
    // The four films nearest the join and the three intervening gaps.
    const start=4*cut-3,end=4*cut+4;
    const a=length(stack.slice(0,start)),b=length(stack.slice(0,end));
    for(const mode of guidedRange(p,stack,lambda,low,high)){
      const selected=resolvedMode(p,stack,lambda,mode);
      if(!selected)continue;
      const fraction=sum(selected.power.slice(start,end));
      const peak=selected.field.find(([,y])=>Math.abs(y)===1)?.[0];
      if(!(peak>=a&&peak<=b))continue;
      row.fraction=Math.max(row.fraction??0,fraction);
      if(fraction<minPower||fraction<=(best?.fraction??0))continue;
      best={p,n,feature,stack,selected,resolvedField:true,fraction,ideal,left,right,low,high,a,b};
    }
  }
  const seed=o.preliminary?.data.p.d1;
  if(seed>=lo&&seed<=hi)trial(seed);
  for(let i=0;i<=24;i++)trial(lo+(hi-lo)*i/24);
  if(o.p.d1>=lo&&o.p.d1<=hi)trial(o.p.d1);
  if(best&&hi>lo){
    const mid=best.p.d1;
    for(let i=-5;i<=5;i++){
      const d=mid+(hi-lo)*i/120;
      if(d>=lo&&d<=hi)trial(d);
    }
  }
  const failed=!common?'No sampled pair had opposite first-band Zak phases and an open common gap above the cladding light line. Try a wider spacer range.':
    !matched?'The two decaying fields did not match in the guided part of the common gap for the sampled terminations.':
    'No finite mode in the common gap had both its field peak and the requested power fraction near the junction. Try more cells or a different spacer range.';
  return {...(best||no(failed)),rows:rows.sort((a,b)=>a.d1-b.d1)};
}

const inTarget=(a,i,o)=>o.region==='layer'?i===o.layerNumber-1:
  o.region==='low'?['spacer','dimer gap'].includes(a.kind):a.kind===o.region;
export function fractionIn(mode,stack,o){
  return o.region==='cladding'?sum(mode.tails):sum(mode.power.filter((_,i)=>inTarget(stack[i],i,o)));
}

export function designConfinement(o){
  const {p,n,lambda,stack,lo,hi,variable}=o;
  checkRange(lo,hi);
  const first=stack.find(a=>a.kind===variable);
  if(!first)throw Error('This waveguide has no coating. Add one first or vary the film thickness.');
  if(o.region!=='cladding'&&!stack.some((a,i)=>inTarget(a,i,o)))
    throw Error('The requested layer is absent. Layers are numbered from the left, excluding the claddings.');
  const source=resolvedMode(p,stack,lambda,o.selected);
  if(!source)return no('The input field could not be reconstructed reliably.');
  const initial=fractionIn(source,stack,o);
  const normalized=(m,s)=>{
    const L=length(s);
    return m.field.map(([z,y])=>[z/L,y]);
  };
  const ref=normalized(source,stack),rows=[];
  let best=null;
  function trial(t){
    if(rows.some(r=>r.t===t))return;
    const row={t,fraction:null};
    rows.push(row);
    const q=variable==='film'?{...p,d2:t}:p;
    const layers=stack.map(a=>a.kind===variable?{...a,thickness:t}:a);
    const mode=guidedLevel(q,layers,lambda,source.level);
    if(!mode)return;
    const selected=resolvedMode(q,layers,lambda,mode);
    if(!selected)return;
    const overlap=overlapFields(ref,normalized(selected,layers));
    if(overlap<.5)return;
    row.fraction=fractionIn(selected,layers,o);
    if(best&&best.fraction>=row.fraction)return;
    best={p:q,n,stack:layers,feature:o.feature,selected,resolvedField:true,t,fraction:row.fraction,overlap};
  }
  if(first.thickness>=lo&&first.thickness<=hi)trial(first.thickness);
  for(let i=0;i<=32;i++)trial(lo+(hi-lo)*i/32);
  let step=(hi-lo)/32;
  for(let k=0;k<2&&best&&step>0;k++){
    const mid=best.t;
    step/=5;
    for(let j=-5;j<=5;j++){
      const t=mid+j*step;
      if(t>=lo&&t<=hi)trial(t);
    }
  }
  if(!best)return no('The selected mode could not be followed within these limits. Include the input thickness or narrow the search interval.');
  return {...best,initial,initialThickness:first.thickness,rows:rows.sort((a,b)=>a.t-b.t)};
}
