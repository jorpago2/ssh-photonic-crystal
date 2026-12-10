import {fieldStack, nodeCount, solveStack} from './design-physics.js';

function checkDimers(p, stack) {
  const n = (stack.length - 1) / 4;
  if (Math.abs(p.nc - p.nl) > 1e-8)
    throw Error('The analytical envelope requires matching cladding and spacer indices.');
  if (!Number.isInteger(n) || n < 1 || stack.some((a, i) => {
    if (!(a.thickness > 0)) return true;
    if (i % 4 === 0) return a.kind !== 'spacer' || a.index !== p.nl;
    const film = i % 2 === 1;
    return a.kind !== (film ? 'film' : 'dimer gap') ||
      a.index !== (film ? p.nh : p.nl) || a.thickness !== stack[film ? 1 : 2].thickness;
  })) throw Error('The analytical envelope requires identical dimers separated by the spacer material.');
  return n;
}

function decay(p, lambda, neff) {
  const gamma = 2 * Math.PI / lambda * Math.sqrt(neff ** 2 - p.nl ** 2);
  if (!(gamma > 0 && Number.isFinite(gamma)))
    throw Error('The reference field must decay in the spacer.');
  return gamma;
}

export function predictEnvelope(p, lambda, stack, edge) {
  checkDimers(p, stack);
  const gamma = decay(p, lambda, edge.neff);
  const logFactor = Math.log(Math.abs(edge.factor));
  if (!Number.isFinite(logFactor)) throw Error('A nonzero reference cell factor is required.');
  // The left boundary condition selects the exponential growing towards +z
  // in each spacer. Work in logs so large local growth cannot overflow.
  const logs = [0];
  for (let i = 4; i < stack.length - 1; i += 4)
    logs.push(logs.at(-1) + logFactor + gamma * (stack[i].thickness - p.d1));
  const peak = Math.max(...logs);
  return logs.map(x => Math.exp(x - peak));
}

export function measuredEnvelope(field, stack) {
  // Points are ordered along z. Include both film faces, allowing for
  // roundoff when the right-hand field was reconstructed backwards.
  const tol = 1e-10 * stack.reduce((s, a) => s + a.thickness, 0);
  const peaks = [];
  let z = 0, start, j = 0;
  for (const layer of stack) {
    if (layer.kind === 'spacer') {
      if (start != null) {
        while (j < field.length && field[j][0] < start - tol) j++;
        let peak = 0;
        while (j < field.length && field[j][0] <= z + tol)
          peak = Math.max(peak, Math.abs(field[j++][1]));
        peaks.push(peak);
      }
      start = z + layer.thickness;
    }
    z += layer.thickness;
  }
  const peak = Math.max(...peaks);
  if (!(peak > 0 && Number.isFinite(peak))) throw Error('No finite dimer field amplitude was found.');
  return peaks.map(x => x / peak);
}

export function envelopeRms(amplitudes, target) {
  const peak = Math.max(...target);
  if (!(peak > 0) || amplitudes.length !== target.length)
    throw Error('Provide one target amplitude per dimer with a positive maximum.');
  const squared = amplitudes.reduce((s, a, i) => s + (a - target[i] / peak) ** 2, 0);
  return Math.sqrt(squared / target.length);
}

export function envelopeLevels(p, lambda, stack, edgeIndex) {
  const n = checkDimers(p, stack);
  // At the isolated-edge index every dimer repeats the same field up to
  // a scalar. The spacer adds no zeros. Counting on one dimer avoids loss
  // of the decaying solution in a long transfer-matrix product.
  const count = n * nodeCount(p, stack.slice(1, 4), lambda, edgeIndex);
  return [count, count + 1];
}

// Follow one Sturm level as the spacers change. These bounds and the
// bisection are the same as in solveStack, without solving every mode.
function solveLevel(p, stack, lambda, level) {
  let lo = p.nc + Math.max(1e-9, Math.abs(p.nc) * 1e-10), hi = p.nh - 1e-10;
  if (level < 1 || nodeCount(p, stack, lambda, lo) < level) return null;
  for (let j = 0; j < 55; j++) {
    const mid = (lo + hi) / 2;
    if (mid === lo || mid === hi) break;
    if (nodeCount(p, stack, lambda, mid) >= level) lo = mid;
    else hi = mid;
  }
  return {level, neff: (lo + hi) / 2};
}

export function refineEnvelope(o, result) {
  const {p, lambda, min, max} = o;
  const {stack, target, edgeIndex} = result;
  const levels = o.preliminary ? [result.selected.level] : envelopeLevels(p, lambda, stack, edgeIndex);
  if (!(min > 0 && max >= min && Number.isFinite(max)) || target.length !== (stack.length - 1) / 4)
    throw Error('Check the spacer limits and target length before refining the envelope.');
  const gamma = decay(p, lambda, edgeIndex);
  const step = Math.min((max - min) / 4, 0.3 / gamma);
  function evaluate(layers, mode) {
    if (!mode) return null;
    const {points, quality} = fieldStack(p, layers, lambda, mode.neff, {samples: 64});
    if (!(quality > 0.99999)) return null;
    const amplitudes = measuredEnvelope(points, layers);
    const rms = envelopeRms(amplitudes, target);
    return {stack: layers, selected: {level: mode.level, neff: mode.neff, lambda, field: points}, rms};
  }
  const initial = evaluate(stack, result.selected);
  if (!initial) throw Error('The fields from the two boundaries do not match accurately enough to refine this mode.');
  function localSearch(current, level) {
    // A common shift changes the overall decay. A tilt redistributes
    // amplitude between the ends. Then adjust individual internal gaps.
    function search(delta, direction) {
      const base = current.stack;
      for (const sign of [-1, 1]) {
        const layers = base.slice();
        let changed = false;
        for (let i = 4; i < layers.length - 1; i += 4) {
          const d = base[i].thickness;
          const thickness = Math.max(min, Math.min(max, d + sign * delta * direction(i / 4)));
          if (thickness === d) continue;
          layers[i] = {...base[i], thickness};
          changed = true;
        }
        if (!changed) continue;
        const trial = evaluate(layers, solveLevel(p, layers, lambda, level));
        if (trial && trial.rms < current.rms) current = trial;
      }
    }
    for (let pass = 0; pass < 6 && step > 0 && current.rms > 1e-7; pass++) {
      const delta = step * 0.7 ** pass;
      search(delta, () => 1);
      if (target.length > 2) search(delta, i => (2 * i - target.length) / (target.length - 2));
      for (let i = 1; i < target.length; i++) search(delta, j => i === j ? 1 : 0);
    }
    return current;
  }
  let best = initial, modes = result.modes;
  // The analytical design can be trapped near a strong peak at the
  // opposite termination. Also start near unit cell-to-cell amplitude.
  const flat = result.requested[0] - Math.log(target[1] / target[0]) / gamma;
  for (const level of levels) {
    const seed = level === initial.selected.level ? initial : evaluate(stack, solveLevel(p, stack, lambda, level));
    let alternative = null;
    if (step && Number.isFinite(flat)) {
      for (const offset of [-2, 0, 2, 4]) {
        const thickness = Math.max(min, Math.min(max, flat + offset * step));
        const uniform = stack.map((a, i) => i && i < stack.length - 1 && i % 4 === 0 ? {...a, thickness} : a);
        const trial = evaluate(uniform, solveLevel(p, uniform, lambda, level));
        if (trial && (!alternative || trial.rms < alternative.rms)) alternative = trial;
      }
    }
    for (let current of [seed, alternative]) {
      if (!current) continue;
      current = localSearch(current, level);
      if (current.rms >= best.rms) continue;
      // The full solver merges numerically unresolved doublets. Return only
      // a mode that can be selected again on the resulting geometry.
      const all = solveStack(p, current.stack, lambda);
      if (!all.some(m => m.level === level && m.neff === current.selected.neff)) continue;
      best = current;
      modes = all.map(m => m.neff);
    }
  }
  const spacers = best.stack.filter(a => a.kind === 'spacer')
    .map((a, i) => a.thickness * (i === 0 || i === target.length ? 2 : 1));
  return {...result, stack: best.stack, selected: best.selected, modes, spacers,
    refinement: {before: initial.rms, after: best.rms, initialLevel: initial.selected.level, levels}};
}
