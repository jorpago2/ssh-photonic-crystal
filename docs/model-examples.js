import {defaults,period,spectrum,edges,profile,finiteModes,finiteProfile,classifyFiniteMode} from '../physics.js?v=9';
import {indicesAt} from '../material-laws.js?v=57';
import {formatResult as fmt} from '../parameter-input.js?v=2';

const chapters=new Set(['fields','bulk','edge','cutoff','finite','topology']);
// Every curve is calculated from the same transfer matrices as the model view.
export function modelExampleFigure(p,sp,mode,kind,n){
 const f=p.f, bands=sp.bands, values=bands.flatMap(b=>[b.l.x/f,b.h.x/f]);
 if(mode)values.push(mode.x/f);
 const lo=Math.max(0,Math.min(p.nc,...values)-.08),hi=Math.max(p.nh,...values)+.08;
 const X=x=>50+(x-lo)/(hi-lo)*390;
 let items=`<text x="50" y="17" font-weight="bold">1. Crystal bands at the selected wavelength</text>`;
 items+=bands.map(b=>`<rect x="${X(b.l.x/f)}" y="39" width="${Math.max(0,X(b.h.x/f)-X(b.l.x/f))}" height="25" fill="#b9cfde"/>`).join('');
 if(kind!=='bulk')items+=`<path d="M${X(p.nc)} 29v59" stroke="#b84b00" stroke-width="2" stroke-dasharray="5 3"/>`;
 if(mode)items+=`<path d="M${X(mode.x/f)} 29v59" stroke="#006ba5" stroke-width="2.5"/><circle cx="${X(mode.x/f)}" cy="90" r="4" fill="#006ba5"/>`;
 items+=`<path d="M50 90H440M50 85v10M440 85v10" stroke="#203040"/><text x="50" y="110">${fmt(lo)}</text><text x="440" y="110" text-anchor="end">${fmt(hi)}</text><text x="245" y="127" text-anchor="middle">Effective index n<tspan baseline-shift="sub" font-size="10">eff</tspan></text>`;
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
   items+=`<text x="50" y="137" font-weight="bold">2. Field of the selected solution</text>${shading}<path d="M50 205H440" stroke="#aab7c1"/><path d="${path}" fill="none" stroke="#006ba5" stroke-width="2"/><rect x="50" y="141" width="390" height="128" fill="none" stroke="#203040"/><text x="50" y="285">${fmt(xmin)}</text><text x="440" y="285" text-anchor="end">${fmt(xmax)}</text><text x="245" y="304" text-anchor="middle">Transverse position z/Λ</text><text transform="translate(13 205) rotate(-90)" text-anchor="middle">Normalized ${p.pol==='TE'?'Hₓ':'Eₓ'}</text>`;
 }
 return `<svg role="img" aria-label="Calculated band intervals, selected effective index and normalized field" viewBox="0 0 480 315" style="width:100%;height:auto;background:white;font:13px Arial" fill="#203040">${items}</svg>`;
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
 const e=Object.fromEntries([...root.querySelectorAll('[data-k]')].map(x=>[x.dataset.k,x]));
 const p={...defaults,...source?.p},n0=Math.max(1,Math.min(40,source?.n??9));
 let n=n0,lambda=source?.lambda??period(p)/p.f,selected=0;
 const options={d1:['d₁',10,800,1],d2:['d₂',10,800,1],d3:['d₃',10,800,1],lambda:['λ',Math.max(100,period(p)/.85),Math.min(40000,period(p)/.08),1],n:['N',1,40,1],nc:['n_c',1,Math.max(1,p.nh-.01),.01]};
 function input(){
   const k=e.parameter.value,[label,min,max,step]=options[k];
   e.name.textContent=label;e.slider.min=min;e.slider.max=max;e.slider.step=step;
   e.slider.value=k==='n'?n:k==='lambda'?lambda:p[k];
   e.value.textContent=fmt(+e.slider.value)+(k==='lambda'||k==='d1'||k==='d2'||k==='d3'?' nm':'');
 }
 function update(){
   try{
     const q=indicesAt({...p,linked:p.linked&&e.parameter.value!=='nc',f:period(p)/lambda},lambda);
     if(!(q.f>=.08&&q.f<=.85&&q.nh>q.nl))throw Error('Choose a wavelength and indices within the model range.');
     const sp=spectrum(q,q.f);
     const modes=kind==='bulk'?sp.bands.flatMap((b,i)=>[b.l,b.h].filter(x=>x.parity).map(x=>({...x,band:i+1}))):
       kind==='edge'?edges(q,q.f,sp):finiteModes(q,q.f,n).map((m,i)=>({...classifyFiniteMode(q,q.f,n,m,sp),number:i+1}));
     const old=selected;selected=Math.min(selected,Math.max(0,modes.length-1));
     e.mode.replaceChildren(...modes.map((m,i)=>new Option(kind==='bulk'?`Band ${m.band}, ${m.k?'zone edge':'zone centre'}, ${m.parity}`:
       kind==='edge'?`Gap ${m.order}, n_eff = ${fmt(m.x/q.f)}`:`Mode ${m.number}, ${m.parity}, ${m.kind}`,i)));
     e.mode.value=String(selected);e.mode.disabled=!modes.length;
     const mode=modes[selected];
     e.figure.innerHTML=modelExampleFigure(q,sp,mode,kind,n);
     e.settings.textContent=`${q.pol} polarization · λ = ${fmt(lambda)} nm · d₁ = ${fmt(q.d1)} nm · d₂ = ${fmt(q.d2)} nm · d₃ = ${fmt(q.d3)} nm${kind==='finite'?` · N = ${n}`:''}${kind==='bulk'?'':` · cladding index = ${fmt(q.nc)}`}.`;
     const phase=sp.bands[0]?.zak??'unavailable';
     e.status.textContent=(mode?`Selected n_eff = ${fmt(mode.x/q.f)}.`:'No solution was found at this wavelength.')+
       (kind==='bulk'?` First-band Zak phase: ${phase}.`:kind==='edge'&&mode?` Cell amplitude ratio ζ = ${fmt(mode.factor)}; decay length ${fmt(mode.depth)} periods.`:kind==='finite'&&mode?` Classification: ${mode.kind}.`:'')+
       (old!==selected?' The selected solution is no longer available.':'');
   }catch(error){e.status.textContent=error.message;e.figure.replaceChildren();e.mode.replaceChildren();e.mode.disabled=true;}
 }
 e.parameter.value=id==='cutoff'?'lambda':id==='finite'?'n':id==='topology'?'d3':'d1';
 e.parameter.onchange=input;
 e.slider.oninput=()=>{
   const k=e.parameter.value,x=+e.slider.value;
   if(k==='n')n=x;else if(k==='lambda')lambda=x;else{
     p[k]=x;
     if(k==='nc'){
       p.linked=false;
       if(p.materials){p.materials={...p.materials};delete p.materials.nc;}
     }
   }
   e.value.textContent=fmt(x)+(k==='lambda'||k==='d1'||k==='d2'||k==='d3'?' nm':'');update();
 };
 e.mode.onchange=()=>{selected=+e.mode.value;update();};
 input();update();
}
