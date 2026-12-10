import test from "node:test";
import assert from "node:assert/strict";
import {
  defaults as p,
  period,
  cell,
  act,
  spectrum,
  edges,
  profile,
} from "./physics.js";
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
    for (const i of [126, 252]) near(a[i - 1][1], a[i][1]);
    for (let i = 0; i < 126; i++) near(a[i][1] * (m.k ? -1 : 1), a[i + 126][1]);
  }
});
