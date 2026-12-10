// Schematic previews only. The plots in the wizard use the actual mode data.
const blue = '#0072b2', orange = '#bd5300', ink = '#263b4d', pale = '#e4eff7';
const path = (d, color = blue, width = 2.4, dashed = false) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}"${dashed ? ' stroke-dasharray="5 4"' : ''}/>`;
const box = (x, y, w, h, color) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${color}"/>`;
const dot = (x, y, color = blue) =>
  `<circle cx="${x}" cy="${y}" r="2.9" fill="${color}" stroke="white" stroke-width=".8"/>`;
const label = (x, y, text) =>
  `<text x="${x}" y="${y}" text-anchor="middle" fill="${ink}">${text}</text>`;
const sub = text => `<tspan baseline-shift="-0.28em" font-size="10">${text}</tspan>`;
const axes = (y, x = 'λ') =>
  path('M36 9H230V62H36Z', ink, 1.1) + label(17, 39, y) + label(133, 77, x);
const films = (positions, y, height, width = 7) =>
  positions.map(x => box(x - width / 2, y, width, height, '#2e608d')).join('');

function apodization() {
  const starts = [24, 50, 82, 122, 172, 229];
  let s = box(12, 31, 246, 34, pale);
  for (const [i, x] of starts.entries()) {
    s += films([x, x + 12], 31, 34);
    if (!i) continue;
    const left = starts[i - 1] + 15.5, right = x - 3.5;
    s += path(`M${left} 18v9m0 -4.5H${right}m0 -4.5v9`, orange, 1.7);
  }
  return s;
}

function envelope() {
  let s = box(12, 58, 246, 15, pale);
  const amplitude = x => 52 - 43 * Math.exp(-(((x - 135) / 47) ** 2));
  const curve = Array.from({length: 111}, (_, i) => {
    const x = 25 + i * 2;
    return `${x} ${amplitude(x).toFixed(2)}`;
  });
  s += path('M' + curve.join('L'), orange, 2, true);
  for (let x = 25; x <= 245; x += 22) {
    const y = amplitude(x).toFixed(2);
    s += films([x - 4, x + 4], 58, 15, 4) + path(`M${x} 54V${y}`, blue, 1.6) + dot(x, y);
  }
  return s;
}

function disorder() {
  const shifts = [28, 42, 19, 34, 51, 24, 39, 45, 28, 15, 43, 32, 54, 29, 37, 22];
  return path('M41 35H237', orange, 1.6, true) +
    path('M41 9H237V62H41Z', ink, 1.1) +
    label(19, 38, 'Δn' + sub('eff')) + label(139, 77, 'Sample') +
    shifts.map((y, i) => dot(49 + 12 * i, y)).join('');
}

export function goalGraphic(task) {
  let drawing;
  switch (task) {
    case 'dispersion':
      drawing = axes('D') + path('M37 37H229', '#8ba1b4', 1.2, true) +
        path('M37 54C79 55 109 49 137 37S200 12 229 16');
      break;
    case 'optimize':
      drawing = box(91, 10, 84, 51, pale) + axes('D') +
        path('M37 36H229', '#8ba1b4', 1.2) +
        path('M37 17Q136 12 229 53', orange, 1.8, true) +
        path('M37 50C78 35 108 36 133 36S195 36 229 21') + dot(133, 36);
      break;
    case 'cutoff':
      drawing = box(37, 48, 192, 13, pale) + axes('n' + sub('eff')) +
        path('M37 48H229', orange, 1.8, true) + label(213, 39, 'n' + sub('c')) +
        path('M37 13C103 19 124 48 172 48') + dot(172, 48);
      break;
    case 'apodization':
      drawing = apodization();
      break;
    case 'inverse':
      drawing = envelope();
      break;
    case 'interface':
      drawing = box(12, 49, 246, 23, pale) +
        films([30, 53, 66, 89, 102, 125, 145, 158, 181, 194, 217, 230], 49, 23, 6) +
        path('M135 5V77', orange, 1.8, true) +
        path('M12 41C108 41 111 10 135 10S162 41 258 41');
      break;
    case 'disorder':
      drawing = disorder();
      break;
    default:
      return '';
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 270 82" aria-hidden="true" focusable="false" style="display:block;width:100%;height:76px;background:white" font-family="Arial, Helvetica, sans-serif" font-size="13">${drawing}</svg>`;
}
