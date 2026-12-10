import {formatResult as fmt, readParameter} from './parameter-input.js?v=2';
import {period} from './physics.js?v=9';
import {rangeOf} from './material-laws.js?v=57';

// Each entry refers to an existing editor. The slider sends intentional edits
// through that editor, so changing the selection never rounds the model.
const controls = [
  ['d1','Intercell spacer d₁','nm'],
  ['d2','Film thickness d₂','nm'],
  ['d3','Intracell gap d₃','nm'],
  ['dimer','Dimerization Δ/Λ'],
  ['lambda','Wavelength λ','nm'],
  ['f','Normalized frequency Λ/λ'],
  ['nh','Film index'],
  ['nl','Spacer index'],
  ['nc','Cladding index'],
  ['cells','Number of cells N'],
];

// Keep the full allowed interval fixed throughout a drag. A layer edit
// changes Λ once for a spacer and twice for the two films in each cell.
export function tuningBounds(key, p, hold, min, max) {
  if (['d1','d2','d3'].includes(key)) {
    const L = period(p), copies = key === 'd2' ? 2 : 1;
    const [lo,hi] = hold === 'lambda'
      ? [.08 * L / p.f, .85 * L / p.f]
      : rangeOf(p.materials,p.linked).map(w => w * p.f);
    min = Math.max(min, Math.ceil(p[key] + (lo - L) / copies - 1e-8));
    max = Math.min(max, Math.floor(p[key] + (hi - L) / copies + 1e-8));
  }
  if (key === 'nh') min = Math.max(min,(Math.floor(p.nl * 1000) + 1) / 1000);
  if (key === 'nl') max = Math.min(max,(Math.ceil(p.nh * 1000) - 1) / 1000);
  return [min,max];
}

export function mountLiveTune(root) {
  const $ = id => document.getElementById(id);
  const select = $('tuneParameter'), slider = $('tuneSlider');
  const editor = k => $(k === 'dimer' ? 'slideDelta' : k === 'cells' ? k : 'r'+k);
  for (const [k,label] of controls) select.add(new Option(label,k));
  let state;
  function refresh() {
    if (!state || !root.open) return;
    const {p,hold,finite,neff} = state;
    for (const option of select.options) {
      const k = option.value;
      option.disabled = editor(k).disabled || (k === 'cells' && !finite);
      option.hidden = k === 'cells' && !finite;
    }
    if (select.selectedOptions[0].disabled) select.value = 'd1';
    const key = select.value, source = editor(key);
    const [,label,unit] = controls[select.selectedIndex];
    const [min,max] = tuningBounds(key,p,hold,+source.min,+source.max);
    const value = readParameter($(key === 'dimer' || key === 'cells' ? key : 'n'+key));
    const shown = fmt(value) + (unit ? ' '+unit : '');
    slider.disabled = min >= max;
    slider.min = min;
    slider.max = Math.max(min,max);
    slider.step = source.step || '1';
    slider.value = value;
    slider.setAttribute('aria-label',label);
    slider.setAttribute('aria-valuetext',shown);
    $('tuneValue').value = shown;
    const fixed = ['d1','d2','d3'].includes(key) ? hold : '';
    const lambda = 'λ = '+fmt(period(p)/p.f)+' nm'+(fixed === 'lambda' ? ' (fixed)' : '');
    const freq = 'Λ/λ = '+fmt(p.f)+(fixed === 'f' ? ' (fixed)' : '');
    $('tuneContext').textContent = lambda+', '+freq+
      (key === 'dimer' ? ', Λ fixed' : '')+
      (Number.isFinite(neff) ? '. Effective index '+fmt(neff)+'.' : '. No field selected.');
    $('tuneError').textContent = slider.disabled ? 'No other value is available at this step size.' : '';
  }
  root.addEventListener('toggle',refresh);
  select.onchange = refresh;
  slider.oninput = () => {
    const source = editor(select.value);
    source.value = slider.value;
    source.dispatchEvent(new Event(select.value === 'cells' ? 'change' : 'input',{bubbles:true}));
    if ($('error').textContent) $('tuneError').textContent = $('error').textContent;
  };
  return next => { state = next; refresh(); };
}
