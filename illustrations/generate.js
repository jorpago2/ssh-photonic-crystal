// Run with node illustrations/generate.js. The home page only loads static SVGs.
import {writeFileSync} from 'node:fs';
import {defaults as p,spectrum,edges,profile,finiteModes,finiteProfile,classifyFiniteMode} from '../physics.js';
import {solveEIM} from '../finite2d-eim.js';

const spec=spectrum(p,p.f),blue='#32658d',orange='#c3540b';
const round=x=>Number(x.toFixed(2));
const list=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
const rect=(x,y,w,h,attrs)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" ${attrs}/>`;
const dots=x=>list(3,i=>`<circle cx="${x+6*i}" cy="86" r="1.7" fill="#466682"/>`);
const films=(x,n,attrs)=>list(n,i=>[5,35].map(d=>rect(x+50*i+d,36,10,100,attrs)).join(''));
function save(name,body){
  writeFileSync(new URL(name+'.svg',import.meta.url),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 172">\n${body}\n</svg>\n`);
}
// Simplify the curves to a subpixel tolerance at card size.
function simplify(points){
  const [x,y]=points[0],[u,v]=points.at(-1);
  let split=0,max=.12*Math.hypot(u-x,v-y);
  points.forEach(([a,b],i)=>{
    const dist=Math.abs((u-x)*(b-y)-(v-y)*(a-x));
    if(dist>max){split=i;max=dist;}
  });
  return split?[...simplify(points.slice(0,split+1)).slice(0,-1),...simplify(points.slice(split))]:[points[0],points.at(-1)];
}
function trace(points){
  const d='M'+simplify(points).map(([x,y])=>round(x)+' '+round(y)).join('L');
  return `<g fill="none" stroke-linejoin="round" stroke-linecap="round"><path stroke="white" stroke-width="5.6" d="${d}"/><path stroke="${orange}" stroke-width="3.1" d="${d}"/></g>`;
}
function planar(name,start,count,data,left,right){
  const a=left?start:18,b=right?start+50*count:302;
  save(name,rect(a,36,b-a,100,'fill="#eaf2f8"')+
    films(start,count,'fill="'+blue+'"')+
    `<path d="M${a} 86H${b}" stroke="#587187" stroke-dasharray="4 4"/>`+
    (left?dots(10):'')+(right?dots(298):'')+
    trace(data.map(([z,f])=>[start+50*z,86-41*f]).filter(([x])=>x>=a&&x<=b)));
}
// The zone-boundary field changes sign after each period.
const cell=profile(p,p.f,spec.bands[0].l).filter(([z])=>z>=-.5&&z<=.5);
planar('infinite',35,5,Array.from({length:5},(_,i)=>cell.map(([z,f])=>[z+.5+i,(-1)**i*f])).flat(),true,true);
planar('edge',85,4,profile(p,p.f,edges(p,p.f,spec)[0],4),false,true);
const even=finiteModes(p,p.f,4).find(m=>m.parity==='even'&&classifyFiniteMode(p,p.f,4,m,spec).kind==='edge-localized');
planar('finite',60,4,finiteProfile(p,p.f,4,even).map(([z,f])=>[z+2,f]),false,false);

// EIM gives a separable signed field. A lateral colour gradient and a vertical
// opacity mask reproduce its two factors at equal horizontal and vertical scale.
const mode=solveEIM({n:4,lambda:1,height:.8,padding:.5,d1:.1,d2:.1,d3:.2,
  nh:p.nh,nl:p.nl,nc:p.nc,count:2,target:2.57,family:'quasi-TM'}).modes.find(m=>m.parity==='odd');
function stops(values,style){
  const peak=Math.max(...values.map(Math.abs));
  const xy=Array.from(values,(v,i)=>[300*(i+.5)/values.length,100*v/peak]);
  return simplify(xy).map(([x,y])=>`<stop offset="${round(x/3)}%" ${style(y/100)}/>`).join('');
}
const color=t=>{
  const k=Math.round(255*(1-Math.abs(t))),s=Math.round(255-62*Math.abs(t));
  return `stop-color="rgb(${t>0?s:k},${k},${t>0?k:s})"`;
};
save('cross-section',`<defs>
<linearGradient id="l">${stops(mode.field,color)}</linearGradient>
<linearGradient id="v" x2="0" y2="1">${stops(mode.vertical,t=>'stop-color="white" stop-opacity="'+round(Math.abs(t))+'"')}</linearGradient>
<mask id="m">${rect(10,-4,300,180,'fill="url(#v)"')}</mask></defs>`+
  rect(10,-4,300,180,'fill="white"')+rect(10,-4,300,180,'fill="url(#l)" mask="url(#m)"')+
  list(4,i=>[5,35].map(d=>rect(60+50*i+d,46,10,80,'fill="none" stroke="#30495d" stroke-width="1.25"')).join('')));
