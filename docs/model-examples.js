import {defaults,period,spectrum,edges,profile,finiteModes,finiteProfile,classifyFiniteMode} from '../physics.js?v=9';
import {indicesAt} from '../material-laws.js?v=57';
import {formatResult as fmt} from '../parameter-input.js?v=2';
import {bandDiagram} from './example-graphics.js?v=1';
import {solveDimer} from './dimer-live-model.js?v=52';
import {circle as windingCircle} from './dimer-live-plots.js?v=53';

const chapters=new Set(['fields','bulk','edge','cutoff','finite','topology']);
// One stage per section, in reading order. These explanations describe the
// actual calculation shown and do not imply that changing sections edits it.
const stages={
 fields:[['Axes','geometry','The films repeat along z while the mode propagates along y.'],['Boundary','field','The plotted tangential component is continuous at each film boundary.'],['Inside a film','field','The shaded regions are the high-index films; the curve shows the calculated field inside and between them.'],['Unit cell','bands','The layer matrices combine into the unit-cell matrix; its Bloch solutions form the shaded bands.']],
 bulk:[['Period','geometry','The same unit cell is repeated along z.'],['Bands and gaps','bands','Shaded intervals are allowed Bloch bands at the selected wavelength; the spaces between them are gaps.'],['Projected bands','both','The band intervals give the projected allowed indices; the marker and field show the selected band-edge solution.']],
 edge:[['Cladding','field','The exterior is at the left of the first unit cell; a guided field decays into it.'],['Crystal','field','Inside the crystal, the selected edge field decays from cell to cell.'],['Matching','both','The selected index must satisfy the boundary conditions and fall in a crystal gap.'],['Confinement','bands','The dashed line is the cladding index. Guidance requires the mode index to lie above it and inside a gap.']],
 cutoff:[['Cladding','field','The field extends into the cladding as its effective index approaches the cladding index.'],['Crystal','field','The cell-to-cell field decay shows confinement inside the crystal.'],['Light line','bands','The orange line marks the cladding index and the blue marker the selected solution. A missing root alone does not establish cutoff.']],
 finite:[['Two boundaries','field','The normalized field includes both claddings and the finite stack.'],['Parity','field','Select a solution to compare its field on the two sides of the waveguide.'],['Splitting','both','Choose each guided solution in turn to compare its index and field.'],['Many cells','field','Increase N to see how a selected field changes as the edges move apart.']],
 topology:[['Parity','field','The selected band-edge field shows its spatial parity about the cell centre.'],['Zak phase','field','The first-band Zak phase is calculated from its two band-edge parities for this chosen unit cell.'],['Winding','winding','The circle is calculated for the matched semi-infinite edge, with the cladding index set equal to the spacer index.'],['Bulk and edge','bands','The band structure describes the bulk. An edge mode also depends on the termination and its boundary condition.']]
};

function structureFigure(p,kind,n){
 const L=period(p), d=[p.d1/2,p.d2,p.d3,p.d2,p.d1/2], x0=55, width=365;
 let x=x0, cells=kind==='finite'?Math.min(n,3):3, out='';
 const w=width/cells;
 for(let c=0;c<cells;c++)for(let i=0;i<d.length;i++){
   const dx=d[i]/L*w;
   out+=`<rect x="${x}" y="54" width="${dx}" height="38" fill="${i===1||i===3?'#3b7195':'#daeaf4'}"/>`;
   x+=dx;
 }
 const note=kind==='finite'&&n>3?`Three of ${n} cells shown`:kind==='edge'?'Crystal continues to the right':'Repeated unit cells';
 return `<svg role="img" aria-label="Multilayer structure and coordinate axes" viewBox="0 0 480 150" style="width:100%;height:auto;background:white;font:13px Arial" fill="#203040"><text x="55" y="25" font-weight="bold">${note}</text>${out}<rect x="${x0}" y="54" width="${width}" height="38" fill="none" stroke="#203040"/><path d="M440 94v-38m0 38h28" stroke="#203040"/><path d="M437 60l3-6 3 6M463 91l6 3-6 3" fill="none" stroke="#203040"/><text x="443" y="55">x</text><text x="465" y="112">z</text><circle cx="440" cy="94" r="3" fill="#203040"/><text x="428" y="111">y</text></svg>`;
}
// Every curve is calculated from the same transfer matrices as the model view.
export function modelExampleFigure(p,sp,mode,kind,n,view='both'){
 const f=p.f;
 let items=bandDiagram({p,sp,mode,kind});
 let points=[];
 if(mode)points=kind==='finite'?finiteProfile(p,f,n,mode):profile(p,f,mode);
 if(points.length){
   const xmin=points[0][0],xmax=points.at(-1)[0],xp=z=>50+(z-xmin)/(xmax-xmin)*390,yp=y=>205-y*58;
   const path=points.map(([z,y],i)=>`${i?'L':'M'}${xp(z).toFixed(2)} ${yp(y).toFixed(2)}`).join('');
   const L=period(p),film=p.d2/L,half=p.d1/(2*L),gap=p.d3/L;
   const first=kind==='bulk'?-1.5:kind==='finite'?-n/2:0;
   const cells=kind==='bulk'?3:kind==='finite'?n:7;
   let shading='';
   for(let j=0;j<cells;j++)for(const offset of [half,half+film+gap]){
     const a=Math.max(xmin,first+j+offset),b=Math.min(xmax,first+j+offset+film);
     if(b>a)shading+=`<rect x="${xp(a)}" y="141" width="${xp(b)-xp(a)}" height="128" fill="#dfebf4"/>`;
   }
   const yTicks=[-1,0,1].map(v=>`<path d="M50 ${yp(v)}H440" stroke="#d5dfe6" stroke-width="0.7"/><text x="43" y="${yp(v)+4}" text-anchor="end" font-size="11">${v}</text>`).join('');
   const xTicks=Array.from({length:5},(_,i)=>{const z=xmin+i*(xmax-xmin)/4;return `<path d="M${xp(z)} 269v4" stroke="#203040"/><text x="${xp(z)}" y="285" text-anchor="middle" font-size="11">${fmt(z)}</text>`;}).join('');
   items+=`<text x="50" y="137" font-weight="bold">2. Field of the selected solution</text>${shading}${yTicks}<path d="${path}" fill="none" stroke="#006ba5" stroke-width="2"/><rect x="50" y="141" width="390" height="128" fill="none" stroke="#203040"/>${xTicks}<text x="245" y="304" text-anchor="middle">Transverse position z/Λ</text><text transform="translate(13 205) rotate(-90)" text-anchor="middle">Normalized ${p.pol==='TE'?'Hₓ':'Eₓ'}</text>`;
 }
 const viewBox=view==='bands'?'0 0 480 132':view==='field'&&points.length?'0 130 480 185':'0 0 480 315';
 return `<svg role="img" aria-label="Calculated band intervals, selected effective index and normalized field" viewBox="${viewBox}" style="width:100%;height:auto;background:white;font:13px Arial" fill="#203040">${items}</svg>`;
}

export function mountModelExample(host,id,source){
 if(!chapters.has(id))return;
 const root=document.createElement('section');root.className='doc-model-example';
 const kind=['edge','cutoff'].includes(id)?'edge':id==='finite'?'finite':'bulk';
 const titles={fields:'See how the cell determines its bands',bulk:'Explore the bands and Bloch field',edge:'Explore a semi-infinite edge',cutoff:'Follow the mode towards cutoff',finite:'Explore the finite waveguide',topology:'Explore parity and Zak phase'};
 const intro={fields:'The same transfer matrices give the allowed index intervals and the field in each cell.',bulk:'At a fixed wavelength, the band intervals identify the allowed propagation constants.',edge:'A bound edge mode must decay both into the crystal and into its exterior cladding.',cutoff:'As wavelength changes, inspect both the edge field and its position relative to the cladding index and crystal bands.',finite:'The finite stack has two boundaries. Its guided solutions can be edge-localized or bulk-like.',topology:'The parity of the selected band-edge field is compared about the centre of the unit cell.'};
 root.innerHTML=`<h2>${titles[id]}</h2><p class="doc-model-intro">${intro[id]} Change a parameter to recalculate the result. The example leaves the main waveguide unchanged.</p>
 <div class="doc-model-controls"><label>Vary <select data-k="parameter"><option value="d1">Intercell spacer d₁ (nm)</option><option value="d2">Film thickness d₂ (nm)</option><option value="d3">Intracell gap d₃ (nm)</option><option value="lambda">Wavelength λ (nm)</option>${kind==='finite'?'<option value="n">Number of cells N</option>':''}${kind==='edge'?'<option value="nc">Cladding index</option>':''}</select></label>
 <label><span class="doc-model-value"><span data-k="name">Value</span><strong data-k="value"></strong></span><input data-k="slider" type="range"></label><label>Solution<select data-k="mode"></select></label></div>
 <p data-k="settings"></p><p data-k="status" role="status"></p><div data-k="figure"></div><p class="doc-model-key">The shaded intervals are allowed bands of the infinite crystal at this wavelength. The blue marker identifies the selected solution.${kind==='bulk'?'':' The dashed orange line marks the cladding index.'} In the field plot, shaded regions mark the high-index films. The mode menu follows the solution order, which can change as parameters vary.${id==='cutoff'?' A missing solution alone does not establish cutoff.':''}</p>`;
 host.querySelector('article .doc-apply').before(root);
 const article=host.querySelector('article');
 const anchors=[...article.querySelectorAll('h2')].filter(h=>h.parentElement===article);
 const definitions=stages[id].slice(0,anchors.length);
 const panels=[root];
 for(let i=0;i<definitions.length;i++){
   const copy=root.cloneNode(true);
   copy.classList.add('doc-model-inline');copy.dataset.stageIndex=i;
   anchors[i].after(copy);panels.push(copy);
 }
 const tabs=document.createElement('div');tabs.className='doc-model-tabs';
 tabs.setAttribute('role','group');tabs.setAttribute('aria-label','Jump to section');
 tabs.innerHTML=definitions.map(([label],i)=>`<button type="button" data-stage-jump="${i}">${label}</button>`).join('');
 root.prepend(tabs);
 for(const panel of panels){
   const note=document.createElement('p');note.className='doc-model-stage';note.dataset.k='stage';
   panel.querySelector('.doc-model-intro').after(note);
 }
 const elements=panel=>Object.fromEntries([...panel.querySelectorAll('[data-k]')].map(x=>[x.dataset.k,x]));
 const narrow=matchMedia('(max-width: 930px)'), abort=new AbortController(), events={signal:abort.signal};
 const p={...defaults,...source?.p},n0=Math.max(1,Math.min(40,source?.n??9));
 let n=n0,lambda=source?.lambda??period(p)/p.f,selected=0,stage=0;
 let parameter=id==='cutoff'?'lambda':id==='finite'?'n':id==='topology'?'d3':'d1';
 const options={d1:['d₁',10,800,1],d2:['d₂',10,800,1],d3:['d₃',10,800,1],lambda:['λ',Math.max(100,period(p)/.85),Math.min(40000,period(p)/.08),1],n:['N',1,40,1],nc:['n_c',1,Math.max(1,p.nh-.01),.01]};
 function update(){
   try{
     const q=indicesAt({...p,linked:p.linked&&parameter!=='nc',f:period(p)/lambda},lambda);
     if(!(q.f>=.08&&q.f<=.85&&q.nh>q.nl))throw Error('Choose a wavelength and indices within the model range.');
     const sp=spectrum(q,q.f);
     const modes=kind==='bulk'?sp.bands.flatMap((b,i)=>[b.l,b.h].filter(x=>x.parity).map(x=>({...x,band:i+1}))):
       kind==='edge'?edges(q,q.f,sp):finiteModes(q,q.f,n).map((m,i)=>({...classifyFiniteMode(q,q.f,n,m,sp),number:i+1}));
     const old=selected;selected=Math.min(selected,Math.max(0,modes.length-1));
     const mode=modes[selected];
     const phase=sp.bands[0]?.zak??'unavailable';
     const winding=id==='topology'?solveDimer({...q,nc:q.nl,linked:true},lambda):null;
     for(const panel of panels){
       const e=elements(panel),current=panel===root?stage:Number(panel.dataset.stageIndex),[label,view,note]=definitions[current];
       const [name,min,max,step]=options[parameter];
       e.parameter.value=parameter;e.name.textContent=name;e.slider.min=min;e.slider.max=max;e.slider.step=step;
       e.slider.value=parameter==='n'?n:parameter==='lambda'?lambda:p[parameter];
       e.value.textContent=fmt(+e.slider.value)+(['lambda','d1','d2','d3'].includes(parameter)?' nm':'');
       e.mode.replaceChildren(...modes.map((m,i)=>new Option(kind==='bulk'?`Band ${m.band}, ${m.k?'zone edge':'zone centre'}, ${m.parity}`:
         kind==='edge'?`Gap ${m.order}, n_eff = ${fmt(m.x/q.f)}`:`Mode ${m.number}, ${m.parity}, ${m.kind}`,i)));
       e.mode.value=String(selected);e.mode.disabled=!modes.length;
       e.mode.closest('label').style.display=view==='winding'?'none':'';
       e.stage.textContent=label+': '+note;
       e.figure.innerHTML=view==='geometry'?structureFigure(q,kind,n):view==='winding'?windingCircle(winding):modelExampleFigure(q,sp,mode,kind,n,view);
       panel.querySelector('.doc-model-key').textContent=view==='geometry'?'Dark blue marks the films; light blue marks the spacers.':view==='winding'?(winding.root?`For this circle, n_c = n_ℓ = ${fmt(q.nl)} and the matched dimer index is ${fmt(winding.root.neff)}. ${winding.ratio>3?'The origin lies to the left of the displayed range; the axis is shifted.':'The dot is the origin.'} The cross marks the circle centre; the winding is ${winding.winding===null?'undefined at the transition':winding.winding}.`:'No matched first-gap dimer root is available at this wavelength.'):view==='field'&&mode?'Shaded regions mark the high-index films. The selected field is normalized to its peak.':view==='field'?'No field is available for this setting; the diagram shows the crystal bands.':'Shaded intervals are crystal bands. The blue marker identifies the selected solution.'+(kind==='bulk'?'':' The orange dashed line marks the cladding index.');
       e.settings.textContent=`${q.pol} polarization · λ = ${fmt(lambda)} nm · d₁ = ${fmt(q.d1)} nm · d₂ = ${fmt(q.d2)} nm · d₃ = ${fmt(q.d3)} nm${kind==='finite'?` · N = ${n}`:''}${kind==='bulk'?'':` · cladding index = ${fmt(q.nc)}`}.`;
       e.status.textContent=view==='winding'?(winding.root?`Matched dimer n_eff = ${fmt(winding.root.neff)}; winding = ${winding.winding===null?'undefined':winding.winding}.`:'No matched dimer solution was found at this wavelength.'):(mode?`Selected n_eff = ${fmt(mode.x/q.f)}.`:'No solution was found at this wavelength.')+
         (kind==='bulk'?` First-band Zak phase: ${phase}.`:kind==='edge'&&mode?` Cell amplitude ratio ζ = ${fmt(mode.factor)}; decay length ${fmt(mode.depth)} periods.`:kind==='finite'&&mode?` Classification: ${mode.kind}.`:'')+
         (old!==selected?' The selected solution is no longer available.':'');
     }
     for(const b of tabs.querySelectorAll('button'))b.setAttribute('aria-pressed',String(Number(b.dataset.stageJump)===stage));
   }catch(error){for(const panel of panels){const e=elements(panel);e.status.textContent=error.message;e.figure.replaceChildren();e.mode.replaceChildren();e.mode.disabled=true;}}
 }
 host.addEventListener('change',event=>{
   const el=event.target;if(!el.closest('.doc-model-example'))return;
   if(el.dataset.k==='parameter'){parameter=el.value;update();}
   else if(el.dataset.k==='mode'){selected=+el.value;update();}
 },events);
 host.addEventListener('input',event=>{
   const el=event.target;if(el.dataset.k!=='slider'||!el.closest('.doc-model-example'))return;
   const k=parameter,x=+el.value;
   if(k==='n')n=x;else if(k==='lambda')lambda=x;else{
     p[k]=x;
     if(k==='nc'){
       p.linked=false;
       if(p.materials){p.materials={...p.materials};delete p.materials.nc;}
     }
   }
   update();
 },events);
 function follow(){
   if(host.hidden||narrow.matches)return;
   const focus=Math.min(300,innerHeight*.35);
   const next=Math.max(0,anchors.findLastIndex(a=>a.getBoundingClientRect().top<=focus));
   if(next!==stage&&next<definitions.length){stage=next;update();}
 }
 host.addEventListener('click',event=>{
   const b=event.target.closest('[data-stage-jump]');if(!b)return;
   const i=Number(b.dataset.stageJump);stage=i;update();
   anchors[i].scrollIntoView({block:'start',behavior:'smooth'});
 },events);
 window.addEventListener('scroll',follow,{passive:true,...events});
 window.addEventListener('resize',follow,events);
 update();requestAnimationFrame(follow);
 return {dispose:()=>{abort.abort();for(const panel of panels.slice(1))panel.remove();}};
}
