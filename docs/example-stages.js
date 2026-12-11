const configs={
 dispersion:[
  {label:'Group index',text:'The slope of the index curve determines group delay. The example fixes the slope while the curvature is adjustable.',steps:['Mode index nₑff(λ)','Slope dnₑff/dλ','Group index nᵍ = nₑff − λ dnₑff/dλ']},
  {label:'Dispersion',text:'Curvature controls D. Compare the solid index curve with its dashed tangent.',plot:true},
  {label:'Dimer branch',text:'The dimer equation defines the physical mode branch. Its derivatives determine curvature; the illustrative curve below is not a dimer calculation.',steps:['Dimer equation F(nₑff, λ) = 0','Follow the same root','Differentiate the root twice']},
  {label:'Wavelength sweep',text:'A sampled branch must stay on the same mode before differentiating. This example only illustrates curvature; it does not calculate a sweep.',steps:['Sample nₑff(λ)','Track the same mode','Estimate curvature → D']}
 ],
 apodization:[
  {label:'Samples',text:'The orange points are the requested field amplitudes at equivalent dimer positions, not a signed field profile.',plot:true},
  {label:'Propagation',text:'The amplitude ratio between neighbouring dimers is set by the spacer and decay constant.',steps:['Amplitude Aₘ','Spacer d₁,ₘ','Amplitude Aₘ₊₁']},
  {label:'Inverse design',text:'The Gaussian samples determine the widths listed below through their successive amplitude ratios.',plot:true},
  {label:'Tail',text:'A semi-infinite field must have a finite sum of squared amplitudes. The nine displayed samples alone do not establish this.',steps:['Target amplitudes Aₘ','Tail as m → ∞','Check Σ Aₘ² is finite']},
  {label:'Physical limits',text:'Inspect the calculated widths and solve the finite waveguide separately. Negative widths cannot be fabricated.',plot:true}
 ],
 eim:[
  {label:'Vertical slice',text:'The first step replaces a material column by the effective index of its vertical slab.',steps:['Finite-height column','Vertical slab mode','Vertical effective index']},
  {label:'Slab mode',text:'These curves calculate the fundamental vertical slab indices. They are inputs to the next step, not final 2D indices.',plot:true},
  {label:'Lateral stack',text:'The slab indices replace the material indices in a separate lateral calculation.',steps:['Vertical slab indices','Lateral transfer matrices','Approximate 2D mode']},
  {label:'Limits',text:'This example does not model hybridization or higher vertical orders. Use a full-vector calculation to check them.',steps:['EIM estimate','Compare field and index','Full-vector 2D mode']}
 ],
 coupling:[
  {label:'Power exchange',text:'The curves show power in the two edge combinations, assuming an isolated, symmetric supermode pair.',plot:true},
  {label:'Index splitting',text:'The coupling length uses the unrounded splitting. The displayed value changes when wavelength or splitting changes.',plot:true},
  {label:'Spacer order',text:'Different orders can change the finite-mode splitting. This calculator uses an entered splitting and does not compute that dependence.',steps:['Choose spacer order','Solve finite supermodes','Use |nS − nA| to find Lc']}
 ],
 coating:[
  {label:'Boundary fields',text:'The cladding supplies the input field ratio; the spacer requires a different output ratio.',steps:['Cladding field ratio','Coating','Required spacer field ratio']},
  {label:'Field matching',text:'Propagating both field components gives a mismatch. A zero of the curve is a match at this wavelength.',plot:true},
  {label:'Thickness',text:'Move the thickness marker and look for a zero crossing. Some index combinations have no acceptable positive thickness.',plot:true},
  {label:'Wavelength',text:'A match at one wavelength does not ensure the same dispersion. This calculator evaluates only the selected wavelength.',steps:['Match at λ₀','Change wavelength','Recheck field matching']}
 ],
 power:[
  {label:'Dimer field',text:'Each identical dimer has the same internal profile scaled by its amplitude.',steps:['One dimer profile','Amplitude in each dimer','Weighted field sequence']},
  {label:'Spacers and tail',text:'The example uses a decaying semi-infinite sequence. Its total includes all dimers, beyond those shown.',steps:['Dimer integrals','Spacers + exterior tail','Total scalar field integral']},
  {label:'Participation',text:'The bars give the first 12 intensity weights; the participation number uses the entire infinite sequence.',plot:true},
  {label:'Guided power',text:'Power requires polarization-dependent field weighting. This example calculates participation, not the total power fraction in the films.',steps:['Scalar field','Poynting-flux weighting','Power in films / total power']}
 ],
 sensitivity:[
  {label:'Local weight',text:'The normalized squared field weights each dimer’s first-order contribution.',steps:['Thickness change δd₂,ₘ','Local intensity weight wₘ','Index shift δnₑ']},
  {label:'Error correlation',text:'The curve compares independent and common errors for the selected participation number.',plot:true},
  {label:'Dispersion tuning',text:'The three-change design additionally requires wavelength derivatives of the sensitivities; this calculator does not solve those equations.',steps:['Three thickness changes','Keep index and slope','Target a curvature change']}
 ]
};

// Each stage changes the explanatory figure; the numerical controls stay in sync
// across the desktop dock and the copies embedded in the mobile article.
export function attachExampleStages(host,dock,id,render){
 const config=configs[id],article=host.querySelector('article');
 if(!config||!article)return {dispose(){}};
 const anchors=[...article.querySelectorAll(':scope > h2')].slice(0,config.length);
 if(!anchors.length)return {dispose(){}};
 const abort=new AbortController(),events={signal:abort.signal};
 const wide=matchMedia('(min-width: 931px)');
 let active=0,syncing=false;
 const panels=[dock];
 const tabs=()=>config.map((s,i)=>`<button type="button" data-stage-jump="${i}">${s.label}</button>`).join('');
 const nav=document.createElement('div');nav.className='doc-stage-tabs doc-stage-mobile';nav.setAttribute('role','group');nav.setAttribute('aria-label','Jump to a section');nav.innerHTML=tabs();
 article.querySelector('.doc-lead').after(nav);
 const top=document.createElement('div');top.className='doc-stage-tabs doc-stage-desktop';top.setAttribute('role','group');top.setAttribute('aria-label','Jump to a section');top.innerHTML=tabs();dock.prepend(top);
 function setup(panel,i,inline){
  panel.dataset.exampleStage=String(i);
  const heading=panel.querySelector('h2');
  if(inline){const mark=document.createElement('strong');mark.className='doc-stage-label';mark.textContent=config[i].label;heading.before(mark);}
  const graph=panel.querySelector('.doc-live-plot,.doc-relation-plot');
  const hint=document.createElement('div');hint.className='doc-stage-context';graph.before(hint);
  const pairs=[...panel.querySelectorAll('[id]')];
  if(inline)for(const e of pairs){const old=e.id,next=old+'-stage-'+i;panel.querySelectorAll('label[for]').forEach(label=>{if(label.htmlFor===old)label.htmlFor=next;});e.id=next;}
  if(inline){panel.classList.add('doc-stage-inline');anchors[i].after(panel);panels.push(panel);}
  panel.addEventListener('input',copy,events);panel.addEventListener('change',copy,events);
 }
 function copy(event){
  if(syncing||!event.target.matches('input,select'))return;
  const panel=event.currentTarget,fields=[...panel.querySelectorAll('input,select')],index=fields.indexOf(event.target);if(index<0)return;
  syncing=true;
  for(const other of panels){if(other===panel)continue;const target=other.querySelectorAll('input,select')[index];if(target){target.value=event.target.value;target.dispatchEvent(new Event(event.type,{bubbles:true}));}}
  syncing=false;
 }
 function paint(panel,i){
  const s=config[i],context=panel.querySelector('.doc-stage-context'),graph=panel.querySelector('.doc-live-plot,.doc-relation-plot');
  const notes=[...panel.querySelectorAll('.doc-live-note,.doc-relation-scroll,.doc-relation-legend,.doc-spacer-table')];
  context.innerHTML=`<strong>${s.label}</strong><p>${s.text}</p>${s.steps?`<div class="doc-stage-flow" role="img" aria-label="${s.steps.join(' to ')}">${s.steps.map((t,j)=>`${j?'<span class="doc-stage-arrow" aria-hidden="true">→</span>':''}<span>${t}</span>`).join('')}</div>`:''}`;
  graph.hidden=!s.plot;for(const note of notes)note.hidden=!s.plot;
 }
 setup(dock,0,false);
 for(let i=0;i<anchors.length;i++){
  const clone=document.createElement('section');clone.className=dock.className;render(clone);setup(clone,i,true);paint(clone,i);
 }
 function draw(){paint(dock,active);for(const b of top.querySelectorAll('[data-stage-jump]'))b.setAttribute('aria-pressed',String(+b.dataset.stageJump===active));}
 function follow(){if(!wide.matches||host.hidden)return;const focus=Math.min(300,innerHeight*.35);const next=anchors.reduce((best,a,i)=>a.getBoundingClientRect().top<=focus?i:best,0);if(next!==active){active=next;draw();}}
 function jump(event){const b=event.target.closest('[data-stage-jump]');if(!b)return;const index=+b.dataset.stageJump,a=anchors[index];if(!a)return;active=index;draw();a.scrollIntoView({block:'start',behavior:'smooth'});}
 nav.addEventListener('click',jump,events);top.addEventListener('click',jump,events);
 window.addEventListener('scroll',follow,{passive:true,...events});wide.addEventListener('change',follow,events);draw();requestAnimationFrame(follow);
 return {dispose(){abort.abort();nav.remove();panels.slice(1).forEach(panel=>panel.remove());}};
}
