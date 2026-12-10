import {formatResult} from './parameter-input.js?v=2';

function rangeText([lo,hi]){
  if(lo===hi)return 'Constant at '+formatResult(lo)+'.';
  for(let n=3;n<=15;n++){
    const print=x=>n===3?formatResult(x):String(+x.toPrecision(n));
    if(print(lo)!==print(hi))return 'Sampled range from '+print(lo)+' to '+print(hi)+'.';
  }
  return 'Sampled range from '+lo+' to '+hi+'.';
}

function suggestedLevel(key,range){
  if(!range)return '';
  const [lo,hi]=range;
  if(key==='D'&&lo<=0&&hi>=0)return 0;
  const mid=(lo+hi)/2;
  if(lo===hi)return mid;
  for(let n=2;n<=15;n++){
    const level=+mid.toFixed(n);
    if(level>lo&&level<hi)return level;
  }
  return mid;
}

function legendLabel(name,value){
  const [,quantity,unit]=name.match(/^(.*?)(?: \(([^()]*)\))?$/);
  if(name.startsWith('Dispersion D ['))return 'D = '+value+' '+name.slice(name.indexOf('[')+1,-1);
  return quantity+' = '+value+(unit?' '+unit:'');
}

export function mountContours(host,redraw){
  host.classList.add('contour-controls');
  host.innerHTML=`<details>
    <summary>Contour lines <span></span></summary>
    <p>Each line connects positions with the same value of a chosen quantity. We interpolate between adjacent samples and leave gaps wherever either quantity is unavailable.</p>
    <div></div><button type="button">Add contour</button>
  </details>`;
  const summary=host.querySelector('summary span'),list=host.querySelector('div'),add=host.querySelector('button');
  let entries=[],names={},keys=[],ranges=new Map();
  function count(){
    const shown=entries.filter(e=>!e.reason).length;
    const text=entries.length===shown?'('+shown+')':'('+shown+' of '+entries.length+' shown)';
    if(summary.textContent!==text)summary.textContent=text;
  }
  function render(){
    list.replaceChildren();
    entries.forEach((entry,i)=>{
      const row=document.createElement('div');
      row.className='contour-row';
      row.setAttribute('role','group');
      row.setAttribute('aria-label','Contour '+(i+1));
      row.innerHTML=`<label>Quantity<select></select></label>
        <label>Level<input type="number" step="any" required></label>
        <button type="button">Remove</button><small role="status"></small>`;
      const select=row.querySelector('select'),input=row.querySelector('input'),remove=row.querySelector('button');
      // Retain a level even when a finer local grid cannot resolve its quantity.
      for(const key of new Set([...keys,entry.key]))select.add(new Option(names[key]??key,key));
      select.value=entry.key;
      input.value=entry.value??'';
      entry.report=reason=>{
        entry.reason=reason;
        const range=ranges.get(entry.key);
        const message=[range&&rangeText(range),reason].filter(Boolean).join(' ');
        const status=row.querySelector('small');
        if(status.textContent!==message)status.textContent=message;
        count();
      };
      select.onchange=()=>{
        entry.key=select.value;
        input.value=suggestedLevel(entry.key,ranges.get(entry.key));
        input.oninput();
      };
      input.oninput=()=>{
        entry.value=input.value===''?null:input.valueAsNumber;
        redraw();
      };
      remove.setAttribute('aria-label','Remove contour '+(i+1));
      remove.onclick=()=>{
        entries.splice(i,1);
        render();
        redraw();
        (list.children[i]?.querySelector('select')??add).focus();
      };
      list.append(row);
    });
    count();
  }
  add.onclick=()=>{
    const choices=['neff','D','depth',...keys].filter(k=>keys.includes(k));
    const key=choices.find(k=>!entries.some(e=>e.key===k)&&ranges.get(k)?.[0]!==ranges.get(k)?.[1])??choices[0];
    entries.push({key,value:suggestedLevel(key,ranges.get(key))});
    render();
    redraw();
    list.lastElementChild.querySelector('select').focus();
  };
  return {
    setData(rows,labels,available,selected,preserve=false){
      names=labels;
      keys=available;
      host.hidden=!rows.length||!keys.length;
      if(!preserve)entries=selected==='D'&&keys.includes('D')?[{key:'D',value:0}]:[];
      ranges=new Map();
      if(host.hidden)return;
      for(const key of keys){
        let lo=Infinity,hi=-Infinity;
        for(const row of rows)if(Number.isFinite(row.neff)&&Number.isFinite(row[key])){
          lo=Math.min(lo,row[key]);
          hi=Math.max(hi,row[key]);
        }
        if(lo<=hi)ranges.set(key,[lo,hi]);
      }
      render();
    },
    levels:()=>entries.map(({key,value,report})=>({key,value,report,label:legendLabel(names[key]??key,value)}))
  };
}
