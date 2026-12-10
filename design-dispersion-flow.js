import {sampleIndices} from './design-materials.js?v=54';
import {amplitudeRatio} from './design-dimer.js?v=54';
import {formatResult as fmt} from './parameter-input.js?v=2';
import {axes} from './diagram.js?v=1';

export const spacingLabels={
  spacer:'Spacer thickness d₁ (nm)',
  periods:'Amplitude decay length (periods)',
  length:'Amplitude decay length (µm)',
  ratio:'Amplitude ratio per period |ζ|'
};

export function decayValue(c,d1,unit){
  const depth=1/(c.root.gamma*(c.root.limit-d1));
  if(unit==='periods')return depth;
  if(unit==='length')return depth*(d1+2*c.d2+c.d3)/1000;
  if(unit==='ratio')return amplitudeRatio(c.root,d1);
  return d1;
}

export function spacingFor(c,value,unit){
  const {gamma,limit}=c.root;
  if(!(value>0&&Number.isFinite(value)))throw Error('Enter a positive value.');
  let d1=value;
  if(unit==='periods')d1=limit-1/(value*gamma);
  if(unit==='length')d1=limit-(limit+2*c.d2+c.d3)/(1+1000*value*gamma);
  if(unit==='ratio'){
    if(value>=1)throw Error('The amplitude ratio must be less than one for the field to decay.');
    d1=limit+Math.log(value)/gamma;
  }
  if(Math.abs(d1-10)<1e-10)d1=10;
  if(!(d1>=10&&d1<=800&&d1<c.limit)){
    const low=decayValue(c,10,unit);
    throw Error(`The requested value gives d₁ = ${fmt(d1)} nm. Choose a value from ${fmt(low)} upwards that keeps 10 nm ≤ d₁ < ${fmt(c.limit)} nm.`);
  }
  return d1;
}

// A readable starting value, inside the open interval even for a very thin gap.
export function initialSpacing(c){
  const preferred=c.root.limit-1/c.root.gamma;
  const d=Math.round(preferred);
  return d>=10&&d<c.limit?d:(10+c.limit)/2;
}

export function spectrumCSV(o,c,d1){
  const localized=Number.isFinite(d1);
  const columns=['model','polarization','gap','n_film','n_spacer','n_cladding','d2_nm','d3_nm',
    'lambda_nm','n_eff','D_fs_per_nm_cm','target_D_fs_per_nm_cm','target_index_at_center','center_nm','d1_upper_exclusive_nm'];
  const extra={objective:o.task||'optimize'};
  if(o.task==='groupIndex')extra.target_group_index_at_center=o.target;
  if(o.task==='bandwidth')Object.assign(extra,{
    tolerance_fs_per_nm_cm:o.tolerance,search_window_nm:o.window,
    usable_bandwidth_nm:c.width,lower_nm:c.low,upper_nm:c.high
  });
  if(o.task==='zeros'){
    extra.search_radius_nm=o.window;
    o.targets.forEach((l,i)=>{
      extra['target_zero_'+(i+1)+'_nm']=l;
      extra['crossing_'+(i+1)+'_nm']=c.found[i];
    });
  }
  columns.push(...Object.keys(extra));
  if(c.ng!=null)columns.push('group_index');
  if(localized)columns.push('d1_nm','amplitude_ratio_magnitude','decay_periods','decay_um');
  const rows=c.samples.map(s=>{
    const {nh,nl}=sampleIndices(o.p,s.lambda);
    const row=[localized?'semi-infinite':'dimer',o.p.pol,c.order,nh,nl,nl,c.d2,c.d3,
      s.lambda,s.neff,s.D,o.targetD,o.task==='indexDesign'?o.target:o.targetIndex,o.lambda,c.limit,...Object.values(extra)];
    if(c.ng!=null)row.push(s.ng);
    if(localized)row.push(d1,...['ratio','periods','length'].map(u=>decayValue({...c,root:s.root},d1,u)));
    return row.join(',');
  });
  return [columns.join(','),...rows].join('\r\n')+'\r\n';
}

// Downstream joint envelope fitting accepts a constant dispersion target
// at the operating wavelength or over a band. Other objectives transfer
// the geometry without silently replacing the requested optical quantity.
export function reusableDispersion(o,c){
  const {p,task,...target}=o;
  const common={...target,pol:p.pol};
  if(task==='optimize')return common;
  if(task==='bandwidth')return {...common,objective:c.width>0?'band':'point',
    band:c.width,low:c.low,high:c.high,dispersionScale:o.tolerance};
  if(task==='zeros'&&o.targets.length===1&&o.targets[0]===o.lambda)
    return {...common,objective:'point',band:0,targetD:0};
  return undefined;
}

export function spectrumSummary(o,c){
  if(o.task==='indexDesign')return 'Effective index '+fmt(c.neff);
  if(o.task==='groupIndex')return 'Group index '+fmt(c.ng);
  if(o.task==='bandwidth')return 'Usable bandwidth '+fmt(c.width)+' nm';
  if(o.task==='zeros')return c.found.filter(Number.isFinite).length+' of '+o.targets.length+' requested crossings';
  return 'D = '+fmt(c.D)+' fs/(nm cm)';
}

export function dimerSketch(p){
  return `<div class="design-structure"><svg viewBox="0 0 340 164" role="img" aria-label="Two identical films of thickness d2 separated by the gap d3. The cladding and spacer have the same refractive index.">
    <rect x="14" y="46" width="312" height="46" fill="#e1eff8"/>
    <g fill="#285e87"><rect x="66" y="46" width="64" height="46"/><rect x="210" y="46" width="64" height="46"/></g>
    <path d="M66 40V24M130 40V24M210 40V24M274 40V24M66 31H274" stroke="#30455b" fill="none"/>
    <g text-anchor="middle" font-size="14" fill="#20354b"><text x="98" y="20">d₂</text><text x="170" y="20">d₃</text><text x="242" y="20">d₂</text>
      <text x="98" y="75" fill="white">Film</text><text x="170" y="75">Gap</text><text x="242" y="75" fill="white">Film</text></g>
    <g font-size="14" fill="#20354b"><text x="16" y="119">Film index = ${fmt(p.nh)}</text><text x="16" y="143">Spacer and cladding index = ${fmt(p.nl)}</text></g>
    ${axes(287,130,1.1)}</svg></div>
    <p>We solve the dimer resonance for each pair of thicknesses and follow its effective index with wavelength. Each branch gives its own dispersion curve.</p>
    <p>The spacing between dimers determines whether this field decays into the crystal. We choose it after fitting the spectrum.</p>`;
}

export const dispersionControls=`
  <div id="dispersionPath" hidden>
    <label>Starting model<select id="dispersionModel">
      <option value="matched">Semi-infinite, matched cladding</option>
      <option value="finite">Existing finite waveguide</option>
    </select></label>
    <p id="pathHint" class="hint"></p>
  </div>
  <div id="dimerChoice" hidden>
    <label>Resonance branch<select id="dimerSelect"></select></label>
    <p class="hint">The closest fit appears first. Gap 1 lies between the two highest-index bands.</p>
  </div>
  <div id="localizationControls" hidden>
    <label>Set the localization by<select id="spacingUnit">${Object.entries(spacingLabels).map(([v,s])=>`<option value="${v}">${s}</option>`).join('')}</select></label>
    <label><span id="spacingLabel"></span><input type="number" step="any" required id="spacingValue"></label>
    <p id="spacingHelp" class="hint"></p>
  </div>
  <div id="keepSpectrum" hidden>
    <p id="keepHint"></p>
    <button id="keepDesign" type="button"></button>
    <button id="exportSpectrum" type="button" class="link">Download CSV</button>
    <p class="hint">To reopen this calculation after reloading, save it in Projects. The CSV retains full precision.</p>
  </div>
  <p id="finiteDimensions" hidden></p>`;
