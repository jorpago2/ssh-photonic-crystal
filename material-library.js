import {builtins,materialGroups,materialInfo} from './material-catalog.js?v=56';
import {validateMaterial,materialIndex,materialProperties,parseComplexMaterialCSV,indicesAt,materialKappa,alphaFromKappa} from './material-laws.js?v=56';
import {formatResult as fmt,readParameter,setParameter} from './parameter-input.js?v=2';
import {downloadFile} from './workspace-export.js?v=53';

const $=id=>document.getElementById('ml'+id);
const layers={nh:'Film',nl:'Spacer',nc:'Cladding'};
const names={constant:'Constant index',cauchy:'Cauchy',sellmeier:'Sellmeier',table:'Tabulated index'};
const storageKey='ssh.custom-materials.v1';
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const manualId='manual-layer-index';
function realLaw(model){
  if(!model)return undefined;
  const copy={...model};
  delete copy.extinction;
  return copy;
}
function lossLabel(ext){
  if(!ext)return 'No extinction data are assigned. We assume κ = 0.';
  if(ext.kind==='table')return 'We interpolate signed κ linearly between tabulated wavelengths.';
  if(ext.kind==='constant')return 'We hold κ at '+fmt(ext.kappa)+' across the spectrum.';
  return 'We hold the net power '+(ext.alpha<0?'gain':'attenuation')+' at '+fmt(Math.abs(ext.alpha))+' cm⁻¹ across the spectrum.';
}
function lossControls(key,label,sourceLabel){
  return `<div class="ml-setting">
    <label>${key==='Editor'?'Absorption and gain':'Layer setting'}
      <select id="mlLoss${key}" aria-label="${label} absorption and gain">
        ${sourceLabel?'<option value="source">'+sourceLabel+'</option>':''}
        <option value="off">Lossless (κ = 0)</option>
        <option value="constant">Signed κ</option>
        <option value="loss">Absorption (cm⁻¹)</option>
        <option value="gain">Gain (cm⁻¹)</option>
      </select>
    </label>
    <label hidden><span id="mlUnits${key}"></span><input id="mlAmount${key}" type="number" step="any" aria-label="${label} coefficient"></label>
  </div>`;
}
function syncLoss(key){
  const kind=$('Loss'+key).value,input=$('Amount'+key),signed=kind==='constant';
  input.disabled=kind==='source'||kind==='off';
  input.parentElement.hidden=input.disabled;
  input.required=!input.disabled;
  input.min=signed?'':'0';
  $('Units'+key).textContent=signed?'κ':(kind==='gain'?'Gain':'Loss')+' (cm⁻¹)';
}
function setLoss(key,ext,source=false){
  const kind=source?'source':!ext?'off':ext.kind==='alpha'?(ext.alpha<0?'gain':'loss'):ext.kind;
  $('Loss'+key).value=kind;
  $('Amount'+key).value=ext?.kind==='alpha'?Math.abs(ext.alpha):ext?.kappa??'';
  syncLoss(key);
}
function readLoss(key,source){
  const kind=$('Loss'+key).value;
  if(kind==='source')return source;
  if(kind==='off')return undefined;
  const v=$('Amount'+key).valueAsNumber,label=layers[key]||'Material';
  if(!Number.isFinite(v))throw Error(label+' needs a finite coefficient.');
  if(kind==='constant')return {kind:'constant',kappa:v};
  if(v<0)throw Error(label+' needs a nonnegative magnitude in cm⁻¹. Use the gain setting for amplification.');
  return {kind:'alpha',alpha:kind==='gain'?-v:v};
}
function text(tag,value){
  const node=document.createElement(tag);
  node.textContent=value;
  return node;
}
function checked(model){
  if(typeof model?.name!=='string'||!model.name.trim()||model.name.length>80||/[<>\x00-\x1f]/.test(model.name))
    throw Error('Use a material name of up to 80 characters without angle brackets.');
  validateMaterial(model);
  return model;
}
export function readMaterials(raw){
  if(!raw)return undefined;
  const data=JSON.parse(raw),models={};
  for(const k of Object.keys(layers))if(data[k])models[k]=checked(data[k]);
  return Object.keys(models).length?models:undefined;
}
export function assignmentText(p){
  return Object.entries(layers).filter(([k])=>p.materials?.[k]&&!(k==='nc'&&p.linked))
    .map(([k,label])=>{
      const m=p.materials[k],e=m.extinction;
      const name=m.id===manualId?'n = '+fmt(m.n):m.name;
      const value=!e?'':e.kind==='table'?'tabulated κ':e.kind==='constant'?'κ = '+fmt(e.kappa):
        (e.alpha<0?'gain ':'loss ')+fmt(Math.abs(e.alpha))+' cm⁻¹';
      return label+' uses '+name+(value?' with '+value:'')+'.';
    }).join(' ');
}
function formula(m){
  if(m.kind==='constant')return 'n = '+m.n;
  if(m.kind==='table')return m.points.length+' tabulated points. We interpolate n with a cubic spline (linear or quadratic for fewer than four points). Noise can strongly affect D, especially near the endpoints.';
  if(m.kind==='cauchy')return 'n = A + B/λ² + C/λ⁴, with λ in µm. A = '+m.A+', B = '+m.B+' µm² and C = '+m.C+' µm⁴.';
  return 'n² = 1 + Σ Bⱼ λ²/(λ² − Cⱼ), with λ in µm. A term with Cⱼ = 0 adds a constant to n². The pairs (Bⱼ, Cⱼ in µm²) are '+m.terms.map(pair=>'('+pair.join(', ')+')').join(', ')+'.';
}

const quantities={n:'Refractive index, n',ng:'Group index',D:'D [fs/(nm cm)]',kappa:'Extinction coefficient, κ',alpha:'Power attenuation, α (cm⁻¹)'};
const X0=87,X1=502;
function chart(data,probe,key){
  const a=data[0].lambda,b=data.at(-1).lambda;
  let low=Infinity,high=-Infinity;
  for(const row of data){low=Math.min(low,row[key]);high=Math.max(high,row[key]);}
  const span=high-low,centre=(high+low)/2;
  const pad=span===0?(Math.abs(low)*.1||.01):.09*span;
  const x=v=>X0+(X1-X0)*(v-a)/(b-a),y=v=>209-188*(v-low+pad)/(high-low+2*pad);
  const offset=span>0&&Math.abs(centre)>100*span?centre:0;
  const extent=Math.max(Math.abs(high-offset),Math.abs(low-offset),pad);
  const power=extent<.01||extent>=1e4?Math.floor(Math.log10(extent)):0;
  const scale=10**power;
  const axisNote=[offset?'Offset '+offset.toPrecision(8):'',power?'Scale × 10^'+power:''].filter(Boolean).join('     ');
  const ticks=Array.from({length:5},(_,i)=>{
    const u=a+i*(b-a)/4,v=low-pad+i*(high-low+2*pad)/4;
    const tick=(v-offset)/scale;
    return `<path d="M${x(u)} 209v-6 M87 ${y(v)}h6" stroke="#1b3042"/>
      <text x="${x(u)}" y="230" text-anchor="${i===4&&fmt(u).length>5?'end':'middle'}">${fmt(u)}</text><text x="79" y="${y(v)+5}" text-anchor="end">${Number(tick.toFixed(3))}</text>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="528" height="267" viewBox="0 0 528 267" role="img" aria-label="${quantities[key]} versus vacuum wavelength" font-family="Arial,sans-serif" font-size="16" fill="#192e42" text-anchor="middle">
    <rect width="528" height="267" fill="white"/><rect x="87" y="21" width="415" height="188" fill="none" stroke="#192e42" stroke-width="1.4"/>
    ${ticks}<text x="295" y="257">Vacuum wavelength (nm)</text>
    <text transform="translate(17 115) rotate(-90)" font-size="15">${quantities[key]}</text>
    ${axisNote?`<text x="295" y="14" font-size="13">${axisNote}</text>`:''}
    ${low<0&&high>0?`<path d="M87 ${y(0)}H502" stroke="#667684" stroke-dasharray="4 4"/>`:''}
    <polyline fill="none" stroke="#0068a6" stroke-width="2.6" points="${data.map(r=>x(r.lambda).toFixed(2)+','+y(r[key]).toFixed(2)).join(' ')}"/>
    <path d="M${x(probe.lambda)} 21V209" stroke="#a7490a" stroke-dasharray="5 4"/>
    <circle cx="${x(probe.lambda)}" cy="${y(probe[key])}" r="5" fill="#c65300" stroke="white"/></svg>`;
}

export function installMaterials(api){
  const dialog=document.getElementById('materialDialog');
  let source,custom=[],catalog=[],assigned,editing,quantity='n',data=[],fileToken=0;
  const linked=()=>$('Linked').checked;
  const wave=()=>readParameter($('Lambda'));
  const layerModel=k=>catalog[Number($('Pick'+k).value)];
  const inspectedLayer=()=>Object.hasOwn(layers,$('Selected').value)?$('Selected').value:null;
  const selected=()=>inspectedLayer()?effectiveModel(inspectedLayer()):catalog[Number($('Selected').value)];
  function effectiveModel(key){
    const k=key==='nc'&&linked()?'nl':key;
    const base=layerModel(k)||{id:manualId,name:'Manual index',kind:'constant',n:readParameter($('Index'+k)),min:1e-6,max:1e9};
    const extinction=readLoss(k,base.extinction);
    if(extinction===base.extinction)return base;
    return extinction?{...base,extinction}:realLaw(base);
  }
  function write(list){
    localStorage.setItem(storageKey,JSON.stringify(list));
    custom=list;
  }
  function options(focus){
    catalog=[...builtins,...custom];
    for(const m of Object.values(assigned))if(m&&!catalog.some(c=>same(c,m)))catalog.push(m);
    const groups=[...materialGroups,['My materials',custom],['Project copies',catalog.slice(builtins.length+custom.length)]];
    const choices=()=>groups.filter(([,models])=>models.length).map(([label,models])=>{
      const group=document.createElement('optgroup');
      group.label=label;
      for(const m of models){
        const option=new Option(m.name,catalog.indexOf(m));
        option.title=names[m.kind]+' · '+m.min+'–'+m.max+' nm';
        group.append(option);
      }
      return group;
    });
    const current=document.createElement('optgroup');
    current.label='Current waveguide settings';
    for(const [k,name] of Object.entries(layers))current.append(new Option(name+' with layer settings',k));
    $('Selected').replaceChildren(current,...choices());
    $('Selected').value=Math.max(0,catalog.findIndex(c=>same(c,focus)));
    for(const k of Object.keys(layers)){
      const select=$('Pick'+k);
      select.replaceChildren(new Option('Manual index',-1),...choices());
      select.value=catalog.findIndex(c=>same(c,assigned[k]));
    }
    preview();
    inspect();
  }
  function values(){
    const lambda=wave(),p={...source.guide.p,linked:linked()},models={};
    if(!(lambda>0))throw Error('Enter a positive wavelength in nm.');
    for(const k of Object.keys(layers)){
      if(k==='nc'&&p.linked)continue;
      const model=effectiveModel(k);
      if(model.id===manualId&&!model.extinction)p[k]=model.n;
      else models[k]=model;
    }
    if(Object.keys(models).length)p.materials=models;
    else delete p.materials;
    const q=indicesAt(p,lambda);
    if(![q.nh,q.nl,q.nc].every(n=>n>=1&&n<=4.2))throw Error('Each index must be between 1 and 4.2 at the operating wavelength.');
    if(q.nh<=q.nl)throw Error('The film index must exceed the spacer index.');
    q.f=(q.d1+2*q.d2+q.d3)/lambda;
    return {...source.guide,p:q,lambda};
  }
  function preview(){
    if(linked())$('Picknc').value=$('Picknl').value;
    $('Error').textContent='';
    for(const k of Object.keys(layers)){
      const match=k==='nc'&&linked(),input=$('Index'+k),model=layerModel(k);
      $('Pick'+k).disabled=match;
      $('LossBox'+k).hidden=match;
      if(!match){
        try{
          const m=effectiveModel(k),v=materialKappa(m,wave());
          $('LossRead'+k).textContent=(v>0?'Loss, ':v<0?'Gain, ':'')+'κ = '+fmt(v);
          $('LossHint'+k).textContent=$('Loss'+k).value==='source'?lossLabel(m.extinction):
            'This setting replaces the material value in the '+layers[k].toLowerCase()+'. Positive κ means loss. Negative κ means gain.';
        }catch{
          $('LossRead'+k).textContent='Unavailable';
          $('LossHint'+k).textContent='';
        }
      }
      input.disabled=match||!!model;
      if(match||model){
        try{input.value=fmt(match?Number($('Indexnl').value):materialIndex(model,wave()));}
        catch{setParameter(input,NaN);}
      }
    }
    try{values();$('Apply').disabled=false;}
    catch(e){$('Error').textContent=e.message;$('Apply').disabled=true;}
  }
  function clearPlot(message){
    $('PlotError').textContent=message;
    $('Plot').replaceChildren();
    for(const b of dialog.querySelectorAll('[data-quantity] b'))b.textContent='—';
    $('CSV').disabled=$('SVG').disabled=true;
  }
  function draw(){
    const a=$('Min').valueAsNumber,b=$('Max').valueAsNumber,t=readParameter($('Probe'));
    $('PlotError').textContent='';
    try{
      const m=selected();
      if(!(a>=m.min&&b<=m.max&&b>a))throw Error('Choose increasing limits within '+m.min+'–'+m.max+' nm.');
      if(!(t>=a&&t<=b))throw Error('Choose an inspection wavelength within the plotted interval.');
      const sample=lambda=>{
        const kappa=materialKappa(m,lambda);
        const alpha=m.extinction?.kind==='alpha'?m.extinction.alpha:alphaFromKappa(kappa,lambda);
        return {lambda,...materialProperties(m,lambda),kappa,alpha};
      };
      // Include the actual sample wavelengths so narrow absorption peaks and
      // gain sign changes cannot disappear between regular plotting points.
      const grid=new Set(Array.from({length:321},(_,i)=>i===320?b:a+(b-a)*i/320));
      for(const rows of [m.points,m.extinction?.points]){
        for(const [w] of rows||[])if(w>=a&&w<=b)grid.add(w);
      }
      const sorted=Array.from(grid).sort((a,b)=>a-b);
      data=sorted.filter((w,i)=>!i||w-sorted[i-1]>16*Number.EPSILON*w).map(sample);
      const probe=sample(t);
      for(const button of dialog.querySelectorAll('[data-quantity]')){
        button.setAttribute('aria-pressed',String(button.dataset.quantity===quantity));
        button.querySelector('b').textContent=fmt(probe[button.dataset.quantity]);
      }
      $('Plot').innerHTML=chart(data,probe,quantity);
      $('CSV').disabled=$('SVG').disabled=false;
    }catch(e){
      clearPlot(e.message);
    }
  }
  function inspect(){
    const key=inspectedLayer(),desc=$('Description');
    $('Confirm').hidden=true;
    $('Edit').hidden=$('Delete').hidden=true;
    $('Copy').disabled=false;
    let m;
    try{m=selected();}
    catch(e){desc.replaceChildren();$('Copy').disabled=true;clearPlot(e.message);return;}
    $('Edit').hidden=$('Delete').hidden=!!key||!custom.includes(m);
    const k=key==='nc'&&linked()?'nl':key;
    const base=key?layerModel(k):m;
    const info=builtins.includes(base)?materialInfo[base.id]:null;
    const range=m.id===manualId?'':', '+m.min+'–'+m.max+' nm';
    desc.replaceChildren(text('strong',(key?m.name+'. ':'')+names[m.kind]+range+'.'));
    if(info?.url){
      const link=text('a',info.citation);
      link.href=info.url;link.target='_blank';link.rel='noopener';
      desc.append(' ',link);
    }
    if(info?.note)desc.append(text('p',info.note));
    const override=key&&$('Loss'+k).value!=='source';
    desc.append(text('p',override?(m.extinction?'Layer override. '+lossLabel(m.extinction):'This layer is lossless (κ = 0).'):lossLabel(m.extinction)));
    const detail=document.createElement('details');
    detail.append(text('summary','Model and units'),text('p',formula(m)),
      text('p','The group index n − λ dn/dλ and material dispersion −(λ/c) d²n/dλ² use the real part n. They exclude waveguide dispersion. We report D in fs/(nm cm) and signed power attenuation α = 4πκ/λ in cm⁻¹.'));
    desc.append(detail);
    const t=Math.max(m.min,Math.min(m.max,wave()||1550));
    const a=Math.max(m.min,Math.floor(t*.65)),b=Math.min(m.max,Math.ceil(t*1.35));
    $('Min').value=m.kind==='table'?m.min:a;
    $('Max').value=m.kind==='table'?m.max:b;
    setParameter($('Probe'),t);
    draw();
  }
  function open(){
    source=api.source();
    assigned={...source.guide.p.materials};
    $('Context').textContent=source.note;
    $('Notice').textContent='';
    try{custom=JSON.parse(localStorage.getItem(storageKey)||'[]').map(checked);}
    catch(e){custom=[];$('Notice').textContent='The local collection could not be read. '+e.message;}
    setParameter($('Lambda'),source.guide.lambda);
    $('Layers').replaceChildren();
    for(const [k,name] of Object.entries(layers)){
      const line=document.createElement('div');
      line.className='ml-layer';
      line.innerHTML=`<label>${name}<select id="mlPick${k}" aria-label="${name} material"></select></label>
        <input id="mlIndex${k}" type="number" step="any" min="1" max="4.2" aria-label="${name} index at operating wavelength">`;
      const box=document.createElement('details');
      box.className='ml-loss';box.id='mlLossBox'+k;
      box.innerHTML=`<summary>Absorption and gain <span id="mlLossRead${k}"></span></summary>
        ${lossControls(k,name,'Use material data')}<p class="ml-hint" id="mlLossHint${k}"></p>`;
      $('Layers').append(line,box);
      setParameter($('Index'+k),source.guide.p[k]);
      // Reopen an override against its original library entry when the real
      // law still matches. Older lossless snapshots must stay lossless even
      // when the current library has acquired extinction measurements.
      const saved=assigned[k],manual=saved?.id===manualId;
      const reference=saved&&[...builtins,...custom].find(c=>same(realLaw(c),realLaw(saved)));
      const override=manual||(reference&&saved.extinction?.kind!=='table'&&!same(saved.extinction,reference.extinction));
      if(manual)delete assigned[k];
      else if(override)assigned[k]=reference;
      setLoss(k,saved?.extinction,!override);
      const showLayer=()=>{
        $('Selected').value=k;
        if(!['kappa','alpha'].includes(quantity))quantity=$('Loss'+k).value==='constant'?'kappa':'alpha';
        preview();inspect();
      };
      box.ontoggle=()=>{if(box.open)showLayer();};
      $('Loss'+k).onchange=()=>{
        $('Amount'+k).value='';
        syncLoss(k);
        showLayer();
        if(!$('Amount'+k).disabled)$('Amount'+k).focus();
      };
      $('Amount'+k).oninput=showLayer;
      $('Pick'+k).onchange=()=>{
        const previous=assigned[k];
        assigned[k]=layerModel(k);
        setLoss(k,undefined,true);
        if(!assigned[k]&&previous){
          try{setParameter($('Index'+k),materialIndex(previous,wave()));}
          catch{setParameter($('Index'+k),source.guide.p[k]);}
        }
        $('Selected').value=assigned[k]?$('Pick'+k).value:k;
        preview();
        inspect();
      };
      if(k==='nl'){
        const check=document.createElement('label');
        check.className='ml-check';
        check.innerHTML='<input id="mlLinked" type="checkbox"> Use the spacer material for the cladding';
        $('Layers').append(check);
      }
    }
    $('Linked').checked=!!source.guide.p.linked;
    let manualCladding=source.guide.p.nc;
    $('Linked').onchange=()=>{
      if(linked()&&!assigned.nc)manualCladding=readParameter($('Indexnc'));
      if(!linked()){
        $('Picknc').value=catalog.findIndex(c=>same(c,assigned.nc));
        if(!assigned.nc)setParameter($('Indexnc'),manualCladding);
      }
      preview();
      if(inspectedLayer()==='nc')inspect();
    };
    $('Linked').disabled=!!source.matched;
    $('Main').hidden=false;$('Editor').hidden=true;
    options(assigned.nh||assigned.nl||builtins.find(m=>m.id==='nitride'));
    const active=Object.keys(layers).find(k=>!(k==='nc'&&linked())&&$('Loss'+k).value!=='source');
    if(active){$('Selected').value=active;inspect();}
    dialog.showModal();
    dialog.scrollTop=0;
  }
  for(const id of ['openMaterials','assignMaterials'])document.getElementById(id).onclick=open;
  $('Close').onclick=()=>dialog.close();
  $('Browse').onclick=()=>{$('Selected').focus();$('Selected').scrollIntoView({block:'center'});};
  $('Assign').onclick=()=>{dialog.scrollTop=0;$('Picknh').focus({preventScroll:true});};
  $('Layers').oninput=e=>{
    if(e.target.id?.startsWith('mlIndex')){
      preview();
      if(inspectedLayer())inspect();
    }
  };
  $('Lambda').oninput=preview;
  $('Lambda').onchange=inspect;
  $('Apply').onclick=async()=>{
    try{await api.apply(values());dialog.close();}
    catch(e){$('Error').textContent=e.message;}
  };
  $('Selected').onchange=inspect;
  for(const k of ['Min','Max'])$(k).onchange=()=>{
    setParameter($('Probe'),Math.min($('Max').valueAsNumber,Math.max($('Min').valueAsNumber,readParameter($('Probe')))));
    draw();
  };
  $('Probe').onchange=draw;
  for(const button of dialog.querySelectorAll('[data-quantity]'))button.onclick=()=>{quantity=button.dataset.quantity;draw();};
  $('Plot').onclick=e=>{
    const svg=$('Plot').querySelector('svg');
    if(!svg)return;
    const x=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse()).x;
    const fraction=Math.max(0,Math.min(1,(x-X0)/(X1-X0)));
    setParameter($('Probe'),data[0].lambda+fraction*(data.at(-1).lambda-data[0].lambda));
    draw();
  };
  const filename=()=>selected().name.replace(/[^\p{L}\d.-]+/gu,'-');
  $('CSV').onclick=()=>downloadFile(filename()+'.csv',['wavelength_nm,n,kappa,alpha_cm_inv,group_index,D_fs_per_nm_cm',...data.map(r=>[r.lambda,r.n,r.kappa,r.alpha,r.ng,r.D])].join('\n'),'text/csv');
  $('SVG').onclick=()=>downloadFile(filename()+'-'+quantity+'.svg',$('Plot').innerHTML,'image/svg+xml');

  function termRow([b,c]=['','']){
    const row=document.createElement('div');
    row.className='ml-term';
    row.innerHTML='<label>B<input type="number" step="any" required></label><label>C (µm²)<input type="number" step="any" required></label><button type="button">Remove</button>';
    const [B,C]=row.querySelectorAll('input');
    B.value=b;C.value=c;
    row.querySelector('button').onclick=()=>row.remove();
    $('Terms').append(row);
  }
  function editorFields(m={}){
    const kind=$('Kind').value,host=$('Coefficients'),token=++fileToken;
    $('Bounds').hidden=kind==='table';
    $('Lo').disabled=$('Hi').disabled=kind==='table';
    $('EditorError').textContent='';
    $('EditorLoss').innerHTML=lossControls('Editor','Material',kind==='table'?'Use CSV κ if present':null);
    setLoss('Editor',m.extinction,kind==='table'&&(!m.extinction||m.extinction.kind==='table'));
    $('LossEditor').onchange=()=>{$('AmountEditor').value='';syncLoss('Editor');};
    if(kind==='sellmeier'){
      host.innerHTML='<p>n² = 1 + Σ Bⱼ λ²/(λ² − Cⱼ). Enter Cⱼ in µm². Set Cⱼ to zero for a constant contribution to n².</p><div id="mlTerms"></div><button type="button" id="mlTerm">Add term</button>';
      for(const term of m.terms||[undefined])termRow(term);
      $('Term').onclick=()=>termRow();
    }else if(kind==='table'){
      host.innerHTML=`<label>Wavelength unit<select id="mlUnit"><option value="nm">nm</option><option value="um">µm</option></select></label>
        <label>Import CSV<input type="file" id="mlFile" accept=".csv,.txt,text/csv,text/plain"></label>
        <label>Wavelength, n and optional signed κ<textarea id="mlData" rows="8" required placeholder="wavelength_nm,n,kappa&#10;1500,1.445,0.00002&#10;1550,1.444,0.00001&#10;1600,1.443,0"></textarea></label>
        <p class="ml-hint">Use two or three columns with an optional header. The samples set the wavelength limits. We interpolate κ linearly. Smooth, closely spaced values of n help resolve dispersion.</p>`;
      $('Data').value=m.points?.map(([w,n],i)=>m.extinction?.kind==='table'?
        [w,n,m.extinction.points[i]?.[0]===w?m.extinction.points[i][1]:materialKappa(m,w)].join(','):[w,n].join(',')).join('\n')||'';
      $('File').onchange=async()=>{
        const file=$('File').files[0];
        if(!file)return;
        try{const value=await file.text();if(token===fileToken)$('Data').value=value;}
        catch(e){$('EditorError').textContent=e.message;}
      };
    }else{
      const coeff=kind==='constant'?{n:'Real refractive index'}:{A:'A',B:'B (µm²)',C:'C (µm⁴)'};
      host.replaceChildren();
      if(kind==='cauchy')host.append(text('p','n = A + B/λ² + C/λ⁴, with λ in µm.'));
      for(const [key,label] of Object.entries(coeff)){
        const row=text('label',label),input=document.createElement('input');
        input.type='number';input.step='any';input.required=true;input.id='mlCoef'+key;
        input.value=m[key]??(key==='C'?0:'');row.append(input);host.append(row);
      }
    }
  }
  function editor(m,edit){
    editing=edit?m:null;
    $('Main').hidden=true;$('Editor').hidden=false;
    $('EditorTitle').textContent=edit?'Edit material':'Add material';
    $('Name').value=m?m.name+(edit?'':' copy'):'';
    $('Kind').value=m?.kind||'constant';
    $('Lo').value=m?.id===manualId?400:m?.min??400;$('Hi').value=m?.id===manualId?2500:m?.max??2500;
    editorFields(m||{});
    dialog.scrollTop=0;$('Name').focus();
  }
  $('New').onclick=()=>editor(null,false);
  $('Copy').onclick=()=>editor(selected(),false);
  $('Edit').onclick=()=>editor(selected(),true);
  $('Cancel').onclick=()=>{$('Editor').hidden=true;$('Main').hidden=false;};
  $('Kind').onchange=()=>editorFields();
  $('Editor').onsubmit=e=>{
    e.preventDefault();
    try{
      const m={id:editing?.id||crypto.randomUUID(),name:$('Name').value.trim(),kind:$('Kind').value,min:$('Lo').valueAsNumber,max:$('Hi').valueAsNumber};
      if([...builtins,...custom].some(c=>c!==editing&&c.name.toLowerCase()===m.name.toLowerCase()))throw Error('Choose a distinct material name.');
      let tabulated;
      if(m.kind==='table'){
        const parsed=parseComplexMaterialCSV($('Data').value,$('Unit').value);
        m.points=parsed.points;tabulated=parsed.extinction;
        m.min=m.points[0][0];m.max=m.points.at(-1)[0];
      }else if(m.kind==='sellmeier')m.terms=[...$('Terms').children].map(row=>[...row.querySelectorAll('input')].map(i=>i.valueAsNumber));
      else for(const key of m.kind==='constant'?['n']:['A','B','C'])m[key]=$('Coef'+key).valueAsNumber;
      const extinction=readLoss('Editor',tabulated);
      if(extinction)m.extinction=extinction;
      checked(m);
      write(editing?custom.map(c=>c===editing?m:c):[...custom,m]);
      for(const k of Object.keys(layers))if(editing&&same(assigned[k],editing))assigned[k]=m;
      $('Cancel').click();options(m);
      $('Notice').textContent='Saved locally. Choose the material for a layer and apply the assignments to update the waveguide.';
      dialog.scrollTop=0;
    }catch(error){$('EditorError').textContent=error.message;}
  };
  $('Delete').onclick=()=>{$('Confirm').hidden=false;$('Confirm').querySelector('span').textContent='Remove '+selected().name+' from this library? Saved projects retain their copies.';};
  $('CancelDelete').onclick=()=>{$('Confirm').hidden=true;};
  $('Remove').onclick=()=>{
    const m=selected();
    try{write(custom.filter(c=>c!==m));options(builtins[0]);$('Notice').textContent='Removed from the library. Existing assignments remain available as project copies.';}
    catch(e){$('Notice').textContent=e.message;}
  };
}
