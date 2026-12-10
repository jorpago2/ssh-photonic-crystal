// Tracking thresholds are numerical safeguards. They cannot establish that a
// branch is resolved if another relevant mode is missing from the search.
export const minOverlap=0.75, minMargin=0.10, maxResidual=1e-6;
const failed=(reason,overlap=null,runnerUp=null)=>({index:-1,overlap,runnerUp,reason});
const same=(a,b)=>Math.abs(a-b)<=1e-10*Math.max(1,Math.abs(a),Math.abs(b));
const sameGrid=(a,b)=>a.length===b.length&&a.every((v,i)=>same(v,b[i]));
const validAxis=e=>e?.length>1&&e.every((v,i)=>Number.isFinite(v)&&(!i||v>e[i-1]));
const normalized=(cross2,aa,bb)=>{
  const score=cross2/(aa*bb);
  return aa>0&&bb>0&&Number.isFinite(score)?Math.min(1,score):null;
};

// The EIM display grids can change with wavelength. Interpolate each real
// factor linearly between pixel centres, extending its last sample to the
// outer boundary. Integrate both interpolants on the union of their knots.
// The exact integral of two linear functions uses their means and slopes.
function scalarOverlap(a,ea,b,eb){
  if(a.length+1!==ea.length||b.length+1!==eb.length||
     !same(ea[0],eb[0])||!same(ea.at(-1),eb.at(-1)))return null;
  const knots=(e,f)=>[e[0],...Array.from(f,(_,i)=>(e[i]+e[i+1])/2),e.at(-1)];
  const x=knots(ea,a),y=knots(eb,b);
  const value=(t,z,f,i)=>{
    if(i===0)return f[0];
    if(i>=f.length)return f.at(-1);
    return f[i-1]+(f[i]-f[i-1])*(t-z[i])/(z[i+1]-z[i]);
  };
  let i=0,j=0,t=Math.max(x[0],y[0]),u=a[0],v=b[0],aa=0,bb=0,ab=0;
  while(i+1<x.length&&j+1<y.length){
    const end=Math.min(x[i+1],y[j+1]),h=end-t;
    const p=value(end,x,a,i),q=value(end,y,b,j);
    const um=(p+u)/2,vm=(q+v)/2,du=p-u,dv=q-v;
    aa+=h*(um*um+du*du/12);
    bb+=h*(vm*vm+dv*dv/12);
    ab+=h*(um*vm+du*dv/12);
    if(end===x[i+1])i++;
    if(end===y[j+1])j++;
    t=end;u=p;v=q;
  }
  return normalized(ab*ab,aa,bb);
}

// Use all complex electric components, on the same physical mesh. Taking
// the squared modulus after summation removes an arbitrary global phase.
function vectorOverlap(a,b,x,y){
  let aa=0,bb=0,re=0,im=0;
  for(const key of ['Ex','Ey','Ez']){
    const p=a[key],q=b[key];
    for(let j=0;j<y.length-1;j++){
      const ar=p?.real?.[j],ai=p?.imaginary?.[j],br=q?.real?.[j],bi=q?.imaginary?.[j];
      if([ar,ai,br,bi].some(row=>row?.length!==x.length-1))return null;
      const dy=y[j+1]-y[j];
      for(let i=0;i<x.length-1;i++){
        const area=dy*(x[i+1]-x[i]);
        aa+=area*(ar[i]*ar[i]+ai[i]*ai[i]);
        bb+=area*(br[i]*br[i]+bi[i]*bi[i]);
        re+=area*(ar[i]*br[i]+ai[i]*bi[i]);
        im+=area*(ar[i]*bi[i]-ai[i]*br[i]);
      }
    }
  }
  return normalized(re*re+im*im,aa,bb);
}

export function chooseMatch(previousResult,previousIndex,nextResult){
  const a=previousResult?.modes?.[previousIndex],candidates=nextResult?.modes;
  if(!a||!Number.isFinite(a.neff))return failed('The previous mode is unresolved.');
  if(!candidates?.length)return failed('No candidate mode was returned at this wavelength.');
  const x=previousResult.xEdgesUm,y=previousResult.yEdgesUm,X=nextResult.xEdgesUm,Y=nextResult.yEdgesUm;
  if(![x,y,X,Y].every(validAxis))return failed('The field sampling coordinates are invalid.');
  const eim=!!(a.field&&a.vertical);
  const reliable=m=>Number.isFinite(m.residual)&&m.residual>=0&&m.residual<=maxResidual;
  if(!eim&&(!sameGrid(x,X)||!sameGrid(y,Y)))return failed('The vector mesh changed during the sweep.');
  if(!eim&&!reliable(a))return failed('The previous vector mode has a missing or excessive residual.');
  const scores=[];
  candidates.forEach((b,index)=>{
    if(!Number.isFinite(b.neff))return;
    let overlap;
    if(eim){
      if(!b.field||!b.vertical||a.polarization!==b.polarization||a.parity!==b.parity)return;
      const lateral=scalarOverlap(a.field,x,b.field,X),vertical=scalarOverlap(a.vertical,y,b.vertical,Y);
      if(lateral==null||vertical==null)return;
      overlap=lateral*vertical;
    }else if(a.fields&&b.fields){
      overlap=vectorOverlap(a.fields,b.fields,x,y);
    }
    if(Number.isFinite(overlap))scores.push({index,overlap});
  });
  scores.sort((a,b)=>b.overlap-a.overlap);
  if(!scores.length)return failed(eim?'No resolved field has the same EIM polarization and parity.':'No resolved vector field was available for tracking.');
  const {index,overlap}=scores[0],runnerUp=scores[1]?.overlap??null;
  // Do not substitute a different mode if the best candidate is unreliable.
  if(!eim&&!reliable(candidates[index]))return failed('The best vector match has a missing or excessive residual.',overlap,runnerUp);
  if(overlap<minOverlap)return failed('The field overlap is below '+minOverlap+'. Try a smaller wavelength step or more candidate modes.',overlap,runnerUp);
  if(runnerUp!=null&&overlap-runnerUp<minMargin)return failed('Two modes have similar overlaps. The branch is ambiguous.',overlap,runnerUp);
  return {index,overlap,runnerUp,reason:''};
}

// Five equally spaced samples. Coefficients below are divided by 12h or
// 12h². Mirror the first two stencils at the high-wavelength end.
const stencils=[
  [[-25,48,-36,16,-3],[35,-104,114,-56,11]],
  [[-3,-10,18,-6,1],[11,-20,6,4,-1]],
  [[1,-8,0,8,-1],[-1,16,-30,16,-1]]
];
export function differentiate(rows){
  const out=rows.map(r=>({...r,ng:null,D:null,derivativeNote:'No resolved effective index.'}));
  const h=rows.length>1?rows[1].lambda-rows[0].lambda:1;
  if(!(h>0)||rows.some((r,i)=>!(Number.isFinite(r.lambda)&&r.lambda>0)||
     (i>0&&(!(r.lambda>rows[i-1].lambda)||Math.abs(r.lambda-rows[i-1].lambda-h)>1e-9*h+16*Number.EPSILON*r.lambda))))
    throw Error('Use an increasing, equally spaced wavelength grid in nm. Keep missing samples in the grid.');
  for(let start=0;start<rows.length;){
    if(!Number.isFinite(rows[start].neff)){start++;continue;}
    let end=start;
    while(end<rows.length&&Number.isFinite(rows[end].neff))end++;
    for(let i=start;i<end;i++){
      const r=out[i];
      if(end-start<5){r.derivativeNote='At least five consecutive resolved indices are needed.';continue;}
      const first=Math.max(start,Math.min(i-2,end-5)),offset=i-first;
      const mirror=offset>2,k=mirror?4-offset:offset;
      // Subtract the local index to avoid cancellation of the constant term.
      const sum=weights=>weights.reduce((v,w,j)=>v+w*(rows[first+(mirror?4-j:j)].neff-r.neff),0);
      const slope=(mirror?-1:1)*sum(stencils[k][0])/(12*h);
      const curvature=sum(stencils[k][1])/(12*h*h);
      r.ng=r.neff-r.lambda*slope;
      // λ in nm and curvature in nm⁻². Convert D from s/m² to fs/(nm cm).
      r.D=-r.lambda*curvature*1e13/299792458;
      r.derivativeNote=['One-sided five-point estimate.','Off-centre five-point estimate.','Centred five-point estimate.'][k];
    }
    start=end;
  }
  return out;
}

export function zeroCrossings(rows){
  const zeros=[],valid=r=>Number.isFinite(r?.D)&&(!('neff' in r)||Number.isFinite(r.neff));
  rows.forEach((r,i)=>{
    if(!valid(r))return;
    const a=rows[i-1],b=rows[i+1];
    // A flat run of zeros does not define an isolated zero wavelength.
    if(r.D===0){
      if((valid(a)||valid(b))&&(!valid(a)||a.D!==0)&&(!valid(b)||b.D!==0))zeros.push(r.lambda);
    }else if(valid(a)&&a.D*r.D<0){
      zeros.push(a.lambda+(r.lambda-a.lambda)*(-a.D)/(r.D-a.D));
    }
  });
  return zeros;
}
