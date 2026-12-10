import {axes} from './diagram.js?v=1';
import {profile} from './physics.js?v=43';
import {fmt,input,value} from './design-toolkit.js?v=34';
import {bandDiagram,length,stack} from './design-asym-physics.js?v=43';
import {geometry,sweep} from './design-asym-sweep.js?v=43';

const blue='#0072b2',orange='#b54d00',ink='#21384a',grey='#607487';
const phase=s=>s.status==='closed'?'undefined':s.zak_over_pi==null?'unresolved':
  s.zak_over_pi===0?'0':s.zak_over_pi===1?'π':fmt(s.zak_over_pi)+'π';
const cell=(r,s)=>geometry(r.p,s.t,s.path==='equal'?0:r.offset);
const axis='Design step t',index='Effective index n_eff';
const marks=data=>({data,color:ink,pointsOnly:true,continuous:true});
const line=(rows,key,color,dash=false)=>({data:rows.map(s=>[s.t,s[key]]),color,dash});
const series=r=>[r.rows.slice(0,r.rows.length/2),r.rows.slice(r.rows.length/2)];

function drawing(p){
  let x=28;
  const L=length(p);
  const films=stack(p).map(([n,t],i)=>{
    const w=344*t,mid=x+w/2,label=42+i*79;
    x+=w;
    return `<rect x="${x-w}" y="48" width="${w}" height="45" fill="${i%2?'#285d86':'#dcebf6'}"/>
      <path d="M${mid} 95v6L${label} 115" stroke="#718493" fill="none"/>
      <text x="${label}" y="132">${['d₁/2','Film A','d₃','Film B','d₁/2'][i]}</text>
      <text x="${label}" y="151" font-weight="600">${fmt(t*L)}</text>`;
  }).join('');
  return `<svg class="topology-cell" viewBox="0 0 400 211" role="img" aria-label="One period in nanometres, starting at the left cladding. Film A ${fmt(p.d2a)}, film B ${fmt(p.d2b)}.">
    <g fill="${ink}" font-size="15" text-anchor="middle">
      <text x="200" y="23">Zak phase origin</text>${films}
      <rect x="28" y="48" width="344" height="45" fill="none" stroke="${ink}"/>
      <path d="M200 29V99" stroke="#fff" stroke-width="4"/><path d="M200 29V99" stroke="${orange}" stroke-width="2" stroke-dasharray="5 3"/>
      <text x="28" y="40">z = 0</text><text x="372" y="40">Λ</text>
      <text x="29" y="187" text-anchor="start">Layer thicknesses in nm</text>
    </g>${axes(340,186)}</svg>`;
}

export function asymmetryPreview(p,d){
  if(![p.d1,p.d2,p.d3].every(x=>x>0)||!Number.isFinite(d)||p.d2<=Math.abs(d))
    return {title:'Midpoint cell',html:'Choose an offset smaller than the film thickness.'};
  const m=geometry(p,.5,d);
  return {title:'Halfway through the exchange',html:drawing(m)+
    `<p>At this step both spacers are ${fmt(m.d1)} nm thick. In the reference crystal each film is ${fmt(p.d2)} nm thick. Here we add δ to A and subtract it from B, so the period stays at ${fmt(length(p))} nm.</p>
    <p class="hint">A negative δ makes the film nearest the cladding thinner. Every cell repeats the same pair.</p>`};
}

function overview(r,detour){
  const mid=detour.find(s=>s.t===.5),known=detour.every(s=>s.width!=null);
  const open=known&&detour.every(s=>s.width>0);
  const title=!known?'Part of the first gap could not be resolved':open?'Unequal films keep the two bands apart':'Both paths pass through a band crossing';
  const detail=open?`With films of ${fmt(mid.film_A_nm)} and ${fmt(mid.film_B_nm)} nm, the gap stays open at every sampled step. Its smallest width in effective index is <strong>${fmt(Math.min(...detour.map(s=>s.width)))}</strong>.`:
    known?'With zero thickness offset, the two paths coincide.':'A missing band edge is marked as unresolved. Try a different wavelength or smaller dimensions.';
  const evolution=open&&detour.every(s=>s.zak_over_pi!=null)
    ?`<p>With the phase origin fixed at the cell midpoint, the Zak phase evolves from <strong>${phase(detour[0])}</strong> through <strong>${phase(mid)}</strong> at equal spacing to <strong>${phase(detour.at(-1))}</strong> modulo 2π. Both crystals remain periodic throughout.</p>`:'';
  const events=r.events.filter(e=>e.path==='offset').map(e=>{
    const s=detour.find(a=>a.t===e.t);
    const where=e.limit?`approaches the ${e.limit}`:'reaches the limit of the resolved branch';
    return `<p>On the variable-film path, the left edge mode ${where} near <strong>d₁ ≈ ${Number(s.d1_nm.toFixed(2))} nm</strong> (t ≈ ${fmt(s.t)}). ${e.ends?'It ceases to be guided as we advance.':'It becomes guided as we advance.'} The gap there is ${fmt(s.width)} wide.</p>`;
  }).join('');
  return `<section class="target-result"><h2>${title}</h2>
    <p>At ${fmt(r.lambda)} nm (${r.p.pol}), identical films halve the primitive period when both spacers reach ${fmt(mid.d1_nm)} nm. ${r.rows.find(s=>s.t===.5).status==='closed'?'The two folded bands then touch.':'The solver could not resolve the crossing at a real positive effective index.'} ${detail}</p>${evolution}${events}</section>`;
}

function gapPlot(r,rows,s){
  // Identical limits make the size of the two gaps directly comparable.
  const values=r.rows.flatMap(x=>[x.low,x.high]).filter(Number.isFinite);
  const limits=values.length?[{...marks([[0,Math.min(...values)],[1,Math.max(...values)]]),color:'transparent'}]:[];
  return ['First gap and left edge mode, '+s.path,axis,index,[
    ...limits,line(rows,'low',grey,true),line(rows,'high',orange),line(rows,'neff',blue),
    marks([s.low,s.high,s.neff].map(y=>[s.t,y]))]];
}

function phasePlot(equal,detour,i){
  return ['Zak phase of the highest-index band',axis,'Zak phase / π',[
    line(detour,'plot_phase',orange),line(equal,'plot_phase',blue,true),
    marks([equal[i],detour[i]].map(s=>[s.t,s.plot_phase]))]];
}

function bands(r,s){
  const [upper,lower]=bandDiagram(cell(r,s),r.lambda,s);
  const mode=s.neff==null?[]:[{color:blue,dash:true,data:[[-1,s.neff],[1,s.neff]]}];
  return ['Two highest-index Bloch bands','Bloch wavevector k_z Λ / π',index,
    [{data:upper,color:orange},{data:lower,color:grey,dash:true},...mode]];
}

function field(r,s){
  const labels=['Guided field in the cladding and the first five cells','Position z (µm)','Normalized '+(r.p.pol==='TM'?'E_x':'H_x')];
  if(s.neff==null)return [...labels,[]];
  const p=cell(r,s),L=length(p),f=L/r.lambda,layers=stack(p);
  const data=profile(p,f,{x:s.neff*f,left:s.left,factor:s.factor},5,layers).map(([z,v])=>[z*L/1000,v]);
  const shading=layers.map(([n,t])=>({kind:n===p.nh?'film':'spacer',thickness:t*L/1000}));
  return [...labels,[{data,color:blue}],Array(5).fill(shading).flat()];
}

function selected(s){
  const gap=s.width==null?'Gap unresolved.':s.width===0?`The bands meet at n<sub>eff</sub> = ${fmt(s.high)}.`:
    `The first gap extends from ${fmt(s.low)} to ${fmt(s.high)} in effective index.`;
  const note=s.status==='closed'?'At the crossing, the two bands share an eigenvalue. We cannot assign a Zak phase to either band separately.':
    s.film_A_nm===s.film_B_nm?'Reflection about the cell midpoint leaves this cell unchanged. For an isolated band this fixes the Zak phase to 0 or π.':
    s.d1_nm===s.d3_nm?'At equal spacing the crystal has inversion centres at the film centres. We still measure the phase from the cell midpoint, so it need not be 0 or π.':
    'The two films have different thicknesses. Reflection about the cell midpoint now changes the structure, so the Zak phase can vary continuously.';
  return `<p><strong>d₁ = ${fmt(s.d1_nm)} nm, d₃ = ${fmt(s.d3_nm)} nm.</strong> ${gap}</p>
    <p>The Zak phase of band 1 is <strong>${phase(s)}</strong>. ${note}</p>`;
}

function edgeText(s){
  if(s.neff!=null)return `<strong>Guided at n<sub>eff</sub> = ${fmt(s.neff)}.</strong> One period farther into the crystal, the field amplitude is ${s.ratio>.99999?'just under 100':fmt(100*s.ratio)}% of its previous magnitude. Shading marks the films in the first five cells. The crystal continues to the right.`;
  return {closed:'The gap closes here. A field at the crossing extends through the crystal.',
    none:'No guided left edge mode exists in this gap for the selected termination. No field matches the cladding and decays on both sides.',
    below:'The upper gap edge is at or below the cladding index. The field cannot decay into the cladding.',
    unresolved:'The solver could not resolve the guided-mode condition here. The existence of a mode is undetermined.'}[s.status];
}

function pathMap(r,s){
  const start=r.p.d1-r.p.d3,w=Math.abs(start),h=r.offset;
  const X=d=>210+135*d/w,Y=d=>h?105-53*d/Math.abs(h):105;
  const a=X(start),b=X(-start),y=Y(h),x=X(s.d1_nm-s.d3_nm),v=Y((s.film_A_nm-s.film_B_nm)/2);
  return `<svg class="topology-cell" viewBox="0 0 400 230" role="img" aria-label="Two paths through the space of layer thicknesses. The cross marks the gap closure.">
    <g font-size="15" fill="${ink}" text-anchor="middle">
      <path d="M47 24H372V185H47Z" fill="none" stroke="${ink}"/>
      <path d="M210 24V185" stroke="#b2c2ce" stroke-dasharray="3 4"/>
      <path d="M${a} 105V${y}H${b}V105" fill="none" stroke="${orange}" stroke-width="3"/>
      <path d="M75 105H345" stroke="${blue}" stroke-width="3" stroke-dasharray="7 4"/>
      <path d="M204 99l12 12m0 -12l-12 12" stroke="${ink}" stroke-width="2.5"/>
      <text x="210" y="${h<0?89:130}">Band crossing</text>
      <text x="${a}" y="${h<0?89:130}">Start</text><text x="${b}" y="${h<0?89:130}">End</text>
      <circle cx="${x}" cy="${v}" r="6" fill="${ink}" stroke="white" stroke-width="1.5"/>
      <text x="35" y="110">0</text>${h?`<text x="81" y="${y-10}" text-anchor="middle">${fmt(h)}</text>`:''}
      <text x="75" y="202">−${fmt(w)}</text><text x="210" y="202">0</text><text x="345" y="202">${fmt(w)}</text>
      <text x="210" y="224">Spacer difference d₁ − d₃ (nm)</text>
      <text transform="translate(16 105) rotate(-90)">δ (nm)</text>
    </g></svg>`;
}

function report(r,o,plot){
  const [a,b]=series(r),i=b.findIndex(s=>s.t===.5),s=b[i];
  const stops=[[0,'Start'],[.25,'Set films'],[.5,'Equal spacings'],[.75,'Swap spacings'],[1,'Restore films']];
  for(const e of r.events.filter(e=>e.path==='offset'))stops.push([e.t,e.ends?'Last guided point':'First guided point']);
  return overview(r,b)+`<section class="asym-study">
    <h2>How can we exchange the spacers?</h2>
    <p>Each value of t represents a separate periodic crystal. First we change the two film thicknesses by opposite amounts. Then we exchange d₁ and d₃. Finally we restore identical films. The reference follows the same spacings with both films fixed at ${fmt(r.p.d2)} nm.</p>
    <div class="origin-controls"><label for="asymPoint">Design step</label>
      <input type="range" id="asymPoint" min="0" max="${b.length-1}" step="1" value="${i}">
      <output id="asymT" for="asymPoint"></output></div>
    <div class="loop-buttons" role="group" aria-label="Steps along the path">${stops.sort((u,v)=>u[0]-v[0]).map(([t,label])=>
      `<button type="button" data-asym="${b.findIndex(x=>x.t===t)}">${label}</button>`).join('')}</div>
    <label class="asym-select">Inspect the cell and its mode
      <select id="asymPath"><option value="offset">Vary film thicknesses</option><option value="equal">Keep films identical</option></select></label>
    <div class="plot-grid"><div><h3>Two paths between the same crystals</h3><div id="asymMap"></div>
      <p class="asym-key"><span>Identical films</span><span>Variable films</span></p>
      <p class="hint">The dot follows the selected cell. The cross marks identical films and equal spacers. δ is half the thickness difference between films A and B. These axes describe geometry. The Bloch wavevector still spans a complete, closed Brillouin zone on both paths.</p></div>
      <div><h3>Selected unit cell</h3><div id="asymCell"></div><div id="asymRead" aria-live="polite"></div></div></div>
    <h2>Does the first gap close?</h2>
    <div class="origin-key"><span>Lower gap edge</span><span>Upper gap edge</span><span>Left edge mode</span></div>
    <div class="plot-grid"><div><h3>Identical films</h3><div id="asymEqual">${plot(...gapPlot(r,a,a[i]))}</div></div>
      <div><h3>Variable films</h3><div id="asymOffset">${plot(...gapPlot(r,b,s))}</div></div></div>
    <p class="hint">Dots mark the same step on both paths. The blue mode curve ends when the field can no longer decay on both sides of the boundary. Missing data can also indicate an unresolved solution.</p>
    <div class="plot-grid"><div><h3>Bloch bands of the selected cell</h3><div id="asymBands">${plot(...bands(r,s))}</div>
      <p class="hint">We measure the first gap at the zone boundary (±1). When a guided mode exists, the horizontal blue line marks its index for reference. It has no real transverse Bloch wavevector.</p></div>
      <div><h3>Field at the left boundary</h3><div id="asymField" ${s.neff==null?'hidden':''}>${plot(...field(r,s))}</div><p id="asymEdge"></p></div></div>
    <div class="plot-grid"><div><h3>Zak phase of band 1</h3><div id="asymPhase">${plot(...phasePlot(a,b,i))}</div>
      <p class="asym-key"><span>Identical films</span><span>Variable films</span></p>
      <p class="hint">We follow the phase continuously where possible. Values differing by 2π are equivalent. At a band crossing the individual phase is undefined.</p></div>
      <div><h3>What happened to the winding circle?</h3>
      <p>Two identical films have the same propagation constant in isolation. Exchanging the spacings reverses which neighbours couple more strongly. At equal spacing the two bands touch.</p>
      <p>Changing one film relative to the other also changes their individual propagation constants. The coupling circle alone can no longer tell us whether the bands touch. The lattice still repeats, but the cell midpoint generally loses its inversion symmetry.</p>
      <p>The physical change is a loss of symmetry about the chosen origin. The Bloch loop stays closed. This extra degree of freedom lets us connect the two SSH limits while the gap remains open. Whether a guided mode survives also depends on how the crystal meets the cladding.</p></div></div>
    <details class="mode-criteria"><summary>How we calculate the bands, phase and edge mode</summary>
      <p>At fixed wavelength we multiply the five layer matrices in order from d₁/2 to d₁/2. For each transverse Bloch wavevector we solve tr(M)/2 = cos(k<sub>z</sub>Λ) for the two highest effective indices along y. We show only real positive indices that we can resolve.</p>
      <p>We use the geometric midpoint of the cell as the phase origin throughout. For the upper band we remove exp(ik<sub>z</sub>z) from each Bloch field and take the negative argument of the product of successive field overlaps around the zone, including the reciprocal phase at closure. The fixed-frequency eigenproblem uses weight 1 for E<sub>x</sub> (TM) and 1/n² for H<sub>x</sub> (TE). We leave the phase blank if the band touches its neighbour or the overlaps are unresolved.</p>
      <p>At z = 0 we match the decaying cladding field to the Bloch solution that decays to the right. The magnitude of its Bloch factor gives the amplitude retained per cell. As it tends to one, confinement in the crystal vanishes. We refine changes in guided status by bisection. The reported transition is approximate and a narrow branch between samples can be missed.</p>
      <p>The standard <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC7079706/">Rice–Mele model</a> illustrates the same symmetry argument. Here we solve Maxwell’s equations for the actual layers, including the cladding in the edge calculation.</p>
    </details></section>`;
}

function bind(host,r,o,choose,updatePlot){
  const get=id=>host.querySelector('#'+id),slider=get('asymPoint'),path=get('asymPath'),[a,b]=series(r);
  const buttons=host.querySelectorAll('[data-asym]');
  function inspect(redraw=true){
    const i=Number(slider.value),s=path.value==='equal'?a[i]:b[i],p=cell(r,s);
    get('asymT').textContent='t = '+fmt(s.t);
    slider.setAttribute('aria-valuetext','t = '+fmt(s.t));
    for(const button of buttons)button.setAttribute('aria-pressed',String(Number(button.dataset.asym)===i));
    get('asymCell').innerHTML=drawing(p);
    get('asymMap').innerHTML=pathMap(r,s);
    get('asymRead').innerHTML=selected(s);
    get('asymField').hidden=s.neff==null;
    get('asymEdge').innerHTML=edgeText(s);
    if(redraw){
      const draw=(id,args)=>updatePlot(get(id).firstElementChild,...args);
      draw('asymEqual',gapPlot(r,a,a[i]));
      draw('asymOffset',gapPlot(r,b,b[i]));
      draw('asymPhase',phasePlot(a,b,i));
      draw('asymBands',bands(r,s));
      if(s.neff!=null)draw('asymField',field(r,s));
    }
    choose(p.d2a===p.d2b?{...r.p,d1:p.d1,d3:p.d3,f:length(p)/r.lambda}:null,r.lambda);
  }
  slider.oninput=path.onchange=()=>inspect();
  for(const button of buttons)button.onclick=()=>{
    slider.value=button.dataset.asym;
    if(r.events.some(e=>e.path==='offset'&&e.t===b[Number(slider.value)].t))path.value='offset';
    inspect();
  };
  inspect(false);
}

export const asymmetryTool={
  title:'Can we avoid the band crossing?',step:'Film thickness',scope:'uniform',skipMode:true,
  description:'Exchange the two spacings with identical or unequal films. Follow the first gap, the Zak phase and the field at the left edge.',
  hint:'The crystal stays periodic. We change the two films independently while keeping the period fixed.',
  method:[
    'We start with a semi-infinite crystal and exchange the two spacer thicknesses.',
    'We repeat the exchange with one film thicker and the other thinner, then restore the original films.',
    'We calculate both Bloch bands, the Zak phase of band 1 and any guided mode at the cladding boundary.'
  ],
  route:[
    {title:'Starting crystal',hint:'Choose different spacer thicknesses. Both films initially have thickness d₂. The left cladding meets the first half-spacer.',parts:['operating','materials','layers']},
    {title:'Vary the films',hint:'During the exchange the first film has thickness d₂ + δ and the second d₂ − δ. The reference keeps both at d₂. Both paths end with the spacings exchanged and the films restored.',parts:['all']}
  ],
  fields:input('filmOffset','Thickness offset δ (nm)',-295,295,10)+input('asymSteps','Intervals per stage',4,40,16,1),
  read:()=>({offset:value('filmOffset'),steps:value('asymSteps')}),run:sweep,report,bind
};
