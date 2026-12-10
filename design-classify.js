import {classifyBandAndField, period, spectrum} from './physics.js?v=8';
import {periodicStack} from './design-physics.js';

// A custom spacer list can still describe a periodic guide. Recover its
// actual unit cell, accounting for the two half-spacers at the boundaries.
export function repeatingCell(p, stack) {
  const n = (stack.length - 1) / 4;
  if (!Number.isInteger(n) || n < 1) return null;
  const cell = {...p, d1: 2 * stack[0].thickness, d2: stack[1].thickness, d3: stack[2].thickness};
  const repeats = periodicStack(cell, n).every((layer, i) =>
    layer.index === stack[i].index &&
    Math.abs(layer.thickness - stack[i].thickness) <= 1e-10 * layer.thickness
  );
  return repeats ? cell : null;
}

export function classifyDesignModes(p, stack, lambda, list) {
  // A modified stack has no unique bulk spectrum. Use the original periodic
  // design for the band comparison, but integrate the actual finite field.
  const cell = repeatingCell(p, stack);
  const reference = cell || p;
  const f = period(reference) / lambda;
  const spec = spectrum(reference, f);
  const length = stack.reduce((sum, layer) => sum + layer.thickness, 0);
  return {
    reference: cell ? 'periodic' : 'reference',
    cell: reference,
    f,
    list: list.map(mode => ({
      ...mode,
      ...classifyBandAndField(spec, mode.neff * f, 0, length, () => mode.field),
    })),
  };
}
