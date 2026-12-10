import {dimerRoot,amplitudeRatio} from './design-dimer.js?v=54';
import {inverseFromEdge} from './design-engine.js?v=54';
import {envelopeLevels,envelopeRms,predictEnvelope} from './design-envelope.js?v=37';
import {physicalSeed,centers,gaps,classifyTail,logTail} from './design-profile-physics.js?v=54';
import {dimerSpectrum} from './design-family.js?v=54';
import {escapeText,fmt,table} from './design-toolkit.js?v=34';

// The reference spacing only sets the origin for the logarithmic ratio.
// The prescribed sequence can grow locally, even if a periodic continuation
// at that spacing would not support an edge mode.
function reference(o){
  if(!(Math.abs(o.p.nc-o.p.nl)<=1e-8))throw Error('Match the cladding and spacer indices for the single-edge calculation.');
  if(!Number.isInteger(o.n)||o.n<1||o.stack?.length!==4*o.n+1)
    throw Error('Provide one complete dimer per sample.');
  if(o.task!=='apodization'&&!(o.n>=2&&o.min>0&&o.max>=o.min&&Number.isFinite(o.max)))
    throw Error('Use at least two dimers and positive spacer limits in increasing order.');
  const p={...o.p,d2:o.stack[1].thickness,d3:o.stack[2].thickness};
  const root=dimerRoot(p,o.lambda,o.estimate?.order);
  if(!root)throw Error('Select a guided dimer resonance at this wavelength.');
  if(!(p.d1>0)||Math.abs(root.gamma*(p.d1-p.d3))>600)p.d1=p.d3;
  const edge={...root,d1:p.d1,factor:-amplitudeRatio(root,p.d1)};
  return {p,edge,gamma:root.gamma,neutral:p.d3};
}

export function envelopeStage(o){
  const ref=reference(o),{p,edge:estimate,gamma}=ref;
  const {order,neff}=estimate;
  const data={p,order,neff,gamma,estimate,variants:[]},rows=[];
  function add(name,seed){
    const {stack}=seed,x=centers(stack),ds=gaps(stack);
    const peak=seed.target?Math.max(...seed.target):1;
    const target=seed.target?.map(a=>a/peak)??null;
    const predicted=seed.predicted??predictEnvelope(p,o.lambda,stack,estimate);
    if([...predicted,...(target||[])].some(a=>!Number.isFinite(a)))
      throw Error('These amplitudes cannot be resolved. Check the target width and spacer limits.');
    const levels=envelopeLevels(p,o.lambda,stack,neff);
    const rms=target?envelopeRms(predicted,target):null;
    data.variants.push({...seed,name,x,target,predicted,levels,rms});
    for(let i=0;i<o.n;i++){
      rows.push({profile:name,polarization:p.pol,wavelength_nm:o.lambda,film_index:p.nh,spacer_index:p.nl,
        d2_nm:p.d2,d3_nm:p.d3,gap_order:order,dimer_neff:neff,gamma_per_nm:gamma,
        dimer:i+1,centre_um:x[i],target_amplitude:target?.[i]??null,predicted_amplitude:predicted[i],
        next_spacer_nm:ds[i]??null,left_end_nm:stack[0].thickness,right_end_nm:stack.at(-1).thickness,
        ...(o.task==='family'?{dimer_D_fs_per_nm_cm:data.D}:{}),
        ...(data.theory?{power_exponent:o.power,log_exponent:o.logPower,offset_dimers:o.offset,
          min_nm:o.min,max_nm:o.max,tail:data.theory.regime,finite_power:data.theory.summable,
          limiting_band:data.theory.band,infinite_BIC:data.theory.bic}:{})});
    }
  }
  switch(o.task){
    case 'apodization':
      add('Prescribed spacers',{stack:o.stack});
      break;
    case 'inverse':{
      const seed=inverseFromEdge(p,o.n,o.lambda,estimate,o.target,o.min,o.max,o.stack);
      add('Dimer amplitudes',{...seed,limited:seed.outside});
      break;
    }
    case 'profile':
      add('Field envelope',physicalSeed(o,ref));
      break;
    case 'family':
      if(!(o.profiles?.length>=2&&o.profiles.length<=5))throw Error('Choose two to five profiles.');
      data.D=dimerSpectrum(p,order,[o.lambda])[0].D;
      o.profiles.forEach((shape,i)=>add(`Profile ${i+1} (${shape.kind})`,physicalSeed({...o,...shape},ref)));
      break;
    case 'algebraic':{
      if(!(o.power>0&&o.logPower>=0&&o.offset>0))throw Error('Use positive p and offset, and nonnegative q.');
      const t=data.theory=classifyTail(o,ref);
      const target=Array.from({length:o.n},(_,i)=>Math.exp(logTail(i,o.power,o.logPower,o.offset)));
      add('First dimers of the infinite sequence',{stack:t.stack,target,limited:t.clipped});
      break;
    }
    default:throw Error('This tool has no single-edge envelope prediction.');
  }
  return {data,rows};
}

function tailReport(t,plot){
  const behavior={power:'algebraic decay',exponential:'exponential decay',constant:'constant amplitude',growing:'exponential growth'};
  const spectrum={interior:'inside a band',gap:'inside a gap',threshold:'at or near a band edge'};
  const status=t.bic?'The ideal infinite continuation supports a bound state in the continuum. Extended Bloch waves in the limiting lattice have the same effective index.':
    t.summable?'The infinite field has finite transverse power.':'The total transverse power diverges. The infinite continuation therefore has no bound mode at this index.';
  return `<section><h2>Does the infinite tail confine the field?</h2>
    <p>With the spacing limits applied to every dimer, the spacers approach ${fmt(t.limit)} nm. This gives ${behavior[t.regime]}. The dimer index lies ${spectrum[t.band]} of the limiting lattice.</p>
    <p>${status}</p>
    ${plot('Tail of the infinite sequence','log₁₀(dimer number)','log₁₀(A / A₀)',[
      {color:'#0072b2',data:t.tail.map(v=>[Math.log10(1+v.m),v.log])}])}
    <p class="hint">The plot samples the first 1024 dimers. We test the infinite sum of squared amplitudes analytically. For the prescribed algebraic tail it converges when p &gt; ½, or when p = ½ and q &gt; ½. A spacing limit can change the asymptotic law.</p></section>`;
}

function profileReport(v,plot){
  const name=escapeText(v.name),ds=gaps(v.stack);
  const line=(y,color,dash=false)=>({data:y.map((a,i)=>[v.x[i],a]),color,dash,dots:!dash,continuous:true});
  const series=[line(v.predicted,'#0072b2')];
  if(v.target)series.push(line(v.target,'#b95200',true));
  const rows=v.x.map((z,i)=>[i+1,fmt(z),...(v.target?[fmt(v.target[i])]:[]),fmt(v.predicted[i]),fmt(ds[i])]);
  return `<section><h2>${name}</h2><div class="plot-grid"><div>
    ${plot(name,'Dimer centre z (µm)','Normalized peak amplitude',series)}
    <p>Blue points give the predicted amplitudes.${v.target?' The dashed line joins the requested samples. The RMS amplitude error is '+fmt(v.rms)+'.':''}</p>
    </div>${ds.length?`<div>${plot('Internal spacers','Dimer before spacer','Spacer thickness (nm)',[
      {data:ds.map((d,i)=>[i+1,d]),color:'#0072b2',dots:true,continuous:true}])}
      <p>${v.limited?('The spacing limits prevent an exact match at '+v.limited+' of '+ds.length+' internal spacers.'):'Each spacing runs from the last film of one dimer to the first film of the next.'}</p></div>`:''}</div>
    <details class="mode-criteria"><summary>Positions, amplitudes and spacings</summary>
    ${table(['Dimer','Centre (µm)',...(v.target?['Target']:[]),'Prediction','Next spacer (nm)'],rows)}
    <p>The left end layer is ${fmt(v.stack[0].thickness)} nm thick. If we truncate the sequence here, the right end layer is ${fmt(v.stack.at(-1).thickness)} nm thick.</p></details></section>`;
}

export function envelopeStageReport(o,result,plot){
  const {neff,gamma,p,variants,theory,D}=result.data;
  const family=o.task==='family',field=p.pol==='TE'?'H':'E';
  const scope=theory?'We apply the same spacing rule beyond the displayed dimers and test the resulting infinite tail below.':
    'These samples alone do not establish confinement over an infinite sequence. For example, continuing with a constant spacing smaller than the dimer gap gives a decaying tail. Adding a right boundary instead can change the index and the profile.';
  return `<section><h2>Field from the left boundary</h2>
    <p>At ${fmt(o.lambda)} nm, the ${p.pol} dimer resonance gives <strong>n<sub>eff</sub> = ${fmt(neff)}</strong>. Each point represents the peak |<i>${field}</i><sub>x</sub>| in one dimer, normalized to the largest displayed peak in that profile.</p>
    <p>The next dimer has a larger peak when the spacer is wider than the internal gap (${fmt(p.d3)} nm), and a smaller peak when it is narrower. The ratio between successive peaks is exp[γ(d<sub>1,m</sub> − d<sub>3</sub>)], where γ = ${fmt(1000*gamma)} µm⁻¹ is the field decay constant in the spacer. Both thicknesses in this expression are in µm.</p>
    <p>${scope}</p>
    ${family?`<p>All profiles use the same dimer.${D==null?' Its dispersion could not be resolved near this wavelength.':' Its local dispersion is '+fmt(D)+' fs/(nm cm).'} Each spacer sequence applies at the operating wavelength. ${o.referenceType==='finite'?'We choose the finite reference mode in the next calculation. ':''}The finite calculation checks the shared spectral targets and tolerances for each profile.</p>`:''}</section>
    ${variants.map(v=>profileReport(v,plot)).join('')}${theory?tailReport(theory,plot):''}`;
}
