import {period, spectrum, edges, traceK, profile} from './physics.js?v=9';
import {indicesAt, rangeOf} from './material-laws.js?v=57';

export const deltaOf = p => (p.d3 - p.d1) / (4 * period(p));

// Add the operating point to the grid so opening the panel never changes the design.
function grid(lo, hi, intervals, selected) {
  const values = Array.from({length: intervals + 1}, (_, i) => lo + (hi - lo) * i / intervals);
  const close = values.findIndex(v => Math.abs(v - selected) < 1e-10);
  if (close < 0) values.push(selected);
  else if (values[close] !== 0) values[close] = selected;
  return values.sort((a,b) => a - b);
}

export function phaseGrid(p) {
  const L = period(p), mid = (p.d1 + p.d3) / 2, lambda = L / p.f;
  const span = Math.min(mid - 10, 800 - mid) / (2 * L);
  const [min, max] = rangeOf(p.materials, p.linked);
  const low = Math.max(L / .85, min), high = Math.min(L / .08, max, Math.max(low * 2, 2.8 * lambda));
  if (!(span > 0)) throw Error('There is no room to vary the spacers at this period. Change a spacer thickness first.');
  if (!(low < high && lambda >= low - 1e-7 && lambda <= high + 1e-7))
    throw Error('Choose a wavelength inside the common material range and the supported frequency interval.');
  const delta = grid(-span, span, 60, deltaOf(p));
  const centre = delta.findIndex(v => Math.abs(v) < 1e-14);
  delta[centre] = 0;
  return {delta, lambda: grid(low, high, 40, lambda)};
}

export function phasePoint(p, delta, lambda) {
  const L = period(p), mid = (p.d1 + p.d3) / 2;
  let q;
  try {
    q = indicesAt({...p, d1: mid - 2*L*delta, d3: mid + 2*L*delta, f: L/lambda}, lambda);
  } catch {
    return {phase:'invalid'};
  }
  if (![q.nh,q.nl,q.nc].every(n => Number.isFinite(n) && n > 0) || q.nh <= q.nl)
    return {phase:'invalid'};
  const spec = spectrum(q,q.f), [first,second] = spec.bands;
  const closed = first?.l.k === 1 && second?.h.k === 1 && Math.abs(first.l.x - second.h.x) < 1e-9;
  const phase = closed ? 'closed' : first?.zak ?? 'partial';
  const gap = first?.l.k === 1 && !closed
    ? spec.gaps.find(g => g.h === first.l) : undefined;
  // Even if the lower gap edge lies outside real n_eff, a decaying solution
  // can still lie inside the part of the gap above the cladding light line.
  const mode = gap ? edges(q,q.f,{bands:spec.bands,gaps:[gap]})[0] : undefined;
  const width = closed ? 0 : gap?.l.k === 1 ? (gap.h.x - gap.l.x)/q.f : null;
  return {q, phase, bands:spec.bands.slice(0,2), gap, width, mode};
}

export function bandCurve(q, band) {
  // Cluster samples at both band edges, where dk_z/dn_eff can diverge.
  const points = Array.from({length:81}, (_,i) => {
    const x = band.l.x + (band.h.x-band.l.x) * (1-Math.cos(Math.PI*i/80))/2;
    const k = (i===0 ? band.l.k : i===80 ? band.h.k : undefined) ?? traceK(q,q.f,x);
    return [k,x/q.f];
  });
  // Each half is a separate line. A partial band need not reach k_z = 0.
  return [points.map(([k,n])=>[-k,n]), points];
}

export function parityFields({q,bands,phase}) {
  const first = bands?.[0];
  if (!first) return [];
  const endpoints = [first.h, first.l];
  // At a folded crossing either zone-edge parity is possible.
  if (phase === 'closed') endpoints.push(bands[1].h);
  return endpoints.filter(e=>e.parity).map(e=>({
    k:e.k, parity:e.parity, points:profile(q,q.f,e)
  }));
}
