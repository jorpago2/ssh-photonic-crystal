import {apodized} from './design-engine.js?v=5';
import {formatResult as fmt,readParameter,readParameterList,setParameter,setParameterList} from './parameter-input.js?v=2';

const $ = id => document.getElementById(id);
const value = id => readParameter($(id));
const round = x => Number(x.toPrecision(8));

export const groups = [
  {title:'Dispersion and guidance', tools:['dispersion','optimize','cutoff']},
  {title:'Field profile and localization', tools:['apodization','inverse','interface']},
  {title:'Fabrication tolerances', tools:['disorder']}
];

export const goals = {
  dispersion: {
    title:'Calculate mode dispersion', step:'Wavelength sweep',
    description:'Follow the effective index, group index and dispersion as the wavelength changes.',
    hint:'Include the operating wavelength in the sweep.',
    method:'We follow the mode towards shorter and longer wavelengths by comparing field profiles. The slope of the effective index gives the group index, and its curvature gives the dispersion. Material indices stay fixed.',
    mode:'Choose the guided mode at the operating wavelength. Its field provides the starting point for the sweep.'
  },
  optimize: {
    title:'Design for a target dispersion', step:'Dispersion target',
    description:'Set a normal, zero or anomalous dispersion target at one wavelength or across a band.',
    hint:'Choose the target and the dimensions you can fabricate.',
    method:'We scan the film thickness and the gap within each dimer, then refine the search around the closest match. The spacing between dimers and all material indices stay fixed, so the calculated dispersion comes from the waveguide geometry.',
    mode:'Choose the mode to design for. As the dimensions change, we keep its mode order and check the overlap of the field profiles after scaling them to the same width.'
  },
  cutoff: {
    title:'Track guidance and cutoff', step:'Confinement criteria',
    description:'Check when a mode approaches cutoff or spreads away from the edges.',
    hint:'Choose the wavelength range and the fraction of the field you want near the edges.',
    method:'We follow the mode by field overlap. At guidance cutoff, its effective index reaches the cladding index. Separately, we track how much of the squared field lies near the edges. A mode can cross the chosen threshold and remain guided.',
    mode:'Choose the mode to track. The solver follows guided solutions only, so losing the branch does not by itself establish cutoff.'
  },
  apodization: {
    title:'Apodize the spacers', step:'Spacer profile',
    description:'Set the spacing between dimers and inspect the resulting field.',
    hint:'Choose how the spacer thickness varies from left to right.',
    method:'Changing the spacers changes the coupling between neighbouring dimers. We keep the dimers identical and solve the full finite stack to see where each mode is concentrated.',
    mode:'These modes belong to the modified stack. Select a mode to see how its field follows the spacer profile.'
  },
  inverse: {
    title:'Design a field envelope', step:'Target envelope',
    description:'Specify the field amplitude at each dimer and find the required spacings.',
    hint:'Enter one positive relative amplitude per dimer, from left to right.',
    method:'For an isolated edge mode, the ratio of successive amplitudes determines the spacer thickness between those dimers. We apply that relation to each pair, then solve the finite waveguide to check the envelope.',
    mode:'Choose a reference mode close to a semi-infinite edge solution. Coupling between the two ends of the finite waveguide can change the envelope.'
  },
  interface: {
    title:'Introduce an interface or defect', step:'Interface or defect',
    description:'Look for modes localized inside the waveguide.',
    hint:'Cells are numbered from the left. The drawing marks the change.',
    method:'We either swap the two gap widths on one side of an interface or change a single gap. We then solve the modified stack and compare its modes with the bands of the original crystal.',
    mode:'Look for a field peak near the marked position. A mode in a reference bandgap can also be localized at an outer edge.'
  },
  disorder: {
    title:'Estimate effective index shifts', step:'Fabrication errors',
    description:'Test how random errors in thickness or refractive index affect a selected mode.',
    hint:'Choose the parameter and its maximum deviation. Reusing the seed reproduces the same samples.',
    method:'For each waveguide, we draw an independent, uniformly distributed error for every layer. We match the resulting mode to the original field and record the change in effective index.',
    mode:'Select the unperturbed mode. Its effective index sets the zero of the shift plot.'
  }
};

function input(id, label, min, max, step = 'any', initial = '') {
  return `<label><span>${label}</span><input required type="number" id="${id}" ${min == null ? '' : 'min="'+min+'"'} ${max == null ? '' : 'max="'+max+'"'} step="${step}" value="${initial}"></label>`;
}

export const waveguideFields = `
  <div class="design-controls">
    <label>Polarization<select id="labPol" title="The field plot shows the x component of the magnetic field for TE and of the electric field for TM."><option value="TE">TE</option><option value="TM">TM</option></select></label>
    ${input('labLambda','Wavelength λ (nm)',1)}
    ${input('labN','Number of cells N',1,40,1)}
  </div>
  <h3>Refractive indices</h3>
  <div class="design-controls">
    ${input('labNh','Film n<sub>h</sub>',1,4.2)}
    ${input('labNl','Spacer n<sub>ℓ</sub>',1,4.2)}
    ${input('labNc','Cladding n<sub>c</sub>',1,4.2)}
  </div>
  <label class="design-check"><input id="labLinked" type="checkbox">Match cladding to spacer</label>
  <div id="uniformLayers"><h3>Layer thicknesses (nm)</h3>
  <div class="design-controls">
    ${input('labD1','Intercell spacer d<sub>1</sub>',10,800)}
    ${input('labD2','Film d<sub>2</sub>',10,600)}
    ${input('labD3','Intracell gap d<sub>3</sub>',10,800)}
  </div></div><div id="savedLayers" hidden></div>`;

const sweep = input('labStart','Start wavelength (nm)',1) + input('labEnd','End wavelength (nm)',1)
  + input('labPoints','Wavelength samples',9,201,1,41);
const limits = input('labMin','Minimum spacer d<sub>1</sub> (nm)',0) + input('labMax','Maximum spacer d<sub>1</sub> (nm)',0);
export const fields = {
  dispersion: sweep,
  cutoff: sweep + input('labThreshold','Edge fraction threshold (0–1)',0,1,'any',0.5)
    + '<p class="wide hint">The edge fraction compares the integrated field intensity in the first and last two cells with the total over the plotted profile, including the cladding. For four cells or fewer, the edge regions cover the whole stack.</p>',
  apodization: `<label class="wide">Spacer profile<select id="labKind">
    <option value="linear">Linear</option><option value="gaussian">Gaussian</option>
    <option value="uniform">Uniform</option><option value="manual">Custom values</option>
    </select></label>${limits}
    <label class="wide" hidden>Spacer thicknesses (nm)<textarea required id="labManual" rows="3"></textarea></label>
    <p class="wide hint" id="profileHelp"></p>`,
  inverse: `<label class="wide"><span id="targetLabel"></span><textarea required id="labTarget" rows="3"></textarea></label>
    ${limits}<p class="wide hint">These limits apply to the internal spacers. Both end layers retain their original thicknesses.</p>`,
  interface: `<label class="wide">Structure<select id="labInterface">
    <option value="domain">Reverse the dimerization</option><option value="defect">Change one intracell gap</option>
    </select></label>
    <label><span id="cellLabel"></span><input id="labCell" type="number" required min="1" step="1"></label>
    ${input('labDefect','Modified gap d<sub>3</sub> (nm)',0)}`,
  disorder: `<label>Parameter<select id="labDisorder"><option value="thickness">Layer thickness</option>
    <option value="index">Refractive index</option></select></label>
    ${input('labAmount','Maximum deviation (%)',0,30,'any',2)}
    ${input('labRealizations','Number of samples',1,100,1,10)}
    ${input('labSeed','Random seed',0,4294967295,1,42)}`,
  optimize: `${input('labTargetD','Target D [fs/(nm cm)]',null,null,'any',0)}
    <label>Wavelength range<select id="labObjective"><option value="point">Single wavelength</option>
    <option value="band">Wavelength band</option></select></label>
    <p class="wide hint" id="signHelp">Use positive D for anomalous dispersion, negative D for normal dispersion or zero for a zero-dispersion target.</p>
    ${input('labBand','Full bandwidth (nm)',0,null,'any',100)}
    <p class="wide hint" id="bandHelp" aria-live="polite"></p>
    <h3 class="wide">Dimer dimensions</h3>
    ${input('labD2min','Minimum film thickness d<sub>2</sub> (nm)',10,600)}${input('labD2max','Maximum film thickness d<sub>2</sub> (nm)',10,600)}
    ${input('labD3min','Minimum gap d<sub>3</sub> (nm)',10,800)}${input('labD3max','Maximum gap d<sub>3</sub> (nm)',10,800)}`
};

export function readGuide(base) {
  const p = {...base, pol:$('labPol').value, linked:$('labLinked').checked};
  for (const k of ['Nh','Nl','Nc','D1','D2','D3']) p[k.toLowerCase()] = value('lab'+k);
  if (p.linked) p.nc = p.nl;
  return {p, n:value('labN'), lambda:value('labLambda')};
}

export function updateDefaults(task, {p,n,lambda}) {
  const defaults = {
    labStart:round(lambda*.85), labEnd:round(lambda*1.15),
    labD2min:Math.max(10,round(p.d2*.7)), labD2max:Math.min(600,round(p.d2*1.3)),
    labD3min:Math.max(10,round(p.d3*.7)), labD3max:Math.min(800,round(p.d3*1.3)),
    labCell:Math.max(1,Math.floor(n/2)), labDefect:round(p.d3*1.25),
    labMin:task==='inverse'?10:round(p.d1*.7), labMax:task==='inverse'?800:round(p.d1*1.6),
    labManual:Array(n+1).fill(p.d1),
    labTarget:Array.from({length:n},(_,i)=>Number(Math.max(.001,Math.exp(-.06*i*i)).toFixed(3)))
  };
  for (const [id,v] of Object.entries(defaults)) {
    const el = $(id);
    if (!el || el.dataset.edited) continue;
    if (Array.isArray(v)) setParameterList(el,v);
    else setParameter(el,v);
  }
}

export function refreshOptions(task,{n,lambda}) {
  function visible(id,show) {
    $(id).closest('label').hidden = !show;
    $(id).disabled = !show;
  }
  if (task==='apodization') {
    const kind = $('labKind').value;
    for (const id of ['labMin','labMax']) visible(id,kind==='linear'||kind==='gaussian');
    visible('labManual',kind==='manual');
    $('profileHelp').textContent = {
      linear:'The specified spacings increase from left to right. Each end layer uses half of its specified spacing.',
      gaussian:'The widest spacers lie near the centre. The minimum sets the baseline of the Gaussian.',
      uniform:'The internal spacers keep the reference thickness. Each end layer is half as thick.',
      manual:`Enter ${n+1} positive values from left to right. The two end layers use half of the first and last values.`
    }[kind];
  }
  if (task==='inverse') $('targetLabel').textContent = `Target amplitudes (${n} positive values)`;
  if (task==='interface') {
    const defect = $('labInterface').value==='defect';
    visible('labDefect',defect);
    $('labCell').max = defect?n:n-1;
    $('cellLabel').textContent = defect?'Cell to modify':'Place interface after cell';
  }
  if (task==='optimize') {
    const across=$('labObjective').value==='band', band=value('labBand');
    visible('labBand',across);
    $('bandHelp').textContent = !across
      ? `At ${fmt(lambda)} nm, we minimize the absolute difference from the target. You can change this wavelength in step 1.`
      : !(band>0 && band<2*lambda) ? 'Enter a positive bandwidth that keeps both wavelengths positive.'
      : `The band extends from ${fmt(lambda-band/2)} to ${fmt(lambda+band/2)} nm, centred on ${fmt(lambda)} nm from step 1. We minimize the root-mean-square difference from the same target across the band.`;
  }
}

export function validateGuide(task,{p,n,lambda}) {
  if (!Number.isInteger(n)||n<1||n>40||!(lambda>0)) throw Error('Use 1–40 cells and a positive wavelength.');
  if (!(p.nh>Math.max(p.nl,p.nc))) throw Error('The film index must exceed both the spacer and cladding indices.');
  if (task==='inverse' && Math.abs(p.nc-p.nl)>1e-8) throw Error('Envelope design requires matching indices. Select “Match cladding to spacer” or enter equal values.');
  if (task==='inverse' && n<2) throw Error('Use at least two cells to design an internal spacer.');
}

export function readOptions(task,guide) {
  const o = {...guide,task}, {p,n,lambda} = guide;
  if (task==='dispersion'||task==='cutoff') {
    Object.assign(o,{start:value('labStart'),end:value('labEnd'),points:value('labPoints')});
    if (!(o.start<o.end && o.start<=lambda && lambda<=o.end)) throw Error(`The sweep must run from shorter to longer wavelengths and include ${fmt(lambda)} nm.`);
    if (task==='cutoff') o.threshold=value('labThreshold');
  }
  if (task==='apodization'||task==='inverse') Object.assign(o,{min:value('labMin'),max:value('labMax')});
  if (task==='apodization') {
    Object.assign(o,{kind:$('labKind').value,manual:readParameterList($('labManual'))});
    apodized(p,n,o.kind,o.min,o.max,o.manual);
  }
  if (task==='inverse') {
    o.target=readParameterList($('labTarget'));
    const a=o.target.split(/[\s,;]+/).filter(Boolean).map(Number);
    if (a.length!==n||a.some(x=>!Number.isFinite(x)||x<=0)) throw Error(`Enter ${n} positive amplitudes, one per dimer.`);
    if (!(o.min>0 && o.max>=o.min)) throw Error('Use positive spacer limits with the maximum at least as large as the minimum.');
  }
  if (task==='interface') {
    Object.assign(o,{interfaceKind:$('labInterface').value,cell:value('labCell'),defect:value('labDefect')});
    if (o.interfaceKind==='domain' && !(o.cell<n)) throw Error('Leave at least one cell on each side of the interface, or choose a single defect.');
    if (o.interfaceKind==='defect' && !(o.defect>0)) throw Error('The modified gap must be positive.');
  }
  if (task==='disorder') Object.assign(o,{disorderKind:$('labDisorder').value,amount:value('labAmount'),realizations:value('labRealizations'),seed:value('labSeed')});
  if (task==='optimize') {
    o.objective=$('labObjective').value;
    o.targetD=value('labTargetD');
    o.band=o.objective==='band'?value('labBand'):0;
    Object.assign(o,{d2min:value('labD2min'),d2max:value('labD2max'),d3min:value('labD3min'),d3max:value('labD3max')});
    if (!Number.isFinite(o.targetD)) throw Error('Enter a finite dispersion target.');
    if (!(o.d2max>o.d2min && o.d3max>o.d3min)) throw Error('Each maximum thickness must exceed its minimum.');
    if (o.objective==='band' && !(o.band>0 && o.band<2*lambda)) throw Error('Choose a positive bandwidth smaller than twice the centre wavelength.');
  }
  return o;
}
