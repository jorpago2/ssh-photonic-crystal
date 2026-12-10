// Display a snapshot without moving a live plot or sharing its SVG clip-path IDs.
const icon=path=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
function control(label,path){
  const b=document.createElement('button');
  b.type='button';
  b.title=label;
  b.setAttribute('aria-label',label);
  b.innerHTML=icon(path);
  return b;
}

function openPlot(source,title){
  const dialog=document.createElement('dialog');
  dialog.className='plot-viewer';
  dialog.setAttribute('aria-label',title);
  dialog.innerHTML='<div class="pv-bar"><strong></strong><button type="button" title="Fit plot to screen">Fit</button></div><div class="pv-scroll" tabindex="0" role="region" aria-label="Plot. Zoom with plus and minus, then scroll or drag to pan."><img draggable="false"></div>';
  const bar=dialog.firstElementChild, viewport=dialog.lastElementChild, image=viewport.firstElementChild;
  const fit=bar.querySelector('button'), minus=control('Zoom out','M5 12h14'),
    plus=control('Zoom in','M5 12h14M12 5v14'), close=control('Close full-screen plot','M6 6l12 12M18 6 6 18');
  bar.querySelector('strong').textContent=title;
  fit.before(minus,plus);
  bar.append(close);
  close.autofocus=true;
  image.alt=source.getAttribute('aria-label')||source.alt||title;
  let url;
  if(source instanceof SVGSVGElement){
    const copy=source.cloneNode(true);
    copy.style.fontFamily=getComputedStyle(source).fontFamily;
    const xml=new XMLSerializer().serializeToString(copy);
    url=URL.createObjectURL(new Blob([xml],{type:'image/svg+xml'}));
    image.src=url;
  }else image.src=source instanceof HTMLCanvasElement?source.toDataURL():source.currentSrc||source.src;

  // Fit to the actual plot bounds so a wide field profile can be enlarged on
  // a portrait screen without panning through empty space above or below it.
  let zoom=1, drag=null;
  function resize(next){
    const x=(viewport.scrollLeft+viewport.clientWidth/2)/viewport.scrollWidth;
    const y=(viewport.scrollTop+viewport.clientHeight/2)/viewport.scrollHeight;
    zoom=Math.max(1,Math.min(16,next));
    minus.disabled=zoom===1;
    plus.disabled=zoom===16;
    viewport.classList.toggle('pv-zoomed',zoom>1);
    const box=source.viewBox?.baseVal;
    const w=box?.width||image.naturalWidth,h=box?.height||image.naturalHeight;
    if(!w||!h)return;
    // Measure the fit without any scrollbars left from the previous zoom.
    image.style.width=image.style.height='0px';
    const scale=zoom*Math.min(viewport.clientWidth/w,viewport.clientHeight/h);
    image.style.width=w*scale+'px';
    image.style.height=h*scale+'px';
    viewport.scrollLeft=x*viewport.scrollWidth-viewport.clientWidth/2;
    viewport.scrollTop=y*viewport.scrollHeight-viewport.clientHeight/2;
  }
  minus.onclick=()=>resize(zoom/1.5);
  plus.onclick=()=>resize(zoom*1.5);
  fit.onclick=()=>resize(1);
  close.onclick=()=>dialog.close();
  dialog.onkeydown=e=>{
    if(e.ctrlKey||e.metaKey||e.altKey)return;
    if(e.key==='+'||e.key==='=')plus.click();
    else if(e.key==='-')minus.click();
    else if(e.key==='0')fit.click();
    else return;
    e.preventDefault();
  };
  // Touch and trackpad users get native scrolling. Also allow mouse dragging.
  viewport.onpointerdown=e=>{
    if(e.pointerType!=='mouse'||e.button!==0||zoom===1)return;
    viewport.setPointerCapture(e.pointerId);
    drag=[e.clientX+viewport.scrollLeft,e.clientY+viewport.scrollTop];
  };
  viewport.onpointermove=e=>{
    if(!drag)return;
    viewport.scrollLeft=drag[0]-e.clientX;
    viewport.scrollTop=drag[1]-e.clientY;
  };
  viewport.onlostpointercapture=()=>{drag=null;};
  const observer=new ResizeObserver(()=>resize(zoom));
  image.onload=()=>resize(zoom);
  dialog.onclose=()=>{
    observer.disconnect();
    if(url)URL.revokeObjectURL(url);
    dialog.remove();
  };
  document.body.append(dialog);
  dialog.showModal();
  observer.observe(dialog);
  resize(1);
}

export function enlargePlot(target,toolbar,label){
  const name=()=>typeof label==='function'?label():label;
  const button=control('Expand plot','M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5');
  button.className='expand-plot';
  const source=()=>target.querySelector('svg,canvas,img');
  const refresh=()=>{
    button.hidden=!source();
    button.title='View '+name()+' in full screen';
    button.setAttribute('aria-label',button.title);
  };
  button.onclick=()=>{if(source())openPlot(source(),name());};
  toolbar.append(button);
  refresh();
  new MutationObserver(refresh).observe(target,{childList:true});
}

export function mountPlotViewer(vector){
  const byId=id=>document.getElementById(id);
  const scan=byId(vector?'vectorScan':'planarScan');
  enlargePlot(scan.querySelector('[data-s=figure]'),scan.querySelector('.scan-tools'),'parameter sweep');
  if(vector){
    for(const id of ['geometry2d','map2d']){
      const target=byId(id),heading=target.parentElement.querySelector('h2');
      const row=document.createElement('div');
      row.className='pv-heading';
      heading.before(row);
      row.append(heading);
      enlargePlot(target,row,()=>heading.textContent);
    }
  }else{
    enlargePlot(byId('stack'),document.querySelector('.layout .geometry .row'),'structure');
    for(const id of ['project','field','detail']){
      const save=document.querySelector('[data-save="'+id+'"]');
      const heading=save.closest('section').querySelector('h2');
      enlargePlot(byId(id),save.parentElement,()=>heading.textContent);
    }
  }
}
