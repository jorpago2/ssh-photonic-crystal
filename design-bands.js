import {formatResult as number} from './parameter-input.js?v=2';
// The projected coordinates are x = k_y Λ/(2π) and f = Λ/λ.
const ink = '#203040', blue = '#0072B2';
const modeColor = kind => kind === 'edge-localized' ? blue : kind === 'bulk-like' ? ink : '#7B3294';
const px = x => +x.toFixed(2);

function ticks(lo, hi, count) {
  const target = (hi - lo) / count;
  const scale = 10 ** Math.floor(Math.log10(target));
  const step = scale * [1, 2, 2.5, 5, 10].find(v => scale * v >= target);
  const values = [];
  for (let i = Math.ceil(lo / step - 1e-9); i * step <= hi + step * 1e-9; i++) {
    values.push(i * step);
  }
  return values;
}

// Join successive samples of each band to avoid a staircase when zooming.
// Where the band count changes, retain the sampled intervals on either side.
function bandPath(rows, max, ymin, ymax, X, Y) {
  let d = '';
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i], prev = rows[i-1], next = rows[i+1];
    const lo = prev ? (prev.f + row.f) / 2 : 0;
    const hi = next ? (row.f + next.f) / 2 : max;
    if (hi < ymin || lo > ymax) continue;
    const top = px(Y(hi) - .25), bottom = px(Y(lo) + .25);
    row.b.forEach(([a,b], j) => {
      const lower = prev?.b.length === row.b.length ? prev.b[j] : [a,b];
      const upper = next?.b.length === row.b.length ? next.b[j] : [a,b];
      const x1 = px(X((a + lower[0])/2)), x2 = px(X((b + lower[1])/2));
      const x3 = px(X((b + upper[1])/2)), x4 = px(X((a + upper[0])/2));
      d += `M${x1} ${bottom}H${x2}L${x3} ${top}H${x4}Z`;
    });
  }
  return d;
}

export function bandSvg({rows, max, cell, f, modes, selected, zoom}, width, height) {
  const mode = modes[selected], focus = mode.neff * f;
  const limit = max * Math.max(cell.nh,cell.nc||0,...rows.map(r=>Math.max(r.nh||0,r.nc||0)));
  const dx = Math.max(.21 * f, .04 * max), dy = Math.max(.12 * f, .025 * max);
  const xmin = zoom ? Math.max(0, focus - dx) : 0;
  const xmax = zoom ? Math.min(limit, focus + dx) : limit;
  const ymin = zoom ? Math.max(0, f - dy) : 0;
  const ymax = zoom ? Math.min(max, f + dy) : max;
  const yt = ticks(ymin, ymax, 6);
  const left = Math.max(55, 33 + 7 * Math.max(...yt.map(v => number(v).length)));
  const top = 14, right = width - 16, bottom = height - 54;
  const X = x => left + (x-xmin)/(xmax-xmin)*(right-left);
  const Y = y => bottom - (y-ymin)/(ymax-ymin)*(bottom-top);
  const y = px(Y(f)), x = px(X(focus));
  const box = `x="${left}" y="${top}" width="${right-left}" height="${bottom-top}"`;
  const description = `Projected bands. Mode ${mode.level??selected+1}, effective index ${number(mode.neff)}, normalized frequency ${number(f)}.`;
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${description}" fill="${ink}" font-size="13">
    <rect width="100%" height="100%" fill="white"/>
    <svg ${box} style="width:${right-left}px;height:${bottom-top}px;overflow:hidden" viewBox="${left} ${top} ${right-left} ${bottom-top}">
      <path d="${bandPath(rows,max,ymin,ymax,X,Y)}" fill="#c7d4df"/>`;
  for(const key of ['nl','nh']){
    let d='',pen='M';
    if(cell.materials){
      for(const row of rows){
        if(!Number.isFinite(row[key])){pen='M';continue;}
        d+=pen+px(X(row[key]*row.f))+' '+px(Y(row.f));
        pen='L';
      }
    }else d='M'+X(cell[key]*ymin)+' '+bottom+'L'+X(cell[key]*ymax)+' '+top;
    svg+=`<path d="${d}" stroke="#D55E00" stroke-width="1.4" fill="none"/>`;
  }
  svg += `<path d="M${left} ${y}H${right}" stroke="${ink}" stroke-width="1.25" stroke-dasharray="5 4"/>`;
  modes.forEach((m,i) => {
    if (i === selected) return;
    svg += `<circle cx="${px(X(m.neff*f))}" cy="${y}" r="3.6" fill="${modeColor(m.kind)}" stroke="white" stroke-width="1">
      <title>Mode ${i+1}, ${m.kind}, effective index ${number(m.neff)}</title></circle>`;
  });
  svg += `</svg><rect ${box} fill="none" stroke="${ink}"/>`;
  for (const t of ticks(xmin,xmax,Math.max(3,Math.floor((right-left)/42)))) {
    const u = px(X(t));
    svg += `<path d="M${u} ${bottom}v5" stroke="${ink}"/><text x="${u}" y="${bottom+21}" text-anchor="middle">${number(t)}</text>`;
  }
  for (const t of yt) {
    const v = px(Y(t));
    svg += `<path d="M${left-5} ${v}h5" stroke="${ink}"/><text x="${left-9}" y="${v+4}" text-anchor="end">${number(t)}</text>`;
  }
  return svg + `
    <g transform="translate(${x} ${y})"><title>${description}</title>
      <path d="M0 -8L8 0 0 8 -8 0Z" fill="${blue}" stroke="white" stroke-width="4"/>
      <path d="M0 -8L8 0 0 8 -8 0Z" fill="${blue}" stroke="${ink}" stroke-width="1.35"/>
    </g>
    <text x="${(left+right)/2}" y="${height-9}" text-anchor="middle" font-size="14">k<tspan baseline-shift="-0.28em" font-size="11">y</tspan>Λ / (2π) = n<tspan baseline-shift="-0.28em" font-size="11">eff</tspan> Λ / λ</text>
    <text transform="translate(16 ${(top+bottom)/2}) rotate(-90)" text-anchor="middle" font-size="14">ωΛ / (2πc) = Λ / λ</text>
  </svg>`;
}
