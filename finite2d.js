import {defaults,period,spectrum,finiteModes,classifyFiniteMode} from './physics.js?v=7';
import {axes} from './diagram.js?v=1';
import {classifyLocalization} from './finite2d-classify.js?v=47';
import {formatResult as fmt,readParameter,setParameter} from './parameter-input.js?v=2';
const $=id=>document.getElementById(id);
let worker=null, solved=null, result=null;
let method=new URLSearchParams(location.search).get('solver')==='eim'?'eim':'vector';
const cache=new Map();
const isEIM=()=>method==='eim';
const materialColors={film:'#2e608d',spacer:'#b5d3e6',cladding:'#e8e2f2'};
function emptyField(message){
 $('fieldTitle2d').textContent=isEIM()?'Estimated mode field':'Mode field';
 $('localization2d').hidden=true;
 $('mode2d').replaceChildren(new Option('No mode selected',''));
 $('mode2d').disabled=true;
 $('map2d').className='map-placeholder';
 $('map2d').textContent=message;
}
function materialKey(v){
 const materials=[['Film',v.nh,materialColors.film]];
 if(Math.abs(v.nl-v.nc)<1e-10)materials.push(['Spacer and cladding',v.nc,materialColors.cladding]);
 else materials.push(['Spacer',v.nl,materialColors.spacer],['Cladding',v.nc,materialColors.cladding]);
 $('materialKey').replaceChildren(...materials.map(([name,index,color])=>{
   const label=document.createElement('span'),chip=document.createElement('i');
   chip.style.background=color;
   label.append(chip,name+' ('+fmt(index)+')');
   return label;
 }));
}
export function setSource(hash, resetExtras=false){
 const q=new URLSearchParams((hash||'').replace(/^#/,''));
 const get=(key,fallback)=>{const a=Number(q.get(key));return q.has(key)&&Number.isFinite(a)?a:fallback};
 let one={...defaults};for(const k of ['d1','d2','d3','nh','nl','nc','f'])one[k]=get(k,one[k]);
 one.pol=q.get('pol')==='TE'?'TE':'TM';one.linked=q.get('linked')!=='false';if(one.linked)one.nc=one.nl;
 const initialN=Math.min(40,Math.max(1,Math.trunc(get('cells',9))));
 for(const k of ['nh','nl','nc'])setParameter($(k),one[k]);
 for(const k of ['d1','d2','d3'])setParameter($(k),one[k]/1000);
 $('n').value=initialN;setParameter($('lambda'),period(one)/one.f/1000);
 const spec=spectrum(one,one.f), edges=finiteModes(one,one.f,initialN).map(m=>classifyFiniteMode(one,one.f,initialN,m,spec)).filter(m=>m.kind==='edge-localized');
 const modeIndex=Math.min(edges.length-1,Math.max(0,parseInt(q.get('mode'))||0));
 setParameter($('target'),edges[modeIndex]?.x/one.f || (one.nl+one.nh)/2);
 $('oneDReference').textContent=edges.length
  ? 'Initial 1D edge indices for '+initialN+' cells: '+edges.map(m=>fmt(m.x/one.f)+' ('+m.parity+')').join(', ')+'. The 2D search starts near the selected 1D index. The resulting mode can have a different field profile.'
  : 'No 1D edge mode was identified for the initial design. The search target starts between the film and spacer indices.';
 if(resetExtras){method='vector';$('eimFamily').value='both';writeMethod();for(const [id,value] of Object.entries({height:.8,padding:1,dz:.02,dx:.02,count:2}))$(id).value=value;$('component').value='Ex';$('modeFilter').value='all';$('polarizationFilter').value='all';}
 cache.clear();
 updateMethod();
 if($('back'))$('back').href='index.html'+(hash||'#view=finite');
}
$('reset2d').onclick=()=>{
 if($('back'))history.replaceState(null,'',location.pathname+location.search);
 setSource('',true);
};
const fields=['n','height','lambda','padding','d1','d2','d3','nh','nl','nc','dz','dx','count','target'];
for (const id of fields) {
  $(id).required = true;
  if (!['n','count'].includes(id)) $(id).step='any';
}
const vals=()=>({...Object.fromEntries(fields.map(k=>[k,readParameter($(k))])),family:$('eimFamily').value});
const settingsKey=v=>JSON.stringify(isEIM()?{...v,dx:null,dz:null}:{...v,family:null});
function makeConfig(v, allowOversizedMesh=false){
 for(const k of fields){
   if(isEIM()&&['dx','dz'].includes(k))continue;
   const el=$(k), label=el.closest('label')?.textContent.trim() || k;
   if(el.value.trim()==='' || !Number.isFinite(v[k])) throw Error(label+' requires a number.');
   if(!el.checkValidity()) throw Error(label+' must be between '+el.min+' and '+el.max+(el.step==='1'?' and must be an integer.':'.'));
 }
 if(!Number.isInteger(v.n)||!Number.isInteger(v.count))throw Error('Cell count and mode count must be integers.');
 if(v.nh<=v.nl)throw Error('Film index must exceed spacer index.');
 if(v.nc>=v.nh)throw Error('The cladding index must be below the film index for this guided-mode search.');
 const L=v.d1+2*v.d2+v.d3,width=v.n*L,height=v.height,segments=[];
 const nz=Math.max(12,Math.ceil((width+2*v.padding)/v.dz-1e-10)),nx=Math.max(12,Math.ceil((height+2*v.padding)/v.dx-1e-10));
 if(!isEIM()&&!allowOversizedMesh&&(nz>2048||nx>2048))throw Error('The requested mesh needs '+nz+' × '+nx+' cells. The limit is 2048 cells per direction. Increase Δz or Δx, or reduce the domain.');
 for(let i=0;i<v.n;i++)for(const [len,index] of [[v.d1/2,v.nl],[v.d2,v.nh],[v.d3,v.nl],[v.d2,v.nh],[v.d1/2,v.nl]]){
   if(segments.length&&segments.at(-1).index===index)segments.at(-1).len+=len;else segments.push({len,index});
 }
 let x=-width/2;const regions=[];
 for(const seg of segments){let left=Math.max(-width/2,x),right=Math.min(width/2,x+seg.len);x+=seg.len;if(Math.abs(seg.index-v.nc)<1e-10)continue;
   regions.push({name:'Layer '+(regions.length+1),material:'custom',index:seg.index,vertices:[{xUm:left,yUm:-height/2},{xUm:right,yUm:-height/2},{xUm:right,yUm:height/2},{xUm:left,yUm:height/2}]});
 }
 if(regions.length>161)throw Error('The finite structure exceeds the 161-region limit.');
 return {geometry:'polygon',wavelengthUm:v.lambda,widthUm:width,heightUm:height,coreIndex:v.nh,claddingIndex:v.nc,paddingUm:v.padding,gridResolution:24,meshStepXUm:v.dz,meshStepYUm:v.dx,modeCount:v.count,polygonRegions:regions,meshBias:0,autoMeshBias:false,boundary:'hard',targetEffectiveIndex:v.target};
}
const el=(tag,attrs={})=>{const x=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))x.setAttribute(k,v);return x};
function frame(v) {
 const c=makeConfig(v,true), pad=v.padding, w=c.widthUm+2*pad, h=v.height+2*pad;
 const scale=500/w, H=h*scale;
 const svg=el('svg',{viewBox:`-100 -24 630 ${H+112}`,role:'img','aria-label':'Cross-section with horizontal z and vertical x axes, same physical scale. Light propagates along +y, out of the page'});
 svg.append(el('rect',{x:0,y:0,width:500,height:H,fill:materialColors.cladding}));
 for(const r of c.polygonRegions){const v0=r.vertices[0],v2=r.vertices[2];svg.append(el('rect',{x:(v0.xUm+w/2)*scale,y:(h/2-v2.yUm)*scale,width:(v2.xUm-v0.xUm)*scale,height:v.height*scale,fill:Math.abs(r.index-v.nh)<1e-8?materialColors.film:materialColors.spacer}));}
 svg.append(el('rect',{x:pad*scale,y:pad*scale,width:c.widthUm*scale,height:v.height*scale,fill:'none',stroke:'#9d3f27','stroke-width':1}));
 const text=(x,y,label,size=11,anchor='middle')=>{let t=el('text',{x,y,'text-anchor':anchor,fill:'#203040','font-size':size});t.textContent=label;svg.append(t)};
 svg.append(el('rect',{x:0,y:0,width:500,height:H,fill:'none',stroke:'#203040','stroke-width':1}));
 for(const frac of [0,.5,1]){
  const xx=frac*500, yy=frac*H;
  svg.append(el('path',{d:`M${xx} ${H}v4 M-4 ${yy}h4`,stroke:'#203040'}));
  text(xx,H+24,((frac-.5)*w).toFixed(2),19,frac===0?'start':frac===1?'end':'middle');text(-8,yy+6,((.5-frac)*h).toFixed(2),19,'end');
 }
 text(250,H+52,'z (µm)',22);const yLabel=el('text',{x:-83,y:H/2,'text-anchor':'middle',fill:'#203040','font-size':22,transform:`rotate(-90 -83 ${H/2})`});yLabel.textContent='x (µm)';svg.append(yLabel);
 svg.insertAdjacentHTML('beforeend',axes(-71,H+59,1.35));
 return {svg,config:c,w,h,s:scale,H};
}
function geometry(){
 try{
  const v=vals(),{svg,config}=frame(v);
  $('geometry2d').replaceChildren(svg);
  materialKey(v);
  if(isEIM()){
   $('limits').textContent=v.nl<v.nc?'The spacer index is below the cladding index, so the spacer slab has no guided mode. Use the full-vector calculation.':'';
   return;
  }
  const nz=Math.max(12,Math.ceil((config.widthUm+2*v.padding)/v.dz-1e-10));
  const nx=Math.max(12,Math.ceil((config.heightUm+2*v.padding)/v.dx-1e-10));
  $('limits').textContent=(nz>2048||nx>2048)?'The requested mesh exceeds 2048 cells per direction. Increase Δz or Δx before solving.':(nz*nx>65536?'This mesh may take a long time to solve or exceed the available memory.':'');
  $('meshPreview').textContent='Mesh: '+nz+' × '+nx+' cells. Actual Δz = '+fmt((config.widthUm+2*v.padding)/nz)+' µm and Δx = '+fmt((config.heightUm+2*v.padding)/nx)+' µm.';
 }catch(e){
  $('materialKey').replaceChildren();
  $('geometry2d').textContent='Check the parameters to display the cross-section.';
  $('limits').textContent=e.message;
  $('meshPreview').textContent='';
 }
}
function show(){
 if(!result?.modes.length || $('mode2d').value==='')return;
 const m=result.modes[Number($('mode2d').value)];
 const c=isEIM()?(m.polarization==='quasi-TE'?'Ez':'Ex'):$('component').value;
 const map={Ex:'Ey',Ey:'Ez',Ez:'Ex',Hx:'Hy',Hy:'Hz',Hz:'Hx'};
 const field=isEIM()?null:m.fields[map[c]].real,x=result.xEdgesUm,y=result.yEdgesUm;
 const peak=a=>a.reduce((p,v)=>Math.max(p,Math.abs(v)),0);
 const max=(isEIM()?peak(m.field)*peak(m.vertical):field.reduce((p,row)=>Math.max(p,peak(row)),0))||1;
 $('fieldTitle2d').innerHTML=isEIM()?'Estimated E<sub>'+c[1]+'</sub> field':'Mode field';
 cache.get(method).selected=$('mode2d').value;
 const v=solved, f=frame(v), svg=f.svg;
 // A raster image avoids creating one DOM element for each mesh cell.
 const canvas=document.createElement('canvas');canvas.width=x.length-1;canvas.height=y.length-1;
 const ctx=canvas.getContext('2d'),img=ctx.createImageData(canvas.width,canvas.height);
 for(let j=0;j<canvas.height;j++)for(let i=0;i<canvas.width;i++){
  const sample=isEIM()?m.field[i]*m.vertical[j]:field[j][i];
  const t=Math.max(-1,Math.min(1,sample/max)),k=Math.round(255*(1-Math.abs(t))),strong=Math.round(255-65*Math.abs(t)),offset=4*((canvas.height-1-j)*canvas.width+i);
  img.data[offset]=t>=0?strong:k;img.data[offset+1]=k;img.data[offset+2]=t>=0?k:strong;img.data[offset+3]=255;
 }
 ctx.putImageData(img,0,0);
 const image=el('image',{x:0,y:0,width:500,height:f.H,href:canvas.toDataURL('image/png'),preserveAspectRatio:'none',style:'image-rendering:pixelated'});
 svg.insertBefore(image,svg.children[1]);
 // Repaint the material boundaries, without obscuring the field.
 while(svg.children.length>0&&svg.children[2]?.tagName==='rect'&&svg.children[2].getAttribute('fill')!=='none')svg.removeChild(svg.children[2]);
 for(const r of f.config.polygonRegions){const a=r.vertices[0],b=r.vertices[2];svg.append(el('rect',{x:(a.xUm+f.w/2)*f.s,y:(f.h/2-b.yUm)*f.s,width:(b.xUm-a.xUm)*f.s,height:(b.yUm-a.yUm)*f.s,fill:'none',stroke:'#273e51','stroke-width':.8}));}
 svg.setAttribute('aria-label',(isEIM()?'Estimated normalized ':'Normalized real ')+c+' field for mode '+(Number($('mode2d').value)+1));
 $('map2d').className='';$('map2d').replaceChildren(svg);
 const loc=m.localization,caption=$('localization2d');
 caption.hidden=false;
 const name=document.createElement('strong');
 name.textContent=loc.kind[0].toUpperCase()+loc.kind.slice(1)+'. ';
 caption.replaceChildren(name,loc.reason);
 if(isEIM()){
  const other=result.modes.filter(t=>t!==m&&t.polarization===m.polarization&&fmt(t.neff)===fmt(m.neff))
    .sort((a,b)=>Math.abs(a.neff-m.neff)-Math.abs(b.neff-m.neff))[0];
  if(other){
   const delta=Math.abs(m.neff-other.neff),number=result.modes.indexOf(other)+1;
   if(delta<1e-12)caption.append(' The index splitting from mode '+number+' is below numerical resolution.');
   else{
    const [mantissa,exponent]=delta.toExponential(3).split('e');
    const split=document.createElement('span');
    split.innerHTML=' Relative to mode '+number+', |Δn<sub>eff</sub>| = '+mantissa+' × 10<sup>'+exponent.replace('-','−')+'</sup>.';
    caption.append(split);
   }
  }
 }
 for(const row of $('results2d').querySelectorAll('[data-mode-index]')){
   row.classList.toggle('selected',row.dataset.modeIndex===$('mode2d').value);
 }
}
function updateModeOptions(){
 if(!result)return;
 const filter=$('modeFilter').value, polarization=$('polarizationFilter').value, modes=result.modes;
 const previous=$('mode2d').value||cache.get(method)?.selected;
 $('mode2d').innerHTML='';
 for(let i=0;i<modes.length;i++){
  const m=modes[i],matches=(filter==='all'||m.localization.kind===filter)&&(polarization==='all'||m.polarization===polarization);
  const row=$('results2d').querySelector('[data-mode-index="'+i+'"]');if(row)row.hidden=!matches;
  if(!matches)continue;
  const opt=document.createElement('option');opt.value=i;opt.textContent=isEIM()?`${i+1} (${m.polarization}, ${m.parity}), ${fmt(m.neff)}`:`${i+1} (effective index ${fmt(m.neff)})`;$('mode2d').append(opt);
 }
 const options=Array.from($('mode2d').options);
 if(options.some(o=>o.value===previous))$('mode2d').value=previous;
 else if(options.length){
   // Start with an edge candidate when possible. Keep the original mode numbers.
   const score=opt=>{
     const loc=modes[Number(opt.value)].localization;
     return (loc.kind==='edge-localized'?2:0)+(isEIM()?0:(loc.fraction??-1));
   };
   $('mode2d').value=options.reduce((a,b)=>score(b)>score(a)?b:a).value;
 }
 const count=$('mode2d').options.length, summary=$('filterSummary');
 if(summary)summary.textContent=`Showing ${count} of ${modes.length} calculated modes.`+
   (modes.some(m=>m.localization.kind==='edge-localized')?'':' None of the calculated modes meets the edge-localization criteria.');
 $('mode2d').disabled=!$('mode2d').options.length;
 if($('mode2d').disabled){emptyField('No modes match both filters. Change the filters or request more modes.');return;}
 show();
}
function showSlabIndices(){
 const info=document.createElement('div');
 info.className='eim-steps';
 const indices=result.slabs.map(s=>s.polarization+' ('+(s.polarization==='quasi-TE'?'TE₀':'TM₀')+'): film '+fmt(s.film)+', spacer '+fmt(s.spacer)).join('<br>');
 info.innerHTML='<strong>Vertical slab indices used in the lateral calculation</strong><br>'+indices+
   (solved.nl===solved.nc?'<br>The spacer is uniform cladding, so its index stays at '+fmt(solved.nc)+'.':'');
 $('results2d').append(info);
}
function showResults(){
 if(!isEIM())$('solvedMesh').textContent=`The ${result.backend} solver used a ${result.nx} × ${result.ny} mesh with Δz = ${fmt(result.dxUm)} µm and Δx = ${fmt(result.dyUm)} µm.`;
 $('solvedMesh').hidden=isEIM();
 const modes=result.modes,width=solved.n*(solved.d1+2*solved.d2+solved.d3);
 for(const m of modes)m.localization=classifyLocalization(m,result.xEdgesUm,result.yEdgesUm,width,solved.height,solved.n);
 const table=document.createElement('table'),head=table.createTHead().insertRow(),body=table.createTBody();
 const labels=['Mode','Effective index','Polarization','Localization','Outer quarters','Peak cell',isEIM()?'Lateral parity':'Residual'];
 for(const label of labels){
   const th=document.createElement('th');
   th.scope='col';th.textContent=label;head.append(th);
 }
 modes.forEach((m,i)=>{
   const tr=body.insertRow(),{kind,fraction,peaks}=m.localization;
   tr.dataset.modeIndex=i;
   const peak=peaks.length===solved.n&&solved.n>1?'All':peaks.join(', ')||'—';
   const share=fraction==null?'—':fmt(100*fraction)+'%';
   [i+1,fmt(m.neff),m.polarization,kind,share,peak,isEIM()?m.parity:m.residual.toExponential(2)].forEach((value,k)=>{
     const td=tr.insertCell();td.dataset.label=labels[k];td.textContent=value;
   });
 });
 const scroller=document.createElement('div');scroller.className='table-scroll';scroller.append(table);$('results2d').replaceChildren(scroller);
 if(isEIM())showSlabIndices();
 const summary=document.createElement('p');summary.id='filterSummary';summary.className='hint';$('results2d').append(summary);
 const note=document.createElement('div');
 note.innerHTML=`<p>${isEIM()?'We integrate the squared magnitude of the reconstructed dominant electric field over the rectangular stack.':'We integrate |E|² over the rectangular stack, using all three complex electric field components.'} The outer quarters together occupy half the stack width. Their percentage measures field concentration within the stack. ${isEIM()?'The classification is approximate because the vertical and lateral profiles are separated.':'It is independent of the component displayed on the map.'} We number the cells from left to right and report where the cell integral is largest.</p>
   <p>To follow the envelope towards the centre, we average the integrals of cells at equal distances from the nearest end. For odd N, we use the central cell on its own.</p>
   <ul><li><b>Edge-localized.</b> Only end cells attain the maximum, the mean profile never rises inwards and the outer quarters contain at least two thirds of the integrated intensity.</li>
   <li><b>Bulk-like.</b> The outer quarters contain at most half the intensity and the peak is not restricted to the end cells.</li>
   <li><b>Ambiguous.</b> The tests disagree or fewer than five cells are available to assess the decay.</li>
   <li><b>Undetermined.</b> The field or the unit cells could not be resolved.</li></ul>
   <p>These thresholds are practical choices for comparing field profiles. Establishing a bandgap or a topological origin requires a separate analysis of the periodic structure and its termination.</p>`;
 const pol=document.createElement('p');
 pol.innerHTML=isEIM()?'The polarization is imposed by the slab family. Lateral parity describes the dominant electric field about the centre of the stack.':'The polarization labels are approximate. In the coordinates shown here, the dominant electric field component is E<sub>z</sub> for quasi-TE modes and E<sub>x</sub> for quasi-TM modes.';
 const info=document.createElement('details');info.className='parameter-help';const label=document.createElement('summary');label.textContent='How modes are classified';info.append(label,note,pol);$('results2d').append(info);
 const warnings=[...result.warnings],cellsAcross=Math.min(solved.d1,solved.d2,solved.d3)/result.dxUm;
 if(!isEIM()&&cellsAcross<4)warnings.push('The narrowest layer spans fewer than 4 horizontal grid cells. Treat the field and effective indices as qualitative.');
 if(isEIM())warnings.push('The two methods can return different modes near the same target index. Compare polarization, parity and field profiles before assigning a correspondence.');
 $('warnings2d').textContent=warnings.join('\n');
 if(modes.length)updateModeOptions();else emptyField('No guided modes found. Check the geometry, wavelength and search settings.');
}
function writeMethod(){
 const url=new URL(location.href);
 if(isEIM())url.searchParams.set('solver','eim');
 else url.searchParams.delete('solver');
 history.replaceState(null,'',url);
}
function stop(){
 worker?.terminate();
 worker=null;
 $('solve2d').disabled=false;
 $('cancel2d').disabled=true;
}
function clearResult(message='Ready to solve.'){
 stop();
 result=solved=null;
 $('status2d').textContent=message;
 $('solvedMesh').hidden=true;
 $('warnings2d').textContent='';
 $('results2d').textContent='No calculation yet.';
 emptyField('Run the solver to display the mode field.');
}
function displaySolution(entry){
 solved=entry.v;
 result=entry.result;
 $('status2d').textContent=isEIM()?'Effective index estimate at '+fmt(solved.lambda)+' µm.':
   'Solved on a '+result.nx+' × '+result.ny+' mesh.';
 showResults();
}
function refresh(){
 clearResult();
 geometry();
 const entry=cache.get(method);
 if(entry&&entry.key===settingsKey(vals()))displaySolution(entry);
}
function updateMethod(){
 $('vectorMethod').setAttribute('aria-pressed',String(!isEIM()));
 $('eimMethod').setAttribute('aria-pressed',String(isEIM()));
 for(const el of document.querySelectorAll('.two-d [data-vector]'))el.hidden=isEIM();
 for(const el of document.querySelectorAll('.two-d [data-eim]'))el.hidden=!isEIM();
 $('paddingLabel').textContent=isEIM()?'Display padding':'Cladding padding';
 $('modesTitle2d').textContent=isEIM()?'Estimated modes':'Calculated modes';
 $('component').closest('.field-controls').classList.toggle('eim-controls',isEIM());
 $('modeFilter').value=$('polarizationFilter').value='all';
 refresh();
}
for(const next of ['vector','eim'])$(next+'Method').onclick=()=>{
 if(method===next)return;
 method=next;
 writeMethod();
 updateMethod();
};
function failure(message){
 clearResult('Calculation failed.');
 $('warnings2d').textContent=message;
 $('results2d').textContent='No result.';
 $('map2d').textContent='No field available.';
}
$('solve2d').onclick=()=>{
 const v=vals();
 let config;
 try{config=makeConfig(v);}catch(e){$('limits').textContent=e.message;return;}
 clearResult('Solving in this browser…');
 $('limits').textContent='';
 $('results2d').textContent='Calculating…';
 emptyField('Calculating the field…');
 $('solve2d').disabled=true;
 $('cancel2d').disabled=false;
 cache.delete(method);
 try{
  const active=worker=new Worker(isEIM()?'finite2d-eim-worker.js?v=47':'finite2d-worker.js?v=7',{type:'module'});
  active.onmessage=({data})=>{
   if(worker!==active)return;
   stop();
   if(data.error)return failure(data.error);
   const entry={v,key:settingsKey(v),result:data.result};
   cache.set(method,entry);
   if(entry.key===settingsKey(vals()))displaySolution(entry);
   else refresh();
  };
  active.onerror=e=>{if(worker===active)failure(e.message||'The solver could not be loaded.');};
  active.postMessage(isEIM()?v:config);
 }catch(e){failure(e.message);}
};
$('cancel2d').onclick=()=>clearResult('Calculation cancelled.');
$('open2dParams').onclick=()=>{document.body.classList.add('editing2d');window.scrollTo(0,0);$('reset2d').focus();};
$('apply2dParams').onclick=()=>{document.body.classList.remove('editing2d');window.scrollTo(0,0);$('open2dParams').focus();};
$('solve2dMain').onclick=()=>$('solve2d').click();
$('cancel2dMain').onclick=()=>$('cancel2d').click();
const syncMobileActions=()=>{
 $('solve2dMain').disabled=$('solve2d').disabled;
 $('cancel2dMain').disabled=$('cancel2d').disabled;
 $('status2dMain').textContent=$('status2d').textContent;
 $('status2dMain').className=$('status2d').className;
 $('mobile2dError').textContent=$('limits').textContent;
};
const actionObserver=new MutationObserver(syncMobileActions);
for(const id of ['solve2d','cancel2d','status2d','limits'])actionObserver.observe($(id),{attributes:true,childList:true,subtree:true,characterData:true});
syncMobileActions();
for(const id of fields)$(id).addEventListener('change',refresh);
$('eimFamily').onchange=()=>{
 $('polarizationFilter').value='all';
 refresh();
};
$('mode2d').onchange=show;$('modeFilter').onchange=updateModeOptions;$('polarizationFilter').onchange=updateModeOptions;$('component').onchange=show;setSource(location.hash);


