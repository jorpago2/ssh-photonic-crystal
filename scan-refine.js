import {parameters,sampleValues,currentValue} from './scan-input.js?v=59';
import {readParameter,setParameter} from './parameter-input.js?v=2';

export function refinedAxis(key,old,lo,hi,count,reference){
  if(lo<old[0]||hi>old.at(-1))throw Error('Keep both limits inside the current map.');
  return sampleValues(key,lo,hi,count,reference);
}

export function nearestMode(rows,x,y,dx,dy){
  let best=-1,distance=Infinity;
  rows.forEach((r,i)=>{
    if(!Number.isFinite(r.neff))return;
    const d=Math.hypot((r.value-x)/dx,(r.valueY-y)/dy);
    if(d<distance){distance=d;best=i;}
  });
  return best;
}

function controls(axis){
  return `<div class="scan-grid"><strong></strong>${['Start','End','Points'].map((name,i)=>
    '<label>'+name+'<input type="number" aria-label="Refined '+axis+' '+name.toLowerCase()+'" '+
    (i===2?'min="2" max="501" step="1"':'step="any"')+'></label>').join('')}</div>`;
}

export function mountRefiner(host,{region,calculate,back,cancel}){
  host.innerHTML=`<div class="refine-bar"><button type="button" data-refine-open>Refine region</button>
    <button type="button" data-refine-back>Previous map</button><span data-refine-size></span></div>
    <div class="refine-editor" hidden>
      <p data-refine-guide></p>${controls('X')}${controls('Y')}
      <div class="scan-actions"><button type="button" class="scan-run" data-refine-run>Calculate refined map</button>
        <button type="button" data-refine-close>Cancel</button><span role="status"></span></div>
    </div>`;
  const get=s=>host.querySelector(s),editor=get('.refine-editor'),open=get('[data-refine-open]'),
    previous=get('[data-refine-back]'),run=get('[data-refine-run]'),status=get('[role=status]'),guide=get('[data-refine-guide]');
  const fields=[...host.querySelectorAll('.scan-grid')].map(el=>{
    const [lo,hi,count]=el.querySelectorAll('input');
    return {lo,hi,count,label:el.querySelector('strong')};
  });
  let axes=[],corner=null,busy=false,grid=null,box=null,options;
  function limits(i,a,b){
    const {lo,hi,count}=fields[i],{key,values}=axes[i];
    setParameter(lo,a);setParameter(hi,b);
    // Keep distinct bounds readable even after several nested refinements.
    if(lo.value===hi.value){setParameter(lo,a,true);setParameter(hi,b,true);}
    if(key==='n')count.value=b-a+1;
    else if(!count.value)count.value=Math.max(values.length,options.v&&key==='lambda'?5:3);
  }
  function update(){
    guide.textContent=corner?'Select the opposite corner on the map.':'Select two opposite corners on the map or edit the limits below.';
    grid=null;box=null;
    try{
      const [x,y]=axes.map(({key,values,reference},i)=>{
        const {lo,hi,count}=fields[i];
        return refinedAxis(key,values,readParameter(lo),readParameter(hi),count.valueAsNumber,reference);
      });
      box={x0:x[0],x1:x.at(-1),y0:y[0],y1:y.at(-1)};
      const step=v=>(v.at(-1)-v[0])/(v.length-1);
      if(![x,y].some((v,i)=>step(v)<step(axes[i].values)*(1-1e-10)))
        throw Error('Narrow the range or add points to reduce the spacing on at least one axis.');
      grid={values:x,valuesY:y};
      status.textContent=(x.length*y.length).toLocaleString('en-US')+' parameter pairs.'+
        (options.dispersion?' Dispersion adds four wavelength solves per matched point.':'')+
        (axes.some(({key},i)=>options.v&&key==='lambda'&&[x,y][i].length<5)?' Dispersion needs at least five wavelengths.':'')+
        (options.method==='vector'?' Full-vector calculations can take time.':'');
    }catch(error){status.textContent=error.message;}
    if(corner){
      box={x0:corner.value,x1:corner.value,y0:corner.valueY,y1:corner.valueY};
      status.textContent='Waiting for the second corner.';
    }
    run.disabled=!!corner||!grid;
    region(box);
  }
  function lock(value){
    busy=value;previous.disabled=value;
    editor.querySelectorAll('input').forEach(el=>el.disabled=value);
    run.disabled=value||!!corner||!grid;
  }
  function close(){
    lock(false);editor.hidden=true;open.hidden=false;corner=box=grid=null;region(null);
  }
  open.onclick=()=>{
    open.hidden=true;editor.hidden=false;
    axes.forEach(({key,values},i)=>{
      const {lo,hi,count,label}=fields[i],a=values[0],b=values.at(-1);
      label.textContent=parameters[key];
      for(const field of [lo,hi]){field.min=a;field.max=b;field.step=key==='n'?'1':'any';}
      count.value='';
      limits(i,key==='n'?a:a+(b-a)/4,key==='n'?b:b-(b-a)/4);
    });
    update();
  };
  editor.oninput=()=>{corner=null;update();};
  get('[data-refine-close]').onclick=()=>{if(busy)cancel();close();open.focus({preventScroll:true});};
  previous.onclick=back;
  run.onclick=()=>{if(!grid||busy||corner)return;lock(true);calculate(grid);};
  return {
    reset(){close();options=null;axes=[];host.hidden=true;},
    load(o,depth,resolved){
      close();options=o;host.hidden=!o.valuesY||(!depth&&!resolved);
      previous.hidden=!depth;open.hidden=!resolved;
      get('[data-refine-size]').textContent=depth?'Refined map, '+o.values.length+' × '+o.valuesY?.length+' samples. '+resolved+' points resolved.':'';
      axes=o.valuesY?[{key:o.key,values:o.values,reference:currentValue(o)},
        {key:o.keyY,values:o.valuesY,reference:currentValue({...o,key:o.keyY})}]:[];
    },
    pick(row){
      if(editor.hidden)return false;
      if(!busy){
        if(!corner)corner=row;
        else{
          for(const [i,k] of ['value','valueY'].entries())
            limits(i,Math.min(corner[k],row[k]),Math.max(corner[k],row[k]));
          corner=null;
        }
        update();
      }
      return true;
    },
    focus(){open.focus({preventScroll:true});host.scrollIntoView({block:'start'});},
    paint(){region(box);},
    message(text,failed=false){if(failed)lock(false);status.textContent=text;}
  };
}
