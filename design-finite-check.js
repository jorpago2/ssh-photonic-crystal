import {tau,weight} from './physics.js?v=9';
import {atWavelength} from './design-materials.js?v=45';
import {curvature,offsets,step} from './design-participation.js?v=46';
import {fmt,table} from './design-toolkit.js?v=34';

const seed=68421,dh=.02;

// Shoot from the right cladding. The second component is s φ'/k0.
// The first-gap branch of N dimers plus one film has N field nodes.
// Counting the extra node in the left exterior gives the Sturm bracket
// even if other branches lie very close. Check both cladding conditions.
function finiteSolver(p,lambda,spacers){
  const N=spacers.length,k=tau/lambda,sl=weight(p,p.nl),sh=weight(p,p.nh);
  const gaps=[...new Set([p.d3,...spacers])],index=spacers.map(d=>gaps.indexOf(d));
  const gapCos=new Float64Array(gaps.length),gapSin=new Float64Array(gaps.length);
  function shoot(n,errors){
    const g=Math.sqrt((n-p.nl)*(n+p.nl)),q=Math.sqrt((p.nh-n)*(p.nh+n));
    const y=sl*g,h=sh*q;
    for(let i=0;i<gaps.length;i++){
      const a=k*g*gaps[i];
      gapCos[i]=Math.cosh(a);
      gapSin[i]=Math.sinh(a);
    }
    let f=1,u=-y,nodes=0;
    for(let j=N;j>=0;j--){
      // The extra right film is unperturbed. Each complete dimer has
      // two identical films, separated by d3 and followed by spacer j.
      const angle=k*q*(p.d2+(j===N?0:errors[j]));
      const halfTurns=Math.floor(angle/Math.PI),c=Math.cos(angle),s=Math.sin(angle);
      for(let side=j===N?0:1;side>=0;side--){
        if(j<N){
          const i=side?index[j]:0,a=gapCos[i],b=gapSin[i];
          const next=a*f-b*u/y;
          if((f<0)!==(next<0))nodes++;
          u=a*u-b*y*f;
          f=next;
        }
        const next=c*f-s*u/h,du=c*u+s*h*f;
        nodes+=halfTurns+Number((f<0)!==((halfTurns%2?-next:next)<0));
        const norm=Math.max(Math.abs(next),Math.abs(du));
        if(!(norm>0&&Number.isFinite(norm)))return null;
        f=next/norm;u=du/norm;
      }
    }
    const mismatch=y*f-u;
    return {nodes,count:nodes+Number((f<0)!==(mismatch<0)),error:Math.abs(mismatch)/Math.sqrt((1+y*y)*(f*f+u*u))};
  }
  return errors=>{
    let lo=p.nl+1e-11,hi=p.nh-1e-11;
    if(!(shoot(lo,errors)?.count>N))return null;
    for(let i=0;i<54;i++){
      const n=(lo+hi)/2;
      if(n===lo||n===hi)break;
      const trial=shoot(n,errors);
      if(!trial)return null;
      if(trial.count>N)lo=n;
      else hi=n;
    }
    const a=shoot(lo,errors),b=shoot(hi,errors);
    const good=x=>x?.nodes===N&&x.error<1e-7;
    if(good(a)&&(!good(b)||a.error<=b.error))return lo;
    return good(b)?hi:null;
  };
}

function uniformGenerator(state){
  return ()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)+.5)/4294967296;
}

function gaussian(){
  const uniform=uniformGenerator(seed);
  return ()=>Math.sqrt(-2*Math.log(uniform()))*Math.cos(tau*uniform());
}

function deviation(values){
  if(values.length<2)return null;
  const centre=values[0],mean=values.reduce((a,b)=>a+(b-centre),0)/values.length;
  return Math.sqrt(values.reduce((a,b)=>a+(b-centre-mean)**2,0)/(values.length-1));
}

// Resample entire pairs to preserve the shared fabrication patterns.
function interval(runs,pairs){
  if(pairs.length<16)return null;
  const random=uniformGenerator(2026),values=[];
  for(let i=0;i<1000;i++){
    const ids=pairs.map(()=>pairs[Math.floor(random()*pairs.length)]);
    const [a,b]=runs.map(x=>deviation(ids.map(j=>x.samples[j])));
    if(!(a>0))return null;
    values.push(100*(b/a-1));
  }
  values.sort((a,b)=>a-b);
  return [values[25],values[974]];
}

function evaluate(o,r,s,name,waves,patterns){
  const {finiteN:N,sigma,common,lambda}=o;
  const spacers=Array.from({length:N},(_,j)=>s.prefix[j]??s.tail);
  const solvers=waves.map(([p,l])=>finiteSolver(p,l,spacers));
  const modal=errors=>{
    if(errors.some(x=>x+o.p.d2<=0))return null;
    const n=solvers.map(solve=>solve(errors));
    return n.includes(null)?null:{neff:n[2],D:curvature(lambda,n)};
  };
  const errors=new Float64Array(N),nominal=modal(errors);
  const meta={design:name,finite_dimers:N,terminal_film_nm:o.p.d2,tail_nm:s.tail,
    lambda_nm:lambda,polarization:o.p.pol,material:o.material,sigma_nm:sigma,common_variance:common};
  const rows=[],slopes=[];
  if(nominal)for(let j=0;j<N;j++){
    errors[j]=dh;
    const plus=modal(errors);
    errors[j]=-dh;
    const minus=modal(errors);
    errors[j]=0;
    const dD=plus&&minus?(plus.D-minus.D)/(2*dh):null;
    if(dD!=null)slopes.push(dD);
    rows.push({...meta,finite_record:'local derivative',dimer:j+1,spacer_after_nm:spacers[j],finite_dD_per_nm:dD});
  }
  const linear=slopes.length===N?sigma*Math.sqrt((1-common)*slopes.reduce((a,b)=>a+b*b,0)+
    common*slopes.reduce((a,b)=>a+b,0)**2):null;
  const samples=patterns.map((pattern,i)=>{
    const v=nominal?modal(pattern):null;
    rows.push({...meta,finite_record:'Gaussian draw',seed,draw:i+1,finite_neff:v?.neff,finite_D:v?.D,
      finite_status:v?'tracked':'unresolved'});
    return v?.D??null;
  });
  const shift=nominal&&Number.isFinite(r.D)?nominal.D-r.D:null;
  const summary={...meta,finite_record:'summary',finite_neff:nominal?.neff??null,
    finite_index_shift:nominal?nominal.neff-r.root.neff:null,finite_D:nominal?.D??null,
    finite_D_shift:shift,infinite_sigma_D:s.sigmaD,finite_linear_sigma_D:linear,
    resolved_derivatives:slopes.length,finite_status:!nominal?'mode unresolved':linear==null?'derivative unresolved':'resolved'};
  return {summary,rows,samples};
}

export function finiteCheck(o,r){
  const {finiteN:N,draws,sigma,common,lambda}=o;
  if(!Number.isInteger(N)||N<8||N>80||![0,32,128,256].includes(draws))
    throw Error('Use 8–80 complete dimers and 0, 32, 128 or 256 paired draws.');
  if(!(sigma>=0&&Number.isFinite(sigma)&&common>=0&&common<=1))throw Error('Check the thickness error and common variance.');
  const waves=offsets.map(i=>{
    const l=lambda+i*step(lambda),p=atWavelength(o.p,l,o.material);
    if(p.nc!==p.nl)throw Error('The finite comparison requires matched cladding.');
    return [p,l];
  });
  const random=gaussian(),patterns=Array.from({length:draws},()=>{
    const shared=Math.sqrt(common)*random();
    return Array.from({length:N},()=>sigma*(shared+Math.sqrt(1-common)*random()));
  });
  const runs=r.designs.map((s,i)=>evaluate(o,r,s,i?'apodized':'periodic',waves,patterns));
  const pairs=patterns.map((_,i)=>i).filter(i=>runs.every(x=>x.samples[i]!=null));
  const bounds=interval(runs,pairs);
  for(const x of runs){
    const sample=pairs.map(i=>x.samples[i]),linear=x.summary.finite_linear_sigma_D;
    const errors=sample.map(d=>d-x.summary.finite_D);
    Object.assign(x.summary,{finite_draws:draws,finite_paired:pairs.length,
      finite_sample_sigma_D:deviation(sample),
      finite_sample_mean_shift:errors.length?errors.reduce((a,b)=>a+b,0)/errors.length:null,
      finite_beyond_3sigma:linear!=null&&errors.length?errors.filter(d=>Math.abs(d)>3*linear).length:null,
      paired_change_pct_low:bounds?.[0],paired_change_pct_high:bounds?.[1]});
  }
  const designs=runs.map(x=>x.summary);
  return {N,draws,paired:pairs.length,bounds,designs,truncated:r.designs.some(s=>s.prefix.length>N),
    rows:[...designs,...runs.flatMap(x=>x.rows)]};
}

export function finiteReport(check){
  const {N,draws,paired,bounds,designs,truncated}=check;
  const row=(name,key)=>[name,...designs.map(x=>x[key]==null?'Unresolved':fmt(x[key]))];
  const change=key=>{
    const [a,b]=designs.map(x=>x[key]);
    if(a===0&&b===0)return 'zero for both designs';
    if(!(a>0)||b==null)return 'unavailable';
    const pct=100*(b/a-1);
    return Math.abs(pct)<.001?'Unchanged':fmt(Math.abs(pct))+'% '+(pct<0?'lower':'higher');
  };
  return `<section class="finite-check"><h2>How does the second boundary affect dispersion?</h2>
    <p>We retain ${N} complete dimers and their following spacers. A single film of nominal thickness terminates the right edge. Both claddings match the spacers. The physical lengths can differ.</p>
    ${truncated?'<p><strong>The stack ends inside the prescribed spacer sequence.</strong> Only the first '+N+' spacers enter this calculation.</p>':''}
    <p>Truncation can shift the nominal dispersion as well as its spread. All dispersion values below are in fs/(nm cm).</p>
    ${table(['Quantity','Periodic','Apodized'],[
      row('Finite index shift','finite_index_shift'),row('Nominal finite D','finite_D'),row('Shift from isolated D','finite_D_shift'),
      row('Semi-infinite σ(D), linear','infinite_sigma_D'),row('Finite σ(D), linear','finite_linear_sigma_D'),
      ...(draws?[row('Finite σ(D), sampled','finite_sample_sigma_D'),row('Mean shift from nominal finite D','finite_sample_mean_shift'),
        row('Draws beyond 3 linear σ(D)','finite_beyond_3sigma')]:[])
    ])}
    <p>Relative to the finite periodic reference, the change in σ(D) is <strong>${change('finite_linear_sigma_D')}</strong> in the linear calculation${draws?' and <strong>'+change('finite_sample_sigma_D')+'</strong> in the paired sample':''}.</p>
    ${draws?`<p>We resolved both designs in <strong>${paired} of ${draws}</strong> paired Gaussian draws. The sample standard deviations use only these common draws. ${paired<draws?'Missing solutions can bias this comparison. ':''}The estimate varies with sample size.</p>`:''}
    ${bounds?`<p>The approximate 95% sampling interval for the percentage change in σ(D) runs from ${fmt(bounds[0])}% to ${fmt(bounds[1])}%. Negative values mean lower sensitivity after apodization. We resample the resolved pairs together 1000 times. This interval covers sampling uncertainty under the chosen error model.</p>`:''}
    ${designs.some(x=>x.finite_beyond_3sigma>0)?'<p>Some shifts exceed three times the linear prediction. We retain all resolved draws. Large discrepancies can occur when the field redistributes or the branch approaches another mode.</p>':''}
    ${designs.some(x=>x.resolved_derivatives<N)?'<p>At least one nominal mode or thickness derivative could not be resolved. Missing values cannot establish loss of guidance.</p>':''}
    <details class="mode-criteria"><summary>Finite waveguide calculation</summary>
    <p>We solve the full transfer matrix problem at five wavelengths spaced by 0.1% of the centre wavelength. We follow the guided branch with ${N} field nodes and check matching at the cladding. This fixes the mode order. Near another branch the spatial profile can change.</p>
    <p>For the linear estimate we vary the two films of each dimer together by ±${dh} nm and combine their dispersion derivatives using the selected error covariance. The terminal film stays fixed.</p>
    ${draws?`<p>Each draw uses the same thickness pattern for both designs and all wavelengths. A shared Gaussian offset and independent offsets give the selected common variance. We solve every perturbed stack directly. The CSV includes all draws, including unresolved cases. The random seed is ${seed}.</p>`:''}
    </details></section>`;
}
