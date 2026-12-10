import {period,spectrum} from './physics.js?v=9';
import {fmt,input,table,value} from './design-toolkit.js?v=34';

const blue='#0072b2',orange='#b95200';
const common={
  scope:'uniform',skipMode:true,
  hint:'We solve the infinite periodic crystal at a fixed vacuum wavelength.',
};
const cellStep=hint=>({title:'Periodic crystal',hint,parts:['operating','materials','layers']});
const rangeStep=(title,hint)=>({title,hint,parts:['all']});
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
const lerp=(a,b,i,n)=>a+(b-a)*i/(n-1);
const geometry=(o,row)=>({...o.p,d1:row.d1_nm,d3:row.d3_nm,f:row.normalized_frequency});
const origin='We take the centre of the internal gap d₃ as the inversion centre. Shifting the origin by half a period changes the Zak phase of an isolated band by π. The bulk phase alone does not determine whether a particular termination supports a guided edge mode.';

// Band 1 has the highest propagation constant. Consecutive bands meet
// alternately at the zone boundary and centre. Reject a misordered or
// unresolved pair rather than assigning a phase to a different band.
export function bandSample(p,lambda,band){
  const L=period(p),f=L/lambda,{bands,roots}=spectrum(p,f);
  const row={
    wavelength_nm:lambda,polarization:p.pol,film_index:p.nh,spacer_index:p.nl,
    d1_nm:p.d1,d2_nm:p.d2,d3_nm:p.d3,period_nm:L,normalized_frequency:f,
    delta_over_period:(p.d3-p.d1)/(4*L),band,zak:null,status:'unresolved',
    centre_parity:null,boundary_parity:null,centre_neff:null,boundary_neff:null,
    gap_low_neff:null,gap_high_neff:null,gap_width_neff:null,
    even_gap_edge_neff:null,odd_gap_edge_neff:null
  };
  if(p.nh*f>20)return row;
  const b=bands[band-1];
  if(!b||b.zak==='partial')return {...row,status:'incomplete'};
  if(!Number.isFinite(f)||!(f>0))return row;
  for(let i=0;i<band;i++){
    const {h,l}=bands[i];
    if(h!==roots.at(-1-2*i)||l!==roots.at(-2-2*i)||h.k!==i%2||l.k===h.k)return row;
    if(i>0&&h.parity===bands[i-1].l.parity)return row;
  }
  const [centre,boundary]=b.h.k===0?[b.h,b.l]:[b.l,b.h];
  row.centre_neff=centre.x/f;
  row.boundary_neff=boundary.x/f;
  const folded=Math.abs(p.d1-p.d3)<=4*Number.EPSILON*L;
  if(b.zak==='degenerate'){
    // At equal spacings the primitive period halves. The zone-edge
    // standing waves are degenerate and neither parity labels one band.
    if(folded){
      row.status='degenerate';
      row.centre_parity=centre.parity;
    }
  }else{
    row.status='isolated';
    row.zak=b.zak;
    row.centre_parity=centre.parity;
    row.boundary_parity=boundary.parity;
  }
  const next=roots.at(-1-2*band);
  if(!next||next.k!==b.l.k||next.parity===b.l.parity)return row;
  const closure=folded&&band%2===1;
  if(closure&&Math.abs(next.x-b.l.x)>=1e-9)return {...row,status:'unresolved'};
  if(!closure&&b.l.x-next.x<1e-9)return row;
  const high=b.l.x/f,low=closure?high:next.x/f;
  return {...row,gap_low_neff:low,gap_high_neff:high,gap_width_neff:high-low,
    even_gap_edge_neff:b.l.parity==='even'?high:low,
    odd_gap_edge_neff:b.l.parity==='odd'?high:low};
}

function phaseDefaults({p}){
  const margin=Math.max(50,Math.abs(p.d3-p.d1)/2);
  const lo=Math.max(10,Math.min(p.d1,p.d3)-margin),hi=Math.min(800,Math.max(p.d1,p.d3)+margin);
  return {phX0:lo,phX1:hi,phY0:lo,phY1:hi};
}
function phaseMap(o){
  const {p,lambda,band,size,x0,x1,y0,y1}=o;
  if(!(x0>=10&&x1<=800&&x1>x0&&y0>=10&&y1<=800&&y1>y0))
    throw Error('Use increasing spacer and gap limits between 10 and 800 nm.');
  if(!Number.isInteger(size)||size<5||size>81||!Number.isInteger(band)||band<1||band>20)
    throw Error('Choose a band from 1 to 20 and 5 to 81 samples per axis.');
  const rows=[];
  let selected=0,best=Infinity;
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const d1=lerp(x0,x1,i,size),d3=lerp(y0,y1,j,size);
    const distance=Math.hypot(d1-p.d1,d3-p.d3);
    if(distance<best){best=distance;selected=rows.length;}
    rows.push(bandSample({...p,d1,d3},lambda,band));
  }
  return {rows,selected,p:geometry(o,rows[selected])};
}
const fills={'0':'#e9ad49','π':blue,degenerate:'#172532',unresolved:'url(#phaseHatch)'};
const fillKey=row=>row.zak??(row.status==='degenerate'?'degenerate':'unresolved');
const phaseLabel=row=>row.zak??({degenerate:'undefined at the degeneracy',incomplete:'no complete band found',unresolved:'unresolved'}[row.status]);
const X=65,Y=18,W=320,H=240;
const point=(index,n)=>[X+(index%n)*W/(n-1),Y+H-Math.floor(index/n)*H/(n-1)];
function mapSvg(r,o){
  const {size:n,x0,x1,y0,y1}=o,dx=W/(n-1),dy=H/(n-1);
  const [cx,cy]=point(r.selected,n);
  // Merge adjacent pixels in each row to keep the SVG compact on mobile.
  const cells=[];
  for(let i=0;i<r.rows.length;){
    const key=fillKey(r.rows[i]),[x,y]=point(i,n);
    let end=i+1;
    while(end%n&&fillKey(r.rows[end])===key)end++;
    cells.push(`<rect x="${x-dx/2}" y="${y-dy/2}" width="${(end-i)*dx}" height="${dy}" fill="${fills[key]}"/>`);
    i=end;
  }
  const ticks=Array.from({length:5},(_,i)=>{
    const x=X+i*W/4,y=Y+H-i*H/4;
    return `<path d="M${x} ${Y+H}v5 M${X} ${y}h-5" stroke="#24384b"/>
      <text x="${x}" y="${Y+H+23}" text-anchor="middle">${fmt(lerp(x0,x1,i,5))}</text>
      <text x="${X-8}" y="${y+5}" text-anchor="end">${fmt(lerp(y0,y1,i,5))}</text>`;
  }).join('');
  return `<svg id="phaseMap" role="img" aria-label="Zak phase of band ${o.band} versus intercell spacer and internal gap. The sliders inspect every sample."
      viewBox="0 0 420 317" style="display:block;width:100%;height:auto;background:white;cursor:crosshair" fill="#24384b" font-size="15">
    <defs><clipPath id="phaseClip"><rect x="${X}" y="${Y}" width="${W}" height="${H}"/></clipPath>
      <pattern id="phaseHatch" width="7" height="7" patternUnits="userSpaceOnUse"><rect width="7" height="7" fill="#edf1f4"/><path d="M0 7L7 0" stroke="#9eabb6"/></pattern></defs>
    <g clip-path="url(#phaseClip)" shape-rendering="crispEdges">${cells.join('')}</g>
    <rect x="${X}" y="${Y}" width="${W}" height="${H}" fill="none" stroke="#24384b"/>
    ${ticks}
    <text x="225" y="307" font-size="17" text-anchor="middle">Intercell spacer d₁ (nm)</text>
    <text transform="translate(17 138) rotate(-90)" font-size="17" text-anchor="middle">Internal gap d₃ (nm)</text>
    <g id="phaseCursor" transform="translate(${cx} ${cy})"><circle r="7" fill="none" stroke="white" stroke-width="5"/><circle r="7" fill="none" stroke="black" stroke-width="2"/></g>
  </svg>`;
}
function slider(id,label,n,index){
  return `<label style="display:grid;margin:10px 0">${label}
    <input id="${id}" type="range" min="0" max="${n-1}" step="1" value="${index}" style="width:100%;min-width:0"></label>`;
}
function details(row){
  const gap=row.gap_width_neff;
  return `<p class="result-line"><strong>d₁ = ${fmt(row.d1_nm)} nm, d₃ = ${fmt(row.d3_nm)} nm</strong></p>
    <p>Λ = ${fmt(row.period_nm)} nm and Λ/λ = ${fmt(row.normalized_frequency)}. ${row.status==='incomplete'?'We could not resolve a complete band '+row.band+'.':'The Zak phase of band '+row.band+' is <strong>'+phaseLabel(row)+'</strong>.'}</p>
    ${table(['Bloch wavevector','Parity','n<sub>eff</sub>'],[
      ['Centre (0)',row.centre_parity??'—',fmt(row.centre_neff)],
      ['Boundary (π/Λ)',row.boundary_parity??'—',fmt(row.boundary_neff)]
    ])}
    <p>${gap==null?'We could not resolve both edges of the following gap.':gap===0?'The following gap closes. Both parities occur at the same effective index.':
      `The following gap extends from ${fmt(row.gap_low_neff)} to ${fmt(row.gap_high_neff)} in effective index (width ${fmt(gap)}).`}</p>`;
}
function phaseReport(r,o){
  const keys=['0','π','degenerate','unresolved'];
  const legend=keys.map((key,i)=>{
    const count=r.rows.filter(row=>fillKey(row)===key).length;
    const bg=i===3?'repeating-linear-gradient(135deg,#edf1f4 0 4px,#9eabb6 4px 5px)':fills[key];
    return `<span><i style="display:inline-block;width:15px;height:12px;background:${bg};border:1px solid #6b7780"></i>
      ${['0','π','Degenerate','Incomplete or unresolved'][i]} (${count})</span>`;
  }).join('');
  return `<section><h2>Zak phase of band ${o.band}</h2>
    <p class="result-line">We vary both gaps at fixed λ = ${fmt(o.lambda)} nm and d₂ = ${fmt(o.p.d2)} nm (${o.p.pol}). The period therefore varies across the map.</p>
    <div class="plot-grid"><div>${mapSvg(r,o)}
      <div class="band-key">${legend}</div>
      <p>Each colour represents a sampled geometry. The counts give the number of grid points in each category.</p></div>
    <div><h3>Inspect a unit cell</h3><p>Select a point on the map or move the sliders.</p>
      ${slider('phaseX','Intercell spacer d₁',o.size,r.selected%o.size)}
      ${slider('phaseY','Internal gap d₃',o.size,Math.floor(r.selected/o.size))}
      <div id="phaseDetail" aria-live="polite">${details(r.rows[r.selected])}</div>
    </div></div></section>
    <section><h2>How to read the phase</h2><p>We number bands from the highest effective index downwards. For an isolated band, equal field parities at the zone centre and boundary give 0. Opposite parities give π. We leave the phase unassigned at a degeneracy or when the real propagation constants do not resolve a complete band.</p><p>${origin}</p></section>`;
}
function bindPhase(host,r,o,onSelect){
  const get=id=>host.querySelector('#'+id);
  const x=get('phaseX'),y=get('phaseY'),map=get('phaseMap'),n=o.size;
  const update=()=>{
    const index=Number(x.value)+n*Number(y.value),row=r.rows[index];
    const [cx,cy]=point(index,n);
    get('phaseCursor').setAttribute('transform',`translate(${cx} ${cy})`);
    get('phaseDetail').innerHTML=details(row);
    x.setAttribute('aria-valuetext',fmt(row.d1_nm)+' nm');
    y.setAttribute('aria-valuetext',fmt(row.d3_nm)+' nm');
    onSelect(geometry(o,row));
  };
  x.oninput=y.oninput=update;
  map.onclick=e=>{
    const pt=new DOMPoint(e.clientX,e.clientY).matrixTransform(map.getScreenCTM().inverse());
    if(pt.x<X||pt.x>X+W||pt.y<Y||pt.y>Y+H)return;
    x.value=Math.round((pt.x-X)/W*(n-1));
    y.value=Math.round((Y+H-pt.y)/H*(n-1));
    update();
  };
  update();
}

// Heitor et al. use Δ/Λ = (d₃ − d₁)/(4Λ). Keep the period and
// film thickness fixed, and include the undimerized cell exactly.
function maxDelta(p){
  const mean=(p.d1+p.d3)/2;
  return Math.min(mean-10,800-mean)/(2*period(p));
}
function transition(o){
  const {p,lambda,span,steps}=o,L=period(p),mid=(p.d1+p.d3)/2;
  if(!(span>0&&span<=maxDelta(p)+1e-14))
    throw Error('Choose a positive Δ/Λ limit up to '+fmt(maxDelta(p))+'. Both gap thicknesses must stay between 10 and 800 nm. You can also change the starting gaps.');
  if(!Number.isInteger(steps)||steps<5||steps>201||steps%2!==1)
    throw Error('Use an odd sample count from 5 to 201 so the sweep includes Δ = 0.');
  const rows=Array.from({length:steps},(_,i)=>{
    const shift=2*L*span*(2*i/(steps-1)-1);
    return bandSample({...p,d1:clamp(mid-shift,10,800),d3:clamp(mid+shift,10,800)},lambda,1);
  });
  const selected=rows.reduce((best,row,i)=>
    Math.abs(row.d1_nm-p.d1)<Math.abs(rows[best].d1_nm-p.d1)?i:best,0);
  return {rows,selected,p:geometry(o,rows[selected])};
}
function transitionDetail(row){
  return `<p>Δ/Λ = ${fmt(row.delta_over_period)}</p>`+details(row);
}
function transitionReport(r,o,plot){
  const {rows}=r,mid=(rows.length-1)/2,centre=rows[mid];
  const line=(key,color,dash=false)=>({data:rows.map(row=>[row.delta_over_period,row[key]]),color,dash});
  const axis='Dimerization Δ/Λ';
  const closed=centre.gap_width_neff===0;
  const mirror=rows.slice(0,mid).findIndex((a,i)=>{
    const b=rows.at(-1-i);
    return a.zak&&b.zak&&a.zak!==b.zak&&a.boundary_parity!==b.boundary_parity&&
      a.gap_width_neff>0&&b.gap_width_neff>0;
  });
  const observed=closed&&mirror!==-1;
  const summary=observed?
    `At d₁ = d₃ = ${fmt(centre.d1_nm)} nm, the first gap closes at n<sub>eff</sub> = ${fmt(centre.gap_high_neff)}. As the gap reopens, the even and odd fields exchange their order. The Zak phase of band 1 changes from ${rows[mirror].zak} to ${rows.at(-1-mirror).zak}.`:
    'We could not resolve the full closing, reopening and parity exchange in this sweep. Check the wavelength and the range of spacings.';
  const sample=mirror===-1?0:mirror;
  return `<section><h2>${observed?'The first gap closes and reopens':'First gap at the Brillouin zone boundary'}</h2>
    <p class="result-line">${summary}</p>
    <p>We exchange thickness between the two gaps while keeping Λ = ${fmt(period(o.p))} nm, d₂ = ${fmt(o.p.d2)} nm and λ = ${fmt(o.lambda)} nm fixed (${o.p.pol}). Here Δ/Λ = (d₃ − d₁)/(4Λ).</p>
    <div class="plot-grid">
      <div><h3>Band edges at π/Λ</h3>${plot('Even and odd band edges',axis,'n_eff',[
        line('even_gap_edge_neff',blue),line('odd_gap_edge_neff',orange,true)])}
        <p>Solid blue follows the even field. Dashed orange follows the odd field. The higher index belongs to band 1 and the lower to band 2.</p></div>
      <div><h3>First gap width</h3>${plot('First gap width',axis,'Width in effective index',[line('gap_width_neff',blue)])}
        <p>At equal spacings the primitive period is Λ/2. When we still use the full cell, the two folded branches coincide at its zone boundary.</p></div>
    </div>
    ${table(['Δ/Λ','Gap width','Band 1 parity at π/Λ','Band 1 Zak phase'],[sample,mid,rows.length-1-sample].map(i=>{
      const row=rows[i];
      return [fmt(row.delta_over_period),fmt(row.gap_width_neff),row.boundary_parity??'—',phaseLabel(row)];
    }))}
    <p>Opposite dimerizations have the same bulk bands. A cut at the cell boundary gives a different termination in each case. ${origin}</p>
    </section>
    <section><h2>Inspect a point on the sweep</h2>
      ${slider('transitionPoint','Dimerization Δ/Λ',rows.length,r.selected)}
      <div id="transitionDetail" aria-live="polite">${transitionDetail(rows[r.selected])}</div>
    </section>`;
}
function bindTransition(host,r,o,onSelect){
  const control=host.querySelector('#transitionPoint'),detail=host.querySelector('#transitionDetail');
  control.oninput=()=>{
    const row=r.rows[Number(control.value)];
    control.setAttribute('aria-valuetext',fmt(row.delta_over_period));
    detail.innerHTML=transitionDetail(row);
    onSelect(geometry(o,row));
  };
  control.oninput();
}

export const bulkTools={
  phase:{
    ...common,title:'Map the Zak phase',step:'Phase diagram',
    description:'Vary the two gaps and inspect the Zak phase, field parity and band edges of each unit cell.',
    route:[cellStep('Choose the wavelength, polarization, material indices and thickness of each film. Both gap thicknesses vary across the map.'),
      rangeStep('Map limits','Band 1 has the highest effective index. The map samples both axes uniformly, including the limits.')],
    hideLayers:['d1','d3'],
    method:['We rebuild the symmetric unit cell for each pair of gap thicknesses at the same vacuum wavelength.',
      'We solve the transfer matrix at the zone centre and boundary and read the field parity about the centre of the cell.',
      'For an isolated band, the product of those parities gives the Zak phase. We flag unresolved bands and degeneracies.'],
    fields:input('phBand','Band number',1,20,1,1)+input('phSize','Samples per axis',5,81,41,1)+
      input('phX0','Minimum spacer d₁ (nm)',10,800)+input('phX1','Maximum spacer d₁ (nm)',10,800)+
      input('phY0','Minimum internal gap d₃ (nm)',10,800)+input('phY1','Maximum internal gap d₃ (nm)',10,800),
    defaults:phaseDefaults,
    read:()=>({band:value('phBand'),size:value('phSize'),x0:value('phX0'),x1:value('phX1'),y0:value('phY0'),y1:value('phY1')}),
    run:phaseMap,report:phaseReport,bind:bindPhase
  },
  transition:{
    ...common,title:'Track the topological transition',step:'Dimerization sweep',
    description:'Follow the even and odd band edges as the first gap closes and reopens at fixed period.',
    route:[cellStep('The starting thicknesses set the period Λ = d₁ + 2d₂ + d₃. We hold Λ and d₂ fixed as we exchange spacing between d₁ and d₃.'),
      rangeStep('Dimerization range','We sweep from the negative to the positive limit of Δ/Λ = (d₃ − d₁)/(4Λ). An odd number of points includes the undimerized cell.')],
    method:['At each dimerization we solve the infinite crystal at the same wavelength.',
      'We follow the even and odd fields at the Brillouin zone boundary. Their effective index difference in magnitude gives the first gap width.',
      'We check for a closed gap at equal spacings and compare the band parities and Zak phases on either side.'],
    fields:input('trSpan','Positive limit of Δ/Λ',0,.25)+input('trSteps','Samples (odd)',5,201,81,2),
    defaults:({p})=>({trSpan:Math.min(maxDelta(p),Math.max(.1,Math.abs(p.d3-p.d1)/(4*period(p))))}),
    read:()=>({span:value('trSpan'),steps:value('trSteps')}),
    run:transition,report:transitionReport,bind:bindTransition
  }
};
