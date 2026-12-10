// Output precision is independent of editable parameters and solver data.
export function formatResult(value) {
  if (!Number.isFinite(value)) return '—';
  if (value !== 0 && Math.abs(value) < .001) return value.toExponential(3);
  return String(Number(value.toFixed(3)));
}

// The compact value is only a display format. Solvers must read the exact
// value, including after a field has received and lost focus without an edit.
const records = new WeakMap();

function compact(input, value) {
  const min = input.min ? Number(input.min) : -Infinity;
  const max = input.max ? Number(input.max) : Infinity;
  // Never mask an invalid imported value or round a small nonzero step to zero.
  if (value < min || value > max) return String(value);
  if (value !== 0 && Math.abs(value) < .01) {
    const small = value.toExponential(2);
    return +small >= min && +small <= max ? small : String(value);
  }
  let rounded = Number(value.toFixed(2));
  if (rounded < min) rounded = Math.ceil(min*100)/100;
  if (rounded > max) rounded = Math.floor(max*100)/100;
  return String(rounded >= min && rounded <= max ? rounded : value);
}

function display(input) {
  const record = records.get(input);
  if (!record || input.value !== record.shown) return;
  record.shown = document.activeElement === input ? record.exact : record.short;
  input.value = record.shown;
}

function setDisplay(input, exact, short) {
  if (!records.has(input)) {
    input.addEventListener('focus', () => display(input));
    input.addEventListener('blur', () => display(input));
    input.addEventListener('input', () => records.set(input, null));
  }
  const shown = document.activeElement === input ? exact : short;
  records.set(input, {exact, short, shown});
  input.value = shown;
}

export function setParameter(input, value, manual = false) {
  const exact = Number.isFinite(value) ? String(value) : '';
  setDisplay(input, exact, manual || !exact ? exact : compact(input, value));
}

export function setParameterList(input, values) {
  setDisplay(input, values.join(', '), values.map(v=>compact(input,v)).join(', '));
}

export function readParameterList(input) {
  const record=records.get(input);
  return record && input.value===record.shown ? record.exact : input.value;
}

export function readParameter(input) {
  const record = records.get(input);
  return record && record.exact && input.value === record.shown
    ? Number(record.exact)
    : input.valueAsNumber;
}
