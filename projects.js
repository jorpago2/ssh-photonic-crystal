import {downloadFile,figureImage,prepareReport} from './workspace-export.js?v=53';
import {formatResult as fmt} from './parameter-input.js?v=2';

export const views={bulk:'Infinite crystal',edge:'Semi-infinite waveguide',finite:'Finite 1D waveguide',
  '2d':'Finite 2D waveguide',design:'Design tools',docs:'Documentation'};

// Keep the list lightweight even when a project contains full vector fields.
// Write the index entry and its payload in the same transaction.
async function store(action,id,record){
  const db=await new Promise((resolve,reject)=>{
    const req=indexedDB.open('ssh-photonic-crystal-projects',1);
    req.onupgradeneeded=()=>{
      req.result.createObjectStore('list');
      req.result.createObjectStore('projects');
    };
    req.onerror=()=>reject(req.error);
    req.onsuccess=()=>resolve(req.result);
  });
  try{
    return await new Promise((resolve,reject)=>{
      const tx=db.transaction(['list','projects'],['save','remove'].includes(action)?'readwrite':'readonly');
      const list=tx.objectStore('list'),projects=tx.objectStore('projects');
      let request;
      tx.oncomplete=()=>resolve(request?.result);
      tx.onabort=()=>reject(tx.error||new Error('The browser could not store this project.'));
      if(action==='list')request=list.getAll();
      if(action==='read')request=projects.get(id);
      if(action==='save'){
        const {title,view,date}=record;
        projects.add(record,id);
        list.add({id,title,view,date},id);
      }
      if(action==='remove'){projects.delete(id);list.delete(id);}
    });
  }finally{db.close();}
}

function el(tag,text,cls){
  const node=document.createElement(tag);
  if(text!=null)node.textContent=text;
  if(cls)node.className=cls;
  return node;
}
function fileName(text){
  return text.replace(/[^\p{L}\d._-]+/gu,'-').replace(/^-+|-+$/g,'').slice(0,100)||'waveguide';
}
function description(g){
  if(!g)return '';
  const {p,n,lambda}=g;
  const models=Object.entries(p.materials||{}).filter(([k])=>k!=='nc'||!p.linked).map(([k,m])=>({nh:'Film',nl:'Spacer',nc:'Cladding'})[k]+' uses '+m.name+'.').join(' ');
  return `${p.pol} at ${fmt(lambda)} nm. Layer thicknesses d₁ = ${fmt(p.d1)} nm, d₂ = ${fmt(p.d2)} nm and d₃ = ${fmt(p.d3)} nm. Film index ${fmt(p.nh)}, spacer index ${fmt(p.nl)} and cladding index ${fmt(p.nc)}. Finite models use ${n} cells. ${models}`.trim();
}

export function installProjects(api){
  const dialog=document.getElementById('projectsDialog');
  const body=dialog.querySelector('.pr-body'),notice=dialog.querySelector('[role=status]');
  const current=dialog.querySelector('[data-current]'),saved=dialog.querySelector('[data-saved]');
  let revision=0,waiting=false;
  const preview=dialog.querySelector('.pr-preview');
  function closePreview(){
    preview.replaceChildren();
    preview.hidden=true;
    body.hidden=false;
    current.parentElement.hidden=false;
  }
  function message(text,error=false){
    notice.textContent=text;
    notice.classList.toggle('pr-error',error);
  }
  function report(error){
    message(error.name==='QuotaExceededError'?'This browser has insufficient space for the project. You can still export individual results.':error.message||String(error),true);
  }
  function button(label,fn,cls){
    const b=el('button',label,cls);
    b.type='button';
    b.onclick=async()=>{
      message('');
      b.disabled=true;
      try{await fn();}catch(e){report(e);}finally{b.disabled=false;}
    };
    return b;
  }
  function clear(isSaved){
    waiting=false;
    closePreview();
    message('');
    body.replaceChildren();
    current.setAttribute('aria-pressed',String(!isSaved));
    saved.setAttribute('aria-pressed',String(isSaved));
    dialog.scrollTop=0;
    return ++revision;
  }
  async function get(id){
    const record=await store('read',id);
    if(!record)throw Error('This project is no longer available. Refresh the saved list.');
    return record;
  }
  async function library(){
    const my=clear(true);
    body.append(el('p','Projects are stored in this browser on this device. Clearing site data removes them. Export any figures and data you need to keep.','pr-hint'));
    const rows=await store('list');
    if(my!==revision)return;
    if(!rows.length)body.append(el('p','No saved projects yet. Open a model or a design tool, then choose Projects and save your work.'));
    for(const row of rows.sort((a,b)=>b.date-a.date)){
      const item=el('div',null,'pr-entry'),label=el('div'),actions=el('div',null,'pr-buttons');
      label.append(el('strong',row.title),el('small',views[row.view]+'  /  '+new Date(row.date).toLocaleString()));
      actions.append(button('View results',async()=>show(await get(row.id),true)),
        button('Reopen',async()=>resume(await get(row.id)),'pr-primary'),
        button('Delete',()=>{
          const confirm=el('div',null,'pr-confirm');
          confirm.append(el('span','Delete “'+row.title+'” from this browser? This cannot be undone.'),
            button('Cancel',()=>confirm.remove()),button('Delete project',async()=>{await store('remove',row.id);await library();message('Project deleted.');}));
          item.querySelector('.pr-confirm')?.remove();
          item.append(confirm);confirm.querySelector('button').focus();
        }));
      item.append(label,actions);
      body.append(item);
    }
  }
  async function resume(record){
    await api.resume(record);
    dialog.close();
  }
  function transfer(record){
    if(!record.guide)return;
    const warning=api.incompatible(record.guide);
    body.append(el('h3','Use this structure'));
    if(warning){body.append(el('p',warning,'pr-hint'));return;}
    const line=el('div',null,'pr-row'),select=el('select');
    select.setAttribute('aria-label','Destination');
    for(const [key,name] of Object.entries(views)){
      if(key===record.view&&(key!=='docs'||record.chapter==='dimer'))continue;
      if(key==='docs'&&!api.canExplore(record.guide))continue;
      select.add(new Option(key==='docs'?'Interactive matched dimer':name,key));
    }
    const hint=el('p',null,'pr-hint');
    const explain=()=>{
      const dest=select.value;
      hint.textContent='The new model uses the same layers, polarization and wavelength. '+
        (dest==='docs'?'The dimer example sets the cladding index equal to the spacer index.':
        dest==='2d'?'The 2D solver uses the cell count and its own height and mesh settings.':
        dest==='design'?'Design tools start from this uniform waveguide.':'The destination calculates its own modes.')+
        ' Save any changes in the destination first.';
    };
    select.onchange=explain;explain();
    line.append(select,button('Open structure',async()=>{await api.transfer(record.guide,select.value);dialog.close();}));
    body.append(line,hint);
  }
  async function previewReport(record,title){
    const frame=el('iframe'),actions=el('div',null,'pr-row');
    frame.title='Printable report';
    const print=button('Print / Save PDF',()=>frame.contentWindow.print(),'pr-primary');
    print.disabled=true;
    const back=button('Back to results',()=>{closePreview();body.querySelector('[data-preview]')?.focus();});
    actions.append(back,print);
    preview.replaceChildren(actions,frame);
    body.hidden=current.parentElement.hidden=true;
    preview.hidden=false;
    dialog.scrollTop=0;
    back.focus();
    await prepareReport(frame,title,[description(record.guide),record.note].filter(Boolean).join('\n'),record.figures,record.tables);
    print.disabled=false;
  }
  function exportsFor(record,title){
    const {figures,tables,csv}=record;
    if(!figures.length&&!tables.length&&!csv.length&&!record.hasField)return;
    const heading=el('div',null,'pr-row');
    heading.append(el('h3','Export results'));
    if(figures.length||tables.length){
      const previewButton=button('Preview / Save PDF',()=>previewReport(record,title()));
      previewButton.dataset.preview='';
      heading.append(previewButton);
    }
    body.append(heading);
    const files=el('div',null,'pr-files');
    const saveCSV=item=>downloadFile(fileName(item.name.replace(/\.csv$/i,''))+'.csv',item.text,'text/csv;charset=utf-8');
    for(const entry of [...csv,...tables]){
      files.append(button(entry.name.replace(/\.csv$/i,'')+' (CSV)',()=>saveCSV(entry)));
    }
    if(record.hasField)files.append(button('Selected 2D field (CSV)',async()=>saveCSV(await api.fieldFile(record.settings))));
    body.append(files);
    if(!figures.length)return;
    const grid=el('div',null,'pr-figures');
    figures.forEach(({name,svg},i)=>{
      const card=el('div'),img=el('img');
      img.alt=name;img.src=figureImage(svg);
      card.append(img,button(name+' (SVG)',()=>downloadFile(fileName(title())+'-'+(i+1)+'-'+fileName(name)+'.svg',svg,'image/svg+xml;charset=utf-8')));
      grid.append(card);
    });
    body.append(grid);
  }
  function show(record,isSaved){
    clear(isSaved);
    body.append(el('h2',record.title));
    if(record.guide)body.append(el('p',description(record.guide)));
    if(record.note)body.append(el('p',record.note,'pr-hint'));
    let title=()=>record.title;
    if(isSaved){
      const actions=el('div',null,'pr-buttons');
      actions.append(button('Back to saved projects',library),button('Reopen project',()=>resume(record),'pr-primary'));
      body.append(actions);
    }else{
      const line=el('div',null,'pr-row'),name=el('input');
      name.type='text';name.maxLength=90;name.value=record.title;
      name.setAttribute('aria-label','Project name');name.placeholder='Project name';
      title=()=>name.value.trim()||record.title;
      const save=button('Save project',async()=>{
        if(!name.value.trim()){name.focus();throw Error('Enter a project name.');}
        await store('save',crypto.randomUUID(),{...record,title:title(),date:Date.now()});
        message('Saved “'+title()+'” in this browser.');
        dialog.scrollTop=0;
      },'pr-primary');
      name.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();save.click();}};
      line.append(name,save);
      body.append(el('h3','Save a copy'),line,el('small','Each copy stays in this browser. Reopen it from Saved projects.'));
    }
    transfer(record);
    exportsFor(record,title);
  }
  function active(){
    clear(false);
    try{
      const record=api.capture();
      if(record?.pending){waiting=true;message('Preparing the projected bands…');return;}
      if(!record){body.append(el('p','Open a model, design tool or derivation to save your work.'));return;}
      show(record,false);
    }catch(error){report(error);}
  }
  current.onclick=active;
  saved.onclick=()=>library().catch(report);
  dialog.querySelector('[data-close]').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{revision++;waiting=false;closePreview();body.replaceChildren();});
  dialog.addEventListener('bandsReady',()=>{if(dialog.open&&waiting)active();});
  document.getElementById('projectsButton').onclick=()=>{
    dialog.showModal();
    if(document.getElementById('homeView').hidden)active();
    else saved.click();
  };
}
