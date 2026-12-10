// Project snapshots contain standalone figures and the tables the reader saw.
// Each solver supplies its own full-precision samples separately.
const NS='http://www.w3.org/2000/svg';
const visible=el=>!el.closest('[hidden],details:not([open]),.katex,dialog,.goal-card,.field-key')
  &&el.getClientRects().length>0&&getComputedStyle(el).visibility==='visible';

function plain(el){
  if(!el)return '';
  const copy=el.cloneNode(true);
  for(const math of copy.querySelectorAll('.katex')){
    math.replaceWith(math.querySelector('annotation')?.textContent||math.textContent);
  }
  for(const child of copy.querySelectorAll('[hidden],button,svg'))child.remove();
  return copy.textContent.replace(/\s+/g,' ').trim();
}

function heading(el){
  const selector='h1,h2,h3,h4,summary';
  for(let n=el;n&&n.tagName!=='MAIN';n=n.parentElement){
    for(let prev=n.previousElementSibling;prev;prev=prev.previousElementSibling){
      const title=prev.matches(selector)?prev:[...prev.querySelectorAll(selector)].at(-1);
      if(title)return plain(title);
    }
  }
  return '';
}

function uniqueName(items,name){
  let candidate=name;
  for(let i=2;items.some(item=>item.name===candidate);i++)candidate=name+' ('+i+')';
  return candidate;
}

function standalone(svg){
  const box=svg.viewBox.baseVal;
  const copy=svg.cloneNode(true);
  // The models draw with explicit presentation attributes, inheriting only
  // the typeface and white background from the surrounding page.
  copy.style.removeProperty('width');
  copy.style.removeProperty('height');
  copy.style.background='white';
  if(!copy.style.fontFamily&&!copy.hasAttribute('font-family'))copy.setAttribute('font-family','Arial, Helvetica, sans-serif');
  copy.setAttribute('width',box.width);
  copy.setAttribute('height',box.height);
  copy.removeAttribute('data-click');
  const paper=document.createElementNS(NS,'rect');
  for(const key of ['x','y','width','height'])paper.setAttribute(key,box[key]);
  paper.setAttribute('fill','white');
  copy.prepend(paper);
  // Preserve inline clip paths and the PNG field map embedded by the 2D
  // solver. A saved plot never needs event handlers or an external resource.
  copy.querySelectorAll('script,foreignObject').forEach(n=>n.remove());
  for(const node of [copy,...copy.querySelectorAll('*')]){
    for(const a of [...node.attributes]){
      if(/^on/i.test(a.name)||(a.localName==='href'&&!/^(#|data:image\/png;base64,)/i.test(a.value)))
        node.removeAttributeNode(a);
    }
  }
  return new XMLSerializer().serializeToString(copy);
}

// A documentation image loaded as <img> has no inline SVG tree. Embed a
// high-resolution rendering so the archive still works away from the site.
function embeddedImage(img){
  if(!img.naturalWidth||new URL(img.src).origin!==location.origin)return null;
  const canvas=document.createElement('canvas'),w=img.naturalWidth,h=img.naturalHeight;
  canvas.width=w*4;
  canvas.height=h*4;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='white';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(img,0,0,canvas.width,canvas.height);
  return `<svg xmlns="${NS}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><image width="${w}" height="${h}" href="${canvas.toDataURL()}"/></svg>`;
}

function figureName(el){
  const label=el.getAttribute('aria-label')||el.alt||plain(el.querySelector(':scope > title'));
  if(el.closest('.dl-plot')){
    if(el.closest('.dl-pair'))return plain(el.previousElementSibling)||label;
    if(label.startsWith('One period'))return 'Unit cell';
    if(label.includes('dimer equation'))return 'Dimer equation';
    return 'Transverse field';
  }
  if(el.closest('#project,#field,#detail,#stack,#geometry2d'))return heading(el)||label;
  return label&&label.length<=78?label:heading(el)||label||'Figure';
}

export function captureFigures(root){
  const figures=[],seen=new Set();
  for(const el of root.querySelectorAll('svg,figure img')){
    if(el.ownerSVGElement||el.closest('[aria-hidden="true"]')||!visible(el))continue;
    const image=el.tagName==='IMG';
    if(!image){
      const {width,height}=el.viewBox.baseVal;
      if(width<155||height<50)continue;
    }
    const svg=image?embeddedImage(el):standalone(el);
    if(!svg||seen.has(svg))continue;
    seen.add(svg);
    figures.push({name:uniqueName(figures,figureName(el)||'Figure'),svg});
  }
  return figures;
}

function csvCell(value){
  const text=value.replace(/^−(?=\d)/,'-');
  return /[",\r\n]/.test(text)?'"'+text.replaceAll('"','""')+'"':text;
}

export function captureTables(root){
  const tables=[];
  for(const table of root.querySelectorAll('table')){
    if(!visible(table))continue;
    const rows=[...table.rows].filter(visible).map(r=>[...r.cells].map(c=>csvCell(plain(c))).join(','));
    if(!rows.length)continue;
    const name=plain(table.caption)||heading(table)||'Results';
    tables.push({name:uniqueName(tables,name),text:rows.join('\r\n')});
  }
  return tables;
}

export function downloadFile(filename,text,type){
  const a=document.createElement('a');
  const url=URL.createObjectURL(new Blob([text],{type}));
  a.href=url;
  a.download=filename;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}

export const figureImage=svg=>'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);

// Read quoted cells without splitting a comma, newline or doubled quote in a
// heading. The report consumes displayed tables, never dense field samples.
function readRows(text){
  const rows=[];
  let row=[],cell='',quoted=false;
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(c==='"'){
      if(quoted&&text[i+1]==='"'){cell+='"';i++;}
      else quoted=!quoted;
    }else if(!quoted&&c===','){row.push(cell);cell='';}
    else if(!quoted&&(c==='\r'||c==='\n')){
      if(c==='\r'&&text[i+1]==='\n')i++;
      rows.push([...row,cell]);row=[];cell='';
    }else cell+=c;
  }
  if(row.length||cell)rows.push([...row,cell]);
  return rows;
}

export async function prepareReport(frame,title,note,figures,tables){
  const doc=frame.contentDocument;
  doc.title=title;
  doc.documentElement.lang='en';
  function add(parent,tag,text){
    const node=doc.createElement(tag);
    if(text!=null)node.textContent=text;
    parent.append(node);
    return node;
  }
  add(doc.head,'style',`
    @page { margin:16mm; }
    body { font:11pt/1.45 Arial,sans-serif; color:#172330; margin:1rem auto; padding:0 12px; max-width:790px; }
    h1 { font-size:19pt; margin:0 0 8pt; overflow-wrap:anywhere; }
    h2 { font-size:13pt; margin:18pt 0 7pt; break-after:avoid; }
    p { white-space:pre-line; }
    figure { margin:0; break-inside:avoid; }
    img { display:block; width:100%; max-height:172mm; object-fit:contain; }
    table { width:100%; border-collapse:collapse; font-size:9pt; }
    tr { break-inside:avoid; }
    td,th { text-align:right; padding:4pt; border-bottom:1px solid #cad4de; overflow-wrap:anywhere; }
    th { color:#164e78; border-top:1px solid #164e78; }
    td:first-child,th:first-child { text-align:left; }
    @media print { body { margin:0; padding:0; max-width:none; } }
  `);
  add(doc.body,'h1',title);
  if(note)add(doc.body,'p',note);
  const images=figures.map(({name,svg})=>{
    const fig=add(doc.body,'figure');
    add(fig,'h2',name);
    const img=add(fig,'img');
    img.alt=name;
    img.src=figureImage(svg);
    return img;
  });
  for(const {name,text} of tables){
    add(doc.body,'h2',name);
    const table=add(doc.body,'table'),head=add(table,'thead'),body=add(table,'tbody');
    readRows(text).forEach((row,i)=>{
      const tr=add(i?body:head,'tr');
      for(const value of row)add(tr,i?'td':'th',value);
    });
  }
  try{await Promise.all(images.map(img=>img.decode()));}
  catch{throw Error('A figure could not be loaded. Check the report before printing.');}

}
