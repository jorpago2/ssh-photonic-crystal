// Each button controls one or more existing result panels. Keep the desktop
// DOM intact so plots, solver state and project exports use the same elements.
const selectors = {
  planar: {
    Structure: '.geometry',
    Bands: '.plots > section:not(.field), #additionalAnalysis',
    Field: '.plots > .field',
    Results: 'section.bottom',
  },
  vector: {
    Structure: '.two-geometry',
    Field: '.field-controls, #localization2d, .two-field, #dispersion2d',
    Results: '.two-mode-results',
  },
};

const switchers = new Map();

export function mountResultTabs(vector) {
  const model = vector ? 'vector' : 'planar';
  const root = document.querySelector(vector ? '.two-results' : '.layout main');
  const comparison = vector && root.querySelector('.two-comparison');
  const tuning = !vector && root.querySelector('#liveTune');
  const mobile = matchMedia('(max-width: 900px)');
  const bar = document.createElement('div');
  bar.className = 'result-tabs';
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'Show results');
  let selected = 'Structure';

  const groups = Object.entries(selectors[model]).map(([name, selector]) => {
    const panels = [...root.querySelectorAll(selector)];
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = name;
    button.setAttribute('aria-controls', panels.map((panel, i) =>
      panel.id ||= model + name + i
    ).join(' '));
    button.onclick = () => select(name);
    bar.append(button);
    return {name, button, panels};
  });

  function select(name) {
    selected = name;
    for (const group of groups) {
      group.button.setAttribute('aria-pressed', String(group.name === name));
      for (const panel of group.panels) panel.inert = mobile.matches && !tuning?.open && group.name !== name;
    }
    if (comparison) comparison.inert = mobile.matches && name === 'Results';
  }
  (comparison || root.querySelector('.geometry')).before(bar);
  mobile.addEventListener('change', () => select(selected));
  if (tuning) tuning.addEventListener('toggle', () => select(selected));
  switchers.set(vector, name => {
    if (tuning && mobile.matches) tuning.open = false;
    select(name);
  });
  select(selected);
  return select;
}

export function showFieldTab(vector) {
  switchers.get(vector)?.('Field');
}
