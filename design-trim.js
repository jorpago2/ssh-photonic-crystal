import {act,cell,layer,period,tau,weight} from './physics.js?v=9';
import {amplitudeRatio,dimerRoot} from './design-dimer.js?v=54';
import {atWavelength} from './design-materials.js?v=54';
import {filmSlope} from './design-participation.js?v=54';
import {axes} from './diagram.js?v=1';
import {fmt,input,table,value} from './design-toolkit.js?v=34';

const dispersionScale=lambda=>-lambda*1e13/299792458; // λ in nm, D in fs/(nm cm)
const units='fs/(nm cm)',blue='#0072b2',orange='#ae5000';

// The unchanged periodic tail starts at a symmetric cut. In gap 1 its
// decaying eigenvector has slope +sqrt(a²−1)/b. Propagate it backwards
// through the modified dimers to avoid exciting a growing forward solution.
function mismatch(p,lambda,changes,spacers,n,checkNodes=false){
  if(!(n>p.nc&&n<p.nh))return NaN;
  const L=period(p),f=L/lambda,x=f*n,[a,b,c]=cell(p,f,x);
  if(!(a< -1&&b*c>0))return NaN;
  const tail=[1,Math.sign(b)*Math.sqrt(c/b)];
  let v=tail,nodes=0;
  const count=Math.max(changes.length,spacers.length);
  const move=(index,width)=>{
    // At the accepted root, subdivide oscillatory films so each step
    // spans less than half a transverse wavelength and can cross one node.
    const steps=checkNodes?1+Math.floor(2*Math.abs(width)*Math.sqrt(Math.max(0,index*index-n*n))/lambda):1;
    const M=layer(p,index,width/(steps*L),f,x);
    for(let i=0;i<steps;i++){
      const y=act(M,v),norm=Math.hypot(...y);
      if(checkNodes&&(y[0]<0)!==(v[0]<0))nodes-=Math.sign(width);
      v=[y[0]/norm,y[1]/norm];
    }
  };
  if(checkNodes){
    move(p.nl,-p.d1/2);
    move(p.nh,-p.d2);
    move(p.nl,-p.d3);
    move(p.nh,-p.d2);
    move(p.nl,-p.d1/2);
    if(nodes!==1)return NaN;
    v=tail;
    nodes=0;
  }
  for(let j=count-1;j>=0;j--){
    const h=p.d2+(changes[j]??0);
    move(p.nl,(j===count-1?p.d1/2:0)-(spacers[j]??p.d1));
    move(p.nh,-h);
    move(p.nl,-p.d3);
    move(p.nh,-h);
  }
  if(checkNodes&&nodes!==count)return NaN;
  const left=tau*f*weight(p,p.nc)*Math.sqrt((n-p.nc)*(n+p.nc));
  return (v[1]-left*v[0])/(Math.hypot(...v)*Math.hypot(1,left));
}

// Local continuation in the first gap, not an all-mode search. Both films
// of dimer j receive changes[j] nm. spacers[j] is the gap after that dimer.
// p supplies the indices at this wavelength and the unchanged periodic tail.
export function perturbedEdge(p,lambda,changes,spacers=[],initial=null){
  if(!(p.d1<p.d3&&p.nc===p.nl&&lambda>0)||changes.some(x=>!(p.d2+x>0))||spacers.some(x=>!(x>0)))return null;
  let n=initial??dimerRoot(p,lambda,1)?.neff;
  if(!Number.isFinite(n))return null;
  const error=x=>mismatch(p,lambda,changes,spacers,x);
  for(let i=0;i<20;i++){
    const y=error(n);
    if(!Number.isFinite(y))return null;
    let h=Math.min(1e-7,(n-p.nc)/5),slope;
    for(let j=0;j<7;j++,h/=10){
      slope=(error(n+h)-error(n-h))/(2*h);
      if(Number.isFinite(slope)&&slope!==0)break;
    }
    if(!Number.isFinite(slope)||!slope)return null;
    let delta=-y/slope;
    if(Math.abs(delta)<3e-15*Math.max(1,n))
      return Math.abs(y)<1e-8&&Math.abs(mismatch(p,lambda,changes,spacers,n,true))<1e-8?n:null;
    let improved=false;
    for(let j=0;j<16;j++,delta/=2){
      if(Math.abs(error(n+delta))<Math.abs(y)){
        n+=delta;
        improved=true;
        break;
      }
    }
    if(!improved)return null;
  }
  return null;
}

function reference(o,lambda){
  const p=atWavelength(o.p,lambda,o.material),root=dimerRoot(p,lambda,1);
  if(!root)return null;
  return {p,n:root.neff,r:amplitudeRatio(root,p.d1)**2,S:filmSlope({...root,p,l:lambda})};
}

function derivatives([a,b,c,d,e],h){
  return {first:((a-e)+8*(d-b))/(12*h),second:(16*((d-c)+(b-c))-(e-c)-(a-c))/(12*h*h)};
}

// The three offsets are coefficients of a polynomial in the intensity
// ratio r. A double root at r₀ cancels the value and first derivative,
// leaving the curvature proportional to the coefficient of r².
function design(o){
  const {p,lambda,target,maxChange,band}=o;
  if(!(p.nc===p.nl&&p.d1>0&&p.d1<p.d3&&p.nh>p.nl))
    throw Error('Match the cladding to the spacer and use d₁ < d₃ so the original edge field decays.');
  if(!(lambda>0&&band>0&&band<2*lambda&&maxChange>0&&[lambda,band,target,maxChange].every(Number.isFinite)))
    throw Error('Enter a finite dispersion change, a positive thickness limit and a wavelength span above zero.');
  const h=lambda*.001;
  const samples=[-2,-1,0,1,2].map(j=>reference(o,lambda+j*h));
  if(samples.some(x=>!x))throw Error('The guided dimer resonance must exist on both sides of the design wavelength.');
  const {r,S}=samples[2],dr=derivatives(samples.map(x=>x.r),h).first;
  const gain=dispersionScale(lambda)*2*S*(1-r)*dr**2;
  if(!(r>0&&r<1&&Math.abs(gain)>1e-12&&Number.isFinite(gain)))
    throw Error('The field ratio varies too little with wavelength to set the curvature reliably. Try a different spacer or wavelength.');
  const C=target/gain,requested=[C*r*r,-2*C*r,C];
  let scale=1;
  for(const x of requested)if(x!==0)scale=Math.min(scale,maxChange/Math.abs(x),
    x>0?(600-p.d2)/x:(10-p.d2)/x);
  if(!(scale>0&&Number.isFinite(C)))throw Error('The trim needs both thicker and thinner films. Choose d₂ between 10 and 600 nm.');
  const changes=requested.map(x=>scale*x);
  return {r,S,dr,gain,requested,changes,scale,predicted:scale*target};
}

function point(o,plan,lambda){
  const ref=reference(o,lambda);
  if(!ref)return null;
  const {p,n,r,S}=ref,[a,b,c]=plan.changes;
  const predicted=S*(1-r)*(a+r*(b+r*c));
  let actual=n;
  // Continue the same branch from zero thickness change. If it ceases
  // to be resolved, leave a gap rather than substitute another mode.
  for(let i=1;i<=8;i++){
    actual=perturbedEdge(p,lambda,plan.changes.map(x=>x*i/8),[],actual);
    if(actual==null)return null;
  }
  return {n,predicted,shift:actual-n};
}

function spectrumRow(o,plan,lambda,h){
  const samples=[-2,-1,0,1,2].map(j=>point(o,plan,lambda+j*h));
  if(samples.some(x=>!x))return null;
  const result={};
  for(const key of ['n','predicted','shift']){
    const values=samples.map(x=>x[key]),{first,second}=derivatives(values,h);
    result[key]={neff:values[2],ng:values[2]-lambda*first,D:dispersionScale(lambda)*second};
  }
  return result;
}


// Convert the residuals to comparable scales and solve the 3 × 3 Newton
// step with partial pivoting. Singular systems keep the checked design.
function linearSolve(rows){
  const A=rows.map(row=>{
    const scale=Math.max(...row.slice(0,3).map(Math.abs));
    return row.map(x=>x/scale);
  });
  for(let j=0;j<3;j++){
    for(let i=j+1;i<3;i++)if(Math.abs(A[i][j])>Math.abs(A[j][j]))[A[j],A[i]]=[A[i],A[j]];
    if(!(Math.abs(A[j][j])>1e-11))return null;
    const pivot=A[j][j];
    A[j]=A[j].map(x=>x/pivot);
    for(let i=0;i<3;i++)if(i!==j)A[i]=A[i].map((x,k)=>x-A[i][j]*A[j][k]);
  }
  return A.map(row=>row[3]);
}

function refine(o,plan,centre,h){
  const residual=s=>[s.neff/1e-10,s.ng/1e-9,(s.D-o.target)/1e-6];
  const evaluate=changes=>spectrumRow(o,{changes},o.lambda,h);
  const allowed=x=>Math.abs(x)<=o.maxChange&&o.p.d2+x>=10&&o.p.d2+x<=600;
  let changes=plan.changes,solution=centre;
  const step=Math.min(.002,o.p.d2*1e-5);
  for(let iter=0;iter<5;iter++){
    const err=residual(solution.shift),size=Math.hypot(...err);
    if(size<1)break;
    const columns=[];
    for(let j=0;j<3;j++){
      const side=d=>evaluate(changes.map((x,k)=>j===k?x+d:x));
      const a=side(-step),b=side(step);
      if(!a||!b)break;
      const lo=residual(a.shift);
      columns.push(residual(b.shift).map((v,k)=>(v-lo[k])/(2*step)));
    }
    if(columns.length!==3)break;
    const delta=linearSolve(err.map((e,j)=>[...columns.map(v=>v[j]),-e]));
    if(!delta)break;
    let improved=false;
    for(let t=1;t>=1/32;t/=2){
      const trial=changes.map((x,j)=>x+t*delta[j]);
      if(!trial.every(allowed))continue;
      const next=evaluate(trial);
      if(next&&Math.hypot(...residual(next.shift))<size){
        changes=trial;
        solution=next;
        improved=true;
        break;
      }
    }
    if(!improved)break;
  }
  return {changes,solution,met:Math.hypot(...residual(solution.shift))<1};
}

function run(o){
  const plan=design(o),{lambda,band}=o,h=lambda*.002;
  const centre=spectrumRow(o,plan,lambda,h);
  if(!centre)throw Error('We could not follow the guided edge mode around the design wavelength. Reduce the thickness changes or move farther from cutoff.');
  const fit=o.refine&&plan.scale===1?refine(o,plan,centre,h):null;
  const changes=fit?.changes??plan.changes,final=fit?.solution??centre;
  const check=spectrumRow(o,{changes},lambda,h/2);
  if(!check)throw Error('The guided branch could not be resolved on the finer wavelength grid. Try a smaller change.');
  const resolution=Math.abs(check.shift.D-final.shift.D);
  const rows=Array.from({length:41},(_,i)=>{
    const l=lambda+band*(i-20)/40;
    const s=i===20?centre:spectrumRow(o,plan,l,h);
    const f=i===20?final:fit?spectrumRow(o,{changes},l,h):s;
    return {lambda_nm:l,design_nm:lambda,material:o.material,polarization:o.p.pol,d1_nm:o.p.d1,d2_nm:o.p.d2,d3_nm:o.p.d3,
      n_film_at_design:o.p.nh,n_spacer_at_design:o.p.nl,target_delta_D:o.target,max_change_nm:o.maxChange,
      initial_1_nm:plan.changes[0],initial_2_nm:plan.changes[1],initial_3_nm:plan.changes[2],
      trim_1_nm:changes[0],trim_2_nm:changes[1],trim_3_nm:changes[2],
      nominal_neff:s?.n.neff??null,nominal_ng:s?.n.ng??null,nominal_D:s?.n.D??null,
      linear_delta_neff:s?.predicted.neff??null,linear_delta_ng:s?.predicted.ng??null,linear_delta_D:s?.predicted.D??null,
      initial_tmm_delta_neff:s?.shift.neff??null,initial_tmm_delta_ng:s?.shift.ng??null,initial_tmm_delta_D:s?.shift.D??null,
      tmm_delta_neff:f?.shift.neff??null,tmm_delta_ng:f?.shift.ng??null,tmm_delta_D:f?.shift.D??null};
  });
  return {p:o.p,lambda,plan,centre,changes,fit,final,check,resolution,rows};
}

function drawing(p,changes){
  const film=changes.map(d=>p.d2+d).concat(p.d2);
  const widths=film.map(h=>2*h+p.d3+p.d1),scale=367/widths.reduce((a,b)=>a+b,0);
  let z=12;
  const cells=film.map((h,i)=>{
    const start=z,mid=z+widths[i]*scale/2,w=h*scale;
    z+=widths[i]*scale;
    return `<rect x="${start}" y="45" width="${widths[i]*scale}" height="44" fill="#e1edf6"/>
      <g fill="${i===3?blue:orange}"><rect x="${mid-p.d3*scale/2-w}" y="45" width="${w}" height="44"/>
      <rect x="${mid+p.d3*scale/2}" y="45" width="${w}" height="44"/></g>
      <text x="${mid}" y="30">${i===3?'Tail':'Pair '+(i+1)}</text>
      <path d="M${z} 40v56" stroke="#718493" stroke-dasharray="3 3"/>`;
  }).join('');
  return `<svg class="topology-cell" viewBox="0 0 405 162" role="img" aria-label="The first three dimers have adjusted film thicknesses. The original periodic crystal continues beyond them.">
    <g fill="#203849" font-size="15" text-anchor="middle">${cells}
      <text x="391" y="71">…</text><text x="144" y="118">Both films in each pair change together.</text>
      <text x="144" y="140">All spacer thicknesses stay fixed.</text>
    </g>${axes(354,136)}</svg>`;
}

const math=({raw:[source]})=>`<div class="wind-equation">${globalThis.katex
  ?globalThis.katex.renderToString(source,{displayMode:true}):source}</div>`;
function derivation(plan){
  return `<details class="mode-criteria"><summary>Why do three thickness changes suffice?</summary>
  <p>We number the dimers from the cladding. Each has two films of thickness d₂. In the unmodified crystal, the squared field at successive dimer entrances falls by a factor r. All wavelengths in the following derivatives refer to vacuum.</p>
  ${math`r=e^{2\gamma(d_1-d_3)},\qquad \gamma=\frac{2\pi}{\lambda}\sqrt{n_e^2-n_\ell^2}`}
  <p>A uniform change of both films in every dimer gives the sensitivity S = ∂n<sub>e</sub>/∂d₂. At the matched resonance the transfer matrix preserves the growing and decaying spacer components separately. A local change mixes the two components. Its first-order contribution to the boundary condition scales with the incident amplitude times the return amplitude, hence with the squared field at that dimer. Dividing by the sum over all dimers gives the normalized weight (1 − r)r<sup>m−1</sup>.</p>
  <p>We change the films in the first three dimers by a, b and c₃. Their combined effect to first order is</p>
  ${math`\Delta n_{\rm eff}=S(1-r)P(r),\qquad P(r)=a+br+c_3r^2.`}
  <p>Keeping the effective and group indices fixed at λ₀ requires both the index change and its wavelength derivative to vanish there. We therefore give P a double root at r₀ = r(λ₀).</p>
  ${math`P(r)=C(r-r_0)^2,\qquad (a,b,c_3)=C(r_0^2,-2r_0,1).`}
  <p>The second derivative survives. In consistent SI units, with c the vacuum speed of light, we obtain</p>
  ${math`\Delta D=-\frac{2\lambda_0}{c}S_0(1-r_0)C\left[\frac{dr}{d\lambda}(\lambda_0)\right]^2.`}
  <p>Here r₀ = ${fmt(plan.r)}, S₀ = ${fmt(plan.S)} nm⁻¹ and dr/dλ = ${fmt(plan.dr)} nm⁻¹. A change of 1 nm in C gives ΔD = ${fmt(plan.gain)} ${units} to first order.</p>
  <p>More generally, specifying the index, slope and curvature fixes the value and first two derivatives of P. A quadratic has exactly three coefficients, so this determines all three thickness changes when S₀(1 − r₀) and dr/dλ are nonzero.</p>
  <p>For a smooth, isolated guided branch, this means the Jacobian of the full map from thicknesses to phase index, group index and dispersion is invertible at the reference design. The inverse function theorem then guarantees a nearby solution for sufficiently small targets in the continuous model. Fabrication limits can still prevent us from reaching it, especially when either factor is small.</p></details>`;
}

function report(r,o,plot){
  const {p,lambda,plan,centre,changes,fit,final,check,rows}=r;
  const shift=final.shift,warning=r.resolution>Math.max(1e-6,.01*Math.abs(shift.D));
  const status=plan.scale<1?`<strong>The thickness limit reduces the requested change.</strong> We scaled all three offsets by ${fmt(plan.scale)} to preserve the two first-order cancellations. We skipped further fitting.`:
    fit?fit.met?'The numerical fit reduced the combined residual to its stopping tolerance on the design grid.':
      'The numerical fit could not meet all three constraints. We show the best checked result.':
      'The thicknesses use the first-order prediction. The transfer-matrix calculation includes higher-order changes.';
  const plotChange=(key,label)=>plot(label+' versus wavelength','Wavelength λ (nm)',label,[
    {color:blue,dash:true,data:rows.map(s=>[s.lambda_nm,s['linear_delta_'+key]])},
    {color:orange,data:rows.map(s=>[s.lambda_nm,s['tmm_delta_'+key]])}
  ]);
  const metrics=[['neff','Effective index'],['ng','Group index'],['D','Dispersion ('+units+')']];
  return `<section class="target-result"><h2>Dispersion change at ${fmt(lambda)} nm</h2>
    <p>We requested ${fmt(o.target)} ${units}. The transfer-matrix calculation gives <strong>${fmt(shift.D)} ${units}</strong>. The effective index changes by ${fmt(shift.neff)} and the group index by ${fmt(shift.ng)}.</p>
    <p>${status}</p>
    ${warning?'<p><strong>The curvature is sensitive to wavelength sampling.</strong> Treat the dispersion change as unresolved.</p>':''}
    </section>
    <section><h2>Film thicknesses</h2><div class="plot-grid"><div>${drawing(p,changes)}</div><div>
    ${table(['Dimer','Initial change (nm)','Final change (nm)','Final film (nm)'],changes.map((d,i)=>[i+1,fmt(plan.changes[i]),fmt(d),fmt(p.d2+d)]))}
    <p>The periodic tail retains d₂ = ${fmt(p.d2)} nm. The diagram shows thicknesses to scale. Small changes may be hard to see.</p>
    <p class="hint">The calculation uses unrounded thicknesses, available in the CSV. Subnanometre changes may be difficult to fabricate.</p>
    </div></div>
    <h2>What happens to the two indices?</h2>
    ${table(['Quantity','Original value','First-order change','TMM before refinement',...(fit?['TMM after refinement']:[])],
      metrics.map(([key,label])=>[label,fmt(centre.n[key]),fmt(key==='D'?plan.predicted:0),fmt(centre.shift[key]),...(fit?[fmt(shift[key])]:[])]))}
    <p>At the design wavelength the analytical prescription cancels the first-order changes in both indices. Finite thickness changes leave residuals. ${fit?'We adjust all three thicknesses together using the full boundary condition to reduce them.':''}</p>
    <div class="plot-grid"><div><h3>Effective index change</h3>${plotChange('neff','Δn_eff')}</div>
      <div><h3>Dispersion change</h3>${plotChange('D','ΔD ('+units+')')}</div></div>
    <p>The dashed blue curve is the first-order prediction for the initial offsets. The solid orange curve uses the final thicknesses and the full transfer matrices. The two index constraints apply only at ${fmt(lambda)} nm.</p>
    ${rows.some(s=>s.tmm_delta_D==null||s.linear_delta_D==null)?'<p>Missing samples indicate that the guided branch or its derivatives could not be resolved.</p>':''}
    ${derivation(plan)}
    <details class="mode-criteria"><summary>How we check the result</summary>
      <p>We propagate the decaying Bloch solution backwards through the modified dimers and match it to the decaying cladding field. We follow the original edge branch as the thickness changes increase. The field must retain three nodes across the modified region and one node per period in the unchanged tail. This calculation keeps the tail semi-infinite.</p>
      <p>We use five wavelength samples with a spacing of ${fmt(.002*lambda)} nm to calculate the slope and curvature. With half that spacing the final changes are Δn<sub>g</sub> = ${fmt(check.shift.ng)} and ΔD = ${fmt(check.shift.D)} ${units}. The two dispersion estimates differ by ${fmt(r.resolution)} ${units}. Small residuals near numerical precision have limited significance.</p>
      ${fit?'<p>For refinement we take up to five damped Newton steps within the thickness bounds. We stop when the Euclidean norm of the three target errors, divided respectively by 10⁻¹⁰ in index, 10⁻⁹ in group index and 10⁻⁶ fs/(nm cm) in dispersion, is below one on the design grid, or when no further improvement is found.</p>':''}
    </details></section>`;
}

export const trimTool={
  title:'Tune dispersion with three dimers',step:'Local dispersion change',scope:'uniform',skipMode:true,
  description:'Change the dispersion at one wavelength while keeping the effective index and group index fixed to first order.',
  hint:'Only the first three dimers change. The periodic tail extends to infinity.',
  method:[
    'We use the matched edge resonance in the first gap to calculate how strongly each dimer affects the effective index.',
    'We choose three thickness changes that cancel the index shift and its wavelength slope while setting the curvature.',
    'We solve the modified waveguide with transfer matrices and can refine the thicknesses to reduce the remaining errors.'
  ],
  route:[
    {title:'Reference edge',hint:'We start with a matched semi-infinite waveguide. The edge field must decay from one dimer to the next, so d₁ must be smaller than d₃.',parts:['operating','materials','layers']},
    {title:'Dispersion change',hint:'We specify a change relative to the original dispersion. The thickness limit applies to each film. The wavelength span sets the plot range.',parts:['all']}
  ],
  fields:input('trimTarget','Target change ΔD [fs/(nm cm)]',null,null,.2)+
    input('trimMax','Maximum film change (nm)',.000001,590,5)+input('trimBand','Full wavelength span (nm)',.001,null,40)+
    '<label class="design-check wide"><input type="checkbox" id="trimRefine" checked>Refine the three thicknesses with transfer matrices</label>',
  read:()=>({target:value('trimTarget'),maxChange:value('trimMax'),band:value('trimBand'),refine:document.getElementById('trimRefine').checked}),
  run,report
};
