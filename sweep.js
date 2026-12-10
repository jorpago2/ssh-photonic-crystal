import { projectedRows } from "./projected.js?v=54";
onmessage = ({ data: { p, min=0, max, id } }) => {
  const rows = projectedRows(p, max, true,min);
  postMessage({ rows, min, max, id });
};
