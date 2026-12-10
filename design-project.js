import {period} from './physics.js?v=9';
import {repeatingCell} from './design-classify.js?v=3';

// A single-cell solver can reuse a layer sequence only if every layer,
// including both termination half-spacers, agrees with that periodic cell.
export function sharedCell(source){
  if(!source?.p||source.feature||source.uniform===false)return null;
  const {lambda,n,stack}=source;
  const cell=stack?repeatingCell(source.p,stack):source.p;
  if(!cell||!(lambda>0)||!Number.isInteger(n)||n<1||stack&&stack.length!==4*n+1)return null;
  const {d1,d2,d3,nh,nl,nc,pol}=cell;
  if(![d1,d2,d3,nh,nl,nc,lambda].every(v=>Number.isFinite(v)&&v>0)||!(nh>nl))return null;
  return {p:{d1,d2,d3,nh,nl,nc,pol,...(cell.materials?{materials:cell.materials}:{}),linked:!!cell.linked&&nc===nl,f:period(cell)/lambda},n,lambda};
}

export function rowsCSV(rows){
  const keys=[...new Set(rows.flatMap(r=>Object.keys(r)))];
  const quote=v=>'"'+String(v??'').replaceAll('"','""')+'"';
  return [keys,...rows.map(r=>keys.map(k=>r[k]))].map(row=>row.map(quote).join(',')).join('\r\n');
}

export function plotRows(charts){
  return charts.flatMap(({title,xlabel,ylabel,series})=>series.flatMap((s,i)=>
    s.data.map(([x,y])=>({plot:title,series:s.label||s.name||i+1,x_axis:xlabel,y_axis:ylabel,x,y}))));
}
