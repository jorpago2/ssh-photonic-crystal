import {targetRange,toleranceNote} from './design-toolkit.js?v=34';
import {measuredEnvelope, envelopeRms} from './design-envelope.js?v=37';
import {formatResult as fmt} from './parameter-input.js?v=2';

const points = values => values.map((y, i) => [i + 1, y]);
const escapeText = text => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function table(headings, rows) {
  return `<div class="stage-scroll"><table class="stage-table"><thead><tr>
    ${headings.map(h => `<th scope="col">${h}</th>`).join('')}
    </tr></thead><tbody>${rows.map(([label, ...cells]) =>
      `<tr><th scope="row">${label}</th>${cells.map(x => `<td>${x}</td>`).join('')}</tr>`
    ).join('')}</tbody></table></div>`;
}

function legend(series) {
  return `<div class="legend">${series.map(s =>
    `<span class="key"><svg width="29" height="14" viewBox="0 0 29 14" aria-hidden="true">
      ${s.pointsOnly ? '' : `<path d="M1 7H28" stroke="${s.color}" stroke-width="2" ${s.dash ? 'stroke-dasharray="6 4"' : ''}/>`}
      ${s.dots || s.pointsOnly ? `<circle cx="14" cy="7" r="3.6" fill="${s.color}"/>` : ''}
    </svg> ${s.label}</span>`).join('')}</div>`;
}

function rule(inverse) {
  const formula = inverse
    ? String.raw`d_{1,m}=d_1+\frac{1}{\gamma}\ln\!\left(\frac{A_{m+1}}{|\zeta|A_m}\right)`
    : String.raw`\frac{A_{m+1}}{A_m}=|\zeta|\exp[\gamma(d_{1,m}-d_1)]`;
  return `<details class="mode-criteria"><summary>How the spacer sets the amplitude ratio</summary>
    <p>With identical dimers and matched cladding, the isolated edge solution has the same field shape in each dimer. The spacer width <i>d</i><sub>1,m</sub> sets the ratio of the peak amplitudes in dimers <i>m</i> and <i>m</i> + 1.</p>
    <div class="formula">${globalThis.katex.renderToString(formula, {displayMode:true})}</div>
    <p>Here ζ is the cell factor at the reference spacing <i>d</i><sub>1</sub>. The field decay constant in the spacer is
    ${globalThis.katex.renderToString(String.raw`\gamma=(2\pi/\lambda)\sqrt{n_{\mathrm{eff}}^2-n_\ell^2}`)} at the isolated edge index. A wider spacer increases the amplitude ratio. A ratio above one means the field grows towards the next dimer.</p>
    <p>The prediction enforces the left boundary condition. In a finite waveguide the field must also decay in the right cladding, so the two ends can couple and the envelope can change.</p></details>`;
}

function spacers(result, o) {
  const {stack, workflow, requested} = result;
  const widths = stack.filter(a => a.kind === 'spacer').map(a => a.thickness);
  const rows = widths.slice(1, -1).map((d, i) => {
    const row = [`${i + 1}–${i + 2}`];
    if (requested) {
      const clipped = requested[i] < o.min || requested[i] > o.max;
      row.push(fmt(requested[i]), fmt(workflow.initialSpacers[i]) + (clipped ? ' (clipped)' : ''));
    }
    return [...row, fmt(d)];
  });
  const headings = requested ? ['Dimers', 'From target (nm)', 'Within limits (nm)', 'Final (nm)'] : ['Dimers', 'Spacing (nm)'];
  return `<details class="mode-criteria"><summary>Spacer thicknesses${result.outside ? ` (${result.outside} clipped initially)` : ''}</summary>
    ${rows.length ? table(headings, rows) : ''}
    <p>The physical end layers are ${fmt(widths[0])} nm on the left and ${fmt(widths.at(-1))} nm on the right.</p></details>`;
}

function spectralReport(result, o) {
  if (!result.joint || !o.spectral) return '';
  const {before, after, reason} = result.joint, s = o.spectral;
  const band = s.objective === 'band' || s.objective === 'flat';
  const heading = o.joint ? 'Dimer adjustment and the spectral target' : 'Dispersion with the new spacers';
  const note = reason ? `<p class="stage-note">${escapeText(reason)}</p>` : '';
  if (!before && !after) return `<section><h2>Previous spectral target</h2>${note}</section>`;
  const range = targetRange(s);
  const units = 'fs/(nm cm)';
  const target = `The previous target was <i>D</i> = ${fmt(s.targetD)} ${units} ${range}.${s.targetIndex == null ? '' :
    ` The target effective index was ${fmt(s.targetIndex)} at ${fmt(o.lambda)} nm.`}`;
  const columns = o.joint ? [before, after] : [before];
  const row = (label, key) => [label, ...columns.map(c => fmt(c?.[key]))];
  const rows = [
    row('Film thickness <i>d</i><sub>2</sub> (nm)', 'd2'),
    row('Dimer gap <i>d</i><sub>3</sub> (nm)', 'd3'),
    row('Effective index', 'neff'),
    row(`<i>D</i> at ${fmt(o.lambda)} nm (${units})`, 'D'),
    row(`${s.tolerance ? 'Maximum' : band ? 'RMS' : 'Absolute'} dispersion error (${units})`, 'score'),
    row('RMS amplitude error', 'rms')
  ];
  return `<section><h2>${heading}</h2><p>${target}</p>
    ${table(o.joint ? ['Quantity', 'Before', 'After'] : ['Quantity', 'Finite waveguide'], rows)}
    ${o.joint ? '<p class="stage-note">We keep the spacers fixed and vary the film thickness and dimer gap. The search balances the errors relative to their chosen scales, so one error can increase while the combined error falls.</p>' : ''}
    ${toleranceNote(s,after)}${note}</section>`;
}

export function envelopeResults(result, o, plot) {
  const {workflow, selected, refinement, joint} = result;
  if (!workflow?.predicted) return '';
  const inverse = o.task === 'inverse';
  const actual = measuredEnvelope(selected.field, result.stack);
  const component = o.p.pol === 'TM' ? 'E' : 'H';
  const series = [{label:inverse ? 'Initial edge prediction' : 'Isolated edge prediction', data:points(workflow.predicted), color:'#b95200'}];
  let summary;
  if (inverse) {
    const max = Math.max(...result.target), target = result.target.map(x => x / max);
    const adjusted = !!refinement || !!(o.joint && joint?.after);
    if (result.outside) series.push({label:'Target', data:points(target), color:'#242f3a', dash:true});
    else Object.assign(series[0], {label:'Target and initial edge prediction', dash:true});
    if (adjusted) series.push({label:'Initial finite mode', data:points(workflow.initialEnvelope), color:'#845798', pointsOnly:true});
    const rows = [
      ['Isolated edge prediction', fmt(result.edgeIndex), result.outside ? fmt(envelopeRms(workflow.predicted, target)) : '0'],
      [adjusted ? 'Initial finite mode' : 'Finite mode', fmt(workflow.initialIndex), fmt(envelopeRms(workflow.initialEnvelope, target))]
    ];
    if (adjusted) rows.push(['Final finite mode', fmt(selected.neff), fmt(envelopeRms(actual, target))]);
    const clipping = result.outside
      ? `The initial prediction uses the allowed spacer widths. ${result.outside} of ${result.requested.length} spacings required by the target fell outside ${fmt(o.min)}–${fmt(o.max)} nm.`
      : 'All initial spacers fit the allowed range. The isolated edge prediction therefore follows the target.';
    const branch = refinement && o.preliminary ? `<p class="stage-note">We adjusted the internal spacers while following the selected finite mode (order ${selected.level}).</p>`
      : refinement ? `<p class="stage-note">We varied only the internal spacers in the envelope fit and considered the guided branches on either side of the isolated edge index. ${refinement.initialLevel === selected.level
      ? `Mode ${selected.level} remained selected.`
      : `Mode ${selected.level} replaced mode ${refinement.initialLevel} because it gave a smaller RMS amplitude error.`}</p>` : '';
    summary = `${table(['Design', 'n<sub>eff</sub>', 'RMS amplitude error'], rows)}
      <p class="stage-note">${clipping}</p>${branch}`;
  } else {
    summary = `<p class="stage-note">The RMS difference between the finite mode and the isolated edge prediction is <strong>${fmt(envelopeRms(actual, workflow.predicted))}</strong>. The right boundary can change the field distribution even when the cladding and spacer indices match.</p>`;
  }
  series.push({label:series.some(s => s.pointsOnly) ? 'Final finite mode' : 'Finite mode', data:points(actual), color:'#0072b2', dots:true});
  return `<section><h2>${inverse ? 'Target and calculated envelope' : 'Field envelope across the dimers'}</h2>
    ${plot('Peak field magnitude in each dimer', 'Dimer number', 'Normalized peak amplitude', series)}
    ${legend(series)}
    <p class="stage-note">We normalize the peak |${component}<sub>x</sub>| in each dimer to the largest peak in that profile.</p>
    ${summary}${rule(inverse)}${spacers(result, o)}</section>${spectralReport(result, o)}`;
}
