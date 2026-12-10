import {period,spectrum,traceK} from './physics.js?v=9';
import {$,input,value,fmt,table} from './design-toolkit.js?v=34';

const dimensions=['d1','d2','d3'];
const names=['Intercell spacer d₁','Film d₂','Intracell gap d₃'];
const limits=[800,600,800];
const phases=['0','π'];
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));

// At fixed vacuum wavelength the spectral coordinate of this gap is β/k₀.
// Number gaps by the bands above them, including when a different gap closes.
export function projectedGap(p,lambda,order){
  const f=period(p)/lambda;
  if(!(f>0)||p.nh*f>20)return null;
  const {bands,roots}=spectrum(p,f);
  const upper=bands[order-1],lower=bands[order];
  if(!upper?.l.parity||!lower?.h.parity||upper.l.x-lower.h.x<=1e-9)return null;
  // Do not silently relabel a higher gap if the root scan missed an edge.
  if(upper.l!==roots.at(-2*order)||lower.h!==roots.at(-2*order-1)||
    upper.l.k!==order%2||lower.h.k!==upper.l.k||lower.h.parity===upper.l.parity)return null;
  const lo=lower.h.x/f,hi=upper.l.x/f;
  return {lo,hi,centre:(lo+hi)/2,width:hi-lo,zak:upper.zak,bands:[upper,lower]};
}

export function fitGap(o){
  const {p,lambda,order,centre,width,tolerance,phase,bounds}=o;
  if(!(lambda>0&&p.nh>p.nl&&Number.isInteger(order)&&order>=1&&order<=8))
    throw Error('Check the wavelength, indices and gap number.');
  if(!(width>0&&centre-width/2>0&&centre+width/2<p.nh&&tolerance>0))
    throw Error('Both target edges must lie between zero and the film index. Use a positive width and tolerance.');
  if(!['any',...phases].includes(phase))throw Error('Choose a band phase or allow either phase.');
  bounds.forEach(([a,b],i)=>{
    if(!(a>=10&&a<=b&&b<=limits[i]))throw Error('Check the thickness limits for '+names[i]+'.');
  });
  const spans=bounds.map(([a,b])=>b-a);
  const start=dimensions.map((d,i)=>clamp(p[d],...bounds[i]));
  const seen=new Set(),seeds=[];
  let best=null;
  function sample(ds){
    const key=ds.join(',');
    if(seen.has(key))return null;
    seen.add(key);
    const q={...p,d1:ds[0],d2:ds[1],d3:ds[2]};
    const gap=projectedGap(q,lambda,order);
    if(!gap||phase!=='any'&&gap.zak!==phase)return null;
    const loss=Math.hypot(gap.centre-centre,gap.width-width);
    const point={ds,p:q,gap,loss};
    if(!best||loss<best.loss)best=point;
    return point;
  }
  // Start with the supplied cell and a bounded grid. Refine several basins
  // because exchanging the two spacings can leave the gap edges unchanged.
  const grid=bounds.map(([a,b],i)=>a===b?[a]:Array.from({length:9},(_,j)=>a+spans[i]*j/8));
  const initial=sample(start);
  if(initial)seeds.push(initial);
  for(const a of grid[0])for(const b of grid[1])for(const c of grid[2]){
    const v=sample([a,b,c]);
    if(v)seeds.push(v);
  }
  if(!best)throw Error('No resolved gap met the band and phase constraints in the sampled range. Try wider thickness limits, a lower gap number or either Zak phase.');
  seeds.sort((a,b)=>a.loss-b.loss);
  for(let current of seeds.slice(0,6)){
    let step=1/16;
    for(let iter=0;iter<65&&step>1e-8&&best.loss>1e-10;iter++){
      let improved=current;
      for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(let c=-1;c<=1;c++){
        const moves=[a,b,c];
        const candidate=sample(current.ds.map((x,i)=>clamp(x+step*spans[i]*moves[i],...bounds[i])));
        if(candidate&&candidate.loss<improved.loss)improved=candidate;
      }
      if(improved===current)step/=2;
      current=improved;
    }
  }
  const {gap}=best,q=best.p,f=period(q)/lambda;
  const met=Math.abs(gap.centre-centre)<=tolerance&&Math.abs(gap.width-width)<=tolerance;
  const rows=[];
  gap.bands.forEach((band,i)=>{
    for(let j=0;j<=120;j++){
      // Sample inside each allowed band, clustering points at both extrema.
      const x=band.l.x+(band.h.x-band.l.x)*(1-Math.cos(Math.PI*j/120))/2;
      rows.push({band:order+i,kz_Lambda_over_pi:traceK(q,f,x),neff:x/f,
        d1_nm:q.d1,d2_nm:q.d2,d3_nm:q.d3,lambda_nm:lambda,polarization:q.pol,
        film_index:q.nh,spacer_index:q.nl,upper_band_Zak:gap.zak,
        target_centre:centre,target_width:width,gap_centre:gap.centre,gap_width:gap.width,tolerance,met});
    }
  });
  return {p:q,gap,met,rows};
}

function report(r,o,plot){
  const {p,gap,met,rows}=r;
  const data=i=>rows.filter(v=>v.band===o.order+i).map(v=>[v.kz_Lambda_over_pi,v.neff]);
  const line=y=>({data:[[0,y],[1,y]],color:'#b95200',dash:true});
  const metric=(name,goal,actual)=>[name,fmt(goal),fmt(actual),fmt(actual-goal)];
  return `<section><h2>${met?'Both gap targets are within tolerance':'Closest gap found outside tolerance'}</h2>
    <p class="result-line">At ${fmt(o.lambda)} nm, gap ${o.order} extends from <strong>${fmt(gap.lo)}</strong> to <strong>${fmt(gap.hi)}</strong> in effective index for ${p.pol} polarization.</p>
    <div class="plot-grid"><div><h3>Gap position and width</h3>
      ${table(['Quantity','Target','Calculated','Difference'],[metric('Centre',o.centre,gap.centre),metric('Width',o.width,gap.width)])}
      <p>We allow an absolute error of ${fmt(o.tolerance)} in each quantity. The search samples the allowed thicknesses and refines the closest designs locally.</p>
      <h3>Unit cell</h3>
      ${table(['Layer','Thickness (nm)'],dimensions.map((d,i)=>[names[i],fmt(p[d])]))}
      <p>Λ = ${fmt(period(p))} nm. The first and last layers each contain half of d<sub>1</sub>.</p></div>
    <div><h3>Bulk bands at fixed wavelength</h3>
      ${plot('Bands on either side of the designed gap','Bloch wave number k_zΛ/π','Effective index n_eff',[
        {data:data(0),color:'#0072b2'},{data:data(1),color:'#0072b2'},line(o.centre-o.width/2),line(o.centre+o.width/2)])}
      <p>Solid curves show bands ${o.order} and ${o.order+1}. The dashed lines mark the requested gap edges.${gap.bands[1].zak==='partial'?' Only the positive-index portion of the lower band is shown.':''}</p>
      <p>${phases.includes(gap.zak)?'Band '+o.order+' has Zak phase '+gap.zak+' with the origin at the centre of d₃.':'The upper band has no resolved individual Zak phase.'} To check whether the termination supports a guided mode, continue to the edge-state calculation.</p></div></div></section>`;
}

export const gapTools={bandgap:{
  scope:'uniform',skipMode:true,title:'Design a bandgap',
  description:'Set the centre and width of a gap in effective index. Optionally select the Zak phase of the band above it.',
  step:'Gap target',hint:'We hold the vacuum wavelength fixed and vary the three layer thicknesses.',
  method:[
    'We order the bands from highest to lowest effective index. Gap 1 lies between bands 1 and 2.',
    'For each trial cell we solve the transfer matrix at the Brillouin zone centre and boundary. The adjacent band edges give the midpoint and full width of the gap.',
    'We minimize the sum of squared errors in midpoint and width. If a phase is specified, we retain only cells whose upper band has that Zak phase for the stated cell origin.'
  ],
  route:[
    {title:'Gap target',hint:'At a fixed wavelength, the projected gap is an interval of effective index. Gap 1 separates the two highest-index bands.',parts:['operating','@bgOrder','@bgCentre','@bgWidth','@bgTolerance','@bgPhase']},
    {title:'Starting cell',hint:'The material indices remain fixed. These dimensions set the starting point and initial search limits.',parts:['materials','layers']},
    {title:'Thickness limits',hint:'Equal limits fix a layer thickness. We look for a cell that meets both targets within the same absolute tolerance.',parts:['all']}
  ],
  fields:input('bgOrder','Gap number',1,8,1,1)+input('bgCentre','Target centre in n<sub>eff</sub>',0,4.2,2.6)+
    input('bgWidth','Full width Δn<sub>eff</sub>',0,4.2,.2)+input('bgTolerance','Tolerance on centre and width',0,1,.001)+
    '<label class="wide">Zak phase of the band above the gap<select id="bgPhase"><option value="any">Unconstrained</option><option value="0">0</option><option value="π">π</option></select></label>'+
    dimensions.map((d,i)=>input('bgLo'+i,'Minimum '+names[i].toLowerCase()+' (nm)',10,limits[i])+input('bgHi'+i,'Maximum '+names[i].toLowerCase()+' (nm)',10,limits[i])).join(''),
  defaults({p}){return Object.fromEntries(dimensions.flatMap((d,i)=>[
    ['bgLo'+i,Math.max(10,Math.round(p[d]*.5))],['bgHi'+i,Math.min(limits[i],Math.round(p[d]*1.6))]]));},
  read(){return {order:value('bgOrder'),centre:value('bgCentre'),width:value('bgWidth'),tolerance:value('bgTolerance'),phase:$('bgPhase').value,
    bounds:dimensions.map((_,i)=>[value('bgLo'+i),value('bgHi'+i)])};},
  run:fitGap,report
}};
