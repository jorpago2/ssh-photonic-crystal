import {designBranch, designDispersion, withDimer} from './design-engine.js?v=54';
import {measuredEnvelope, envelopeRms} from './design-envelope.js?v=1';
import {fieldStack, solveStack} from './design-physics.js';

// Keep the physical spacer profile. Only the two dimer dimensions may change.
export function recoverSpectrum(o, result) {
  const s = o.spectral;
  if (!s) return result;
  const {p, lambda} = o, {stack, selected, target} = result;
  const unchanged = (reason, before = null) =>
    ({...result, joint: {before, after: before, reason}});
  if (s.pol !== p.pol || s.lambda !== lambda)
    return unchanged('The previous target uses a different polarization or operating wavelength.');

  const band = s.objective === 'band' || s.objective === 'flat';
  const targetD = s.targetD ?? 0;
  const envelopeScale = o.envelopeScale ?? .05;
  const dispersionScale = o.jointDScale ?? s.dispersionScale ?? 1;
  const indexScale = s.indexScale ?? .001;
  if (![envelopeScale, dispersionScale, indexScale].every(x => Number.isFinite(x) && x > 0))
    throw Error('All error scales must be positive finite numbers.');

  const d2 = stack[1].thickness, d3 = stack[2].thickness;
  const length = stack.reduce((sum, a) => sum + a.thickness, 0);
  const searchCount = band ? 5 : 1, reportCount = band ? 17 : 1;
  function measure(q, layers, mode, count) {
    const {points, quality} = fieldStack(q, layers, lambda, mode.neff, {samples: 64});
    if (!(quality > .99999)) return null;
    const rms = envelopeRms(measuredEnvelope(points, layers), target);
    const centre = {...mode, lambda, field: points};
    const wavelengths=new Set([lambda]);
    if(band){
      const low=s.low??lambda-s.band/2,high=s.high??lambda+s.band/2;
      for(let i=0;i<count;i++)wavelengths.add(i===count-1?high:low+(high-low)*i/(count-1));
    }
    const values=[];
    for(const l of wavelengths){
      const branch=l===lambda?centre:designBranch(q,layers,l,centre);
      if(!branch)return null;
      const D=designDispersion(q,layers,l,branch);
      if(!Number.isFinite(D))return null;
      values.push(D);
    }
    const errors=values.map(D=>D-targetD);
    const score=s.tolerance?Math.max(...errors.map(Math.abs)):Math.hypot(...errors)/Math.sqrt(values.length);
    const indexError = s.targetIndex == null ? 0 : (mode.neff - s.targetIndex) / indexScale;
    const loss = Math.hypot(rms / envelopeScale, score / dispersionScale, indexError);
    const metrics = {d2: q.d2, d3: q.d3, neff: mode.neff, D: values[0], score, rms, loss, wavelengths:[...wavelengths]};
    return {metrics, selected: centre};
  }

  const before = measure({...p, d2, d3}, stack, selected, reportCount)?.metrics ?? null;
  const unavailable = 'The selected finite mode could not be tracked at all required wavelengths.';
  if (!o.joint) return unchanged(before ? null : unavailable, before);
  const limits2 = [s.d2min, s.d2max], limits3 = [s.d3min, s.d3max];
  const inside = (x, [a,b]) => a > 0 && a <= x && x <= b;
  if (!inside(d2, limits2) || !inside(d3, limits3))
    return unchanged('The current dimer lies outside the previous search limits.', before);

  // Follow the selected node count and check field overlap on the normalized
  // transverse coordinate. The search contracts around the best local pair.
  const tried = new Map();
  function trial(x, y) {
    const key = x + '/' + y;
    if (tried.has(key)) return tried.get(key);
    const q = {...p, d2: x, d3: y}, layers = withDimer(stack, x, y);
    const mode = designBranch(q, layers, lambda, selected, length);
    const value = mode && measure(q, layers, mode, searchCount)?.metrics;
    tried.set(key, value);
    return value;
  }
  const step = (x, [a,b]) => Math.min((b - a) / 8, .08 * x);
  let step2 = step(d2, limits2), step3 = step(d3, limits3);
  const clip = (x, [a,b]) => Math.max(a, Math.min(b, x));
  let best = trial(d2, d3);
  for (let pass = 0; pass < 8; pass++) {
    const centre = best ?? {d2,d3};
    for (const i of [-1,0,1]) for (const j of [-1,0,1]) {
      const x = clip(centre.d2 + i * step2, limits2);
      const y = clip(centre.d3 + j * step3, limits3);
      const candidate = trial(x, y);
      if (candidate && (!best || candidate.loss < best.loss)) best = candidate;
    }
    step2 /= 2;
    step3 /= 2;
  }

  // Re-solve the leading geometries with the mode selector's solver. This
  // excludes unresolved doublets and keeps the returned mode selectable.
  let after = before, updated = result, checked = 0;
  const ranked = [...tried.values()].filter(Boolean).sort((a,b) => a.loss - b.loss);
  for (const c of ranked) {
    if (c.d2 === d2 && c.d3 === d3) continue;
    const q = {...p, d2: c.d2, d3: c.d3}, layers = withDimer(stack, c.d2, c.d3);
    const all = solveStack(q, layers, lambda);
    const mode = all.find(m => m.level === selected.level);
    if (!mode) continue;
    const value = measure(q, layers, mode, reportCount);
    if (!value) continue;
    if (!after || value.metrics.loss < after.loss) {
      after = value.metrics;
      updated = {...result, stack: layers, selected: value.selected, modes: all.map(m => m.neff)};
    }
    if (++checked === 3) break;
  }
  const reason = !after ? unavailable : updated === result
    ? 'No nearby dimer reduced the combined error. The original dimensions were retained.'
    : before ? null : 'The starting mode could not be tracked at all required wavelengths.';
  return {...updated, joint: {before, after, reason}};
}
