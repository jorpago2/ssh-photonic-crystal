import { spectrum, edges } from "./physics.js?v=7";
onmessage = ({ data: { p, max, id } }) => {
  const rows = [];
  for (let i = 0; i < 320; i++) {
    const f = (max * (i + 0.5)) / 320,
      s = spectrum(p, f);
    rows.push({
      f,
      b: s.bands.map((b) => [b.l.x, b.h.x]),
      e: edges(p, f, s).map((m) => [m.order, m.x]),
    });
  }
  postMessage({ rows, max, id });
};
