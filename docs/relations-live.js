import {formatResult as fmt} from '../parameter-input.js?v=2';
import {attachExampleStages} from './example-stages.js?v=1';

// Formulas use nanometres for optical lengths and dimensionless indices.
export function couplingLength(lambda,split){return split>0?lambda/(2*split)/1000:Infinity;}
export function participation(ratio){const r=ratio*ratio;return (1+r)/(1-r);}
export function sensitivity(number,correlation){return Math.sqrt((1-correlation)/number+correlation);}
export function coatingResidual({ne,nc,nl,nf,thickness,lambda},pol){
 if(ne<=Math.max(nc,nl))return null;
 const k=2*Math.PI/lambda,sc=pol==='TE'?1/nc**2:1,sl=pol==='TE'?1/nl**2:1,sf=pol==='TE'?1/nf**2:1;
 const u=sc*k*Math.sqrt(ne**2-nc**2),v=sl*k*Math.sqrt(ne**2-nl**2),q2=k*k*(nf**2-ne**2);
 const root=Math.sqrt(Math.abs(q2)),arg=root*thickness;
 if(arg>600)return null;
 const cosine=q2>=0?Math.cos(arg):Math.cosh(arg),sinc=root<1e-14?thickness:q2>=0?Math.sin(arg)/root:Math.sinh(arg)/root;
 const P=cosine+u*sinc/sf,Q=-sf*q2*sinc+u*cosine,scale=Math.hypot(Q,v*P);
 return Number.isFinite(scale)&&scale>0?(Q-v*P)/scale:null;
}

const definitions={
 coupling:{title:'See how the modes exchange power',intro:'We launch the left-edge combination and use the splitting of the symmetric and antisymmetric modes to find the first transfer maximum.',
  equation:'L𝚌 = λ / (2 |nS − nA|)',inputs:[['lambda','Wavelength λ (nm)',1000,100,10000],['split','Index splitting |nS − nA|',.001,0,1]],
  note:'The curves describe an isolated pair of equally power-normalized supermodes in a mirror-symmetric guide. Enter their unrounded index difference.',
  output:({lambda,split})=>{const L=couplingLength(lambda,split);return Number.isFinite(L)?`The first maximum in the right-edge combination is at ${fmt(L)} µm. The full beat length is ${fmt(2*L)} µm.`:'With zero splitting the two combinations do not exchange power in this model.';}},
 power:{title:'See how many dimers contribute',intro:'We prescribe an exponentially decaying sequence and count the effective number of dimers that contribute to its intensity.',
  equation:'Npart = (1 + |ζ|²) / (1 − |ζ|²)',inputs:[['ratio','Cell amplitude ratio |ζ|',.7,0,.99]],
  note:'This example assumes |Cm| = |ζ|ᵐ for infinitely many dimers. The total fraction of power in all films is not calculated here. The scalar mode width also depends on the internal dimer profile.',
  output:({ratio})=>`The participation number is ${fmt(participation(ratio))}. A larger value corresponds to intensity spread over more dimers.`},
 sensitivity:{title:'Compare independent and common errors',intro:'We vary the fraction of fabrication-error variance shared by all dimers. The result is normalized to the index shift caused by a common thickness error.',
  equation:'σn / (|S|σd) = √((1 − r) / Npart + r)',inputs:[['number','Participation number Npart',4,1,100],['correlation','Common variance fraction r',0,0,1]],
  note:'This first-order estimate assumes equal error variances and the covariance model described above. It is not a full fabrication-tolerance simulation.',
  output:({number,correlation})=>`The normalized index standard deviation is ${fmt(sensitivity(number,correlation))}. At r = 0 it is ${fmt(1/Math.sqrt(number))}, and at r = 1 it is 1.`},
 coating:{title:'Check the field match through a coating',intro:'We start from the decaying cladding field, propagate it through the coating and compare its output field ratio with the one required in the spacer.',
  equation:'F = Q − vP = 0',inputs:[['ne','Target effective index ne',2.6,1,4.2],['nc','Cladding index nc',1.45,1,4.2],['nl','Spacer index nℓ',1.6,1,4.2],['nf','Coating index nf',2,1,4.2],['thickness','Coating thickness (nm)',100,0,1000],['lambda','Wavelength (nm)',1000,200,10000]],
  note:'These inputs are illustrative. Obtain ne from the matched dimer and independently check decay into the crystal before using a match as an edge-mode design.',
  output:(x,pol)=>{if(x.ne<=Math.max(x.nc,x.nl))return 'The target index must exceed both the cladding and spacer indices for these decaying fields.';const r=coatingResidual(x,pol);return r==null?'The field ratio cannot be evaluated reliably for these values.':`The normalized mismatch is ${fmt(Math.abs(r))}. Zero means the two field ratios match at this wavelength.`;}}
};

const X=t=>48+340*t,Y=t=>170-140*t;
const path=points=>points.map(([x,y],i)=>`${i?'L':'M'}${X(x).toFixed(2)} ${Y(y).toFixed(2)}`).join('');
function svg(body,aria,xlabel,ylabel,x0,x1){
 return `<svg role="img" aria-label="${aria}" viewBox="0 0 420 224" xmlns="http://www.w3.org/2000/svg" style="display:block;width:100%;height:auto;background:white;font:13px Arial" fill="#203040"><rect x="48" y="30" width="340" height="140" fill="none" stroke="#203040"/>${body}<g text-anchor="middle"><text x="48" y="190">${x0}</text><text x="388" y="190">${x1}</text><text x="218" y="215">${xlabel}</text><text transform="translate(14 100) rotate(-90)">${ylabel}</text></g><text x="40" y="174" text-anchor="end">0</text><text x="40" y="35" text-anchor="end">1</text></svg>`;
}
function plot(id,x,pol){
 if(id==='coupling'){
  const L=couplingLength(x.lambda,x.split);if(!Number.isFinite(L))return '';
  const pts=Array.from({length:101},(_,i)=>i/100),left=pts.map(t=>[t,Math.cos(Math.PI*t)**2]),right=pts.map(t=>[t,Math.sin(Math.PI*t)**2]);
  return svg(`<path d="${path(left)}" fill="none" stroke="#0072b2" stroke-width="2.5"/><path d="${path(right)}" fill="none" stroke="#b84b00" stroke-width="2.5" stroke-dasharray="7 4"/><path d="M${X(.5)} 30v140" stroke="#81909e" stroke-dasharray="3 4"/>`,'Power in the left and right combinations over two coupling lengths','Propagation distance y (µm)','Fractional power','0',fmt(2*L));
 }
 if(id==='power'){
  const r=x.ratio*x.ratio,weights=Array.from({length:12},(_,i)=>(1-r)*r**i);
  const bars=weights.map((w,i)=>`<rect x="${X((i+.18)/12)}" y="${Y(w)}" width="${340*.64/12}" height="${140*w}" fill="#0072b2"/>`).join('');
  return svg(bars,'Intensity weights in the first twelve dimers','Dimer number m','Intensity weight','0','11');
 }
 if(id==='sensitivity'){
  const pts=Array.from({length:101},(_,i)=>[i/100,sensitivity(x.number,i/100)]);
  return svg(`<path d="${path(pts)}" fill="none" stroke="#0072b2" stroke-width="2.5"/><circle cx="${X(x.correlation)}" cy="${Y(sensitivity(x.number,x.correlation))}" r="5" fill="#b84b00"/>`,'Normalized index uncertainty versus common error fraction','Common variance fraction r','Normalized uncertainty','0','1');
 }
 // The coating mismatch may be undefined for an unguided input.
 if(x.ne<=Math.max(x.nc,x.nl))return '';
 const max=Math.max(300,x.thickness*1.5),segments=[];let current=[];
 for(let i=0;i<=120;i++){
  const t=i/120,v=coatingResidual({...x,thickness:max*t},pol);
  if(v==null){if(current.length)segments.push(current);current=[];continue;}
  current.push([t,(v+Math.SQRT2)/(2*Math.SQRT2)]);
 }
 if(current.length)segments.push(current);
 const paths=segments.map(p=>`<path d="${path(p)}" fill="none" stroke="#0072b2" stroke-width="2.5"/>`).join('');
 const r=coatingResidual(x,pol),marker=r==null?'':`<circle cx="${X(x.thickness/max)}" cy="${Y((r+Math.SQRT2)/(2*Math.SQRT2))}" r="5" fill="#b84b00"/>`;
 return `<svg role="img" aria-label="Signed normalized coating mismatch versus thickness" viewBox="0 0 420 224" xmlns="http://www.w3.org/2000/svg" style="display:block;width:100%;height:auto;background:white;font:13px Arial" fill="#203040"><rect x="48" y="30" width="340" height="140" fill="none" stroke="#203040"/><path d="M48 100H388" stroke="#81909e" stroke-dasharray="4 4"/>${paths}${marker}<text x="40" y="35" text-anchor="end">1.414</text><text x="40" y="104" text-anchor="end">0</text><text x="40" y="174" text-anchor="end">−1.414</text><text x="48" y="190" text-anchor="middle">0</text><text x="388" y="190" text-anchor="middle">${fmt(max)}</text><text x="218" y="215" text-anchor="middle">Coating thickness (nm)</text><text transform="translate(14 100) rotate(-90)" text-anchor="middle">Signed mismatch</text></svg>`;
}

function renderRelation(section,id){
 const spec=definitions[id];
 section.innerHTML=`<h2>${spec.title}</h2><p>${spec.intro}</p><p class="doc-relation-equation">${spec.equation}</p><div class="doc-relation-controls"></div><p class="doc-relation-result" role="status"></p><div class="doc-relation-plot" role="region" aria-label="Interactive plot, scroll horizontally when needed" tabindex="0"></div><p class="doc-relation-scroll">Scroll horizontally to see the whole plot.</p><p class="doc-relation-legend"></p><p>${spec.note}</p>`;
 const controls=section.querySelector('.doc-relation-controls'),result=section.querySelector('[role=status]'),figure=section.querySelector('.doc-relation-plot'),legend=section.querySelector('.doc-relation-legend'),fields={},sliders={};
 const steps={lambda:10,ratio:.01,number:1,correlation:.01,thickness:1};
 let advanced;
 if(id==='coating'){
  const details=document.createElement('details');
  details.innerHTML='<summary>Indices, wavelength and polarization</summary><div class="doc-relation-advanced"></div>';
  advanced=details.querySelector('div');controls.append(details);
 }
 for(const [key,label,value,min,max] of spec.inputs){
  const item=document.createElement('label');item.textContent=label;
  const input=document.createElement('input');Object.assign(input,{type:'number',value:String(value),min:String(min),max:String(max),step:'any'});
  item.append(input);
  if(advanced&&key==='thickness')controls.prepend(item);else (advanced||controls).append(item);
  fields[key]=input;
  if(steps[key]){
   const range=document.createElement('input');Object.assign(range,{type:'range',min:String(min),max:String(max),step:String(steps[key]),value:String(value)});
   range.setAttribute('aria-label','Adjust '+label);item.append(range);sliders[key]=range;
   range.addEventListener('input',()=>{input.value=range.value;});
  }
 }
 let polarization;
 if(id==='coating'){
  const item=document.createElement('label');item.textContent='Polarization';polarization=document.createElement('select');
  for(const name of ['TM','TE'])polarization.add(new Option(name,name));item.append(polarization);advanced.append(item);
 }
 function update(){
  if(Object.values(fields).some(el=>!el.value||!el.checkValidity()||!Number.isFinite(el.valueAsNumber))){result.textContent='Enter values within the indicated limits.';figure.replaceChildren();legend.textContent='';return;}
  const x=Object.fromEntries(Object.entries(fields).map(([k,el])=>[k,el.valueAsNumber])),pol=polarization?.value;
  for(const [key,slider] of Object.entries(sliders))slider.value=String(x[key]);
  result.textContent=spec.output(x,pol);figure.innerHTML=plot(id,x,pol);
  legend.textContent=!figure.firstChild?'':id==='coupling'?'Solid blue: left combination. Dashed orange: right combination. The dotted line marks Lc.':id==='power'?'Bars show the normalized intensity in the first 12 dimers. The participation number includes the entire infinite sequence.':id==='sensitivity'?'The orange marker indicates the selected value of r.':'The orange marker shows the selected thickness. A crossing of the dashed zero line is a field match.';
 }
 section.addEventListener('input',update);section.addEventListener('change',update);update();
}

export function mountRelationExample(host,id){
 if(!definitions[id])return;
 const section=document.createElement('section');section.className='doc-relation';
 host.querySelector('.doc-apply').before(section);
 const render=panel=>renderRelation(panel,id);
 render(section);
 return attachExampleStages(host,section,id,render);
}
