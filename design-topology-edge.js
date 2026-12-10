import {sampleIndices} from './design-materials.js?v=54';
import {period,spectrum,edges,match,tau} from './physics.js?v=9';
import {coatedRoot} from './design-coating.js?v=54';
import {$,input,value,visible,table,fmt} from './design-toolkit.js?v=34';

const axes={
  d1:['Intercell spacer d₁','nm',10,800],
  d2:['Film thickness d₂','nm',10,600],
  d3:['Intracell gap d₃','nm',10,800],
  nh:['Film index','',1,4.2],
  nl:['Spacer and gap index','',1,4.2],
  nc:['Cladding index','',1,4.2],
  lambda:['Wavelength','nm',1,null],
  cap:['Added film at the boundary','nm',0,800]
};
const label=k=>axes[k][0]+(axes[k][1]?' (nm)':'');
const nominal=(o,k)=>k==='lambda'?o.lambda:k==='cap'?0:o.p[k];
function point(o,x){
  const k=o.axis,p={...o.p},lambda=k==='lambda'?x:o.lambda;
  if(k in p)p[k]=x;
  if(p.materials?.[k]){
    p.materials={...p.materials};
    delete p.materials[k];
  }
  if(k==='nc')p.linked=false;
  if(k==='nl'&&p.linked)p.nc=p.nl;
  return {p:k==='lambda'?sampleIndices(p,lambda):p,lambda};
}

// Use the two adjacent bands to identify a specific internal gap, including
// the case in which its edges coincide. Exterior stop bands have no such pair.
function sample(o,x){
  const {p,lambda}=point(o,x),L=period(p),f=L/lambda;
  const r={value:x,variable:o.axis,gap_order:o.gap,polarization:p.pol,wavelength_nm:lambda,
    d1_nm:p.d1,d2_nm:p.d2,d3_nm:p.d3,n_h:p.nh,n_l:p.nl,n_cladding:p.nc,
    cap_nm:o.axis==='cap'?x:0,low:null,high:null,gap_width:null,zak:null,gap_open:null,
    neff:null,ratio:null,crystal_um:null,cladding_um:null,status:'Gap unresolved'};
  if(!(p.nh>Math.max(p.nl,p.nc)))throw Error('Keep the film index above both the spacer and cladding indices throughout the sweep.');
  // At extremely short wavelengths the fixed sampling in spectrum() cannot
  // separate all high orders. Avoid assigning parities to unresolved bands.
  if(!(f>0)||p.nh*f>20){r.status='Outside the resolved frequency range';return r;}
  const spec=spectrum(p,f),upper=spec.bands[o.gap-1],lower=spec.bands[o.gap];
  if(!upper?.l.parity||!lower?.h.parity)return r;
  if(upper.l!==spec.roots.at(-2*o.gap)||lower.h!==spec.roots.at(-2*o.gap-1)||
    upper.l.k!==o.gap%2||lower.h.k!==upper.l.k||lower.h.parity===upper.l.parity)return r;
  r.low=lower.h.x/f;
  r.high=upper.l.x/f;
  r.gap_width=Math.max(0,r.high-r.low);
  if(r.gap_width*f<=1e-9){
    r.status='Closed or unresolved splitting';
    r.gap_open=false;
    return r;
  }
  r.gap_open=true;
  if(['0','π'].includes(upper.zak))r.zak=upper.zak;
  if(r.high<=p.nc){r.status='Entire gap at or below the cladding index';return r;}
  let neff;
  if(r.cap_nm>0){
    // Exit phase branch zero is the continuation from the bare interface.
    // Other branches that enter for thick films are different solutions.
    const lo=Math.max(r.low,p.nc)+1e-11,hi=r.high-1e-11;
    if(lo<hi)neff=coatedRoot({lo,hi,p,f,lambda},{index:p.nh,t:r.cap_nm,branch:0});
  }else{
    const e=edges(p,f,spec).find(e=>e.order===o.gap);
    if(e)neff=e.x/f;
  }
  r.status=r.cap_nm>0?'No continuation found':'No guided edge solution found';
  if(!(neff>Math.max(r.low,p.nc)&&neff<r.high))return r;
  const ratio=Math.abs(match(p,f,neff*f).factor);
  if(!(ratio>0&&ratio<1))return r;
  r.neff=neff;
  r.ratio=ratio;
  r.crystal_um=-L/(1000*Math.log(ratio));
  r.cladding_um=lambda/(1000*tau*Math.sqrt(neff**2-p.nc**2));
  r.status='Guided edge';
  return r;
}

function grid(o){
  const {axis,lo,hi,count,gap}=o;
  if(!Object.hasOwn(axes,axis)||axis==='cap'&&o.task!=='protection')throw Error('Choose a sweep variable.');
  const [,,min,max]=axes[axis];
  if(!(Number.isFinite(lo)&&Number.isFinite(hi)&&lo>=min&&hi<= (max??Infinity)&&hi>lo))
    throw Error('Choose increasing limits within the allowed range.');
  if(!(Number.isInteger(count)&&count>=3&&count<=301&&Number.isInteger(gap)&&gap>=1&&gap<=20))
    throw Error('Use 3 to 301 samples and an internal gap order from 1 to 20.');
  const centre=nominal(o,axis);
  if(o.task==='protection'){
    if(!(centre>=lo&&centre<=hi))throw Error('Include the unperturbed value in the sweep.');
    if(!(o.tolerance>0&&Number.isFinite(o.tolerance)))throw Error('Choose a positive effective index tolerance.');
  }
  // Sample the original design and the equal-spacing geometry exactly.
  const special=[centre,axis==='d1'?o.p.d3:axis==='d3'?o.p.d1:NaN].filter(v=>v>=lo&&v<=hi);
  const x=Array.from({length:count},(_,i)=>i===count-1?hi:lo+(hi-lo)*i/(count-1));
  return [...new Set([...x.filter(v=>!special.some(t=>Math.abs(t-v)<1e-12*Math.max(1,v))),...special])].sort((a,b)=>a-b);
}
function interval(rows,i,valid){
  if(i<0||!valid(rows[i]))return null;
  let a=i,b=i;
  while(a>0&&valid(rows[a-1]))a--;
  while(b+1<rows.length&&valid(rows[b+1]))b++;
  return [a,b];
}
const guided=r=>r.neff!=null;
function run(o){
  const rows=grid(o).map(x=>sample(o,x));
  const centre=rows.findIndex(r=>r.value===nominal(o,o.axis));
  const branch=interval(rows,centre,guided);
  if(o.task==='protection'){
    rows.forEach((r,i)=>{
      r.connected_samples=!!branch&&i>=branch[0]&&i<=branch[1];
      r.shift=r.connected_samples?r.neff-rows[centre].neff:null;
      // Exact matched dimer resonance at fixed wavelength.
      if(r.shift!=null&&o.axis==='d1'&&o.p.nl===o.p.nc)r.shift=0;
      r.within_tolerance=r.shift!=null&&Math.abs(r.shift)<=o.tolerance;
    });
  }
  const i=centre>=0?centre:Math.max(0,rows.findIndex(guided));
  return {rows,centre,i,branch,...point(o,rows[i].value)};
}

const blue='#0072b2',orange='#b95200',grey='#566675',purple='#7a488e';
const series=(rows,key,color,extra={})=>({data:rows.map(r=>[r.value,r[key]]),color,continuous:true,...extra});
const range=(rows,ab)=>!ab?'None resolved':ab[0]===ab[1]?fmt(rows[ab[0]].value):
  fmt(rows[ab[0]].value)+' to '+fmt(rows[ab[1]].value);
const readout=r=>`
  <p>${r.status}. ${r.cap_nm?'This sample includes a boundary film. Only the bare crystal can be transferred to another tool.':''}</p>
  ${table(['Quantity','Value'],[
    ['Lower and upper gap edges in effective index',r.low==null?'—':fmt(r.low)+' and '+fmt(r.high)],
    ['Zak phase of band '+r.gap_order,r.zak??'Undetermined'],
    ['Cladding index',fmt(r.n_cladding)],['Edge mode effective index',fmt(r.neff)],
    ['Field amplitude ratio |ζ| per period',fmt(r.ratio)],
    ['Amplitude decay length in the crystal (µm)',fmt(r.crystal_um)],
    ['Amplitude decay length in the cladding (µm)',fmt(r.cladding_um)],
    ...(r.shift!=null?[['Effective index shift',fmt(r.shift)],['Within tolerance',r.within_tolerance?'Yes':'No']]:[])
  ])}`;

function protectionSummary(result,o){
  const {rows,centre,branch}=result,ref=rows[centre],unit=axes[o.axis][1]?' nm':'';
  if(!guided(ref))return `<p>At the reference value of ${fmt(ref.value)}${unit} we found no guided edge mode in gap ${o.gap}. There is no reference index for a tolerance test. The sweep below shows where a guided mode was resolved.</p>`;
  const open=interval(rows,centre,r=>r.gap_open);
  const stable=interval(rows,centre,r=>r.within_tolerance);
  const lost=[branch[0]-1,branch[1]+1].map(i=>rows[i]).filter(Boolean);
  return `<p>At the reference value of ${fmt(ref.value)}${unit}, the effective index is <strong>${fmt(ref.neff)}</strong>. Starting there, we follow consecutive samples in both directions. Each row adds one condition.</p>
    ${table(['Condition',label(o.axis)],[
      ['A gap is resolved',range(rows,open)],
      ['The guided edge branch persists in the gap',range(rows,branch)],
      ['The index also stays within ±'+fmt(o.tolerance),range(rows,stable)]
    ])}
    ${lost.length?'<p>First samples outside the tracked interval<br>'+lost.map(r=>fmt(r.value)+(axes[o.axis][1]?' nm':'')+' ('+r.status.toLowerCase()+')').join('<br>')+'</p>':'<p>We resolved the edge branch throughout this sweep.</p>'}
    ${lost.some(r=>r.gap_open)?'<p><strong>The guided branch can end while the bulk gap stays open.</strong> The terminating layers and cladding also determine whether the fields match.</p>':''}
    ${o.axis==='d1'&&o.p.nl===o.p.nc?'<p>With matched cladding at fixed wavelength, the dimer sets the index of the isolated edge. Changing the spacer changes the penetration depth. This index invariance follows from the field matching condition and applies while the edge solution remains bound.</p>':''}
    <p class="hint">These limits are sampled values. A branch found beyond an interruption is excluded from the index tolerance test. Survival over a parameter sweep alone does not establish topological protection.</p>`;
}

function existenceSummary(rows,o){
  const ranges=[];
  for(let i=0;i<rows.length;){
    const a=rows[i];
    let j=i;
    while(j+1<rows.length&&rows[j+1].status===a.status&&rows[j+1].zak===a.zak)j++;
    ranges.push([range(rows,[i,j]),a.zak??'—',a.status]);
    i=j+1;
  }
  return `<p>A guided edge mode must decay both into the cladding and into the periodic crystal. We therefore require <i>n</i><sub>eff</sub> above the cladding index, |ζ| below one and continuous tangential fields at the boundary.</p>
    ${table([label(o.axis),'Zak phase of band '+o.gap,'Boundary solution'],ranges)}
    <p class="hint">Each interval groups adjacent samples. Its endpoints are sampled values. A dash means that the band is incomplete or its Zak phase cannot be resolved.</p>`;
}

function termination(){
  return `<svg role="img" aria-label="The added film touches the cladding on the left and the first half-spacer on the right. Only the added thickness varies."
    viewBox="0 0 392 116" style="display:block;width:100%;max-width:510px;margin:12px auto;background:white">
    <g font-size="13" fill="#263a4b" text-anchor="middle">
      <rect x="9" y="46" width="72" height="34" fill="#eee7f5"/>
      <rect x="81" y="46" width="35" height="34" fill="#2e608d" stroke="#b95200" stroke-width="2"/>
      <rect x="116" y="46" width="266" height="34" fill="#deedf7"/>
      <g fill="#2e608d"><rect x="143" y="46" width="42" height="34"/><rect x="265" y="46" width="42" height="34"/><rect x="361" y="46" width="21" height="34"/></g>
      <text x="45" y="68">Cladding</text><text x="98" y="21" fill="#984600">Added film</text>
      <path d="M98 26v15" stroke="#b95200"/><path d="M116 36v-9m0 5H334m0-5v9M116 39V85M334 39V85" stroke="#34485a" fill="none"/>
      <text x="225" y="20">First period</text><text x="129" y="100">d₁/2</text>
      <text x="164" y="100">d₂</text><text x="225" y="100">d₃</text>
      <text x="286" y="100">d₂</text><text x="321" y="100">d₁/2</text><text x="373" y="100">…</text>
    </g></svg>`;
}

function report(result,o,plot){
  const {rows,i}=result,robust=o.task==='protection',axis=label(o.axis);
  const light=rows.some(r=>r.low!=null&&r.n_cladding>=r.low-r.gap_width);
  const any=rows.some(guided),cap=o.axis==='cap';
  const lines=[
    series(rows,'low',grey,{dash:true}),series(rows,'high',grey,{dash:true}),
    ...(light?[series(rows,'n_cladding',orange)]:[]),series(rows,'neff',blue)
  ];
  const note=cap
    ? 'We add a film with the high index between the cladding and the first half-spacer. The periodic crystal and its Zak phases stay fixed. We follow the matching phase branch of the bare termination. A thick film may support other modes that are outside this test.'
    : o.axis==='nc'?'Only the cladding changes. The bulk bands, their inversion symmetry and their Zak phases stay fixed.'
    : o.axis==='lambda'?'We hold the geometry fixed and evaluate the layer indices at each wavelength.'
    : 'We change every period in the same way, preserving inversion symmetry. The bulk gap can still close.'+
      (o.axis==='nl'&&o.p.linked?' Here the cladding follows the spacer index.':' The cladding index stays fixed.');
  return `<section class="target-result"><h2>${robust?'Does the edge mode survive in gap ':'Where does gap '}${o.gap}${robust?'?':' support a guided edge mode?'}</h2>
    <p>${note}</p>${cap?termination():''}
    ${robust?protectionSummary(result,o):existenceSummary(rows,o)}</section>
    <section><div class="plot-grid">
    <div><h3>Gap and guided edge solution</h3>
      ${plot('Projected gap and guided edge mode',axis,'Effective index',lines)}
      <p class="hint">Dashed lines bound the gap. ${any?'Blue shows the guided solution.':'No guided solution was resolved.'} ${light?'Orange marks the cladding index.':'The cladding index lies below the plotted gap wherever it is resolved.'}</p>
    </div>
    ${robust&&result.branch?`<div><h3>Shift from the reference index</h3>
      ${plot('Index shift and tolerance',axis,'Δn_eff',[
        ...[-1,1].map(sign=>({data:[rows[0],rows.at(-1)].map(r=>[r.value,sign*o.tolerance]),color:orange,dash:true})),
        series(rows,'shift',blue)
      ])}
      <p class="hint">Orange dashed lines mark the index tolerance. The blue curve ends when we lose the reference branch.</p></div>`:''}
    ${any?`<div><h3>Penetration into the crystal</h3>
      ${plot('Decay length into the crystal',axis,'Decay length (µm)',[series(rows,'crystal_um',blue)])}
      <p class="hint">The field amplitude falls to 1/e over this distance. As |ζ| approaches one the mode extends deeper into the crystal.</p></div>`:''}
    ${robust&&any?`<div><h3>Decay into the cladding</h3>
      ${plot('Decay length into the cladding',axis,'Decay length (µm)',[series(rows,'cladding_um',purple)])}
      <p class="hint">The cladding decay length increases as the effective index approaches the cladding index from above.</p></div>`:''}
    </div></section>
    <section><h2>Inspect one sample</h2>
      <label>${axis}<select id="edgeSample">${rows.map((r,j)=>`<option value="${j}"${i===j?' selected':''}>${fmt(r.value)}${j===result.centre?' (reference)':''}</option>`).join('')}</select></label>
      <div id="edgeReadout" aria-live="polite">${readout(rows[i])}</div>
      <p class="hint">Bands are numbered from highest effective index. Gap ${o.gap} separates bands ${o.gap} and ${o.gap+1}. We use the centre of the intracell gap as the inversion origin and terminate the periodic crystal halfway through the intercell spacer. The Zak phase refers to one bulk band in this convention.</p>
    </section>`;
}
function bind(host,result,o,onSelect){
  const select=host.querySelector('#edgeSample');
  select.onchange=()=>{
    const r=result.rows[Number(select.value)],{p,lambda}=point(o,r.value);
    host.querySelector('#edgeReadout').innerHTML=readout(r);
    onSelect(r.cap_nm?null:p,lambda);
  };
  select.onchange();
}

function defaults({p,lambda}){
  const ranges={
    d1:[.55*Math.min(p.d1,p.d3),1.35*Math.max(p.d1,p.d3)],
    d2:[.7*p.d2,1.3*p.d2],
    d3:[.55*Math.min(p.d1,p.d3),1.35*Math.max(p.d1,p.d3)],
    nh:[Math.max((p.nh+Math.max(p.nl,p.nc))/2,.8*p.nh),1.2*p.nh],
    nl:[.85*p.nl,Math.min(1.2*p.nl,(p.nh+p.nl)/2)],
    nc:[Math.min(p.nl,p.nc),Math.max(p.nc,.95*p.nh,(p.nh+p.nc)/2)],
    lambda:[.7*lambda,1.4*lambda],
    cap:[0,p.d2]
  };
  if(ranges.nc[0]===ranges.nc[1])ranges.nc[0]=1;
  return Object.fromEntries(Object.entries(ranges).flatMap(([k,[lo,hi]])=>[
    ['edgeLo'+k,Math.max(axes[k][2],lo)],['edgeHi'+k,Math.min(axes[k][3]??Infinity,hi)]
  ]));
}
function tool(robust){
  const keys=Object.keys(axes).filter(k=>robust||k!=='cap');
  const first=robust?'cap':'d1';
  return {
    title:robust?'Test topological robustness':'Find where an edge mode exists',
    description:robust?'Perturb the crystal or its termination. Check whether the edge mode survives and whether its index stays within tolerance.':
      'Sweep a dimension, index or wavelength. Locate guided edge modes relative to the bulk bands and the cladding light line.',
    scope:'uniform',skipMode:true,step:'Edge conditions',
    hint:'The crystal extends indefinitely to the right of the cladding.',
    method:[
      'We calculate the periodic bands and obtain each resolved Zak phase from the field parity at the Brillouin zone centre and boundary.',
      'In the selected gap we match the decaying Bloch field to the field that decays in the cladding. A bound solution must decay on both sides.',
      robust?'Starting at the reference design, we test whether the same gap remains open, whether we still find the guided mode and how far its effective index shifts. This tests one specified perturbation.':
      'We calculate both amplitude decay lengths for each bound solution. We include the reference and the equal-spacing geometry when they fall within the selected interval.'
    ],
    route:[
      {title:'Reference crystal',hint:'The cladding meets the first half-spacer. Gap 1 lies between the two bands with the highest effective indices.',parts:['operating','materials','layers','@edgeGap']},
      {title:robust?'Perturbation and tolerance':'Sweep interval',hint:robust?'Vary one parameter at a time. Include the reference value to follow the original edge branch.':'Choose one parameter to vary. All lengths are physical dimensions. When a dimension changes, we keep the vacuum wavelength fixed.',parts:['all']}
    ],
    fields:input('edgeGap','Internal gap number',1,20,1,1)+
      '<label class="wide">'+(robust?'Perturbation':'Sweep variable')+'<select id="edgeAxis">'+
      keys.map(k=>`<option value="${k}"${k===first?' selected':''}>${label(k)}</option>`).join('')+
      '</select></label><p class="hint wide" id="edgeSweepHelp"></p>'+
      keys.map(k=>input('edgeLo'+k,'Minimum',axes[k][2],axes[k][3])+input('edgeHi'+k,'Maximum',axes[k][2],axes[k][3])).join('')+
      input('edgeSamples','Uniform samples',3,301,81,1)+
      (robust?input('edgeTol','Allowed |Δn<sub>eff</sub>|',1e-10,null,0.001):'')+
      '<p class="hint wide">We also sample the reference and the equal-spacing geometry when applicable.</p>',
    defaults,refresh(g){
      const axis=$('edgeAxis').value;
      for(const k of keys)for(const side of ['Lo','Hi'])visible('edge'+side+k,k===axis);
      const note=axis==='cap'?'We add a film of index '+fmt(g.p.nh)+' between the cladding and the first half-spacer. Zero thickness recovers the bare edge.':
        axis==='nc'?'We vary the cladding independently of the spacer, even when their reference indices match.':
        axis==='nl'&&g.p.linked?'The cladding index follows the spacer index.':
        axis==='lambda'?'We use the assigned material laws across the sweep. Unassigned indices stay fixed.':'';
      $('edgeSweepHelp').textContent='Reference value '+fmt(nominal(g,axis))+(axes[axis][1]?' nm':'')+'. '+note;
    },
    read(){
      const axis=$('edgeAxis').value;
      return {axis,gap:value('edgeGap'),lo:value('edgeLo'+axis),hi:value('edgeHi'+axis),
        count:value('edgeSamples'),tolerance:robust?value('edgeTol'):null};
    },
    run,report,bind
  };
}
export const edgeTools={existence:tool(false),protection:tool(true)};
