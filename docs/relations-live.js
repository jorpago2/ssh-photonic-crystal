import {formatResult as fmt} from '../parameter-input.js?v=2';

const definitions={
 coupling:{title:'Explore the coupling length',inputs:[['lambda','Wavelength λ (nm)',1000,100,10000,10],['split','Index splitting |nS − nA|',.001,0,1,.0001]],
  calculate:({lambda,split})=>split>0?`Coupling length Lc = ${fmt(lambda/(2*split)/1000)} µm. Full beat length = ${fmt(lambda/split/1000)} µm.`:'At zero splitting, this two-mode expression gives no finite transfer length.',
  note:'This ideal two-mode expression assumes an isolated, symmetric supermode pair. Enter the unrounded splitting.'},
 power:{title:'Explore the participation number',inputs:[['ratio','Amplitude ratio |ζ|',.7,0,.99,.01]],
  calculate:({ratio})=>{const r=ratio*ratio;return `For a geometric sequence extending indefinitely, Npart = ${fmt((1+r)/(1-r))} dimers.`;},
  note:'This example assumes amplitudes |Cm| = |ζ|ᵐ. The scalar mode width also depends on the internal dimer profile.'},
 sensitivity:{title:'Explore the effect of correlated errors',inputs:[['number','Participation number',4,1,100,1],['correlation','Common variance fraction r',0,0,1,.05]],
  calculate:({number,correlation})=>`Index standard deviation / (|S|σd) = ${fmt(Math.sqrt((1-correlation)/number+correlation))}.`,
  note:'The expression is a first-order estimate for equal error variances and the covariance model described above.'},
 coating:{title:'Check a coating match',inputs:[['ne','Target effective index',2.6,1,4.2,.01],['nc','Cladding index',1.45,1,4.2,.01],['nl','Spacer index',1.6,1,4.2,.01],['nf','Coating index',2,1,4.2,.01],['thickness','Coating thickness (nm)',100,0,1000,1],['lambda','Wavelength (nm)',1000,200,10000,10]],
  calculate:({ne,nc,nl,nf,thickness,lambda},pol)=>{
   if(ne<=Math.max(nc,nl))return 'The target index must exceed both the cladding and spacer indices for these decaying fields.';
   const k=2*Math.PI/lambda,sc=pol==='TE'?1/nc**2:1,sl=pol==='TE'?1/nl**2:1,sf=pol==='TE'?1/nf**2:1;
   const u=sc*k*Math.sqrt(ne**2-nc**2),v=sl*k*Math.sqrt(ne**2-nl**2),q2=k*k*(nf**2-ne**2),t=thickness;
   const root=Math.sqrt(Math.abs(q2)),arg=root*t;
   if(arg>600)return 'The evanescent transfer is outside the numerical range.';
   const cosine=q2>=0?Math.cos(arg):Math.cosh(arg),sinc=root<1e-14?t:q2>=0?Math.sin(arg)/root:Math.sinh(arg)/root;
   const P=cosine+u*sinc/sf,Q=-sf*q2*sinc+u*cosine;
   if(!Number.isFinite(P)||!Number.isFinite(Q))return 'The transfer is outside the numerical range.';
   const scale=Math.hypot(Q,v*P);
   return `Normalized matching residual = ${fmt(scale?Math.abs(Q-v*P)/scale:0)}. Zero indicates matched field ratios.`;
  },
  note:'The target index is an input. First obtain it from the matched dimer and check that its field decays into the crystal.'}
};

export function mountRelationExample(host,id){
 const spec=definitions[id];if(!spec)return;
 const section=document.createElement('section');section.className='doc-relation';
 section.innerHTML=`<h2>${spec.title}</h2><p>${spec.note}</p><div class="doc-relation-controls"></div><p class="doc-relation-result" role="status"></p>`;
 const controls=section.querySelector('.doc-relation-controls'),result=section.querySelector('[role=status]'),fields={};
 for(const [key,label,value,min,max,step] of spec.inputs){
  const item=document.createElement('label');item.textContent=label;
  const input=document.createElement('input');Object.assign(input,{type:'number',value:String(value),min:String(min),max:String(max),step:String(step)});
  item.append(input);controls.append(item);fields[key]=input;
 }
 let polarization;
 if(id==='coating'){
  const item=document.createElement('label');item.textContent='Polarization';polarization=document.createElement('select');
  for(const name of ['TM','TE'])polarization.add(new Option(name,name));item.append(polarization);controls.append(item);
 }
 function update(){
  if(Object.values(fields).some(el=>!el.value||!el.checkValidity()||!Number.isFinite(el.valueAsNumber))){result.textContent='Enter values within the indicated limits.';return;}
  result.textContent=spec.calculate(Object.fromEntries(Object.entries(fields).map(([k,el])=>[k,el.valueAsNumber])),polarization?.value);
 }
 section.addEventListener('input',update);section.addEventListener('change',update);update();
 host.querySelector('.doc-apply').before(section);
}
