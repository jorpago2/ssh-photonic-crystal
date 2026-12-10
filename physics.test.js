import test from "node:test";
import assert from "node:assert/strict";
import {
  defaults,
  period,
  cell,
  act,
  spectrum,
  edges,
  profile,
} from "./physics.js";
const p = { ...defaults, pol: "TE" };
function near(a, b) {
  assert.ok(Math.abs(a - b) < 1e-8, a + " vs " + b);
}
test("reference modes and full-cell boundary condition", () => {
  for (const [pol, n, r] of [
    ["TE", 1.837638185, -0.566717109],
    ["TM", 2.618848418, -0.271807382],
  ]) {
    const q = { ...p, pol },
      [m] = edges(q, 0.5);
    near(m.x / 0.5, n);
    near(m.factor, r);
    const [u, v] = act(cell(q, 0.5, m.x), [1, m.left]);
    near(u, r);
    near(v, r * m.left);
  }
});
test("changing d1 at fixed wavelength preserves matched mode index", () => {
  const q = { ...p, d1: 175 },
    f = period(q) / 1000,
    a = edges(p, 0.5)[0],
    b = edges(q, f)[0];
  near(a.x / 0.5, b.x / f);
  assert.ok(Math.abs(a.factor - b.factor) > 0.01);
});
test("independent cladding and light line", () => {
  const solve = (nc) => edges({ ...p, nc, linked: false }, 0.5);
  near(solve(1.8)[0].x / 0.5, 1.890478669);
  assert.equal(solve(2).length, 0);
  assert.equal(solve(1.3).length, 2);
  assert.equal(edges(p, 0.33).length, 0);
  assert.equal(edges(p, 0.34).length, 1);
});
test("gap closure and reversal", () => {
  for (const [q, phase] of [
    [p, "π"],
    [{ ...p, d1: 150, d3: 150 }, "degenerate"],
    [{ ...p, d1: 200, d3: 100 }, "0"],
  ]) {
    assert.equal(spectrum(q, 0.5).bands[0].zak, phase);
    if (q !== p) assert.equal(edges(q, 0.5).length, 0);
  }
});
test("standing waves join continuously and alternate at the zone boundary", () => {
  for (const m of spectrum(p, 0.5).roots) {
    const a = profile(p, 0.5, m);
    const cell = a.length / 3;
    assert.ok(Number.isInteger(cell) && cell > 126);
    for (const i of [cell, 2 * cell]) {
      near(a[i - 1][0], a[i][0]);
      near(a[i - 1][1], a[i][1]);
    }
    for (let i = 0; i < 2 * cell; i++) near(a[i][1] * (m.k ? -1 : 1), a[i + cell][1]);
  }
});

test('finite even and odd edge modes approach the semi-infinite solution', async () => {
  const {finiteModes, finiteResidual, finiteProfile} = await import('./physics.js');
  const isolated=edges(p,.5)[0].x;
  const pair=n=>finiteModes(p,.5,n).filter(m=>Math.abs(m.x-isolated)<.02);
  const a=pair(5),b=pair(9);
  assert.equal(a.length,2);assert.equal(b.length,2);
  assert.ok(Math.abs(b[0].x-b[1].x)<Math.abs(a[0].x-a[1].x));
  for(const m of b){
    assert.ok(Math.abs(finiteResidual(p,.5,m.x,9,m.parity))<1e-8);
    const field=finiteProfile(p,.5,9,m), s=m.parity==='even'?1:-1;
    for(let i=0;i<field.length;i++)near(field[i][1],s*field[field.length-1-i][1]);
  }
});

test('finite edge selector separates gap-localized and bulk-like modes', async () => {
  const {finiteModes, classifyFiniteMode} = await import('./physics.js');
  const classify=q=>finiteModes(q,.5,5).map(m=>classifyFiniteMode(q,.5,5,m,spectrum(q,.5)));
  const modes=classify(p), edge=modes.filter(m=>m.kind==='edge-localized');
  assert.equal(edge.length,2);
  assert.deepEqual(edge.map(m=>m.parity),['even','odd']);
  assert.ok(modes.some(m=>m.kind==='bulk-like'));
  assert.equal(classify({...p,d1:150,d3:150}).filter(m=>m.kind==='edge-localized').length,0);
});

test('40-cell example retains finite edge profiles', async () => {
 const {finiteModes,finiteResidual,finiteProfile,classifyFiniteMode} = await import('./physics.js');
 const sp=spectrum(p,.5);
 const modes=finiteModes(p,.5,40).map(m=>classifyFiniteMode(p,.5,40,m,sp)).filter(m=>m.kind==='edge-localized');
 assert.equal(modes.length,2);
 for(const m of modes){assert.ok(Math.abs(finiteResidual(p,.5,m.x,40,m.parity))<1e-8);assert.ok(finiteProfile(p,.5,40,m).every(([x,y])=>Number.isFinite(x)&&Number.isFinite(y)));}
});
