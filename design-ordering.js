import {tau,weight} from './physics.js?v=9';
import {dimerRoot} from './design-dimer.js?v=36';
import {fieldStack,stackFromSpacers} from './design-physics.js?v=2';
import {guidedLevel} from './design-boundary-field.js?v=37';
import {fmt,input,table,value} from './design-toolkit.js?v=34';
import {axes} from './diagram.js?v=1';
import {solveGap} from './design-asym-physics.js?v=43';

const blue='#0072b2',orange='#af4900';

// In the spacer exponential basis, the dimer has off-diagonal entries b,-b.
// At resonance b = -2 v sin(t) [cos(t)cosh(x) + u sin(t)sinh(x)] vanishes.
// Differentiate the bracket at fixed wavelength, with n = effective index.
export function dimerSlope(p,lambda,root){
  const n=root.neff,H=p.nh**2-n*n,L=n*n-p.nl**2;
  const t=tau*p.d2*Math.sqrt(H)/lambda,x=root.gamma*p.d3;
  const r=weight(p,p.nl)/weight(p,p.nh)*Math.sqrt(L/H);
  const u=(r-1/r)/2,v=(r+1/r)/2,s=Math.sin(t),c=Math.cos(t);
  const sh=Math.sinh(x),ch=Math.cosh(x);
  return -2*v*s*((-s*ch+u*c*sh)*(-t*n/H)
    +(c*sh+u*s*ch)*x*n/L+v*n*(1/L+1/H)*s*sh);
}

// H = sum over i < j of |A_i/A_j|². Accumulate all intervals ending
// at j in one step. Work in logs to retain weak coupling in long stacks.
function logSum(a,b){
  if(a===-Infinity)return b;
  return Math.max(a,b)+Math.log1p(Math.exp(-Math.abs(a-b)));
}
export function logH(spacers,root){
  let end=-Infinity,sum=-Infinity;
  for(const d of spacers){
    end=logSum(0,end)+2*root.gamma*(root.limit-d);
    sum=logSum(sum,end);
  }
  return sum;
}

// Every palindromic sequence is fixed by its first half and the parity
// of the two counts. No reversed duplicates enter the search.
function orders(count,thinCount){
  const out=[],pairs=Math.floor(count/2),centre=count%2?(thinCount%2?'n':'w'):'';
  if(count%2===0&&thinCount%2)return out;
  function extend(prefix,n){
    const remaining=pairs-prefix.length;
    if(!remaining)out.push(prefix+centre+[...prefix].reverse().join(''));
    if(n>0)extend(prefix+'n',n-1);
    if(n<remaining)extend(prefix+'w',n);
  }
  extend('',Math.floor(thinCount/2));
  return out;
}

const spacers=(o,order)=>[...order].map(c=>c==='n'?o.thin:o.wide);
const makeStack=(o,order)=>stackFromSpacers(o.p,[o.p.d1,...spacers(o,order),o.p.d1]);

// Integrate the squared scalar field over the outer quarters and centre
// inside the stack. The cladding tails are excluded from this spatial test.
function outerFraction({points,total},end){
  const quarter=(total-2*end)/4;
  let outer=0,middle=0;
  for(let i=1;i<points.length;i++){
    const [a,u]=points[i-1],[b,v]=points[i];
    if(!(b>a&&b>0&&a<total))continue;
    const integral=(left,right)=>{
      const lo=Math.max(a,left),hi=Math.min(b,right);
      if(!(hi>lo))return 0;
      const x=u+(v-u)*(lo-a)/(b-a),y=u+(v-u)*(hi-a)/(b-a);
      return (hi-lo)*(x*x+x*y+y*y)/3;
    };
    outer+=integral(end,end+quarter)+integral(total-end-quarter,total-end);
    middle+=integral(end+quarter,total-end-quarter);
  }
  return outer/(outer+middle);
}

function finite(o,row,gaps){
  const {p,lambda,n}=o,stack=makeStack(o,row.order);
  // The first dimer resonance lies between nodal orders N and N+1.
  // Sturm ordering starts with the even, highest-index guided mode.
  const high=guidedLevel(p,stack,lambda,n),low=guidedLevel(p,stack,lambda,n+1);
  if(!high||!low)return 'Missing guided branch';
  const split=high.neff-low.neff;
  if(!(split>1e-12))return 'Splitting unresolved';
  if(!(high.neff>row.isolated_neff&&low.neff<row.isolated_neff))return 'Pair does not bracket the resonance';
  const S=n%2?high:low,A=n%2?low:high;
  const fs=fieldStack(p,stack,lambda,S.neff,{samples:24}),fa=fieldStack(p,stack,lambda,A.neff,{samples:24});
  if(!(fs.quality>.99999&&fa.quality>.99999))return 'Field matching unresolved';
  row.outer_S=outerFraction(fs,p.d1/2);
  row.outer_A=outerFraction(fa,p.d1/2);
  if(!(row.outer_S>.5&&row.outer_A>.5))return 'Weak edge localization';
  row.in_reference_gaps=gaps.every(g=>g.high!=null&&g.low!=null)
    ?gaps.every(g=>high.neff<g.high&&low.neff>g.low):null;
  row.n_S=S.neff;
  row.n_A=A.neff;
  row.kappa_TMM_per_m=Math.PI*1e9*split/lambda;
  row.L_TMM_um=lambda/(2000*split);
  row.kappa_error_percent=100*(row.kappa_est_per_m/row.kappa_TMM_per_m-1);
  return 'Resolved';
}

export function orderSpacers(o){
  const {p,lambda,n,thinCount,thin,wide,target}=o;
  if(!(p.nh>p.nl&&p.nl>0&&p.nc===p.nl&&lambda>0&&p.d1>0))
    throw Error('Match the cladding to the lower-index spacer and use positive dimensions.');
  if(!Number.isInteger(n)||n<3||n>40||!Number.isInteger(thinCount)||thinCount<1||thinCount>n-2)
    throw Error('Use 3 to 40 dimers and at least one internal spacer of each width.');
  if(!(thin>=10&&thin<wide&&wide<=800&&wide<p.d3))
    throw Error('Use two different widths between 10 and 800 nm, both smaller than the internal dimer gap. This keeps the isolated field decaying at every step.');
  if(!(Number.isFinite(target)&&target>=0))throw Error('Use a positive coupling length, or zero for the shortest length.');
  const list=orders(n-1,thinCount);
  if(!list.length)throw Error('With an odd number of dimers, each spacer count must be even for mirror symmetry.');
  const root=dimerRoot(p,lambda,1);
  if(!root)throw Error('The first dimer resonance is absent at this wavelength. Try a shorter wavelength or a thicker film.');
  const slope=dimerSlope(p,lambda,root);
  if(!(Number.isFinite(slope)&&slope!==0))throw Error('The derivative at the dimer resonance is unresolved.');
  const width=p.d1+n*(2*p.d2+p.d3)+thinCount*thin+(n-1-thinCount)*wide;
  const rows=list.map(order=>{
    const h=logH(spacers(o,order),root),half=Math.exp(-h/2)/Math.abs(slope);
    const L=lambda/(4000*half);
    return {order,lambda_nm:lambda,polarization:p.pol,n_film:p.nh,n_spacer:p.nl,d1_nm:p.d1,d2_nm:p.d2,d3_nm:p.d3,
      N:n,thin_nm:thin,wide_nm:wide,width_nm:width,target_um:target,isolated_neff:root.neff,
      b_prime:slope,log_H:h,kappa_est_per_m:tau*1e9*half/lambda,L_est_um:Number.isFinite(L)?L:null,
      status:'Estimate only',n_S:null,n_A:null,outer_S:null,outer_A:null,in_reference_gaps:null,kappa_TMM_per_m:null,L_TMM_um:null,kappa_error_percent:null};
  }).sort((a,b)=>a.log_H-b.log_H);
  const distance=L=>L==null?Infinity:Math.abs(L-target);
  const checks=rows.length<=256?rows:new Set([
    ...rows.slice().sort((a,b)=>distance(a.L_est_um)-distance(b.L_est_um)).slice(0,200),
    ...Array.from({length:33},(_,i)=>rows[Math.round(i*(rows.length-1)/32)])
  ]);
  const gaps=[thin,wide].map(d1=>solveGap({...p,d1},lambda));
  for(const row of checks)row.status=finite(o,row,gaps);
  const resolved=rows.filter(s=>s.L_TMM_um!=null).sort((a,b)=>distance(a.L_TMM_um)-distance(b.L_TMM_um));
  return {p,lambda,n,rows,best:resolved[0]?.order??null,checked:[...checks].length,count:resolved.length};
}

const math=({raw:[source]})=>`<div class="wind-equation">${globalThis.katex
  ?globalThis.katex.renderToString(source,{displayMode:true}):source}</div>`;

function derivation(){
  return `<details class="mode-criteria"><summary>Why does the spacer order change the splitting?</summary>
    <p>Let A<sub>i</sub> be the field just before dimer i at the isolated resonance n<sub>e</sub>. In the matched spacer, the field at these planes follows a single exponential with decay constant γ. We write s<sub>i</sub> for the spacer after dimer i.</p>
    ${math`A_{i+1}/A_i=-\exp[\gamma(s_i-d_3)]`}
    <p>Every permutation gives the same end-to-end ratio, because it contains the same total spacer thickness. However, the finite waveguide also depends on the field ratio between each pair of dimers.</p>
    <p>We express the field on each side of a dimer in the basis of growing and decaying spacer exponentials. With the coordinate measured from the adjacent film face, the mirror-symmetric dimer matrix has entries a, b, −b, d. At the isolated resonance, b vanishes and d = 1/a.</p>
    <p>Let T be the transfer matrix of the N dimers and their internal spacers in that basis. At the left boundary only the first exponential is allowed. At the right boundary its amplitude must vanish. For a trial effective index n near the resonance we therefore solve T₁₁ = 0.</p>
    ${math`F(n)=\frac{T_{11}(n)}{a(n)^N\exp[\gamma(n)\sum_i s_i]}`}
    <p>The term that stays in the first exponential gives 1. The leading correction switches exponentials at dimer i and switches back at j. Each such pair contributes −b² times the squared amplitude ratio between those planes, evaluated at resonance to this order.</p>
    ${math`H=\sum_{i<j}|A_i/A_j|^2`}
    ${math`F(n)=1-[b'(n_e)]^2H(n-n_e)^2+O((n-n_e)^3)`}
    <p>Here the derivative is with respect to effective index at fixed wavelength. Keeping the quadratic term gives an estimate for a weakly split, isolated pair, with k₀ = 2π/λ.</p>
    ${math`|\kappa|\simeq\frac{k_0}{|b'(n_e)|\sqrt{H}},\qquad L_c=\frac{\pi}{2|\kappa|}`}
    <p>The estimate can fail for strong overlap, near cutoff or when other modes are close. We rank candidates by predicted length and select the best available result from finite transfer matrices (TMM).</p>
    </details>
    <details class="mode-criteria"><summary>Which order gives the shortest predicted coupling length?</summary>
    <p>For a mirror-symmetric stack with every spacer narrower than d₃, the quadratic model predicts the strongest coupling when the narrow spacers are as close to the ends as symmetry allows. Moving them towards the centre gives the weakest coupling. We can prove this without testing every permutation.</p>
    <p>Define x<sub>m</sub> as the accumulated attenuation of the squared field from the first dimer to dimer m. It increases towards the right. With X equal to its final value, mirror symmetry gives</p>
    ${math`x_m=2\gamma\sum_{j<m}(d_3-s_j),\qquad x_{N+1-m}=X-x_m.`}
    <p>Now H is the sum of exp(x<sub>j</sub> − x<sub>i</sub>) over i &lt; j. Consider one dimer m to the left of the centre. If we increase its x<sub>m</sub> slightly, terms from dimers on its left increase and those from the right decrease.</p>
    <p>Each dimer on its left has a mirror partner on its right. Since x<sub>m</sub> &lt; X/2, that partner lies farther away on the attenuation scale. Consequently its term decreases faster than the left term increases. The net derivative is negative.</p>
    <p>Swapping a narrow spacer with its wider neighbour towards the left end increases just one left-hand x<sub>m</sub>. The mirrored swap on the right reduces H by the same argument. Repeating these swaps minimizes H and therefore the predicted coupling length. Higher-order terms can affect the actual ranking, which is why we check the finite modes.</p>
    </details>`;
}

function layout(o,row){
  const layers=makeStack(o,row.order);
  let x=18;
  const bars=layers.map(a=>{
    const w=344*a.thickness/row.width_nm;
    const color=a.kind==='film'?'#265d86':a.kind==='spacer'&&a!==layers[0]&&a!==layers.at(-1)&&a.thickness===o.wide?'#f4cb99':'#e4edf5';
    const bar=`<rect x="${x}" y="25" width="${w}" height="31" fill="${color}"/>`;
    x+=w;
    return bar;
  }).join('');
  return `<svg class="topology-cell" viewBox="0 0 380 111" role="img" aria-label="Finite stack, wide interior spacers shaded orange. Coupling length ${fmt(row.L_TMM_um)} micrometres">
    ${bars}<rect x="18" y="25" width="344" height="31" fill="none" stroke="#304758"/>
    <g fill="#203549" font-size="14"><text x="18" y="17">0</text><text x="362" y="17" text-anchor="end">${fmt(row.width_nm/1000)} µm</text>
      <text x="18" y="80">Coupling length ${fmt(row.L_TMM_um)} µm</text>
      <text x="18" y="101" font-size="${row.order.length>30?10:14}">Order ${row.order}</text></g>${axes(322,92,.85)}</svg>`;
}

function fieldPlot(o,row){
  const stack=makeStack(o,row.order),component=o.p.pol==='TM'?'E_x':'H_x';
  const curve=(n,color,dash)=>({color,dash,data:fieldStack(o.p,stack,o.lambda,n,{samples:64,tailSamples:128})
    .points.map(([z,v])=>[z/1000,v])});
  return ['Symmetric and antisymmetric fields in the finite waveguide','Position z (µm)','Normalized '+component,
    [curve(row.n_S,blue,false),curve(row.n_A,orange,true)],
    stack.map(a=>({...a,thickness:a.thickness/1000}))];
}

function detail(s){
  const split=Math.abs(s.n_S-s.n_A);
  const check=s.in_reference_gaps==null?'The two periodic reference gaps could not both be resolved.':
    s.in_reference_gaps?'Both modes lie in the first gap of both periodic reference crystals.':
    'At least one mode lies outside a periodic reference gap. Treat this as a spatially concentrated pair and check the fields before using a two-mode description.';
  return `<p>Symmetric (solid blue) and antisymmetric (dashed orange) modes have a splitting of ${fmt(split<.001?split*1e6:split)}${split<.001?' × 10⁻⁶':''} in effective index. Shading marks the films.</p>
    <p>The estimated coupling length is ${fmt(s.L_est_um)} µm. The finite calculation gives <strong>${fmt(s.L_TMM_um)} µm</strong> and |κ| = ${fmt(s.kappa_TMM_per_m)} m⁻¹.</p><p class="hint">${check}</p>`;
}

function report(r,o,plot){
  const first=r.rows[0],all=r.rows.filter(s=>s.status!=='Estimate only');
  const valid=all.filter(s=>s.status==='Resolved').sort((a,b)=>a.L_TMM_um-b.L_TMM_um);
  const best=valid.find(s=>s.order===r.best),short=valid[0],long=valid.at(-1);
  const fraction=`We checked ${r.checked} of ${r.rows.length} mirror-symmetric orders with finite TMM and resolved ${r.count} edge pairs.`;
  const shortlist=r.checked<r.rows.length?' For this large search, we checked the 200 predictions nearest the objective and up to 33 more across the range. An unchecked order may fit better.':'';
  const key=`<p>Each order uses ${o.n} dimers and spans ${fmt(first.width_nm/1000)} µm, including both end half-spacers. Reading from left to right, <strong>n</strong> denotes ${fmt(o.thin)} nm and <strong>w</strong> denotes ${fmt(o.wide)} nm. Every sequence has the same isolated dimer index ${fmt(first.isolated_neff)} at ${fmt(o.lambda)} nm.</p>`;
  const title=o.target?'Closest verified length':'Shortest verified length';
  const note=o.target?` The target is ${fmt(o.target)} µm.`:'';
  const main=best?`<section class="target-result"><h2>${title} is ${fmt(best.L_TMM_um)} µm</h2>
    <p>Order <strong>${best.order}</strong> gives this result.${note} ${fraction}${shortlist}</p>${key}</section>`:
    `<section class="target-result"><h2>No edge pair passed the finite checks</h2><p>${fraction}${shortlist} See the table for each reason. For unresolved splitting try fewer dimers. For weak localization try narrower spacers.</p>${key}</section>`;
  const compare=valid.length<2?'':`<section><h2>How much can the order change the coupling length?</h2>
    <div class="plot-grid"><div><h3>Shortest verified length</h3>${layout(o,short)}</div>
    <div><h3>Longest verified length</h3>${layout(o,long)}</div></div>
    <p>With the same total spacer thickness, moving the narrow spacers towards the ends shortens the predicted coupling length. Moving them towards the centre lengthens it. The diagrams show the extremes found by finite TMM.</p>
    <p class="hint">Blue marks the films. Orange marks wide internal spacers. All spacers have the same refractive index.</p></section>`;
  const ranks=valid.slice().sort((a,b)=>a.log_H-b.log_H);
  const chart=valid.length<2?'':`<section><h2>Predicted and calculated coupling lengths</h2>
    ${plot('Coupling length for each resolved mirror order','Order ranked by predicted length','Coupling length (µm)',[
      {data:ranks.map((s,i)=>[i+1,s.L_est_um]),color:blue,dash:true,dots:true},
      {data:ranks.map((s,i)=>[i+1,s.L_TMM_um]),color:orange,pointsOnly:true}
    ])}<p class="hint">The blue dashed line joins analytical estimates. Orange dots give the finite TMM result. The largest relative error in |κ| over these pairs is ${fmt(Math.max(...valid.map(s=>Math.abs(s.kappa_error_percent))))}%.</p></section>`;
  const inspect=best?`<section><h2>Inspect the finite modes</h2>
    <label>Internal spacers, ordered by calculated coupling length
    <select id="ordInspect">${valid.map(s=>`<option value="${s.order}" ${s===best?'selected':''}>${s.order} (${fmt(s.L_TMM_um)} µm)</option>`).join('')}</select></label>
    <div id="ordField">${plot(...fieldPlot(o,best))}</div><div id="ordDetail">${detail(best)}</div></section>`:'';
  return main+compare+inspect+chart+`<section>
    <details class="mode-criteria"><summary>All orders checked with finite TMM</summary>
      ${table(['Order','Predicted L (µm)','TMM L (µm)','TMM |κ| (m⁻¹)','Status'],
        all.map(s=>[s.order,fmt(s.L_est_um),fmt(s.L_TMM_um),fmt(s.kappa_TMM_per_m),s.status]))}
      <p>The CSV includes every analytical prediction. Orders omitted from finite TMM are marked “Estimate only”.</p>
    </details>
    <details class="mode-criteria"><summary>Which modes qualify as an edge pair?</summary>
      <p>We restrict both spacer widths to values below d₃ so that the isolated reference decays after each dimer. With matched cladding, the end half-spacers simply set the reference planes.</p>
      <p>In the finite guide we take modes N and N + 1 in decreasing order of effective index. Their parities are opposite. We require both guided indices to bracket the first dimer resonance, a splitting above 10⁻¹² and matched fields at the centre.</p>
      <p>For each profile we also require more integrated squared field in the two outer quarters than in the middle half, measured from the first film to the last. An aperiodic stack has no unique bulk bandgap. As a separate diagnostic, we check the first gaps of the two periodic crystals obtained by using only narrow or only wide spacers.</p>
      <p>For a resolved pair, |κ| = π|n<sub>S</sub> − n<sub>A</sub>|/λ. The coupling length assumes excitation of just these two modes in a lossless, symmetric waveguide. Other guided modes can affect a launched field.</p>
    </details>${derivation()}</section>`;
}

function bind(host,r,o,choose,updatePlot){
  const select=host.querySelector('#ordInspect');
  if(!select)return;
  select.onchange=()=>{
    const row=r.rows.find(s=>s.order===select.value);
    updatePlot(host.querySelector('#ordField .design-chart'),...fieldPlot(o,row));
    host.querySelector('#ordDetail').innerHTML=detail(row);
  };
}

export const orderingTool={
  title:'Set coupling by reordering spacers',step:'Spacer order',scope:'uniform',skipMode:true,
  description:'Keep the same films, spacer widths and footprint. Find the mirror-symmetric order closest to a target coupling length.',
  hint:'The dimer sets the isolated resonance. The sequence of spacers changes the splitting between opposite edges.',
  method:[
    'We solve the first dimer resonance with matched cladding.',
    'For each mirror-symmetric order, we estimate coupling from field ratios between all pairs of dimers.',
    'We solve the finite waveguide and use the symmetric and antisymmetric fields to check localization and the coupling length.'
  ],
  route:[
    {title:'Dimer and termination',hint:'The cladding matches the spacers. Only the two end half-spacers use d₁/2. We choose the internal widths in the next step.',parts:['operating','materials','layers']},
    {title:'Reorder the internal spacers',hint:'We use N − 1 internal spacers of two widths, both below d₃. For odd N, each width must occur an even number of times. Set the target to zero for the shortest coupling length.',parts:['all']}
  ],
  fields:input('ordCount','Number of dimers N',3,40,9,1)+input('ordThinCount','Number of narrow spacers',1,38,4,1)+
    input('ordThin','Narrow spacer (nm)',10,800,55)+input('ordWide','Wide spacer (nm)',10,800,145)+
    input('ordTarget','Target coupling length (µm)',0,null,0),
  defaults:({p})=>({ordThin:Math.max(10,Math.round(3*p.d3/11)),ordWide:Math.round(8*p.d3/11)}),
  read:()=>({n:value('ordCount'),thinCount:value('ordThinCount'),thin:value('ordThin'),wide:value('ordWide'),target:value('ordTarget')}),
  run:orderSpacers,report,bind
};
