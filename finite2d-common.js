import {axes} from './diagram.js?v=1';

export const materialColors={film:'#2e608d',spacer:'#b5d3e6',cladding:'#e8e2f2'};

const dimensions={
 n:[1,40],height:[.05,1000],padding:[.2,100],d1:[.01,10],d2:[.01,10],d3:[.01,10],
 nh:[1,4.2],nl:[1,4.2],nc:[1,4.2]
};
function checkRanges(v,ranges){
 for(const [key,[min,max]] of Object.entries(ranges)){
  if(!Number.isFinite(v[key])||v[key]<min||v[key]>max)throw Error(key+' must be between '+min+' and '+max+'.');
 }
}

// The physical cross-section is independent of the mode solver and its mesh.
function crossSection(v){
 checkRanges(v,dimensions);
 if(!Number.isInteger(v.n))throw Error('Cell count must be an integer.');
 if(v.nh<=v.nl)throw Error('Film index must exceed spacer index.');
 if(v.nc>=v.nh)throw Error('The cladding index must be below the film index for this guided-mode search.');
 const width=v.n*(v.d1+2*v.d2+v.d3),height=v.height,segments=[];
 for(let i=0;i<v.n;i++)for(const [len,index] of [[v.d1/2,v.nl],[v.d2,v.nh],[v.d3,v.nl],[v.d2,v.nh],[v.d1/2,v.nl]]){
   if(segments.length&&segments.at(-1).index===index)segments.at(-1).len+=len;else segments.push({len,index});
 }
 let x=-width/2;const regions=[];
 for(const seg of segments){let left=Math.max(-width/2,x),right=Math.min(width/2,x+seg.len);x+=seg.len;if(Math.abs(seg.index-v.nc)<1e-10)continue;
   regions.push({name:'Layer '+(regions.length+1),material:'custom',index:seg.index,vertices:[{xUm:left,yUm:-height/2},{xUm:right,yUm:-height/2},{xUm:right,yUm:height/2},{xUm:left,yUm:height/2}]});
 }
 if(regions.length>161)throw Error('The finite structure exceeds the 161-region limit.');
 return {widthUm:width,heightUm:height,polygonRegions:regions};
}

export function meshSize(v){
 const w=v.n*(v.d1+2*v.d2+v.d3)+2*v.padding,h=v.height+2*v.padding;
 const nz=Math.max(12,Math.ceil(w/v.dz-1e-10)),nx=Math.max(12,Math.ceil(h/v.dx-1e-10));
 return {nz,nx,dz:w/nz,dx:h/nx};
}

// All lengths are in µm. The solver's (x,y,z) correspond to (z,x,y) on the website.
export function vectorConfig(v,allowOversizedMesh=false){
 const section=crossSection(v);
 checkRanges(v,{lambda:[.2,1000],target:[1,4.2],count:[1,20],dz:[.0001,1000],dx:[.0001,1000]});
 if(!Number.isInteger(v.count))throw Error('Mode count must be an integer.');
 const {nz,nx}=meshSize(v);
 if(!allowOversizedMesh&&(nz>2048||nx>2048))throw Error('The requested mesh needs '+nz+' × '+nx+' cells. The limit is 2048 cells per direction. Increase Δz or Δx, or reduce the domain.');
 return {geometry:'polygon',wavelengthUm:v.lambda,...section,coreIndex:v.nh,claddingIndex:v.nc,paddingUm:v.padding,gridResolution:24,meshStepXUm:v.dz,meshStepYUm:v.dx,modeCount:v.count,meshBias:0,autoMeshBias:false,boundary:'hard',targetEffectiveIndex:v.target};
}

const el=(tag,attrs={})=>{const x=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))x.setAttribute(k,v);return x};
function frame(v) {
 const c=crossSection(v), pad=v.padding, w=c.widthUm+2*pad, h=v.height+2*pad;
 const scale=500/w, H=h*scale;
 const svg=el('svg',{viewBox:`-100 -24 630 ${H+112}`,role:'img','aria-label':'Cross-section with horizontal z and vertical x axes, same physical scale. Light propagates along +y, out of the page'});
 svg.append(el('rect',{x:0,y:0,width:500,height:H,fill:materialColors.cladding}));
 for(const r of c.polygonRegions){const v0=r.vertices[0],v2=r.vertices[2];svg.append(el('rect',{x:(v0.xUm+w/2)*scale,y:(h/2-v2.yUm)*scale,width:(v2.xUm-v0.xUm)*scale,height:v.height*scale,fill:Math.abs(r.index-v.nh)<1e-8?materialColors.film:materialColors.spacer}));}
 svg.append(el('rect',{x:pad*scale,y:pad*scale,width:c.widthUm*scale,height:v.height*scale,fill:'none',stroke:'#9d3f27','stroke-width':1}));
 const text=(x,y,label,size=11,anchor='middle')=>{let t=el('text',{x,y,'text-anchor':anchor,fill:'#203040','font-size':size});t.textContent=label;svg.append(t)};
 svg.append(el('rect',{x:0,y:0,width:500,height:H,fill:'none',stroke:'#203040','stroke-width':1}));
 for(const frac of [0,.5,1]){
  const xx=frac*500, yy=frac*H;
  svg.append(el('path',{d:`M${xx} ${H}v4 M-4 ${yy}h4`,stroke:'#203040'}));
  text(xx,H+24,((frac-.5)*w).toFixed(2),19,frac===0?'start':frac===1?'end':'middle');text(-8,yy+6,((.5-frac)*h).toFixed(2),19,'end');
 }
 text(250,H+52,'z (µm)',22);const yLabel=el('text',{x:-83,y:H/2,'text-anchor':'middle',fill:'#203040','font-size':22,transform:`rotate(-90 -83 ${H/2})`});yLabel.textContent='x (µm)';svg.append(yLabel);
 svg.insertAdjacentHTML('beforeend',axes(-71,H+59,1.35));
 return {svg,config:c,w,h,s:scale,H};
}

export function structureSvg(v){
 return frame(v).svg;
}

export function dominantComponent(mode){
 return mode.polarization==='quasi-TE'?'Ez':'Ex';
}

export function normalizedField(m,component='Ex'){
 const eim=!!(m.field&&m.vertical);
 const map={Ex:'Ey',Ey:'Ez',Ez:'Ex',Hx:'Hy',Hy:'Hz',Hz:'Hx'};
 const field=eim?null:m.fields[map[component]].real;
 const peak=a=>a.reduce((p,v)=>Math.max(p,Math.abs(v)),0);
 const max=(eim?peak(m.field)*peak(m.vertical):field.reduce((p,row)=>Math.max(p,peak(row)),0))||1;
 return (i,j)=>Math.max(-1,Math.min(1,(eim?m.field[i]*m.vertical[j]:field[j][i])/max));
}

export function fieldSvg(v,result,index,component='Ex'){
 const m=result.modes[index],eim=!!(m.field&&m.vertical);
 const c=eim?dominantComponent(m):component;
 const sample=normalizedField(m,c),x=result.xEdgesUm,y=result.yEdgesUm;
 // A raster image avoids creating one DOM element for each mesh cell.
 const canvas=document.createElement('canvas');canvas.width=x.length-1;canvas.height=y.length-1;
 const ctx=canvas.getContext('2d'),img=ctx.createImageData(canvas.width,canvas.height);
 for(let j=0;j<canvas.height;j++)for(let i=0;i<canvas.width;i++){
  const t=sample(i,j),k=Math.round(255*(1-Math.abs(t))),strong=Math.round(255-65*Math.abs(t)),offset=4*((canvas.height-1-j)*canvas.width+i);
  img.data[offset]=t>=0?strong:k;img.data[offset+1]=k;img.data[offset+2]=t>=0?k:strong;img.data[offset+3]=255;
 }
 ctx.putImageData(img,0,0);
 return fieldFromPng(v,canvas.toDataURL('image/png'),(eim?'Estimated normalized ':'Normalized real ')+c+' field for mode '+(Number(index)+1));
}

// Saved sweeps retain the normalized image at each wavelength. Rebuild the
// axes and outlines from the dimensions without parsing stored markup.
export function fieldFromPng(v,png,label){
 if(!png.startsWith('data:image/png;base64,'))throw Error('Invalid saved field map.');
 const f=frame(v),svg=f.svg;
 const image=el('image',{x:0,y:0,width:500,height:f.H,href:png,preserveAspectRatio:'none',style:'image-rendering:pixelated'});
 svg.insertBefore(image,svg.children[1]);
 // Repaint the material boundaries, without obscuring the field.
 while(svg.children.length>0&&svg.children[2]?.tagName==='rect'&&svg.children[2].getAttribute('fill')!=='none')svg.removeChild(svg.children[2]);
 for(const r of f.config.polygonRegions){const a=r.vertices[0],b=r.vertices[2];svg.append(el('rect',{x:(a.xUm+f.w/2)*f.s,y:(f.h/2-b.yUm)*f.s,width:(b.xUm-a.xUm)*f.s,height:(b.yUm-a.yUm)*f.s,fill:'none',stroke:'#273e51','stroke-width':.8}));}
 svg.setAttribute('aria-label',label);
 return svg;
}
