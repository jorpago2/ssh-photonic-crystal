import {apodized} from './design-engine.js?v=3';
import {formatResult as fmt,readParameter,readParameterList,setParameter,setParameterList} from './parameter-input.js?v=2';

const $ = id => document.getElementById(id);
const value = id => readParameter($(id));
const round = x => Number(x.toPrecision(8));

export const goals = {
  dispersion: {
    title: 'Calculate mode dispersion', step: 'Wavelength sweep',
    description: 'Track the effective index, group index and chromatic dispersion of a guided mode.',
    hint: 'Choose a range that includes the operating wavelength. The solver tracks the mode in both directions. The refractive indices of the materials remain fixed.'
  },
  optimize: {
    title: 'Design for low dispersion', step: 'Dispersion target',
    description: 'Find dimer dimensions that reduce dispersion at one wavelength or across a band.',
    hint: 'The search varies the film thickness and the gap within each dimer over the ranges below. The spacing between dimers stays fixed.'
  },
  cutoff: {
    title: 'Track mode cutoff', step: 'Confinement criteria',
    description: 'Track the effective index relative to the cladding light line and follow the field near the edges.',
    hint: 'At cutoff, the effective index reaches the cladding index. The edge threshold tracks localization, so a mode can cross it and remain guided.'
  },
  disorder: {
    title: 'Assess fabrication tolerances', step: 'Fabrication errors',
    description: 'Estimate how fabrication errors in layer thickness or refractive index shift the effective index.',
    hint: 'Each sample represents one waveguide. The solver varies each layer independently within the specified tolerance. Reusing the seed reproduces the same variations.'
  },
  apodization: {
    title: 'Apodize the spacers', step: 'Spacer profile',
    description: 'Vary the spacing between dimers and inspect the resulting mode profiles.',
    hint: 'Choose how the spacer thickness varies along the stack. The film thickness and the gap within each dimer stay fixed.'
  },
  inverse: {
    title: 'Design a field envelope', step: 'Target envelope',
    description: 'Specify the amplitude at each dimer and estimate the spacers needed to produce that envelope.',
    hint: 'Enter one relative field amplitude per dimer, from left to right. The solver estimates the spacings from an isolated edge mode and then calculates the field in the finite waveguide.'
  },
  interface: {
    title: 'Introduce an interface or defect', step: 'Interface or defect',
    description: 'Reverse the dimerization or change one gap, then look for a mode localized inside the waveguide.',
    hint: 'Cells are numbered from the left. The drawing marks the interface or the modified gap.'
  }
};

function input(id, label, min, max, step = 'any', initial = '') {
  // Keep the text and its subscripts together inside the column layout.
  return `<label><span>${label}</span><input required type="number" id="${id}" min="${min}" ${max == null ? '' : 'max="'+max+'"'} step="${step}" value="${initial}"></label>`;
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
  <h3>Layer thicknesses (nm)</h3>
  <div class="design-controls">
    ${input('labD1','Intercell spacer d<sub>1</sub>',10,800)}
    ${input('labD2','Film d<sub>2</sub>',10,600)}
    ${input('labD3','Intracell gap d<sub>3</sub>',10,800)}
  </div>`;

const sweep = input('labStart','Start wavelength (nm)',1) + input('labEnd','End wavelength (nm)',1)
  + input('labPoints','Wavelength samples',9,201,1,41);
const limits = input('labMin','Minimum spacer d<sub>1</sub> (nm)',0) + input('labMax','Maximum spacer d<sub>1</sub> (nm)',0);
export const fields = {
  dispersion: sweep,
  cutoff: sweep + input('labThreshold','Edge fraction threshold (0–1)',0,1,'any',0.5)
    + '<p class="wide hint">The edge fraction compares the integrated field intensity in the first and last two periods with the total over the plotted profile, including the cladding. For four cells or fewer, the edge regions cover the whole stack.</p>',
  apodization: `<label class="wide">Spacer profile<select id="labKind">
    <option value="linear">Linear</option><option value="gaussian">Gaussian</option>
    <option value="uniform">Uniform</option><option value="manual">Custom values</option>
    </select></label>${limits}
    <label class="wide" hidden>Spacer thicknesses (nm)<textarea required id="labManual" rows="3"></textarea></label>
    <p class="wide hint" id="profileHelp"></p>`,
  inverse: `<label class="wide"><span id="targetLabel"></span><textarea required id="labTarget" rows="3"></textarea></label>
    ${limits}<p class="wide hint">These limits apply to the internal spacers. Each end layer keeps half the original spacer thickness, d<sub>1</sub>/2.</p>`,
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
  optimize: `<label>Objective<select id="labObjective"><option value="zero">Minimize |D| at λ</option>
    <option value="flat">Minimize RMS dispersion</option></select></label>
    ${input('labBand','Wavelength span (nm)',0,null,'any',100)}
    <p class="wide hint" id="bandHelp"></p>
    ${input('labD2min','Minimum film thickness d<sub>2</sub> (nm)',0)}${input('labD2max','Maximum film thickness d<sub>2</sub> (nm)',0)}
    ${input('labD3min','Minimum gap d<sub>3</sub> (nm)',0)}${input('labD3max','Maximum gap d<sub>3</sub> (nm)',0)}`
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
    labD2min:round(p.d2*.7), labD2max:round(p.d2*1.3),
    labD3min:round(p.d3*.7), labD3max:round(p.d3*1.3),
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
    const band = value('labBand'), h = round(Math.max(1,band/10));
    $('bandHelp').textContent = !(band>0) ? 'Enter a positive wavelength span.' :
      ($('labObjective').value==='flat'
        ? `The search samples five wavelengths from ${fmt(lambda-band/2)} to ${fmt(lambda+band/2)} nm.`
        : `The search targets ${fmt(lambda)} nm. The span sets the wavelength step for the derivative.`)
      + ` Dispersion is evaluated with a step of ${fmt(h)} nm.`;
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
    Object.assign(o,{objective:$('labObjective').value,band:value('labBand'),d2min:value('labD2min'),d2max:value('labD2max'),d3min:value('labD3min'),d3max:value('labD3max')});
    if (!(o.d2min>0 && o.d2max>o.d2min && o.d3min>0 && o.d3max>o.d3min)) throw Error('Each thickness range needs a positive minimum and a larger maximum.');
    const lowest=lambda-(o.objective==='flat'?o.band/2:0)-Math.max(1,o.band/10);
    if (!(o.band>0 && lowest>0)) throw Error('Choose a positive span small enough to keep all sampled wavelengths positive.');
  }
  return o;
}
