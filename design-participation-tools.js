import {finiteCheck,finiteReport} from './design-finite-check.js?v=54';
import {fmt,input,table,value,$,escapeText} from './design-toolkit.js?v=34';
import {curvature,distribution,envelopeOverlap,fieldParts,filmSlope,intensity,moments,resonance,response,sameWidth,sampledEnvelope,spectrum,tailForWidth} from './design-participation.js?v=54';
import {perturbedEdge} from './design-trim.js?v=54';
import {axes} from './diagram.js?v=1';

const blue='#0072b2',orange='#af4b00',units='fs/(nm cm)';
const eq=tex=>`<div class="wind-equation">${globalThis.katex?.renderToString(tex,{displayMode:true})??tex}</div>`;
const key='<p class="study-key"><span>Periodic reference</span><span>Apodized stack</span></p>';
const line=(data,i)=>({data,color:i?orange:blue,dash:!!i});
const chart=(plot,title,x,y,lines,stack)=>`<div><h3>${title}</h3>${plot(title,x,y,lines,stack)}</div>`;
const grid=(...blocks)=>'<div class="plot-grid">'+blocks.join('')+'</div>';
const info=(title,text)=>`<details class="mode-criteria"><summary>${title}</summary>${text}</details>`;
const commonFields=input('plateau','Initial spacers equal to d₃',0,40,8,1)+
  '<label class="wide">Custom initial spacers (nm, optional)<textarea id="prefixNm" rows="2" placeholder="For example, 300 500 540 400"></textarea></label>'+
  '<p class="wide hint">A list overrides the count above. Separate up to 40 values with spaces or commas. After this sequence, d₁ repeats indefinitely.</p>'+
  input('showDimers','Dimers shown in the plots',10,100,36,1);
const errors=input('filmRms','Film thickness rms error (nm)',0,20,1)+input('sharedVariance','Common fraction of error variance (0–1)',0,1,0)+
  '<p class="wide hint">Both films in a dimer share the same thickness error. Zero common variance gives independent errors between dimers. At one, all dimers have the same error.</p>';
const finiteFields=`<label class="wide design-check"><input id="checkFinite" type="checkbox">Check a finite waveguide</label>
  <div id="finiteSettings" class="wide" hidden>
    ${input('checkCount','Complete dimers',8,80,40,1)}
    <label>Fabrication errors<select id="checkDraws">
      <option value="0">Linear estimate only</option>
      <option value="32">Linear estimate and 32 random samples</option>
      <option value="128">Linear estimate and 128 random samples</option>
      <option value="256">Linear estimate and 256 random samples</option>
    </select></label>
    <p class="hint">We terminate each stack with one extra film and solve for the guided mode with matched cladding on both sides. Each random sample uses the same thickness errors in both designs.</p>
  </div>`;
const read=()=>({plateau:value('plateau'),manual:$('prefixNm').value.trim(),shown:value('showDimers'),
  sigma:$('filmRms')?value('filmRms'):1,common:$('sharedVariance')?value('sharedVariance'):0});
function spacers(o){
  if(!Number.isInteger(o.plateau)||o.plateau<0||o.plateau>40||!Number.isInteger(o.shown)||o.shown<10||o.shown>100)
    throw Error('Use 0–40 initial spacers and show 10–100 dimers.');
  const ds=o.manual?o.manual.split(/[\s,;]+/).map(Number):Array(o.plateau).fill(o.p.d3);
  if(ds.length>40||ds.some(d=>!(d>=10&&d<=800)))throw Error('Use up to 40 spacer thicknesses between 10 and 800 nm.');
  return ds;
}
function profile(root,seq,tail,shown){
  const s=distribution(root,seq,tail);
  return {...s,samples:sampledEnvelope(s,shown)};
}
function compare(o,spec=null){
  const prefix=spacers(o),root=spec?.roots[2]??resonance(o,o.lambda),m=moments(root),shown=o.shown;
  if(spec&&!(o.sigma>=0&&o.common>=0&&o.common<=1))throw Error('Check the error magnitude and common fraction.');
  const evaluate=(seq,tail)=>spec?response(spec,seq,tail,o.sigma,o.common,shown):profile(root,seq,tail,shown);
  const b=evaluate(prefix,o.p.d1),match=sameWidth(root,b.count);
  const equalWidth=match!=null&&match>=10&&match<=800;
  const a=evaluate([],equalWidth?match:o.p.d1);
  const designs=[a,b].map(s=>({...s,width:m.widthPerDimer*s.count,
    cladding:m.claddingScale*s.w[0]*Math.exp(-root.gamma*s.tail)}));
  const meta={lambda_nm:o.lambda,polarization:o.p.pol,material:o.material,n_film:o.p.nh,n_spacer:o.p.nl,
    d2_nm:o.p.d2,d3_nm:o.p.d3,neff:root.neff,film_power_fraction:m.filmFraction,...(spec?{D_fs_nm_cm:spec.D}:{})};
  const rows=designs.flatMap((s,i)=>s.samples.map(x=>({...meta,design:i?'apodized':'periodic',tail_nm:s.tail,
    prefix_nm:s.prefix.join(' '),spacer_after_nm:s.prefix[x.m-1]??s.tail,participation:s.count,width_um:s.width,cladding_fraction:s.cladding,
    ...(spec?{sigma_nm:o.sigma,common_variance:o.common,sigma_neff:s.sigmaN,sigma_D:s.sigmaD,dn_per_nm:x.dn,dD_per_nm:x.dD}:{}),
    dimer:x.m,relative_amplitude:x.envelope,weight:x.w,film_pair_power_fraction:m.filmFraction*x.w})));
  return {p:o.p,lambda:o.lambda,material:o.material,root,m,D:spec?.D,designs,equalWidth,rows,meta};
}

function direct(spec,s,j){
  const delta=.02,changes=Array(j+1).fill(0);
  const slopes=spec.roots.map(r=>{
    const solve=sign=>{
      changes[j]=sign*delta;
      return perturbedEdge({...r.p,d1:s.tail},r.l,changes,s.prefix,r.neff);
    };
    const a=solve(-1),b=solve(1);
    return a==null||b==null?null:(b-a)/(2*delta);
  });
  return {dn:slopes[2],dD:slopes.includes(null)?null:curvature(spec.l,slopes)};
}

export function sensitivities(o){
  const spec=spectrum(o),r=compare(o,spec),[a,b]=r.designs;
  r.checks=r.designs.map((s,i)=>[...new Set([0,Math.min(5,s.samples.length-1),Math.min(10,s.samples.length-1),Math.min(18,s.samples.length-1)])].map(j=>{
    const check=direct(spec,s,j);
    const row=r.rows[i*s.samples.length+j];
    row.TMM_dn=check.dn;row.TMM_dD=check.dD;
    return {m:j+1,...check};
  }));
  // A plateau and its repeating tail are the only free variables in this search.
  r.candidates=[];
  for(let m=0;m<=40;m++){
    // Keep an admissible input plateau exactly, even when the inverse
    // width equation is ill-conditioned for strongly localized fields.
    const entered=m===b.prefix.length&&b.prefix.every(d=>d===o.p.d3)&&b.tail>=10&&b.tail<=800;
    const tail=entered?b.tail:tailForWidth(r.root,b.count,m);
    if(tail==null)continue;
    const s=response(spec,Array(m).fill(o.p.d3),tail,o.sigma,o.common,0);
    r.candidates.push({plateau:m,tail,sigmaD:s.sigmaD});
  }
  r.best=r.candidates.slice().sort((x,y)=>x.sigmaD-y.sigmaD)[0];
  r.change=a.sigmaD>0?100*(b.sigmaD/a.sigmaD-1):null;
  r.rows=r.rows.map(x=>({record:'local response',...x}));
  r.rows.push(...r.candidates.map(c=>({record:'equal-width search',...r.meta,plateau:c.plateau,tail_nm:c.tail,
    width_um:b.width,sigma_nm:o.sigma,common_variance:o.common,sigma_D:c.sigmaD})));
  if(o.checkFinite){
    try{
      r.finite=finiteCheck(o,r);
      r.rows.push(...r.finite.rows.map(x=>({record:'finite waveguide',...r.meta,...x})));
    }catch(error){r.finiteError=error.message;}
  }
  return r;
}

function profilePlot(plot,r,s,title,xDomain){
  const {p,root}=r,{b,left,right,gap}=fieldParts(root),g=root.gamma;
  const data=[],stack=[],N=s.samples.length;
  let z=0;
  const add=(thickness,kind,fn)=>{
    for(let i=0;i<64;i++)data.push([(z+thickness*i/64)/1000,fn(thickness*i/64)]);
    stack.push({kind,thickness:thickness/1000});z+=thickness;
  };
  for(let i=-100;i<0;i++){
    const x=xDomain[0]*1000*(-i/100);
    data.push([x/1000,Math.sqrt(s.w[0])*Math.exp(g*(x-s.tail/2))]);
  }
  add(s.tail/2,'spacer',x=>Math.sqrt(s.w[0])*Math.exp(g*(x-s.tail/2)));
  for(let j=0;j<N;j++){
    const A=(-1)**j*Math.sqrt(intensity(s,j)),d=s.prefix[j]??s.tail;
    add(p.d2,'film',x=>A*left(x));
    add(p.d3,'spacer',x=>A*gap(x));
    add(p.d2,'film',x=>A*right(p.d2-x));
    add(d,'spacer',x=>A*b*Math.exp(g*x));
  }
  data.push([z/1000,(-1)**N*Math.sqrt(intensity(s,N))]);
  // Every dimer has the same local field shape. Normalize to the maximum
  // over the entire waveguide even if it is outside the displayed window.
  let localPeak=1;
  for(let i=0;i<=64;i++)localPeak=Math.max(localPeak,Math.abs(left(p.d2*i/64)),Math.abs(right(p.d2*i/64)));
  const scale=localPeak*Math.sqrt(Math.max(...s.w));
  return chart(plot,title,'Position z (µm)','Normalized '+(p.pol==='TE'?'H_x':'E_x'),
    [{color:s===r.designs[0]?blue:orange,xDomain,data:data.map(([x,v])=>[x,v/scale])}],stack);
}
function profiles(plot,r){
  const N=r.designs[0].samples.length;
  const end=s=>s.samples.reduce((z,_,j)=>z+2*r.p.d2+r.p.d3+(s.prefix[j]??s.tail),s.tail/2);
  const max=Math.max(...r.designs.map(end)),xDomain=[-Math.min(4/r.root.gamma,.12*max)/1000,max/1000];
  return grid(...r.designs.map((s,i)=>profilePlot(plot,r,s,i?'Apodized field':'Periodic reference field',xDomain)))+
    `<div class="field-key"><svg viewBox="-20 -32 60 50" role="img" aria-label="Propagation along y and layers along z">${axes(0,0)}</svg><p class="hint">Both plots show the first ${N} dimers on the same spatial scale. Shading marks the films. Each trace stops after the last displayed spacer, but both stacks continue indefinitely. We normalize each field to its peak over the full waveguide.${r.designs[1].peak>N?' The apodized peak lies beyond the displayed range at dimer '+r.designs[1].peak+'.':''}</p></div>`;
}
function paired(plot,r,title,y,k){
  return chart(plot,title,'Dimer number',y,r.designs.flatMap((s,i)=>{
    const lines=[line(s.samples.map(x=>[x.m,x[k]]),i)];
    if(r.checks&&['dn','dD'].includes(k))lines.push({...line(r.checks[i].map(x=>[x.m,x[k]]),i),pointsOnly:true});
    return lines;
  }));
}
function intro(r){
  const [a,b]=r.designs;
  const seq=b.prefix.length===0?'All spacers repeat.':b.prefix.every(d=>d===r.p.d3)?
    `The first ${b.prefix.length} internal spacers equal d₃, so the first ${b.prefix.length+1} dimers have equal entrance amplitudes in magnitude.`:
    `The first ${b.prefix.length} spacers follow the specified sequence.`;
  return `<p>${seq} The repeating tail uses ${fmt(b.tail)} nm spacers. ${r.equalWidth?
    `We set the periodic reference spacing to ${fmt(a.tail)} nm to match the effective width at ${fmt(r.lambda)} nm.`:
    'No periodic spacing between 10 and 800 nm gives this width. We use the tail spacing as the reference, so the widths may differ.'}</p>
    <p>Both stacks have the same dimer resonance. At ${fmt(r.lambda)} nm, n<sub>eff</sub> = ${fmt(r.root.neff)}${r.D==null?'':' and D '+(Math.abs(r.D)<1e-6?'≈ 0':'= '+fmt(r.D))+' '+units}.</p>`;
}
function metrics(r,noise){
  const [a,b]=r.designs,row=(name,f)=>[name,fmt(f(a)),fmt(f(b))];
  return table(['At '+fmt(r.lambda)+' nm','Periodic','Apodized'],[
    row('Effective width (µm)',s=>s.width),row('Effective number of dimers',s=>s.count),
    row('Power in all films (%)',()=>100*r.m.filmFraction),row('Power in the left cladding (%)',s=>100*s.cladding),
    ...(noise?[row('σ(n<sub>eff</sub>)',s=>s.sigmaN),row('σ(D) ['+units+']',s=>s.sigmaD)]:[])
  ]);
}
const derivation=()=>info('Why does the effective width factorize?',String.raw`
  <p>Let Aₘ be the scalar field just before dimer m. We write φ₁ for the field inside one dimer with unit entrance amplitude. We use q = 1 for the squared field and q = 2 for its fourth power. Its exit amplitude is b = −exp(−γd₃), where γ is the cladding field decay constant.</p>
  ${eq('A_{m+1}=A_m b\\exp(\\gamma d_{1,m}),\\qquad w_m=|A_m|^2/\\sum_j|A_j|^2.')}
  <p>In spacer m, the integral of the field magnitude raised to power 2q is the difference of the two endpoint values of that power divided by 2qγ. Summing over spacers and including the left cladding cancels the intermediate boundary terms.</p>
  ${eq('C_q=\\int_{\\rm dimer}|\\phi_1|^{2q}dz+\\frac{1-|b|^{2q}}{2q\\gamma}')}
  ${eq('\\int |\\phi|^{2q}dz=C_q\\sum_m |A_m|^{2q},\\quad w_{\\rm eff}=\\frac{C_1^2}{C_2}N_{\\rm part},\\quad N_{\\rm part}=\\frac{1}{\\sum_m w_m^2}.')}
  <p>Only the participation number changes with the spacers. The width uses the scalar field. For power we weight the squared field by 1 for E<sub>x</sub> or by 1/n² for H<sub>x</sub>. All films share one material, so the same amplitude sum cancels in their fraction of total guided power. A fixed spatial region, such as the exterior cladding alone, need not retain its power.</p>
  <p>The integral identity is exact for this matched, lossless, semi-infinite model. We integrate one dimer numerically and sum the infinite periodic tail geometrically.</p>`);
const noiseProof=()=>info('How does a thickness error change dispersion?',`
  <p>Let hₘ be the common film thickness in dimer m and S the index derivative when all films change together. At resonance the dimer matrix is diagonal in the growing and decaying spacer basis. A local perturbation mixes these components. Propagating the unwanted component back to the boundary weights its contribution by the squared entrance amplitude. A uniform change fixes the normalization.</p>
  ${eq('\\partial_{h_m}n_e=S w_m,\\qquad K_m=\\partial_{h_m}D=-\\frac{\\lambda}{c}\\frac{d^2}{d\\lambda^2}(S w_m).')}
  <p>The wavelength derivatives act on the weights as well as on S. This is why matching the index variance and the width at one wavelength can still leave different dispersion tolerances.</p>
  ${eq('\\sigma_D^2=\\sigma_h^2[(1-f)\\sum_m K_m^2+f(\\sum_m K_m)^2].')}
  <p>Here f is the common fraction of the variance. For independent errors, σ²(n<sub>eff</sub>) = σ²<sub>h</sub>S²/N<sub>part</sub>. Thus σ²(n<sub>eff</sub>) times the scalar effective width is independent of apodization at fixed dimer. A uniform bias gives the same shift for every profile.</p>
  <p>These are first-order predictions for a simple guided branch. The model omits the far boundary, lateral confinement and scattering along the propagation direction. We differentiate in wavelength on five points spaced by 0.1% of the centre wavelength. We sum the repeating tail geometrically, so the number of dimers displayed does not affect the predicted sensitivity.</p>`);

function noiseReport(r,o,plot){
  const best=r.best,change=r.change;
  const title=change==null?'No dispersion variation in the reference':Math.abs(change)<.001?'Both profiles have the same predicted dispersion sensitivity':
    `The apodized profile gives ${fmt(Math.abs(change))}% ${change<0?'lower':'higher'} rms dispersion error`;
  const ranked=best?`<h2>Which plateau gives the smallest error at this width?</h2>
    <p>Among the feasible designs with 0–40 initial spacers equal to d₃ and a repeating tail between 10 and 800 nm, the lowest predicted σ(D) is <strong>${fmt(best.sigmaD)} ${units}</strong>. This design uses ${best.plateau} initial spacers of thickness d₃, followed by ${fmt(best.tail)} nm spacers.</p>
    ${table(['Initial spacers','Tail (nm)','σ(D) ['+units+']'],r.candidates.map(c=>[c.plateau,fmt(c.tail),fmt(c.sigmaD)]))}
    <p class="hint">The search holds the apodized width fixed at the centre wavelength. It covers this family only. Several designs can tie, particularly for a uniform error.</p>`:
    '<p>No plateau with an allowed periodic tail matches the requested width.</p>';
  const missing=r.checks.flat().filter(x=>x.dD==null).length;
  return `<section class="target-result"><h2>${title}</h2>${intro(r)}
    <p>We assume ${fmt(o.sigma)} nm rms film errors, with ${fmt(100*o.common)}% of their variance common to all dimers. These estimates are linear in the error magnitude.</p>
    ${metrics(r,true)}</section>
    ${r.finite?finiteReport(r.finite):r.finiteError?'<section><h2>Finite calculation unavailable</h2><p>'+escapeText(r.finiteError)+'</p></section>':''}
    <section>${key}
    ${grid(paired(plot,r,'Index response to a local thickness error','Index change per nm','dn'),
      paired(plot,r,'Dispersion response to a local thickness error','∂D/∂h (fs/(nm² cm))','dD'))}
    <p>Curves give the analytical prediction. Dots show separate transfer-matrix calculations with both films of one dimer changed by ±0.02 nm. ${missing?missing+' local dispersion checks could not be resolved.':''}</p>
    ${grid(paired(plot,r,'Entrance field','Relative magnitude','envelope'),paired(plot,r,'Relative index sensitivity','Weight','w'))}
    ${noiseProof()}${derivation()}</section><section>${ranked}</section>`;
}

function widthReport(r,o,plot){
  const values=Array.from({length:61},(_,i)=>{
    const d=10+(Math.min(800,r.p.d3*.995)-10)*i/60;
    const N=distribution(r.root,[],d).count;
    return {d,width:N*r.m.widthPerDimer,error:o.sigma*Math.abs(filmSlope(r.root))*Math.sqrt(o.common+(1-o.common)/N)};
  });
  const point=r.designs[1];
  return `<section class="target-result"><h2>How much does spreading the field reduce index fluctuations?</h2>${intro(r)}
    <p>At this wavelength the effective width is ${fmt(r.m.widthPerDimer)} µm times the effective number of dimers. Independent thickness errors average down as the field spreads. The common part remains.</p>${metrics(r,true)}</section>
    <section>${grid(chart(plot,'Periodic spacer and effective width','Spacer (nm)','Width (µm)',[line(values.map(x=>[x.d,x.width]),0)]),
      chart(plot,'Index tolerance at fixed dimer','Width (µm)','Rms index error',[line(values.map(x=>[x.width,x.error]),0),{color:orange,pointsOnly:true,continuous:true,data:[[point.width,point.sigmaN]]}]))}
    <p>The blue curve varies the periodic spacer. The orange point marks the chosen apodization at ${fmt(o.sigma)} nm rms thickness error and ${fmt(100*o.common)}% shared variance.</p>
    ${profiles(plot,r)}${derivation()}${noiseProof()}</section>`;
}

function powerReport(r,o,plot){
  const [a,b]=r.designs,film=r.m.filmFraction;
  const shares=s=>[100*film,100*(1-film-s.cladding),100*s.cladding];
  return `<section class="target-result"><h2>${fmt(100*film)}% of the guided power lies in the films for both profiles</h2>${intro(r)}
    <p>Redistributing the field changes which films carry the power. The total fraction in the high-index material stays fixed for any normalizable spacer sequence in this model.</p>
    ${table(['Power at '+fmt(r.lambda)+' nm','Periodic (%)','Apodized (%)'],['All films','Low-index layers inside the stack','Exterior cladding'].map((name,i)=>[name,fmt(shares(a)[i]),fmt(shares(b)[i])]))}
    <p class="hint">We place the cladding boundary half a repeating spacer before the first film. Its position matters when separating two regions of the same low-index material.</p></section>
    <section>${profiles(plot,r)}${key}
    ${grid(chart(plot,'Power in each pair of films','Dimer number','Guided power (%)',r.designs.map((s,i)=>line(s.samples.map(x=>[x.m,100*film*x.w]),i))),
      chart(plot,'Power accumulated in the films','Last dimer included','Guided power (%)',r.designs.map((s,i)=>{
        let total=0;return line(s.samples.map(x=>[x.m,total+=100*film*x.w]),i);
      })))}
    <p>Each cumulative curve approaches ${fmt(100*film)}% as we include more dimers. A coating, a change in the dimer itself or a second boundary can change this result.</p>${derivation()}</section>`;
}

export function chromatic(o){
  const centre=resonance(o,o.lambda),s=profile(centre,spacers(o),o.p.d1,o.shown),rows=[];
  if(!(o.span>0&&o.span<2*o.lambda&&o.minOverlap>0&&o.minOverlap<=1))throw Error('Choose a positive wavelength interval and a minimum overlap between zero and one.');
  for(let i=-40;i<=40;i++){
    const l=o.lambda+i*o.span/80;
    try{
      const root=resonance(o,l),v=distribution(root,s.prefix,s.tail),m=moments(root);
      const overlap=root.gamma===centre.gamma?1:envelopeOverlap(s,v);
      rows.push({lambda_nm:l,n_film:root.p.nh,n_spacer:root.p.nl,neff:root.neff,gamma_per_nm:root.gamma,exponent:root.gamma/centre.gamma,
        overlap,width_um:m.widthPerDimer*v.count,peak_dimer:v.peak,peak_dimers:v.peaks.join(' ')});
    }catch{rows.push({lambda_nm:l,neff:null,gamma_per_nm:null,exponent:null,overlap:null,width_um:null,peak_dimer:null,peak_dimers:null});}
  }
  let lo=40,hi=40;
  const pass=x=>x?.overlap!=null&&(o.minOverlap===1?x.gamma_per_nm===centre.gamma:x.overlap>=o.minOverlap);
  while(pass(rows[lo-1]))lo--;
  while(pass(rows[hi+1]))hi++;
  const valid=rows.filter(x=>x.overlap!=null);
  return {p:o.p,lambda:o.lambda,profile:s,rows:rows.map((x,i)=>({...x,material:o.material,polarization:o.p.pol,d2_nm:o.p.d2,d3_nm:o.p.d3,
      tail_nm:s.tail,prefix_nm:s.prefix.join(' '),reference_nm:o.lambda,minimum_overlap:o.minOverlap,in_band:i>=lo&&i<=hi})),
    lo:rows[lo].lambda_nm,hi:rows[hi].lambda_nm,missing:rows.length-valid.length,ends:[valid[0],valid.at(-1)]};
}

function peakLocations(peaks){
  const ranges=[];
  for(let i=0;i<peaks.length;i++){
    const a=peaks[i];
    while(peaks[i+1]===peaks[i]+1)i++;
    ranges.push(a===peaks[i]?String(a):a+'–'+peaks[i]);
  }
  return new Intl.ListFormat('en').format(ranges);
}
function overlapPercent(x){
  return x<1&&fmt(100*x)==='100'?'100% − '+fmt(100*(1-x))+'%':fmt(100*x)+'%';
}
function chromaticReport(r,o,plot){
  const s=r.profile,waves=[r.ends[0],r.rows[40],r.ends[1]].filter((x,i,a)=>a.findIndex(y=>y.lambda_nm===x.lambda_nm)===i);
  const mismatch=x=>x==null?null:100*(1-x);
  const lines=waves.map((w,i)=>({color:[blue,orange,'#72549e'][i],dash:i===1,dots:i===2,continuous:true,
    data:s.samples.map(x=>[x.m,x.envelope**w.exponent])}));
  return `<section class="target-result"><h2>The envelope peak stays in place across the band</h2>
    <p>${s.peaks.length===1?'The envelope peaks at dimer '+s.peak:'Dimers '+peakLocations(s.peaks)+' share the maximum'}. The envelope can broaden or narrow, but the ordering of its sampled magnitudes stays fixed while this branch is guided.${s.peaks.at(-1)>s.samples.length?' Increase the displayed dimer count to see all maxima.':''}</p>
    <p>The squared envelope overlap with ${fmt(o.lambda)} nm meets the ${overlapPercent(o.minOverlap)} threshold ${r.lo===r.hi?'only at <strong>'+fmt(r.lo)+' nm</strong> in the connected interval':'from <strong>'+fmt(r.lo)+' to '+fmt(r.hi)+' nm</strong>'} on the sampled grid. ${r.missing?r.missing+' wavelengths had no resolved guided reference.':''}</p></section>
    <section>${grid(chart(plot,'Field at the dimer entrances','Dimer number','Relative magnitude',lines),
      chart(plot,'Envelope mismatch across the band','Wavelength (nm)','Mismatch (%)',[line(r.rows.map(x=>[x.lambda_nm,mismatch(x.overlap)]),0),line([[r.rows[0].lambda_nm,mismatch(o.minOverlap)],[r.rows.at(-1).lambda_nm,mismatch(o.minOverlap)]],1)]))}
    ${table(['Envelope','λ (nm)','γ / γ₀','Width (µm)','Squared overlap'],waves.map((w,i)=>[['Blue','Dashed orange','Purple dots'][i],fmt(w.lambda_nm),fmt(w.exponent),fmt(w.width_um),overlapPercent(w.overlap)]))}
    <p>Mismatch is one minus the squared overlap, expressed as a percentage. The dashed line marks the maximum allowed mismatch. We compare normalized magnitudes at corresponding dimers, including the infinite tail. Full optical coupling also depends on the field inside the layers, polarization and phase.</p>
    <h3>Which profiles can stay unchanged?</h3>
    ${eq('\\frac{|A_m(\\lambda)|}{|A_1(\\lambda)|}=\\left[\\frac{|A_m(\\lambda_0)|}{|A_1(\\lambda_0)|}\\right]^{\\gamma(\\lambda)/\\gamma(\\lambda_0)}')}
    <p>Every spacer contributes the same wavelength factor γ to the logarithm of the amplitude ratio. A flat section therefore remains flat. An unequal pair retains exactly the same ratio at two wavelengths only if γ is the same at both. A nonzero, perfectly flat infinite tail would have infinite power.</p>
    ${derivation()}</section>`;
}

function tool(title,description,method,run,report,fields='',readMore=()=>({})){
  return {title,description,method,run,report,scope:'uniform',skipMode:true,step:'Spacer sequence',
    hint:'We use the first guided dimer resonance of a semi-infinite multilayer with matched cladding.',
    route:[{title:'Dimer and periodic tail',hint:'The dimer sets the spectrum. Choose d₁ below d₃ so the field decays in the repeating tail.',parts:['operating','materials','layers']},
      {title:'Shape the field',hint:'We change a finite number of spacers near the left boundary. The first dimer starts after half a tail spacer.',parts:['all']}],
    fields:commonFields+fields,read:()=>({...read(),...readMore()})};
}
const first='We solve the matched dimer resonance and propagate its field through the specified spacers.';
const reference='We choose a periodic reference with the same scalar effective width whenever the required spacing is available.';
export const participationTools={
  sensitivity:{...tool('Reduce dispersion sensitivity','Compare thickness tolerances at the same nominal dispersion and width. Search for a less sensitive spacer profile.',
    [first,reference,'We differentiate the local index response in wavelength, check selected dimers by transfer matrices and rank equal-width plateaus.'],sensitivities,noiseReport,errors+finiteFields,
    ()=>({checkFinite:$('checkFinite').checked,finiteN:value('checkCount'),draws:Number($('checkDraws').value)})),
    refresh(){
      const show=$('checkFinite').checked;
      $('finiteSettings').hidden=!show;
      $('checkCount').disabled=$('checkDraws').disabled=!show;
    }},
  widthLaw:tool('Relate mode width to fabrication tolerance','Predict the effective width and the index fluctuations caused by independent and correlated film errors.',
    [first,reference,'We integrate one dimer and use the exact intensity sums to predict the width and first-order index variance.'],o=>compare(o,spectrum(o)),widthReport,errors),
  materialPower:tool('Redistribute guided power','Change where the field peaks and calculate the power in each dimer, the cladding and the two materials.',
    [first,reference,'We integrate longitudinal power, including both tails, and separate spatial confinement from the total power in the films.'],compare,powerReport),
  chromatic:tool('Keep a field envelope across a band','Find the wavelength interval over which a prescribed envelope keeps its shape and determine whether its peak moves.',
    [first,'The cladding decay constant sets how the same spacings reshape the field at each wavelength.','We compare normalized entrance amplitudes on 81 wavelengths and retain the connected interval around the design point.'],
    chromatic,chromaticReport,input('shapeBand','Full wavelength span (nm)',.01,null,80)+input('shapeOverlap','Minimum squared envelope overlap',.01,1,.99),
    ()=>({span:value('shapeBand'),minOverlap:value('shapeOverlap')}))
};
