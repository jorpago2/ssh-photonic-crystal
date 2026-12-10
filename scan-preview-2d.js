import {resolveScan2D} from './scan-2d.js?v=60';
import {dominantComponent,fieldSvg,materialColors,structureSvg} from './finite2d-common.js?v=53';
import {formatResult as fmt} from './parameter-input.js?v=2';
import {enlargePlot} from './plot-viewer.js?v=64';

function layerKey(v){
  const key=document.createElement('div');
  key.className='map-key';
  const matched=Math.abs(v.nl-v.nc)<1e-10;
  for(const [name,index,color] of [
    ['Film',v.nh,materialColors.film],
    ...(matched?[]:[['Spacer',v.nl,materialColors.spacer]]),
    [matched?'Spacer and cladding':'Cladding',v.nc,materialColors.cladding]
  ]){
    const item=document.createElement('span'),chip=document.createElement('i');
    chip.style.background=color;
    item.append(chip,name+' ('+fmt(index)+')');
    key.append(item);
  }
  return key;
}

function panel(parent,title,svg,key){
  const box=document.createElement('div'),heading=document.createElement('h3');
  const plot=document.createElement('div');
  heading.append(title);
  plot.className='scan-preview-plot';
  plot.append(svg);
  box.append(heading,plot,key);
  parent.append(box);
  enlargePlot(plot,heading,heading.textContent);
}

// Return the verified solution so applying this same sample needs no second solve.
export async function preview2D(host,options,row,signal){
  const point=await resolveScan2D(options,row,signal);
  signal?.throwIfAborted();
  const {v,result,index}=point,component=dominantComponent(result.modes[index]);
  const grid=document.createElement('div');
  grid.className='scan-preview-2d';
  panel(grid,'Cross-section',structureSvg(v),layerKey(v));

  const title=document.createElement('span'),axis=document.createElement('sub');
  axis.textContent=component[1];
  title.append(options.method==='eim'?'Estimated E':'E',axis,' field');
  const key=document.createElement('div');
  key.className='map-key field-key';
  key.innerHTML='Normalized field <span>−1</span><span class="field-scale" aria-hidden="true"></span><span>+1</span>';
  panel(grid,title,fieldSvg(v,result,index,component),key);
  host.replaceChildren(grid);
  return point;
}
