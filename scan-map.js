import {formatResult} from './parameter-input.js?v=2';

const ink='#203040';
let serial=0;
const number=x=>formatResult(x).replaceAll('-','−');
function node(tag,attrs={},text){
  const el=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);
  if(text!=null)el.textContent=text;
  return el;
}

// Each sample fills the interval up to the midpoint with its neighbours.
// This also gives integer cell-count scans their correct physical spacing.
function boundaries(a){
  if(a.length===1)return [a[0]-.5,a[0]+.5];
  return [a[0]-(a[1]-a[0])/2,...a.slice(1).map((x,i)=>(a[i]+x)/2),
    a.at(-1)+(a.at(-1)-a.at(-2))/2];
}
function ticks(a,count){
  if(a.length<=count)return a;
  const lo=a[0],hi=a.at(-1),target=(hi-lo)/(count-1);
  const unit=10**Math.floor(Math.log10(target));
  const step=unit*[1,2,2.5,5,10].find(s=>s*unit>=target*.85);
  const first=Math.ceil(lo/step-1e-10),last=Math.floor(hi/step+1e-10);
  return Array.from({length:last-first+1},(_,i)=>(first+i)*step);
}
function labels(values){
  const distinct=new Set(values.map(number)).size===values.length;
  return {format:x=>number(distinct?x:x-values[0]),suffix:distinct?'':' (change from '+number(values[0])+')'};
}
function colorScale(z,key){
  let low=Infinity,high=-Infinity;
  for(const v of z)if(Number.isFinite(v)){low=Math.min(low,v);high=Math.max(high,v);}
  if(!Number.isFinite(low))return null;
  const size=Math.max(Math.abs(low),Math.abs(high));
  // Avoid amplifying numerical noise, especially in wavelength derivatives.
  const flat=high-low<=(key==='D'?1e-6:1e-10)*Math.max(1,size);
  const diverging=key==='D'&&!flat&&low<0&&high>0;
  if(diverging){low=-size;high=size;}
  const colors=diverging
    ?[[20,72,137],[96,163,210],[249,249,245],[238,151,73],[168,57,9]]
    :[[61,34,112],[48,91,141],[29,147,139],[120,198,91],[253,231,55]];
  const color=t=>{
    const u=Math.max(0,Math.min(1,t))*(colors.length-1),i=Math.min(colors.length-2,Math.floor(u));
    return 'rgb('+colors[i].map((v,j)=>Math.round(v+(colors[i+1][j]-v)*(u-i))).join(',')+')';
  };
  return {low,high,flat,diverging,color,at:v=>flat ? .5 : (v-low)/(high-low)};
}

// Marching squares in physical coordinates. Skip the entire square if any
// corner is missing. In a saddle, use the bilinear interpolant to pair edges.
export function zeroSegments(xs,ys,z){
  const lines=[],nx=xs.length;
  const interpolate=(a,b,t)=>a.map((v,s)=>v+t*(b[s]-v));
  const connect=(a,b)=>{if(a.some((v,s)=>v!==b[s]))lines.push([a,b]);};
  for(let j=0;j<ys.length-1;j++)for(let i=0;i<nx-1;i++){
    const k=j*nx+i,d=[z[k],z[k+1],z[k+nx+1],z[k+nx]];
    if(!d.every(Number.isFinite)||d.every(v=>v===0))continue;
    const corners=[[xs[i],ys[j]],[xs[i+1],ys[j]],[xs[i+1],ys[j+1]],[xs[i],ys[j+1]]];
    const hits=[];
    let zeroEdge=false;
    for(let a=0;a<4;a++){
      const b=(a+1)%4;
      // When an entire edge is exactly zero the bilinear surface factors.
      // A crossing of the opposite edge then gives a second, straight line.
      if(d[a]===0&&d[b]===0){
        zeroEdge=true;
        connect(corners[a],corners[b]);
        const c=(a+2)%4,e=(a+3)%4;
        if(d[c]*d[e]<0){
          const t=d[e]/(d[e]-d[c]);
          connect(interpolate(corners[a],corners[b],t),interpolate(corners[e],corners[c],t));
        }
      }
      if((d[a]>0)===(d[b]>0))continue;
      const t=d[a]/(d[a]-d[b]);
      hits.push(interpolate(corners[a],corners[b],t));
    }
    if(zeroEdge)continue;
    if(hits.length===4){
      const det=d[0]*d[2]-d[1]*d[3];
      if(det===0){lines.push([hits[0],hits[2]],[hits[1],hits[3]]);continue;}
      if(det<0)hits.unshift(hits.pop());
      connect(hits[2],hits[3]);
    }
    if(hits.length>=2)connect(hits[0],hits[1]);
  }
  return lines;
}

// A line needs four resolved samples in both the colour map and its own
// quantity. In particular, changing the colour scale never fills a hole.
export function contourLines(xs,ys,rows,z,levels){
  const seen=new Set();
  return levels.flatMap(({key,value,label,report},index)=>{
    const id=key+'='+value;
    const skip=reason=>{report?.(reason);return [];};
    if(!Number.isFinite(value))return skip('Enter a finite level.');
    if(seen.has(id))return skip('This line is already listed.');
    seen.add(id);
    const values=rows.map((r,i)=>Number.isFinite(z[i])&&Number.isFinite(r[key])?r[key]:null);
    const scale=colorScale(values,key);
    if(!scale)return skip('No joint samples on this map.');
    if(scale.flat)return skip('Too little variation to resolve a line.');
    const segments=zeroSegments(xs,ys,values.map(v=>v==null?null:v-value));
    if(!segments.length)return skip('No line crosses a fully sampled cell.');
    report?.('');
    const colors=['#17212b','#005da5','#a64200','#713681','#006964'];
    const dashes=['none','9 5','2 4','9 4 2 4','4 3'];
    const dash=dashes[(index+Math.floor(index/colors.length))%dashes.length];
    return [{segments,label:label??key+' = '+value,color:colors[index%colors.length],dash}];
  });
}

// Join adjacent segments so a dash continues across sample boundaries.
// Round only the rendered positions, never the values used to find a level.
export function contourPath(segments,X,Y){
  const adjacent=new Map(),edges=[];
  const point=([x,y])=>X(x).toFixed(5)+' '+Y(y).toFixed(5);
  for(const segment of segments){
    const [a,b]=segment.map(point);
    if(a===b||adjacent.get(a)?.has(b))continue;
    if(!adjacent.has(a))adjacent.set(a,new Set());
    if(!adjacent.has(b))adjacent.set(b,new Set());
    adjacent.get(a).add(b);
    adjacent.get(b).add(a);
    edges.push([a,b]);
  }
  const joints=new Set([...adjacent].filter(([,n])=>n.size!==2).map(([p])=>p));
  let d='';
  function trace(a,b){
    d+='M'+a;
    while(b){
      d+='L'+b;
      adjacent.get(a).delete(b);
      adjacent.get(b).delete(a);
      a=b;
      b=joints.has(a)?null:adjacent.get(a).values().next().value;
    }
  }
  for(const a of joints)for(const b of adjacent.get(a))trace(a,b);
  for(const [a,b] of edges)if(adjacent.get(a).has(b))trace(a,b); // closed loops
  return d;
}

export function scanMap({rows,key,xlabel,ylabel,zlabel,width,selected,reference,referenceY,onSelect,
  contours=key==='D'?[{key:'D',value:0}]:[]}){
  const xs=[...new Set(rows.map(r=>r.value))],ys=[...new Set(rows.map(r=>r.valueY))];
  const z=rows.map(r=>Number.isFinite(r.neff)&&Number.isFinite(r[key])?r[key]:null);
  const scale=colorScale(z,key),missing=z.includes(null);
  const w=Math.max(270,Math.round(width||600)),small=w<440,font=small?12:14;
  const xt=ticks(xs,Math.max(3,Math.min(8,Math.floor((w-65)/70)))),yt=ticks(ys,small?5:7);
  const xLab=labels(xt),yLab=labels(yt);
  const left=34+Math.max(20,...yt.map(v=>yLab.format(v).length*font*.57)),right=w-26,top=14;
  const bottom=top+Math.min(430,Math.max(210,(right-left)*.64)),mid=(left+right)/2;
  const bx=boundaries(xs),by=boundaries(ys);
  const X=x=>left+(right-left)*(x-bx[0])/(bx.at(-1)-bx[0]);
  const Y=y=>bottom-(bottom-top)*(y-by[0])/(by.at(-1)-by[0]);
  const ref=reference>=xs[0]&&reference<=xs.at(-1)&&referenceY>=ys[0]&&referenceY<=ys.at(-1);
  const lines=contourLines(xs,ys,rows,z,contours);
  const legend=[...(ref?['Reference']:[]),'Selected',...(missing?['No value']:[])];
  const columns=Math.min(legend.length,small?2:4),bar=bottom+80,legendY=bar+(scale?52:0);
  const lineY=legendY+24*Math.ceil(legend.length/columns);
  const lineRows=[];
  for(const line of lines){
    const space=Math.min(w-12,65+line.label.length*font*.57);
    if(!lineRows.length||lineRows.at(-1).width+space>w-12)lineRows.push({width:0,items:[]});
    lineRows.at(-1).items.push({...line,space});
    lineRows.at(-1).width+=space;
  }
  const h=lineY+24*lineRows.length-7;
  const id='map'+(++serial),hatch='url(#'+id+'-hatch)';
  const svg=node('svg',{viewBox:`0 0 ${w} ${h}`,width:w,height:h,role:'img',
    'aria-label':zlabel+' as a function of '+xlabel+' and '+ylabel+(lines.length?'. Contours at '+lines.map(l=>l.label).join(', '):''),
    'font-family':'Arial, sans-serif','font-size':font,fill:ink,'text-anchor':'middle',
    style:'display:block;max-width:100%;height:auto;background:white;color-scheme:light'});
  const rect=(x,y,width,height,fill,stroke='none')=>node('rect',{x,y,width,height,fill,stroke});
  const path=(d,stroke=ink,weight=1)=>svg.append(node('path',{d,stroke,fill:'none','stroke-width':weight}));
  const text=(x,y,s,extra={},space=Infinity)=>{
    const size=extra['font-size']??font;
    if(s.length*size*.55>space)extra['font-size']=Math.max(10,space/(s.length*.55));
    svg.append(node('text',{x,y,...extra},s));
  };
  const defs=node('defs'),pattern=node('pattern',{id:id+'-hatch',width:7,height:7,patternUnits:'userSpaceOnUse'});
  pattern.append(rect(0,0,7,7,'#e1e4e9'),node('path',{d:'M0 7L7 0',stroke:'#9da5ae'}));
  defs.append(pattern);
  svg.append(defs,rect(0,0,w,h,'white'));

  // Group rectangles by colour. Even a dense map remains an editable SVG
  // with only a few hundred paths and a single pointer handler.
  const groups=new Map(),px=bx.map(v=>+X(v).toFixed(3)),py=by.map(v=>+Y(v).toFixed(3));
  z.forEach((v,k)=>{
    const i=k%xs.length,j=Math.floor(k/xs.length);
    const fill=v==null?hatch:scale.color(Math.round(256*scale.at(v))/256);
    groups.set(fill,(groups.get(fill)||'')+`M${px[i]} ${py[j]}H${px[i+1]}V${py[j+1]}H${px[i]}Z`);
  });
  for(const [fill,d] of groups)svg.append(node('path',{d,fill,'shape-rendering':'crispEdges'}));
  function strokeLine(d,{color,dash}){
    for(const [stroke,size] of [['white',4],[color,2]])
      svg.append(node('path',{d,stroke,fill:'none','stroke-width':size,'stroke-dasharray':dash,'stroke-linejoin':'round'}));
  }
  for(const line of lines)strokeLine(contourPath(line.segments,X,Y),line);
  svg.append(rect(left,top,right-left,bottom-top,'none',ink));
  for(const v of xt){
    const x=X(v);
    path(`M${x} ${bottom}v5 M${x} ${top}v4`);
    const t=xLab.format(v);
    text(Math.min(x,w-3-font*.29*t.length),bottom+20,t,{},(right-left)/xt.length);
  }
  for(const v of yt){
    const y=Y(v);
    path(`M${left} ${y}h-5 M${right} ${y}h-4`);
    text(left-8,y+font*.34,yLab.format(v),{'text-anchor':'end'});
  }
  text(mid,bottom+43,xlabel+xLab.suffix,{'font-size':font+1},right-left+30);
  text(0,0,ylabel+yLab.suffix,{transform:`translate(15 ${(top+bottom)/2}) rotate(-90)`,'font-size':font+1},bottom-top+12);
  const cross=(x,y)=>{
    const d=`M${x-6} ${y}h12 M${x} ${y-6}v12`;
    path(d,'white',4);path(d,ink,2);
  };
  const ring=(x,y)=>{
    const marker=node('g',{transform:`translate(${x} ${y})`});
    for(const [stroke,size] of [['white',4],[ink,2]])
      marker.append(node('circle',{r:8,fill:'none',stroke,'stroke-width':size}));
    svg.append(marker);
    return marker;
  };
  if(ref)cross(X(reference),Y(referenceY));
  const region=node('g',{'data-region':'','pointer-events':'none'});
  svg.append(region);
  svg.showRegion=bounds=>{
    region.replaceChildren();
    if(!bounds)return;
    const {x0,x1,y0,y1}=bounds;
    const x=Math.min(X(x0),X(x1)),y=Math.min(Y(y0),Y(y1));
    const dx=Math.abs(X(x1)-X(x0)),dy=Math.abs(Y(y1)-Y(y0));
    const outline=(stroke,size)=>({'stroke-width':size,stroke,fill:'none'});
    if(!dx&&!dy){
      for(const [color,size] of [['white',4],[ink,2]])
        region.append(node('rect',{x:x-10,y:y-10,width:20,height:20,...outline(color,size)}));
      return;
    }
    region.append(node('rect',{x,y,width:dx,height:dy,fill:'#0072b2','fill-opacity':.14}));
    const d=`M${x} ${y}h${dx}v${dy}h-${dx}Z`;
    region.append(node('path',{d,...outline('white',4)}),node('path',{d,...outline(ink,2),'stroke-dasharray':'7 4'}));
  };
  const cursor=ring(0,0);
  svg.selectCell=index=>{
    const row=rows[index];
    cursor.setAttribute('visibility',row?'visible':'hidden');
    if(row)cursor.setAttribute('transform',`translate(${X(row.value)} ${Y(row.valueY)})`);
  };
  svg.selectCell(selected);
  if(scale){
    const {low,high,flat,color}=scale;
    const zs=flat?[(low+high)/2]:Array.from({length:small?3:5},(_,i)=>low+(high-low)*i/(small?2:4));
    const lab=labels(zs),gradient=node('linearGradient',{id:id+'-scale'});
    for(let i=0;i<=4;i++)gradient.append(node('stop',{offset:i/4,'stop-color':color(flat ? .5 : i/4)}));
    defs.append(gradient);
    text(mid,bar-10,zlabel+lab.suffix,{'font-weight':600},right-left+30);
    svg.append(rect(left,bar,right-left,12,'url(#'+id+'-scale)',ink));
    for(const v of zs){
      const x=left+scale.at(v)*(right-left);
      path(`M${x} ${bar+12}v4`);
      const t=lab.format(v);
      text(x,bar+31,t,{'text-anchor':flat?'middle':v===low?'start':v===high?'end':'middle'},(right-left)/zs.length);
    }
  }else text(mid,bar-10,'No resolved values in this range.');
  const slot=Math.min(116,(w-8)/columns);
  legend.forEach((label,i)=>{
    const count=Math.min(columns,legend.length-Math.floor(i/columns)*columns);
    const x=w/2+(i%columns-(count-1)/2)*slot-29,y=legendY+24*Math.floor(i/columns);
    if(label==='Reference')cross(x,y);
    else if(label==='Selected')ring(x,y);
    else svg.append(rect(x-8,y-6,16,12,hatch,ink));
    text(x+15,y+font*.34,label,{'text-anchor':'start'});
  });
  lineRows.forEach(({width,items},i)=>{
    let x=(w-width)/2+8;
    const y=lineY+24*i;
    for(const line of items){
      strokeLine(`M${x} ${y}h32`,line);
      text(x+40,y+font*.34,line.label,{'text-anchor':'start'},line.space-53);
      x+=line.space;
    }
  });
  svg.sampleAt=(clientX,clientY)=>{
    const matrix=svg.getScreenCTM();
    if(!matrix)return -1;
    const {x,y}=new DOMPoint(clientX,clientY).matrixTransform(matrix.inverse());
    if(x<left||x>right||y<top||y>bottom)return -1;
    const i=px.slice(1).findIndex(v=>x<=v),j=py.slice(1).findIndex(v=>y>=v);
    return i>=0&&j>=0?j*xs.length+i:-1;
  };
  if(onSelect){
    svg.style.cursor='crosshair';
    svg.addEventListener('click',event=>{
      const index=svg.sampleAt(event.clientX,event.clientY);
      if(index>=0)onSelect(index);
    });
  }
  return svg;
}
