import {builtins,materialGroups,materialInfo} from './material-catalog.js?v=57';
import {validateMaterial,materialIndex,materialProperties,parseMaterialCSV,indicesAt} from './material-laws.js?v=54';
import {formatResult as fmt,readParameter,setParameter} from './parameter-input.js?v=2';
import {downloadFile} from './workspace-export.js?v=53';

const $=id=>document.getElementById('ml'+id);
const layers={nh:'Film',nl:'Spacer',nc:'Cladding'};
const names={constant:'Constant index',cauchy:'Cauchy',sellmeier:'Sellmeier',table:'Tabulated index'};
const storageKey='ssh.custom-materials.v1';
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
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
  const names=Object.entries(layers).filter(([k])=>p.materials?.[k]&&!(k==='nc'&&p.linked))
    .map(([k,label])=>label+' uses '+p.materials[k].name+'.').join(' ');
  return Object.values(p.materials??{}).some(m=>m?.extinction)
    ? names+' This calculation uses only the real indices from the saved materials.'
    : names;
}
function formula(m){
  if(m.kind==='constant')return 'n = '+m.n;
  if(m.kind==='table')return m.points.length+' tabulated points. We interpolate n with a cubic spline (linear or quadratic for fewer than four points). Noise can strongly affect D, especially near the endpoints.';
  if(m.kind==='cauchy')return 'n = A + B/λ² + C/λ⁴, with λ in µm. A = '+m.A+', B = '+m.B+' µm² and C = '+m.C+' µm⁴.';
  return 'n² = 1 + Σ Bⱼ λ²/(λ² − Cⱼ), with λ in µm. A term with Cⱼ = 0 adds a constant to n². The pairs (Bⱼ, Cⱼ in µm²) are '+m.terms.map(pair=>'('+pair.join(', ')+')').join(', ')+'.';
}

const quantities={n:'Refractive index, n',ng:'Group index',D:'D [fs/(nm cm)]'};
const X0=87,X1=502;
function chart(data,probe,key){
  const a=data[0].lambda,b=data.at(-1).lambda;
  const values=data.map(row=>row[key]),low=Math.min(...values),high=Math.max(...values);
  const pad=high===low?Math.max(.01,Math.abs(low)*.04):.09*(high-low);
  const x=v=>X0+(X1-X0)*(v-a)/(b-a),y=v=>209-188*(v-low+pad)/(high-low+2*pad);
  const centre=(high+low)/2,small=high-low>0&&high-low<.005;
  const scale=small?10**Math.floor(Math.log10(high-low)):1;
  const offset=small?centre:0;
  const ticks=Array.from({length:5},(_,i)=>{
    const u=a+i*(b-a)/4,v=low-pad+i*(high-low+2*pad)/4;
    return `<path d="M${x(u)} 209v-6 M87 ${y(v)}h6" stroke="#1b3042"/>
      <text x="${x(u)}" y="230">${fmt(u)}</text><text x="79" y="${y(v)+5}" text-anchor="end">${fmt((v-offset)/scale)}</text>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="528" height="267" viewBox="0 0 528 267" role="img" aria-label="${quantities[key]} versus vacuum wavelength" font-family="Arial,sans-serif" font-size="16" fill="#192e42" text-anchor="middle">
    <rect width="528" height="267" fill="white"/><rect x="87" y="21" width="415" height="188" fill="none" stroke="#192e42" stroke-width="1.4"/>
    ${ticks}<text x="295" y="257">Vacuum wavelength (nm)</text>
    <text transform="translate(17 115) rotate(-90)" font-size="15">${quantities[key]}</text>
    ${small?`<text x="295" y="14" font-size="13">Offset ${offset.toPrecision(8)} + tick × ${scale.toExponential(0)}</text>`:''}
    <polyline fill="none" stroke="#0068a6" stroke-width="2.6" points="${data.map(r=>x(r.lambda).toFixed(2)+','+y(r[key]).toFixed(2)).join(' ')}"/>
    <path d="M${x(probe.lambda)} 21V209" stroke="#a7490a" stroke-dasharray="5 4"/>
    <circle cx="${x(probe.lambda)}" cy="${y(probe[key])}" r="5" fill="#c65300" stroke="white"/></svg>`;
}

export function installMaterials(api){
  const dialog=document.getElementById('materialDialog');
  let source,custom=[],catalog=[],assigned,editing,quantity='n',data=[],fileToken=0;
  const selected=()=>catalog[Number($('Selected').value)];
  const linked=()=>$('Linked').checked;
  const wave=()=>readParameter($('Lambda'));
  const layerModel=k=>catalog[Number($('Pick'+k).value)];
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
    $('Selected').replaceChildren(...choices());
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
      const model=layerModel(k);
      if(k==='nc'&&p.linked)continue;
      if(model)models[k]=model;
      else p[k]=readParameter($('Index'+k));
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
      input.disabled=match||!!model;
      if(match||model){
        try{input.value=fmt(match?Number($('Indexnl').value):materialIndex(model,wave()));}
        catch{setParameter(input,NaN);}
      }
    }
    try{values();$('Apply').disabled=false;}
    catch(e){$('Error').textContent=e.message;$('Apply').disabled=true;}
  }
  function draw(){
    const m=selected(),a=$('Min').valueAsNumber,b=$('Max').valueAsNumber,t=readParameter($('Probe'));
    $('PlotError').textContent='';
    try{
      if(!(a>=m.min&&b<=m.max&&b>a))throw Error('Choose increasing limits within '+m.min+'–'+m.max+' nm.');
      if(!(t>=a&&t<=b))throw Error('Choose an inspection wavelength within the plotted interval.');
      const sample=lambda=>({lambda,...materialProperties(m,lambda)});
      data=Array.from({length:321},(_,i)=>sample(i===320?b:a+(b-a)*i/320));
      const probe=sample(t);
      for(const button of dialog.querySelectorAll('[data-quantity]')){
        button.setAttribute('aria-pressed',String(button.dataset.quantity===quantity));
        button.querySelector('b').textContent=fmt(probe[button.dataset.quantity]);
      }
      $('Plot').innerHTML=chart(data,probe,quantity);
      $('CSV').disabled=$('SVG').disabled=false;
    }catch(e){
      $('PlotError').textContent=e.message;
      $('Plot').replaceChildren();
      for(const b of dialog.querySelectorAll('[data-quantity] b'))b.textContent='—';
      $('CSV').disabled=$('SVG').disabled=true;
    }
  }
  function inspect(){
    const m=selected(),desc=$('Description');
    $('Confirm').hidden=true;
    $('Edit').hidden=$('Delete').hidden=!custom.includes(m);
    const info=builtins.includes(m)?materialInfo[m.id]:null;
    desc.replaceChildren(text('strong',names[m.kind]+', '+m.min+'–'+m.max+' nm.'));
    if(info?.url){
      const link=text('a',info.citation);
      link.href=info.url;link.target='_blank';link.rel='noopener';
      desc.append(' ',link);
    }
    if(info?.note)desc.append(text('p',info.note));
    const detail=document.createElement('details');
    detail.append(text('summary','Model and units'),text('p',formula(m)),
      text('p','We use the real material index. The group index is n − λ dn/dλ and the material dispersion is −(λ/c) d²n/dλ², converted to fs/(nm cm). These quantities exclude waveguide dispersion.'));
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
      $('Layers').append(line);
      setParameter($('Index'+k),source.guide.p[k]);
      $('Pick'+k).onchange=()=>{
        const previous=assigned[k];
        assigned[k]=layerModel(k);
        if(!assigned[k]&&previous){
          try{setParameter($('Index'+k),materialIndex(previous,wave()));}
          catch{setParameter($('Index'+k),source.guide.p[k]);}
        }
        if(assigned[k]){$('Selected').value=$('Pick'+k).value;inspect();}
        preview();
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
    };
    $('Linked').disabled=!!source.matched;
    $('Main').hidden=false;$('Editor').hidden=true;
    options(assigned.nh||assigned.nl||builtins.find(m=>m.id==='nitride'));
    dialog.showModal();
    dialog.scrollTop=0;
  }
  for(const id of ['openMaterials','assignMaterials'])document.getElementById(id).onclick=open;
  $('Close').onclick=()=>dialog.close();
  $('Browse').onclick=()=>{$('Selected').focus();$('Selected').scrollIntoView({block:'center'});};
  $('Assign').onclick=()=>{dialog.scrollTop=0;$('Picknh').focus({preventScroll:true});};
  $('Layers').oninput=e=>{if(e.target.type==='number')preview();};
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
  $('CSV').onclick=()=>downloadFile(filename()+'.csv',['wavelength_nm,n,group_index,D_fs_per_nm_cm',...data.map(r=>[r.lambda,r.n,r.ng,r.D])].join('\n'),'text/csv');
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
    if(kind==='sellmeier'){
      host.innerHTML='<p>n² = 1 + Σ Bⱼ λ²/(λ² − Cⱼ). Enter Cⱼ in µm². Set Cⱼ to zero for a constant contribution to n².</p><div id="mlTerms"></div><button type="button" id="mlTerm">Add term</button>';
      for(const term of m.terms||[undefined])termRow(term);
      $('Term').onclick=()=>termRow();
    }else if(kind==='table'){
      host.innerHTML=`<label>Wavelength unit<select id="mlUnit"><option value="nm">nm</option><option value="um">µm</option></select></label>
        <label>Import CSV<input type="file" id="mlFile" accept=".csv,.txt,text/csv,text/plain"></label>
        <label>Wavelength and real index, one pair per row<textarea id="mlData" rows="8" required placeholder="wavelength_nm,n&#10;1500,1.445&#10;1550,1.444&#10;1600,1.443"></textarea></label>
        <p class="ml-hint">The first row may contain column names. The data set the wavelength limits. Use smooth, densely sampled data to estimate dispersion.</p>`;
      $('Data').value=m.points?.map(pair=>pair.join(',')).join('\n')||'';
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
    $('Lo').value=m?.min??400;$('Hi').value=m?.max??2500;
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
      if(m.kind==='table'){
        m.points=parseMaterialCSV($('Data').value,$('Unit').value);
        m.min=m.points[0][0];m.max=m.points.at(-1)[0];
      }else if(m.kind==='sellmeier')m.terms=[...$('Terms').children].map(row=>[...row.querySelectorAll('input')].map(i=>i.valueAsNumber));
      else for(const key of m.kind==='constant'?['n']:['A','B','C'])m[key]=$('Coef'+key).valueAsNumber;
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
