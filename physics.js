// Lengths in periods. f = omega*Lambda/(2*pi*c), x = ky*Lambda/(2*pi).
// The state is [phi, s*dphi/d(z/Lambda)]. TE uses Hx, TM uses Ex.
export const tau = 2 * Math.PI;
export const period = (p) => p.d1 + 2 * p.d2 + p.d3;
export const weight = (p, n) => (p.pol === "TE" ? 1 / (n * n) : 1);
export const defaults = {
  d1: 100,
  d2: 100,
  d3: 200,
  nl: 1.6,
  nh: 3.5,
  nc: 1.6,
  linked: true,
  pol: "TM",
  f: 0.5,
};
export function layer(p, n, t, f, x) {
  const s = weight(p, n),
    q2 = tau * tau * ((n * f) ** 2 - x * x),
    q = Math.sqrt(Math.abs(q2)),
    v = q * t;
  const a = q2 >= 0 ? Math.cos(v) : Math.cosh(v);
  const b = q === 0 ? t : (q2 >= 0 ? Math.sin(v) : Math.sinh(v)) / q;
  return [a, b / s, -s * q2 * b, a];
}
export const mul = ([a, b, c, d], [e, g, h, j]) => [
  a * e + b * h,
  a * g + b * j,
  c * e + d * h,
  c * g + d * j,
];
export const act = ([a, b, c, d], [u, v]) => [a * u + b * v, c * u + d * v];
export function layers(p) {
  const L = period(p),
    a = [p.nl, p.d1 / (2 * L)],
    b = [p.nh, p.d2 / L];
  return [a, b, [p.nl, p.d3 / L], b, a];
}
// Propagate from the cut to the inversion centre. Reflection supplies the other half.
export function half(p, f, x) {
  const L = period(p);
  return mul(
    layer(p, p.nl, p.d3 / (2 * L), f, x),
    mul(layer(p, p.nh, p.d2 / L, f, x), layer(p, p.nl, p.d1 / (2 * L), f, x)),
  );
}
export function cell(p, f, x) {
  const [a, b, c, d] = half(p, f, x),
    u = a * d + b * c;
  return [u, 2 * b * d, 2 * a * c, u];
}
export function bisect(fn, l, h, fl = fn(l)) {
  if (fl === 0) return l;
  for (let j = 0; j < 52; j++) {
    const m = (l + h) / 2,
      y = fn(m);
    if (!y || m === l || m === h) return m;
    if (y > 0 === fl > 0) l = m;
    else h = m;
  }
  return (l + h) / 2;
}
// Band edges are the four Dirichlet/Neumann combinations on the half cell.
// Finding their roots separately resolves narrow gaps and coincident edges.
export function spectrum(p, f) {
  const end = p.nh * f,
    roots = [],
    N = 128;
  let prev = half(p, f, 0);
  for (let j = 1; j <= N; j++) {
    const x = (end * j) / N,
      h = half(p, f, x);
    for (let i = 0; i < 4; i++)
      if (h[i] === 0 || prev[i] * h[i] < 0) {
        const t = bisect(
          (z) => half(p, f, z)[i],
          (end * (j - 1)) / N,
          x,
          prev[i],
        );
        roots.push({
          x: t,
          parity: i < 2 ? "odd" : "even",
          cut: i % 2 ? "odd" : "even",
          k: i === 0 || i === 3 ? 1 : 0,
        });
      }
    prev = h;
  }
  roots.sort((a, b) => a.x - b.x);
  const ends = [{ x: 0 }, ...roots, { x: end }],
    bands = [],
    gaps = [];
  for (let i = 1; i < ends.length; i++) {
    const l = ends[i - 1],
      h = ends[i];
    if (h.x - l.x < 1e-10) continue;
    const [a, b, c, d] = half(p, f, (l.x + h.x) / 2);
    if (a * d * (b * c) <= 0) bands.push({ l, h });
    else gaps.push({ l, h });
  }
  bands.reverse();
  gaps.reverse();
  for (const b of bands) {
    const closed = [b.l, b.h].some((e) =>
      roots.some((r) => r !== e && Math.abs(r.x - e.x) < 1e-9),
    );
    b.zak = closed
      ? "degenerate"
      : !b.l.parity || !b.h.parity
        ? "partial"
        : b.l.parity === b.h.parity
          ? "0"
          : "π";
  }
  return { bands, gaps, roots };
}
export function traceK(p, f, x) {
  const [a, b, c, d] = half(p, f, x);
  return Math.acos(Math.max(-1, Math.min(1, a * d + b * c))) / Math.PI;
}
export function match(p, f, x) {
  const [a, b, c, d] = half(p, f, x),
    u = a * d + b * c;
  const left =
    weight(p, p.nc) * tau * Math.sqrt(Math.max(0, x * x - (p.nc * f) ** 2));
  const right =
    -Math.sign(u) * Math.sign(b * d) * Math.sqrt(Math.abs((a * c) / (b * d)));
  const factor =
    Math.sign(u) / (Math.abs(u) + 2 * Math.sqrt(Math.abs(a * b * c * d)));
  return { left, right, factor, error: right - left };
}
export function edges(p, f, spec = spectrum(p, f)) {
  const result = [];
  for (const gap of spec.gaps) {
    const l = Math.max(gap.l.x, p.nc * f),
      h = gap.h.x;
    if (h - l < 1e-10) continue;
    const pad = Math.max(2e-14, (h - l) * 1e-12),
      lo = l + pad,
      hi = h - pad;
    const fun = (x) => match(p, f, x).error;
    // With a symmetric cut the decaying surface slope decreases through each gap.
    if (!(fun(lo) > 0 && fun(hi) < 0)) continue;
    const x = bisect(fun, lo, hi),
      m = match(p, f, x);
    if (Math.abs(m.factor) >= 1 || Math.abs(m.error) > 1e-5 * (1 + m.left))
      continue;
    const order = spec.bands.filter((b) => b.l.x >= gap.h.x - 1e-9).length;
    result.push({
      x,
      ...m,
      order,
      depth: -1 / Math.log(Math.abs(m.factor)),
      gap,
    });
  }
  return result;
}
const layerSamples = 64, tailSamples = 160;
export function profile(p, f, mode, count = 7, cell = layers(p)) {
  const out = [],
    bulk = !!mode.cut,
    fac = bulk ? (mode.k ? -1 : 1) : mode.factor;
  if (!bulk) {
    const g = mode.left / weight(p, p.nc);
    for (let j = 0; j < tailSamples; j++) {
      const z = -1.5 + (1.5 * j) / tailSamples;
      out.push([z, Math.exp(g * z)]);
    }
  }
  const init = bulk ? (mode.cut === "odd" ? [0, 1] : [1, 0]) : [1, mode.left];
  for (let m = bulk ? -1 : 0; m < (bulk ? 2 : count); m++) {
    let z = m,
      v = init.map((a) => a * fac ** m);
    for (const [n, t] of cell) {
      for (let j = 0; j < layerSamples; j++)
        out.push([
          z + (t * j) / layerSamples,
          act(layer(p, n, (t * j) / layerSamples, f, mode.x), v)[0],
        ]);
      v = act(layer(p, n, t, f, mode.x), v);
      z += t;
    }
    out.push([m + 1, v[0]]);
  }
  const scale = out.reduce((s, [, v]) => Math.max(s, Math.abs(v)), 0);
  return out.map(([z, v]) => [bulk ? z - 0.5 : z, v / scale]);
}
// A symmetric finite stack of N full cells, with identical claddings.
function finiteHalfLayers(p, N) {
  const all = [];
  for (let i=0;i<N;i++) for (const [n,t] of layers(p)) all.push([i, n, t]);
  let pos=0, out=[];
  for (const [,n,t] of all) {
    const end=pos+t, begin=Math.max(pos,N/2);
    if(end>begin+1e-14) out.push([n,end-begin]);
    pos=end;
  }
  return out;
}
function finiteBoundary(p,f,x,N,parity) {
  let v=parity==='even'?[1,0]:[0,1];
  for (const [n,t] of finiteHalfLayers(p,N)) {
    v=act(layer(p,n,t,f,x),v);
    const norm=Math.hypot(...v); v=v.map(a=>a/norm);
  }
  const g=weight(p,p.nc)*tau*Math.sqrt(Math.max(0,x*x-(p.nc*f)**2));
  return (v[1]+g*v[0])/Math.hypot(1,g);
}
export function finiteModes(p,f,N) {
  const lo=p.nc*f+1e-10, hi=p.nh*f-1e-10, result=[];
  if(lo>=hi)return result;
  const steps=2400;
  for(const parity of ['even','odd']) {
    let x0=lo,y0=finiteBoundary(p,f,x0,N,parity);
    for(let i=1;i<=steps;i++) {
      const x=lo+(hi-lo)*i/steps, y=finiteBoundary(p,f,x,N,parity);
      if(y0*y<0){const root=bisect(z=>finiteBoundary(p,f,z,N,parity),x0,x,y0);result.push({x:root,parity});}
      x0=x;y0=y;
    }
  }
  return result.sort((a,b)=>b.x-a.x);
}
export function finiteResidual(p,f,x,N,parity){return finiteBoundary(p,f,x,N,parity)}
export function finiteProfile(p,f,N,mode) {
  const parts=finiteHalfLayers(p,N), out=[[0,mode.parity==='even'?1:0]];
  let v=mode.parity==='even'?[1,0]:[0,1], z=0;
  for(const [n,t] of parts) {
    for(let j=1;j<=layerSamples;j++)out.push([z+t*j/layerSamples,act(layer(p,n,t*j/layerSamples,f,mode.x),v)[0]]);
    v=act(layer(p,n,t,f,mode.x),v);z+=t;
  }
  const gamma=tau*Math.sqrt(mode.x**2-(p.nc*f)**2);
  for(let j=1;j<=tailSamples;j++)out.push([N/2+1.5*j/tailSamples,v[0]*Math.exp(-gamma*1.5*j/tailSamples)]);
  const norm=Math.max(...out.map(v=>Math.abs(v[1]))), sign=mode.parity==='even'?1:-1;
  return [...out.slice(1).reverse().map(([z,y])=>[-z,sign*y/norm]),...out.map(([z,y])=>[z,y/norm])];
}
export function classifyFiniteMode(p, f, N, mode, spec) {
  return {
    ...mode,
    ...classifyBandAndField(spec, mode.x, -N/2, N/2, () => finiteProfile(p,f,N,mode)),
  };
}

// Both 1D solvers use x = n_eff Lambda/lambda. The field coordinates may
// use any origin and units, provided left and right delimit the actual stack.
export function classifyBandAndField(spec, x, left, right, getProfile) {
  const gap = spec.gaps.find(g => g.l.parity && g.h.parity && x > g.l.x && x < g.h.x);
  if (!gap) {
    const inBand = spec.bands.some(b => x >= b.l.x && x <= b.h.x);
    return { kind: inBand ? "bulk-like" : "unclassified" };
  }
  const {outer,middle}=quarterIntegrals(getProfile(),left,right);
  return { kind: outer > middle ? "edge-localized" : "gap mode", outer, middle };
}

export function quarterIntegrals(points,left,right){
  // The two outer quarters together have the same length as the central
  // half, so comparing integrals is equivalent to comparing mean |field|².
  const quarter = (right-left)/4;
  const regions = [
    [left,left+quarter,true],
    [left+quarter,right-quarter,false],
    [right-quarter,right,true],
  ];
  let outer = 0, middle = 0;
  for(let i=1;i<points.length;i++){
    const [z0,a] = points[i-1], [z1,b] = points[i];
    for (const [low,high,isOuter] of regions) {
      const u=Math.max(z0,low), v=Math.min(z1,high);
      if(v<=u) continue;
      const interp=z=>a+(b-a)*(z-z0)/(z1-z0), au=interp(u), av=interp(v);
      const integral=(v-u)*(au*au+au*av+av*av)/3;
      if(isOuter) outer+=integral; else middle+=integral;
    }
  }
  return {outer,middle};
}
