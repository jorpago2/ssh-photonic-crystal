import {targetRange,toleranceNote} from './design-toolkit.js?v=34';

import {input,value,table,fmt,visible,$,escapeText} from './design-toolkit.js?v=34';
import {period} from './physics.js?v=9';
import {gaps,length,peakWidth,runProfile,runAlgebraic,logShape} from './design-profile-physics.js?v=54';
import {canTune,parseProfile,runOverlap} from './design-profile-overlap.js?v=54';

const check=(id,label,on=false)=>`<label class="wide design-check"><input id="${id}" type="checkbox" ${on?'checked':''}>${label}</label>`;
const limits=id=>input(id+'Min','Minimum spacer (nm)',0,null,10)+input(id+'Max','Maximum spacer (nm)',0,null,800);
const checked=id=>!$(id).disabled&&$(id).checked;
const positive=id=>{
  const x=value(id);
  if(!(x>0&&Number.isFinite(x)))throw Error('Use positive finite widths, scales and amplitudes.');
  return x;
};
function bounds(id) {
  const min=positive(id+'Min'),max=positive(id+'Max');
  if(max<min)throw Error('The maximum spacer must be at least as large as the minimum.');
  return {min,max};
}
const extent=g=>(g.stack?length(g.stack):period(g.p)*g.n)/1000;
const blue='#0072b2',orange='#b95200',purple='#7b5195';
const pair=(x,y)=>x.map((v,i)=>[v,y[i]]);
const samples=(a,b,n)=>Array.from({length:n},(_,i)=>a+(b-a)*i/(n-1));
const math=tex=>globalThis.katex.renderToString(tex,{throwOnError:false});
const formula=tex=>`<div class="formula">${math(tex)}</div>`;
const edgeMode='Select one of the two finite branches nearest the isolated edge index. The cladding and spacer indices must match.';
function spacerTable(stack,initial) {
  const base=initial&&gaps(initial);
  return `<details class="mode-criteria"><summary>Internal spacer thicknesses</summary>
    ${table(base?['Dimers','Initial (nm)','Final (nm)']:['Dimers','Width (nm)'],
      gaps(stack).map((d,i)=>[`${i+1}–${i+2}`,...(base?[fmt(base[i])]:[]),fmt(d)]))}
    <p>Both end layers retain their original thicknesses.</p></details>`;
}

function spectral(r,o) {
  if(!r.joint)return '';
  const {before,after,reason}=r.joint;
  const band=['band','flat'].includes(o.spectral.objective);
  const target=`The earlier target was ${fmt(o.spectral.targetD??0)} fs/(nm cm) ${targetRange(o.spectral)}.`+
    (o.spectral.targetIndex==null?'':` The target effective index was ${fmt(o.spectral.targetIndex)}.`);
  const row=(title,key)=>[title,...(o.joint?[before,after]:[before]).map(a=>fmt(a?.[key]))];
  return `<h3>Previous spectral target</h3><p>${target}</p>
    ${before||after?table(o.joint?['Quantity','Before dimer adjustment','After']:['Quantity','Finite result'],[
      row('Film thickness (nm)','d2'),row('Dimer gap (nm)','d3'),row('Effective index','neff'),
      row('Operating wavelength dispersion [fs/(nm cm)]','D'),row((o.spectral.tolerance?'Maximum':band?'RMS':'Absolute')+' dispersion error [fs/(nm cm)]','score'),
      row('RMS amplitude error','rms')]):''}
    ${o.joint?'<p class="stage-note">We keep the spacers fixed and adjust the dimer. A change is accepted only if it reduces the combined error after we resample the target at the new positions, or if the starting spectrum could not be tracked.</p>':''}
    ${toleranceNote(o.spectral,after)}
    ${reason?`<p class="stage-note">${escapeText(reason)}</p>`:''}`;
}

function shapeRule(o) {
  const rules={
    gaussian:'F=2^{-u^2}',exponential:'F=2^{-u}',super:'F=2^{-u^r}',
    algebraic:'F=[1+(2^{1/p}-1)u]^{-p}',
    double:'F=2^{-u_1^2}+b\\,2^{-u_2^2}'
  };
  return `<details class="mode-criteria"><summary>Target shape and spacer calculation</summary>
    <p>${math(rules[o.shape])}, where ${math('u=2|z-z_0|/w')} and <i>w</i> is the full width at half the peak amplitude.
    ${o.shape==='double'?'Each lobe uses its own centre. The weight b multiplies the second Gaussian before addition, so nearby lobes can shift or merge.':''}</p>
    <p>We use the peak field magnitude in each dimer and assign it to the centre of its internal gap. Increasing a spacer also moves the next dimer, so we solve both relations together.</p>
    ${formula('z_{m+1}=z_m+2d_2+d_3+d_{1,m}')}
    ${formula('F(z_{m+1})/F(z_m)=|\\zeta|e^{\\gamma(d_{1,m}-d_1)}')}
    <p>Here ζ is the reference cell factor and γ is the spacer decay constant. If several widths fit, we take the one closest to the preceding spacing. If the search finds no root, we use the sampled width with the smallest logarithmic ratio error.</p>
    <p>The prediction follows the left boundary condition. The right boundary changes the finite mode, so we recalculate the field and the physical sample positions at every adjustment.</p></details>`;
}
function targetCurve(o,x) {
  const z=samples(0,x.at(-1),301),peak=Math.max(...x.map(t=>logShape(o,t)));
  // Interpolation through the samples is less misleading for targets far
  // narrower than a dimer or centred outside the stack.
  const logs=z.map(t=>logShape(o,t));
  const centrePeak=Math.max(logShape(o,o.center),o.shape==='double'?logShape(o,o.second):-Infinity);
  if(Math.max(centrePeak,...logs)-peak>.3)return {sampled:true,data:x.map(t=>[t,Math.exp(logShape(o,t)-peak)])};
  return {sampled:false,data:z.map((t,i)=>[t,Math.exp(logs[i]-peak)])};
}
function profileReport(r,o,plot) {
  const s=r.seed;
  if(r.noDesign)return `<section><h2>Finite mode unavailable</h2><p>The predicted spacers did not give a resolved guided branch near the isolated index. A broader target or different spacing limits may help.</p>${spacerTable(s.stack)}</section>`;
  const curve=targetCurve(o,r.x);
  const chart=(title,target,x,y)=>plot(title,'Dimer centre z (µm)','Normalized amplitude',[
    {data:target,color:orange,dash:true},{data:pair(x,y),color:blue,dots:true,continuous:true}
  ]);
  const row=(label,x,y,error)=>{
    const a=peakWidth(x,y);
    return [label,fmt(a.peak),fmt(a.width),fmt(error)];
  };
  const error=Math.sqrt(s.target.reduce((sum,a,i)=>sum+(a-s.predicted[i])**2,0)/s.target.length);
  const branch=r.initial.level===r.selected.level?`The finite result follows mode ${r.selected.level}.`:
    `The fit switched from mode ${r.initial.level} to mode ${r.selected.level}, which better reproduced the target.`;
  const centres=o.shape==='double'?`centres at ${fmt(o.center)} and ${fmt(o.second)} µm`:`a centre at ${fmt(o.center)} µm`;
  return `<section><h2>Where the field is concentrated</h2>
    <p>The requested profile has ${centres} and an amplitude FWHM of ${fmt(o.width)} µm${o.shape==='double'?' per lobe':''}. The largest sampled field in the final mode is at <strong>${fmt(peakWidth(r.x,r.actual).peak)} µm</strong>.</p>
    <div class="plot-grid"><div><h3>Initial single-edge prediction</h3>
      ${chart('Initial envelope',targetCurve(o,s.x).data,s.x,s.predicted)}</div>
      <div><h3>Final finite mode</h3>${chart('Final envelope',curve.data,r.x,r.actual)}</div></div>
    <p class="stage-note">The dashed curve gives the target. Blue points give the peak magnitude in each dimer, plotted at its centre. Each profile is normalized to its largest sampled value.</p>
    ${curve.sampled?'<p class="stage-note"><strong>The final dimers miss the continuous peak.</strong> The dashed line joins the samples. A small error at those positions does not establish the requested peak location or width.</p>':''}
    ${table(['Profile','Peak z (µm)','Amplitude FWHM (µm)','RMS error'],[
      row('Target at final centres',r.x,r.target,0),row('Single edge',s.x,s.predicted,error),
      ...(o.refine||o.joint?[row('Initial finite mode',r.initial.x,r.initial.actual,r.initial.loss)]:[]),
      row('Final finite mode',r.x,r.actual,r.loss)])}
    <p class="stage-note">The width spans the interpolated half-amplitude crossings around the largest sampled peak. A dash means one crossing lies outside the sampled range. ${branch}</p>
    ${s.limited?`<p class="stage-note">For ${s.limited} of ${o.n-1} spacers, the initial search found no exact match within the limits.</p>`:''}
    ${shapeRule(o)}${spacerTable(r.stack,s.stack)}${spectral(r,o)}</section>`;
}

const profile={
  title:'Set the peak position and width',step:'Envelope in physical space',
  description:'Place one or two lobes and set their width in micrometres.',
  hint:'The origin is the left face of the stack. Width means full width at half the field amplitude.',
  mode:edgeMode,scope:'identical',next:'overlap',
  method:[
    'We prescribe an envelope in physical distance. Each spacer sets both the next amplitude ratio and the position of the next dimer.',
    'We solve for the spacers from left to right, then calculate the guided mode with both boundaries present.',
    'The optional finite fit adjusts the spacers while following the selected branch. We resample the target as the dimers move.'
  ],
  fields:'<label class="wide">Target envelope<select id="pfShape"><option value="gaussian">Gaussian</option><option value="exponential">Exponential</option><option value="super">Super-Gaussian</option><option value="algebraic">Power law</option><option value="double">Two Gaussian lobes</option></select></label>'+
    input('pfCentre','Centre z (µm)',0,null,2)+input('pfWidth','Amplitude FWHM (µm)',.0001,null,2)+
    input('pfOrder','Super-Gaussian exponent r',2,12,4)+input('pfExponent','Power-law exponent p',.02,20,1)+
    input('pfSecond','Second centre (µm)',0,null,3)+input('pfRatio','Second lobe amplitude weight b',.001,1000,.65)+
    '<p class="wide hint" id="pfPairNote">The lobes share one width. Their amplitudes add, so overlapping lobes can merge.</p>'+
    limits('pf')+check('pfRefine','Adjust spacers for the finite waveguide',true)+
    check('pfJoint','Also adjust the dimer toward the previous spectral target')+
    input('pfA','Amplitude error scale',0,null,.05)+input('pfD','Dispersion error scale [fs/(nm cm)]',0,null,1),
  defaults(g) {
    const L=extent(g);
    return {pfCentre:.4*L,pfWidth:.42*L,pfSecond:.75*L,pfD:g.spectral?.dispersionScale??1};
  },
  refresh(g) {
    const shape=$('pfShape').value;
    visible('pfOrder',shape==='super');visible('pfExponent',shape==='algebraic');
    visible('pfSecond',shape==='double');visible('pfRatio',shape==='double');
    $('pfPairNote').hidden=shape!=='double';
    visible('pfJoint',!!g.spectral);
    for(const id of ['pfA','pfD'])visible(id,checked('pfJoint'));
  },
  read(guide,isolated=false) {
    const shape=$('pfShape').value,joint=!isolated&&checked('pfJoint');
    const o={shape,center:value('pfCentre'),width:positive('pfWidth'),...bounds('pf'),refine:checked('pfRefine'),joint};
    if(shape==='double')Object.assign(o,{second:value('pfSecond'),ratio:positive('pfRatio')});
    if(shape==='super')o.order=positive('pfOrder');
    if(shape==='algebraic')o.exponent=positive('pfExponent');
    if(joint)Object.assign(o,{envelopeScale:positive('pfA'),jointDScale:positive('pfD')});
    return o;
  },
  run:runProfile,report:profileReport
};


function overlapReport(r,o,plot) {
  const overlap=r.overlap;
  const component=o.p.pol==='TM'?'E<sub>x</sub>':'H<sub>x</sub>';
  const series=[
    {data:r.selected.field.map(([z,a])=>[z/1000,a]),color:blue},
    {data:r.target.map(([z,a])=>[z+overlap.shift,a]),color:orange,dash:true}
  ];
  const complex=r.target.some(([,a,b])=>Math.abs(b)>1e-12);
  if(complex)series.push({data:r.target.map(([z,a,b])=>[z+overlap.shift,b]),color:purple});
  const row=(name,s)=>[name,fmt(s.shift),fmt(100*s.eta)];
  return `<section><h2>Coherent field overlap</h2>
    <p>The squared overlap of ${component} is <strong>${fmt(100*overlap.eta)}%</strong>. Opposite signs or different phases can cancel even when the intensity profiles look alike.</p>
    ${plot('Signed mode and complex comparison field','Transverse position z (µm)','Relative field',series)}
    <p class="stage-note">Blue shows the signed mode. The dashed curve gives the real part of the comparison field${complex?', and purple gives its imaginary part':''}. Each field is scaled to its own peak magnitude.</p>
    ${table(['Calculation','Applied shift (µm)','Squared overlap (%)'],[
      row('Original alignment',r.initial),...(o.align?[row('After translation',r.aligned)]:[]),
      ...(o.adjust?[row('After spacer search',overlap)]:[])])}
    ${o.adjust?spacerTable(r.stack,o.stack):''}
    <details class="mode-criteria"><summary>What the overlap measures</summary>
      ${formula('\\eta=\\frac{|\\int f^*(z)g(z)\\,dz|^2}{\\int|f|^2dz\\int|g|^2dz}')}
      <p>Here <i>f</i> is the signed guided field and <i>g</i> is the specified complex field. A positive shift moves <i>g</i> towards larger <i>z</i>. A common phase offset does not change the result.</p>
      <p>We integrate the linearly interpolated fields, including the evanescent tails. Pasted profiles are zero outside the supplied interval. This scalar similarity omits vector power normalization, reflections and scattering, so it cannot predict coupling efficiency on its own.</p></details></section>`;
}
const overlap={
  title:'Match a transverse field',step:'Comparison field',
  description:'Compare signed fields, including phase. Adjust their alignment or the internal spacers.',
  hint:'Use the same field component as the selected mode. Positions are measured from the left face in micrometres.',
  mode:'Select the finite mode whose full transverse field you want to match.',
  scope:'any',next:'dispersion',
  method:[
    'We use the signed field of the finite mode, including both cladding tails. The comparison field can be Gaussian or sampled at arbitrary positions.',
    'We integrate the complex field product and normalize both profiles. Relative phase and sign are retained.',
    'Optionally, we translate the comparison field and adjust internal spacers while tracking the same finite branch. The scalar overlap measures field similarity.'
  ],
  fields:'<label class="wide">Comparison field<select id="ovSource"><option value="gaussian">Gaussian with linear phase</option><option value="samples">Real or complex samples</option></select></label>'+
    input('ovCentre','Beam centre (µm)',null,null,0)+input('ovWidth','Amplitude FWHM (µm)',.0001,null,1)+
    input('ovSlope','Phase gradient (rad/µm)',null,null,0)+
    '<label class="wide">One row per sample, in increasing z order. Enter z (µm), real part and optional imaginary part.<textarea id="ovSamples" rows="5" required>0, 0, 0\n0.25, 1, 0\n0.5, 0, 0\n0.75, -1, 0\n1, 0, 0</textarea></label>'+
    check('ovAlign','Search for a lateral shift',true)+input('ovSpan','Maximum shift in either direction (µm)',0,null,1)+
    check('ovAdjust','Also adjust the internal spacers')+limits('ov'),
  defaults(g) {
    const ds=g.stack?gaps(g.stack):[];
    return {ovCentre:period(g.p)/2000,ovWidth:period(g.p)/1000,ovSpan:extent(g)/2,
      ovMin:Math.min(10,...ds),ovMax:Math.max(800,...ds)};
  },
  refresh(g) {
    const custom=$('ovSource').value==='samples';
    for(const id of ['ovCentre','ovWidth','ovSlope'])visible(id,!custom);
    visible('ovSamples',custom);visible('ovSpan',checked('ovAlign'));
    visible('ovAdjust',canTune(g));
    for(const id of ['ovMin','ovMax'])visible(id,checked('ovAdjust'));
  },
  read() {
    const source=$('ovSource').value,align=checked('ovAlign'),adjust=checked('ovAdjust');
    const o={source,align,adjust,span:align?positive('ovSpan'):0};
    if(source==='samples')o.samples=parseProfile($('ovSamples').value);
    else Object.assign(o,{center:value('ovCentre'),width:positive('ovWidth'),slope:value('ovSlope')});
    if(adjust)Object.assign(o,bounds('ov'));
    return o;
  },
  run:runOverlap,report:overlapReport
};

function tailReport(r,o,plot) {
  const t=r.theory;
  const labels={power:'Algebraic decay',exponential:'Exponential decay',constant:'Constant amplitude',growing:'Exponential growth'};
  const heading=t.bic?'Bound state in the limiting lattice band':
    !t.summable?'The infinite field has unbounded power':
    t.band==='gap'?'A bound mode in a gap':'A bound mode at a possible band edge';
  const band={interior:'Inside an allowed band',gap:'Inside a gap',threshold:'At or near a band edge'}[t.band];
  const summable=t.summable?'Finite':'Divergent';
  const statement=t.bic?
    'The ideal semi-infinite mode is a bound state in the continuum (BIC). Its power is finite even though the limiting crystal supports extended Bloch waves at the same effective index. The cladding field still decays.':
    !t.summable?'The field fails the finite-power condition, even though its effective index lies above the cladding index. A finite waveguide can still have a guided mode.':
    t.band==='gap'?'The limiting crystal has no extended Bloch wave at this index. The bound solution lies in a gap.':
    'The trace is too close to a band edge to identify an interior-band BIC. We report the finite-power result separately.';
  const plotTail=plot('Asymptotic decay of the semi-infinite field','log₁₀(dimer number)','log₁₀(A / A₀)',[
    {color:blue,data:t.tail.map(v=>[Math.log10(1+v.m),v.log])}
  ]);
  const finite=r.noDesign?'<p>The chosen finite branch could not be resolved. The classification above still applies to the stated infinite continuation.</p>':
    `${plot('Truncated waveguide and isolated edge','Dimer number','Normalized amplitude',[
      {color:orange,dash:true,data:r.predicted.map((a,i)=>[i+1,a])},
      {color:blue,dots:true,data:r.actual.map((a,i)=>[i+1,a])}])}
      <p class="stage-note">Blue points show the finite mode. The dashed curve is the single-edge prediction on the same dimers. Each profile is normalized separately. Truncation adds a second boundary, so this finite solution cannot establish a BIC.</p>`;
  return `<section><h2>${heading}</h2><p>${statement}</p>
    ${table(['Infinite continuation','Result'],[
      ['Isolated effective index',fmt(t.edgeIndex)],['Asymptotic envelope',labels[t.regime]],
      ['Total guided power',summable],['Limiting spacer (nm)',fmt(t.limit)],
      ['Half trace of the limiting cell',fmt(t.trace)],['Bloch spectrum',band]])}
    <p class="stage-note">${t.uniform?'The two gaps become equal, so the primitive cell contains one film. Using the doubled cell would fold the band and could hide the extended waves.':'The limiting cell contains both films.'}</p>
    ${t.regime!=='power'?'<p>The spacer limits change the infinite tail. The power-law test alone therefore does not apply.</p>':
      t.clipped?`<p>Clipping affects ${t.clipped} of the displayed spacers. It changes the initial profile but leaves the asymptotic exponents intact.</p>`:''}
    <div class="plot-grid"><div><h3>Infinite sequence, first 1024 dimers</h3>${plotTail}
      <p class="stage-note">A straight line on these logarithmic axes indicates a power law. We classify the tail analytically, without extrapolating the plot.</p></div>
      <div><h3>Finite waveguide with ${o.n} dimers</h3>${finite}</div></div>
    <details class="mode-criteria"><summary>How we test localization and the Bloch band</summary>
      <p>Starting at <i>m</i> = 0, we prescribe the following amplitude and apply the spacing limits at every dimer, including those beyond the finite sample.</p>
      ${formula('u=1+m/m_0,\\quad A_m=u^{-p}(1+\\ln u)^{-q}')}
      ${formula('d_{1,m}=d_*+\\ln(A_{m+1}/A_m)/\\gamma')}
      <p>The reference spacing for unit amplitude ratio is ${fmt(t.neutral)} nm. When the limiting spacing reaches this value from below, the tail follows the prescribed powers. The sum of squared amplitudes converges for <i>p</i> &gt; ½, or for <i>p</i> = ½ and <i>q</i> &gt; ½. A pure inverse square root therefore fails, although each sample tends to zero.</p>
      <p>For identical dimers, matched cladding and bounded spacers this sum determines whether the total transverse power is finite. We also evaluate the transfer matrix of the limiting primitive cell. A half trace strictly between −1 and 1 places the index inside a band of extended transverse waves.</p></details>
    ${spacerTable(t.stack)}</section>`;
}
const algebraic={
  title:'Test algebraic localization',step:'Infinite tail',
  description:'Design a power-law tail and test whether a bound mode lies inside a Bloch band.',
  hint:'The theoretical sequence extends indefinitely. The finite waveguide uses its first N dimers.',
  mode:edgeMode,scope:'identical',next:'cutoff',
  method:[
    'We prescribe an algebraic amplitude, optionally divided by a logarithmic factor. The isolated edge solution sets the required spacing at every dimer.',
    'We check whether the infinite field has finite power and whether the limiting crystal supports an extended Bloch wave at the same index.',
    'We then truncate the sequence and solve the finite waveguide. Only the infinite continuation can establish a bound state in the continuum here.'
  ],
  fields:'<p id="tailFormula" class="wide hint">For u = 1 + m/m₀, the amplitude is u<sup>−p</sup> (1 + ln u)<sup>−q</sup>. The first dimer has m = 0. Set q = 0 for a pure power law.</p>'+
    input('tailPower','Power-law exponent p',.001,20,1)+input('tailLog','Logarithmic exponent q',0,20,0)+
    input('tailOffset','Offset m₀ (dimers)',.001,10000,4)+limits('tail')+
    '<p id="tailLimit" class="wide hint">At p = 0.5, changing q from 0 to 1 can restore finite power. The spacer limits apply to the entire sequence.</p>',
  defaults:()=>({}),
  read:()=>({power:positive('tailPower'),logPower:value('tailLog'),offset:positive('tailOffset'),...bounds('tail')}),
  run:runAlgebraic,report:tailReport
};

export const tools={profile,overlap,algebraic};
