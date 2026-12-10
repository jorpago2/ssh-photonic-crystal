import {bisect,layer,mul,period,spectrum,tau,weight} from './physics.js?v=9';
import {dimerRoot} from './design-dimer.js?v=54';
import {periodicStack} from './design-physics.js?v=2';
import {classifyTail,logTail,centers} from './design-profile-physics.js?v=54';
import {input,value,fmt,table} from './design-toolkit.js?v=34';

const blue='#0072b2',orange='#b95200';
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi));
const offsetLo=.001,offsetHi=10000; // Same range as the finite truncation tool.

function spacing(o,gamma,m,offset){
  const amp=i=>logTail(i,o.power,o.logPower,offset);
  const requested=o.p.d3+(amp(m+1)-amp(m))/gamma;
  return {requested,d:clamp(requested,o.min,o.max)};
}

// Each log amplitude increment increases monotonically with m₀, including
// after clipping. If a target is unattainable, keep the closest endpoint.
function fitOffset(o,gamma){
  function error(offset){
    let e=-Math.log(o.ratio);
    for(let m=0;m<o.n-1;m++)e+=gamma*(spacing(o,gamma,m,offset).d-o.p.d3);
    return e;
  }
  if(error(offsetLo)>=0)return offsetLo;
  if(error(offsetHi)<=0)return offsetHi;
  return bisect(error,offsetLo,offsetHi);
}

function designBIC(o){
  const {p,n,lambda,order,power,logPower,ratio,min,max}=o;
  if(p.nc!==p.nl)throw Error('Match the cladding and spacer indices for this construction.');
  if(!Number.isInteger(n)||n<2||n>40)throw Error('Use 2 to 40 dimers to specify the amplitude drop.');
  if(!(ratio>0&&ratio<1&&power>=.001&&power<=20&&logPower>=0&&logPower<=20))
    throw Error('Use an amplitude ratio strictly between zero and one and check both exponents.');
  if(!(min>=10&&max>=min&&max<=800))throw Error('Use ordered spacer limits between 10 and 800 nm.');
  const edge=dimerRoot(p,lambda,order);
  if(!edge)throw Error('This dimer has no guided resonance of the requested order. Try order 1, thicker films or a shorter wavelength.');
  const {gamma,neff}=edge,offset=fitOffset(o,gamma);
  const t=classifyTail({...o,offset,stack:periodicStack(p,n)},{p,edge,gamma,neutral:p.d3});
  // For equal limiting gaps the single-film transfer matrix squares to −I.
  // A large residual here means cancellation in the primitive half trace.
  const exactTrace=t.uniform?0:-Math.cosh(gamma*(t.limit-p.d3));
  if(!Number.isFinite(t.trace)||!Number.isFinite(exactTrace)||
      Math.abs(t.trace-exactTrace)>1e-6*Math.max(1,Math.abs(exactTrace))||(!t.uniform&&t.bic))
    throw Error('The limiting Bloch phase is numerically unresolved. Try a smaller internal gap or a longer wavelength.');
  const x=centers(t.stack),rows=[];
  let log=0;
  for(let m=0;m<n;m++){
    const {requested,d}=spacing(o,gamma,m,offset);
    rows.push({polarization:p.pol,wavelength_nm:lambda,film_index:p.nh,spacer_index:p.nl,
      d2_nm:p.d2,d3_nm:p.d3,first_half_spacer_nm:p.d1/2,order,neff,gamma_per_nm:gamma,
      power,log_exponent:logPower,offset,requested_last_ratio:ratio,min_nm:min,max_nm:max,
      dimer:m+1,centre_um:x[m],amplitude_ratio:Number.isFinite(Math.exp(log))?Math.exp(log):null,
      log_amplitude_ratio:log,requested_next_nm:requested,next_nm:d,limited:d!==requested,
      limiting_spacer_nm:t.limit,primitive_half_trace:t.trace,finite_power:t.summable,embedded:t.bic});
    if(m<n-1)log+=gamma*(d-p.d3);
  }
  return {p,n,order,rows,edge,theory:t,met:Math.abs(log-Math.log(ratio))<1e-8,
    inputs:{tailPower:power,tailLog:logPower,tailOffset:offset,tailMin:min,tailMax:max}};
}

// Recover the signed one-sided solution locally in each dimer. Its state at
// the second film exit is −exp(−γd₃) times the state at the first entrance.
// Integrate that film backwards and interpolate the gap from both ends.
// This avoids accumulating the growing solution through the entire stack.
function signedField(r,lambda){
  const {p,edge:{neff,gamma:g},theory,rows}=r;
  const n=Math.min(12,r.n),stack=theory.stack.slice(0,4*n);
  const k=tau*Math.sqrt(p.nh**2-neff**2)/lambda,b=weight(p,p.nl)*g/(weight(p,p.nh)*k);
  const film=z=>Math.cos(k*z)+b*Math.sin(k*z);
  const second=z=>-Math.exp(-g*p.d3)*film(z-p.d2);
  const sinhRatio=z=>Math.exp(g*(z-p.d3))*Math.expm1(-2*g*z)/Math.expm1(-2*g*p.d3);
  const gap=z=>film(p.d2)*sinhRatio(p.d3-z)+second(0)*sinhRatio(z);
  const samples=Math.max(48,Math.ceil(24*k*p.d2/Math.PI));
  const scale=Math.max(...rows.slice(0,n).map(v=>v.log_amplitude_ratio));
  const field=[],peaks=[];
  let x=-Math.min(3/g,p.d1+2*p.d2+p.d3);
  function segment(d,count,fn){
    for(let i=field.length?1:0;i<=count;i++){
      const z=d*i/count;
      field.push([x+z,fn(z)]);
    }
    x+=d;
  }
  const left=p.d1/2-x;
  segment(left,64,z=>Math.exp(g*(z-left)-scale));
  for(let m=0;m<n;m++){
    const v=rows[m],sign=m%2?-1:1,a=sign*Math.exp(v.log_amplitude_ratio-scale);
    const first=field.length-1;
    segment(p.d2,samples,z=>a*film(z));
    segment(p.d3,48,z=>a*gap(z));
    segment(p.d2,samples,z=>a*second(z));
    const peak=field.slice(first).reduce((u,w)=>Math.abs(w[1])>Math.abs(u[1])?w:u);
    peaks.push([peak[0],Math.abs(peak[1])]);
    if(m+1<n)segment(v.next_nm,48,z=>-sign*Math.exp(v.log_amplitude_ratio-scale+g*(z-p.d3)));
  }
  const max=Math.max(...peaks.map(a=>a[1]));
  const normalize=points=>points.map(([z,y])=>[z,y/max]);
  return {stack,field:normalize(field),peaks:normalize(peaks),n};
}

// Both primitive zone endpoints fold to K=0 in the two-film description.
// The nearest such endpoints bracket the branch that contains the resonance.
function primitiveBand(r,lambda){
  if(!r.theory.uniform)return [];
  const p={...r.p,d1:r.p.d3},L=period(p),f=L/lambda,n=r.edge.neff;
  const ends=spectrum(p,f).roots.filter(a=>a.k===0).map(a=>a.x/f);
  const lo=Math.max(0,...ends.filter(a=>a<n)),hi=Math.min(...ends.filter(a=>a>n));
  if(!Number.isFinite(hi))return [];
  const data=[];
  for(let i=0;i<=120;i++){
    const y=lo+(hi-lo)*Math.sin(Math.PI*i/240)**2;
    const t=mul(layer(p,p.nl,p.d3/L,f,f*y),layer(p,p.nh,p.d2/L,f,f*y));
    const c=(t[0]+t[3])/2;
    if(!Number.isFinite(c)||Math.abs(c)>1.00001)return [];
    data.push([Math.acos(clamp(c,-1,1))/Math.PI,y]);
  }
  const direction=Math.sign(data.at(-1)[0]-data[0][0]);
  return data.every(([x],i)=>!i||direction*(x-data[i-1][0])>=-1e-8)?data:[];
}

function report(r,o,plot){
  const {p,n,edge,rows,theory:t,met}=r,last=rows.at(-1),v=signedField(r,o.lambda);
  const component=p.pol==='TE'?'H':'E';
  const band=primitiveBand(r,o.lambda);
  const diagram=band.length?
    plot('Extended waves in the limiting primitive crystal','Bloch phase per cell (units of π)','n_eff',[
      {data:band,color:blue},{data:[[.5,edge.neff]],color:orange,pointsOnly:true,continuous:true}
    ])+'<p class="hint">The blue curve is the single Bloch band containing the dimer resonance. The orange point identifies the extended wave with the same effective index. The apodized structure itself has no transverse Bloch number.</p>':'';
  const status=t.bic?'Bound state in the limiting Bloch band':t.summable?'Bound mode in a gap':'The field has infinite transverse power';
  const why=t.bic?'The field has finite transverse power although the limiting crystal supports extended Bloch waves at the same propagation constant.':
    t.regime==='power'?'The amplitude decays too slowly for the sum of its squares to converge. Increase p, or use q above ½ when p = ½.':
    t.summable?'The maximum spacer is below the internal gap. The tail decays exponentially and the index lies in a gap. Allow the spacer to approach the internal gap to embed the mode.':
    'The minimum spacer prevents decay at large distances. Choose a lower limit below the internal gap.';
  const ratio=last.amplitude_ratio==null?'outside the numerical range':fmt(last.amplitude_ratio);
  const marker={data:[[n,o.ratio]],color:orange,pointsOnly:true,continuous:true};
  const series=key=>({data:rows.map(a=>[a.dimer,a[key]]),color:blue,dots:true,continuous:true});
  const profile=last.amplitude_ratio==null||last.amplitude_ratio===0
    ?plot('Log amplitude','Dimer number','ln(A / A₀)',[series('log_amplitude_ratio'),{...marker,data:[[n,Math.log(o.ratio)]]}])
    :plot('Relative amplitude','Dimer number','A / A₀',[series('amplitude_ratio'),marker]);
  const spectrum=t.uniform?
    `The spacings approach the internal gap, so one film and one gap form the primitive period a = ${fmt(p.d2+p.d3)} nm.
      The primitive half trace is ${fmt(Math.abs(t.trace)<1e-12?0:t.trace)}. Since it equals cos(K<sub>z</sub>a), the resonance lies inside a propagating band at K<sub>z</sub>a/π = ½.
      Using a two-film cell folds this point to the zone boundary, where the bands touch.`:
    `The limiting spacer is ${fmt(t.limit)} nm. It differs from the internal gap, so the limiting period contains two films.
      At the dimer resonance the Bloch multiplier has magnitude exp[γ(d<sub>1,∞</sub> − d<sub>3</sub>)].
      This differs from unity, placing the index in a gap.`;
  return `<section><h2>${status}</h2>
    <p>At ${fmt(o.lambda)} nm the ${p.pol} dimer resonance has <strong>n<sub>eff</sub> = ${fmt(edge.neff)}</strong>. ${why}</p>
    <p>The cladding field decays because the index exceeds n<sub>c</sub> = ${fmt(p.nc)}. Here the continuum consists of waves that extend across the crystal. The cladding has no open radiation channel at this index.</p></section>
    <section><h2>Spacer sequence</h2>
    <p>We obtain m<sub>0</sub> = ${fmt(r.inputs.tailOffset)}. At dimer ${n}, the relative peak amplitude is <strong>${ratio}</strong> for a target of ${fmt(o.ratio)}.
    ${met?'The sequence reaches the target.':'The target is outside the range set by the spacer and offset limits. We show the closest attainable amplitude.'}
    ${t.clipped?('The fabrication limits change '+t.clipped+' of the first '+(n-1)+' spacers.'):''}</p>
    <div class="plot-grid"><div>${profile}<p class="hint">The orange point marks the requested amplitude.</p></div>
    <div>${plot('Spacer after each dimer','Dimer number','Spacer (nm)',[series('next_nm'),{data:[[1,p.d3],[n,p.d3]],color:orange,dash:true}])}
      <p class="hint">The dashed line marks the internal gap. At this spacing the next dimer has the same peak amplitude.</p></div></div></section>
    <section><h2>Field near the left boundary</h2>
    ${plot('Signed field in the semi-infinite structure','Transverse position z (nm)','Normalized '+component+'_x',[
      {data:v.field,color:blue},{data:v.peaks,color:orange,dash:true,continuous:true},
      {data:v.peaks.map(([x,y])=>[x,-y]),color:orange,dash:true,continuous:true}],v.stack)}
    <p>Blue shading marks the films. The ${component}<sub>x</sub> field changes sign between corresponding points in successive dimers. The dashed curves join the positive and negative peak magnitudes.
    We show the first ${v.n} dimers of the semi-infinite solution. Truncating the sequence adds a second boundary and can shift the effective index.</p></section>
    <section><h2>Why the limiting lattice matters</h2><p>${spectrum}</p>${diagram}
    <p>For a bounded spacer sequence the integrated transverse power is finite exactly when ∑ |A<sub>m</sub>|² converges.
    If the spacers retain the prescribed algebraic tail, this requires p &gt; ½, or p = ½ with q &gt; ½. Clipping a finite prefix leaves this test unchanged.</p>
    <details class="mode-criteria"><summary>How we obtain the spacers</summary>
    <p>Starting at m = 0, we write u = 1 + m/m<sub>0</sub> and A<sub>m</sub>/A<sub>0</sub> = u<sup>−p</sup>(1 + ln u)<sup>−q</sup>.
    For identical dimers with matched cladding, the spacer following dimer m has thickness
    d<sub>1,m</sub> = d<sub>3</sub> + ln(A<sub>m+1</sub>/A<sub>m</sub>)/γ, where γ = ${fmt(1000*edge.gamma)} µm⁻¹ is the field decay constant in the spacer.</p>
    <p>We vary m<sub>0</sub> from 0.001 to 10 000 and apply the thickness limits at every step. We then multiply the actual amplitude ratios exp[γ(d<sub>1,m</sub> − d<sub>3</sub>)] to match the last displayed amplitude.</p></details>
    <details class="mode-criteria"><summary>Individual spacers</summary>
    ${table(['Dimer','Centre (µm)','Relative peak','Next spacer (nm)'],rows.map(a=>[a.dimer,fmt(a.centre_um),fmt(a.amplitude_ratio),fmt(a.next_nm)]))}
    <p>The last listed spacer continues the infinite sequence. A finite truncation replaces it with the specified end layer.</p></details></section>`;
}

export const bicTools={bic:{
  title:'Design a bound state in the continuum',
  description:'Set the field amplitude at a chosen dimer. Find the spacer sequence and check whether the mode lies inside a band of extended waves.',
  hint:'The continuum is the Bloch band of the limiting crystal.',
  step:'Algebraic apodization',scope:'uniform',skipMode:true,
  method:[
    'With matched cladding, the dimer sets the effective index. Each spacer then sets the amplitude ratio between neighbouring dimers.',
    'We fit the algebraic envelope to the requested amplitude, taking the spacer limits into account.',
    'We check finite transverse power and the Bloch phase of the limiting primitive cell. Both tests refer to the infinite continuation.'
  ],
  route:[
    {title:'Amplitude target',hint:'Specify the peak amplitude at the last displayed dimer relative to the first. The same spacing law continues beyond the displayed profile.',parts:['operating','count','@bicRatio']},
    {title:'Dimer resonance',hint:'The cladding matches the spacer. The end spacer sets the termination for a later truncation. We design all internal spacers in the next step.',parts:['materials','layers','@bicOrder','@bicOrderHelp']},
    {title:'Tail and spacer limits',hint:'We fit the initial decay and test whether the infinite tail has finite power and lies inside a Bloch band.',parts:['all']}
  ],
  fields:input('bicRatio','Relative amplitude at the last dimer',0,1,.25)+
    input('bicOrder','Dimer resonance order',1,null,1,2)+
    '<p class="wide hint" id="bicOrderHelp">Order 1 is the highest-index resonance. Higher branches use odd orders 3, 5 and so on, when guided.</p>'+
    input('bicPower','Power-law exponent p',.001,20,1)+input('bicLog','Logarithmic exponent q',0,20,0)+
    '<p class="wide hint">Set q = 0 for a pure power law. In this case finite power requires p above ½. At p = ½ a logarithmic correction with q above ½ restores finite power.</p>'+
    input('bicMin','Minimum spacer (nm)',10,800,10)+input('bicMax','Maximum spacer (nm)',10,800,800)+
    '<p class="wide hint">For an embedded mode, the spacers must be able to approach the internal gap from below. We also evaluate designs that fall outside this condition.</p>',
  read:()=>({order:value('bicOrder'),ratio:value('bicRatio'),power:value('bicPower'),logPower:value('bicLog'),min:value('bicMin'),max:value('bicMax')}),
  run:designBIC,report
}};
