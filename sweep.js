import { projectedRows } from "./projected.js?v=1";
onmessage = ({ data: { p, max, id } }) => {
  const rows = projectedRows(p, max, true);
  postMessage({ rows, max, id });
};
