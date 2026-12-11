const ink='#203040', blue='#0072b2', orange='#d55e00';
const sign=x=>String(x).replace('-','−');
const power=e=>'10'+[...String(e)].map(c=>c==='-'?'⁻':'⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(c)]).join('');

function node(tag,attrs={},text){
  const el=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [key,value] of Object.entries(attrs))el.setAttribute(key,value);
  if(text!==undefined)el.textContent=text;
  return el;
}

// Keep roundoff in an invariant index from looking like a physical trend.
// For genuinely small shifts, scale the ticks and state their origin explicitly.
function axis(values,count,vertical,dispersion=false,decimalIndex=false){
  let lo=Math.min(...values),hi=Math.max(...values);
  const size=Math.max(Math.abs(lo),Math.abs(hi)),span=hi-lo;
  if(vertical){
    const pad=span<=(dispersion?1e-6:1e-10)*Math.max(1,size)
      ? Math.max(.002,.005*size) : .09*span;
    lo-=pad;hi+=pad;
  }else if(!span){lo-=.5;hi+=.5;}
  const width=hi-lo,integer=!vertical&&values.every(Number.isInteger);
  const relative=!decimalIndex&&!integer&&width<.01&&Math.abs(values[0])>20*width;
  const offset=relative?values[0]:0;
  const exponent=width<.02||width>=1e5?Math.floor(Math.log10(width)):0;
  const scale=10**exponent,target=width/scale/count,unit=10**Math.floor(Math.log10(target));
  const nice=unit*(unit<.01?[1,2,5,10]:[1,2,2.5,5,10]).reduce((a,b)=>
    Math.abs(Math.log(a*unit/target))<=Math.abs(Math.log(b*unit/target))?a:b);
  const step=integer?Math.ceil(nice*scale)/scale:nice;
  const ticks=[];
  const start=Math.ceil((lo-offset)/scale/step-1e-8),end=Math.floor((hi-offset)/scale/step+1e-8);
  for(let i=0;i<=end-start;i++){
    const tick=(start+i)*step;
    ticks.push({value:offset+scale*tick,text:sign(Number(tick.toFixed(3)))});
  }
  if(decimalIndex){
    let digits=3;
    while(digits<12&&new Set(ticks.map(t=>t.value.toFixed(digits))).size<ticks.length)digits++;
    for(const tick of ticks)tick.text=sign(tick.value.toFixed(digits).replace(/(\.\d*?[1-9])0+$|\.0+$/, '$1'));
  }
  const note=decimalIndex?'':[relative?'Change from first valid sample':'',exponent?'×'+power(exponent):''].filter(Boolean).join('  ');
  return {lo,hi,ticks,note};
}

export function scanPlot({rows,key,xlabel,ylabel,width,selected,reference,onSelect}){
  const w=Math.max(270,Math.round(width||600)),h=Math.max(275,Math.min(390,Math.round(w*.43)));
  const svg=node('svg',{viewBox:`0 0 ${w} ${h}`,width:w,height:h,role:'img',
    'aria-label':ylabel+' versus '+xlabel,'font-family':'Arial, sans-serif','font-size':14,
    fill:ink,'text-anchor':'middle',style:'max-width:100%;height:auto;display:block;background:white;color-scheme:light'});
  svg.append(node('rect',{width:w,height:h,fill:'white'}));
  const text=(x,y,label,extra={})=>svg.append(node('text',{x,y,...extra},label));
  const valid=rows.filter(r=>Number.isFinite(r[key]));
  if(!valid.length){
    text(w/2,h/2,'No resolved values in this range.');
    return svg;
  }
  const ay=axis(valid.map(r=>r[key]),5,true,key==='D',key==='neff');
  const left=Math.max(56,35+8*Math.max(...ay.ticks.map(t=>t.text.length))),right=w-23;
  const ax=axis(rows.map(r=>r.value),Math.max(3,Math.min(9,Math.floor((right-left)/61))),false);
  const top=ay.note?31:14,bottom=h-(ax.note?76:54);
  const X=x=>left+(x-ax.lo)/(ax.hi-ax.lo)*(right-left);
  const Y=y=>bottom-(y-ay.lo)/(ay.hi-ay.lo)*(bottom-top);
  const path=(d,stroke=ink,extra={})=>svg.append(node('path',{d,stroke,fill:'none',...extra}));
  const label=(title,transform,space)=>{
    const el=node('text',{transform,'font-size':15});
    for(const part of title.split(/(_eff|_[gyz])/g)){
      el.append(part.startsWith('_')?node('tspan',{'baseline-shift':'-0.27em','font-size':11},part.slice(1)):part);
    }
    if(title.length*7>space)el.setAttribute('font-size',Math.max(11,space/title.length*2));
    svg.append(el);
  };
  if(ay.note)text(left,17,ay.note,{'text-anchor':'start','font-size':13});
  if(ax.note)text((left+right)/2,h-8,ax.note,{'font-size':13});
  label(xlabel,`translate(${(left+right)/2} ${bottom+44})`,right-left+26);
  label(ylabel,`translate(16 ${(top+bottom)/2}) rotate(-90)`,bottom-top+10);
  for(const tick of ax.ticks){
    const x=X(tick.value);
    path(`M${x} ${top}v5 M${x} ${bottom}v-5`);
    text(Math.min(x,w-4-tick.text.length*4),bottom+19,tick.text);
  }
  for(const tick of ay.ticks){
    const y=Y(tick.value);
    path(`M${left} ${y}h5 M${right} ${y}h-5`);
    text(left-8,y+5,tick.text,{'text-anchor':'end'});
  }
  svg.append(node('rect',{x:left,y:top,width:right-left,height:bottom-top,fill:'none',stroke:ink,'stroke-width':1.2}));
  if(Number.isFinite(reference)&&reference>=ax.lo&&reference<=ax.hi)
    path(`M${X(reference)} ${top}V${bottom}`,'#657c8d',{'stroke-dasharray':'5 4','stroke-width':1.3});

  // A missing root breaks the curve. Keep isolated solutions visible.
  let d='',join=false;
  const dots=[];
  rows.forEach((row,i)=>{
    if(!Number.isFinite(row[key])){join=false;return;}
    const cx=X(row.value),cy=Y(row[key]);
    d+=(join?'L':'M')+cx+' '+cy;
    if(rows.length<=55||(!join&&!Number.isFinite(rows[i+1]?.[key])))
      dots.push(node('circle',{cx,cy,r:2.5,fill:blue}));
    join=true;
  });
  path(d,blue,{'stroke-width':2.2,'stroke-linejoin':'round'});
  svg.append(...dots);
  const row=rows[selected];
  if(row){
    const cx=X(row.value);
    if(Number.isFinite(row[key]))svg.append(node('circle',{cx,cy:Y(row[key]),r:5.5,fill:orange,stroke:'white','stroke-width':1.6}));
    else path(`M${cx} ${top}V${bottom}`,orange,{'stroke-dasharray':'2 4'});
  }
  if(onSelect){
    svg.style.cursor='crosshair';
    svg.addEventListener('click',event=>{
      const {x,y}=new DOMPoint(event.clientX,event.clientY).matrixTransform(svg.getScreenCTM().inverse());
      if(x<left-5||x>right+5||y<top-5||y>bottom+5)return;
      let nearest=0;
      for(let i=1;i<rows.length;i++)
        if(Math.abs(X(rows[i].value)-x)<Math.abs(X(rows[nearest].value)-x))nearest=i;
      onSelect(nearest);
    });
  }
  return svg;
}
