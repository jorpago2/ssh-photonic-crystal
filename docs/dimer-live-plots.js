import {axes} from '../diagram.js?v=1';
import {formatResult} from '../parameter-input.js?v=2';

const ink='#203549',blue='#0068a6',orange='#b94b00',grey='#80919f';
const fmt=x=>formatResult(x).replaceAll('-','−');
const sub=t=>`<tspan baseline-shift="sub" font-size="75%">${t}</tspan>`;
const neff='n'+sub('eff');
const label=(x,y,t,anchor='middle',attrs='')=>
  `<text x="${x}" y="${y}" text-anchor="${anchor}" ${attrs}>${t}</text>`;
const line=(x,y,X,Y,color=ink,attrs='')=>
  `<line x1="${x}" y1="${y}" x2="${X}" y2="${Y}" stroke="${color}" ${attrs}/>`;
const dot=(x,y,color,r=4)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${color}" stroke="white" stroke-width="1.2"/>`;
const box=(x,y,w,h,fill,attrs='')=>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${attrs}/>`;
const dashed='stroke-dasharray="5 4" stroke-width="1.4"';
function svg(w,h,description,content){
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img"
    aria-label="${description}" style="display:block;width:100%;height:auto;background:white"
    fill="${ink}" font-family="Arial, Helvetica, sans-serif" font-size="${w>300?16:14}">
    <title>${description}</title>${box(0,0,w,h,'white')}${content}</svg>`;
}
const absent=(compact=false)=>svg(compact?244:428,compact?212:175,
  'No first-gap dimer root at this wavelength.',
  label(compact?122:214,compact?108:90,'No first-gap root'));

// Keep the layer widths to scale, but separate the labels above thin layers.
export function geometry({p,L}){
  const {d1,d2,d3,nh,nl}=p;
  const left=87,right=390,scale=(right-left)/L,edges=[left];
  for(const d of [d1/2,d2,d3,d2,d1/2])edges.push(edges.at(-1)+scale*d);
  const centres=edges.slice(1).map((x,i)=>(x+edges[i])/2);
  const names=['d₁/2','d₂','d₃','d₂','d₁/2'];
  const mid=(left+right)/2;
  const inner=Math.min(mid-38,Math.max(left+48,centres[1]));
  const outer=Math.min(inner-38,centres[0]);
  const labels=[outer,inner,mid,2*mid-inner,2*mid-outer];
  let g=box(7,48,405,43,'#dfedf7','stroke="#7893a9"');
  for(let i=0;i<5;i++){
    if(i%2)g+=box(edges[i],48,edges[i+1]-edges[i],43,'#30628b');
    g+=label(labels[i],19,names[i])+line(labels[i],25,centres[i],46,grey);
  }
  for(const x of [left,right])g+=line(x,41,x,106,ink,'stroke-dasharray="4 3"');
  g+=label(45,75,'Cladding')+label(402,74,'…')+axes(29,132,1.05);
  g+=line(left,102,right,102)+label(mid,120,`Λ = ${fmt(L)} nm`);
  g+=box(99,137,15,12,'#30628b')+label(121,149,`Film  n${sub('h')} = ${fmt(nh)}`,'start');
  g+=box(249,137,15,12,'#dfedf7','stroke="#7893a9"')+label(271,149,`Spacer  n${sub('ℓ')} = ${fmt(nl)}`,'start');
  return svg(428,159,`One period of ${L} nm starts and ends at spacer midpoints. The two films are ${d2} nm thick, separated by ${d3} nm. Adjacent dimers are ${d1} nm apart. The left cladding matches the spacer.`,g);
}

function ticks(lo,hi,n){
  const step=(hi-lo)/n,unit=10**Math.floor(Math.log10(step));
  const d=unit*[1,2,2.5,5,10].find(v=>v>=step/unit-1e-10);
  const out=[];
  for(let i=Math.ceil(lo/d-1e-9);i<=Math.floor(hi/d+1e-9);i++)out.push(i*d);
  return out;
}
// Effective-index axes may cover a very narrow range. Keep adjacent tick
// labels distinct without switching to scientific notation.
function indexTickLabels(values){
  let digits=3;
  while(digits<12 && new Set(values.map(v=>v.toFixed(digits))).size<values.length)digits++;
  return values.map(v=>{
    const s=(Math.abs(v)<.5*10**-digits?0:v).toFixed(digits);
    return s.replace(/(\.\d*?[1-9])0+$|\.0+$/, '$1').replace('-', '−');
  });
}
const scale=(a,b,c,d)=>v=>c+(v-a)*(d-c)/(b-a);
function curve(data,x,y){
  const pts=data.map(([u,v])=>`${x(u).toFixed(2)},${Math.max(-1e5,Math.min(1e5,y(v))).toFixed(2)}`).join(' ');
  return `<polyline points="${pts}" fill="none" stroke="${blue}" stroke-width="2.25" stroke-linejoin="round"/>`;
}

// A nested viewport clips poles without shared SVG ids. Several copies of
// the same plot can be visible in the mobile reading layout.
function plot({compact=false,xlim,ylim,xt,yt,xlabel,ylabel,description,draw,indexAxis}){
  const W=compact?244:428,H=compact?212:209;
  const l=compact?51:56,r=W-17,t=12,b=H-47;
  const x=scale(...xlim,l,r),y=scale(...ylim,b,t);
  const panel=draw({x,y,l,r,t,b});
  let g=`<svg x="${l}" y="${t}" width="${r-l}" height="${b-t}" viewBox="${l} ${t} ${r-l} ${b-t}" overflow="hidden">${panel}</svg>`;
  g+=box(l,t,r-l,b-t,'none',`stroke="${ink}" stroke-width="1.2"`);
  const xTicks=xt??ticks(...xlim,5),yTicks=yt??ticks(...ylim,4);
  const xLabels=indexAxis==='x'?indexTickLabels(xTicks):xTicks.map(fmt);
  const yLabels=indexAxis==='y'?indexTickLabels(yTicks):yTicks.map(fmt);
  xTicks.forEach((v,i)=>{g+=line(x(v),b,x(v),b-5)+label(x(v),b+18,xLabels[i]);});
  yTicks.forEach((v,i)=>{g+=line(l,y(v),l+5,y(v))+label(l-6,y(v)+5,yLabels[i],'end');});
  g+=label((l+r)/2,H-7,xlabel)+label(0,0,ylabel,'middle',`transform="translate(15 ${(b+t)/2}) rotate(-90)"`);
  return svg(W,H,description,g);
}

export function residual({residual:data,root}){
  if(!data.length)return absent();
  // The cotangent diverges at the interval endpoints. Show its zero crossing
  // at a useful scale without flattening the central part of the curve.
  const ys=data.map(([,v])=>Math.abs(v)).sort((a,b)=>a-b);
  const span=Math.max(1,ys[Math.floor(.8*ys.length)]*1.15);
  const limit=ticks(0,2*span,4).find(v=>v>=span)??span;
  const a=data[0][0],b=data.at(-1)[0],pad=.025*(b-a);
  return plot({xlim:[a-pad,b+pad],ylim:[-limit,limit],xlabel:'Trial effective index, '+neff,ylabel:'F',indexAxis:'x',
    description:root?`The dimer equation crosses zero at an effective index of ${fmt(root.neff)}.`:'No zero of the dimer equation in the first interval.',
    draw:({x,y,l,r,b})=>line(l,y(0),r,y(0),grey,dashed)+curve(data,x,y)+
      (root?line(x(root.neff),y(0),x(root.neff),b,orange,dashed)+dot(x(root.neff),y(0),orange,5):'')});
}

export function field({field:data,p,L,ratio}){
  if(!data.length)return absent();
  const component=(p.pol==='TE'?'H':'E')+sub('x');
  return plot({xlim:[-1,6],ylim:[-1.09,1.09],xt:[-1,0,1,2,3,4,5,6],yt:[-1,-.5,0,.5,1],
    xlabel:'Stacking coordinate, z / Λ',ylabel:'Normalized '+component,
    description:`Signed ${p.pol==='TE'?'magnetic':'electric'} field across six cells. Blue strips show the films. ${ratio<1?'The field decays into the crystal.':ratio===1?'The field repeats with alternating sign.':'This growing field is not an edge mode.'}`,
    draw:({x,y,l,r,t,b})=>{
      let g='';
      for(let m=0;m<6;m++)for(const dz of [0,p.d2+p.d3]){
        const z=m+(p.d1/2+dz)/L;
        g+=box(x(z),t,x(z+p.d2/L)-x(z),b-t,'#dbe9f5');
      }
      return g+line(l,y(0),r,y(0),grey)+line(x(0),t,x(0),b,grey,dashed)+curve(data,x,y);
    }});
}

export function bands({bands:data,root}){
  const values=data.flat().map(([,v])=>v);
  if(!values.length)return svg(244,212,'No real Bloch bands',label(122,103,'No real Bloch bands'));
  if(root)values.push(root.neff);
  const lo=Math.min(...values),hi=Math.max(...values),pad=Math.max(.006,.09*(hi-lo));
  return plot({compact:true,xlim:[0,1],ylim:[lo-pad,hi+pad],xt:[0,.5,1],indexAxis:'y',
    xlabel:'KΛ / π',ylabel:neff,
    description:'Highest Bloch bands at the selected wavelength.'+(root?' The dashed line marks the dimer index.':''),
    draw:({x,y,l,r})=>data.map(band=>curve(band,x,y)).join('')+
      (root?line(l,y(root.neff),r,y(root.neff),orange,'stroke-width="2" stroke-dasharray="5 3"'):'')});
}

export function circle({root,ratio,winding}){
  if(!root)return absent(true);
  // For a distant centre, subtract rho explicitly instead of drawing an
  // unreadably small loop or displacing the origin marker.
  const shifted=ratio>3,centre=shifted?0:ratio;
  // Keep the entire loop and the origin in view with equal units on both axes.
  const left=Math.min(-.24,centre-1.22),right=centre+1.22;
  const xMid=(left+right)/2,aspect=176/153; // compact plot box
  const yHalf=Math.max(1.22,(right-left)/(2*aspect));
  const xlim=[xMid-yHalf*aspect,xMid+yHalf*aspect];
  const state=winding===null?'The circle passes through zero.':winding?'The circle encloses zero.':'Zero lies outside the circle.';
  return plot({compact:true,xlim,ylim:[-yHalf,yHalf],xt:ticks(...xlim,4),yt:[-1,0,1],
    xlabel:shifted?'Re(q) − ρ':'Re(q)',ylabel:'Im(q)',
    description:`The complex mismatch traces a unit circle counterclockwise about ${fmt(ratio)}. ${state}`,
    draw:({x,y,l,r,t,b})=>{
      const cx=x(centre),cy=y(0),radius=x(1)-x(0);
      let g=line(l,cy,r,cy,grey)+line(x(0),t,x(0),b,grey,shifted?dashed:'');
      g+=`<circle cx="${cx}" cy="${cy}" r="${radius}" fill="none" stroke="${blue}" stroke-width="2.3"/>
        <path d="M${cx-6} ${cy-radius}l11 -5v10z" fill="${blue}"/>`;
      g+=line(cx-4,cy,cx+4,cy,orange,'stroke-width="2"')+line(cx,cy-4,cx,cy+4,orange,'stroke-width="2"');
      if(shifted)g+=label(l+6,b-6,'← origin','start','font-size="12" stroke="white" stroke-width="3" paint-order="stroke"');
      else g+=dot(x(0),cy,ink,4.4);
      return g;
    }});
}
