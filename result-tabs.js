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
const summaries = new Map();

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
  // A horizontal swipe changes the same selection as the buttons. Keep
  // controls and the plots' own interactions independent of this gesture.
  let start = null;
  for (const group of groups) for (const panel of group.panels) {
    panel.addEventListener('touchstart', event => {
      if (!mobile.matches || tuning?.open || event.touches.length !== 1 ||
          event.target.closest('input, select, button, a, textarea, [contenteditable]')) {
        start = null;
        return;
      }
      const touch = event.touches[0];
      start = {x: touch.clientX, y: touch.clientY};
    }, {passive:true});
    panel.addEventListener('touchend', event => {
      if (!start || event.changedTouches.length !== 1) return;
      const touch = event.changedTouches[0];
      const dx = touch.clientX - start.x, dy = touch.clientY - start.y;
      start = null;
      if (Math.abs(dx) < 60 || Math.abs(dx) < 1.5 * Math.abs(dy)) return;
      const index = groups.findIndex(g => g.name === selected);
      const next = index + (dx < 0 ? 1 : -1);
      if (next >= 0 && next < groups.length) select(groups[next].name);
    }, {passive:true});
    panel.addEventListener('touchcancel', () => { start = null; }, {passive:true});
  }
  bar.setAttribute('aria-label', 'Show results. Swipe horizontally on a card to change view.');
  const hint = document.createElement('p');
  hint.className = 'result-swipe-hint';
  hint.textContent = 'Swipe left or right to change view';
  bar.after(hint);
  const summary = document.createElement('p');
  summary.className = 'result-mode-summary';
  summary.hidden = true;
  hint.after(summary);
  summaries.set(vector, summary);
  if (!vector) {
    const source = document.getElementById('status');
    const status = document.createElement('p');
    status.className = 'result-calculation-status';
    status.setAttribute('role', 'status');
    summary.after(status);
    const syncStatus = () => { status.textContent = source.textContent; };
    new MutationObserver(syncStatus).observe(source, {childList:true, characterData:true, subtree:true});
    syncStatus();
  }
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

export function setResultSummary(vector, text) {
  const summary = summaries.get(vector);
  if (!summary) return;
  summary.textContent = text;
  summary.hidden = !text;
}
