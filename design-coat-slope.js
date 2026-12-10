import {act,layer,period,tau,weight} from './physics.js?v=9';
import {dimerRoot} from './design-dimer.js?v=36';
import {coatingSolutions,coatedRoot,matchedEdge} from './design-coating.js?v=37';
import {atWavelength} from './design-materials.js?v=45';
import {fmt,input,table,value} from './design-toolkit.js?v=34';
import {axes} from './diagram.js?v=1';

const offsets=[-2,-1,0,1,2],blue='#0072b2',orange='#af4b00';
const valid=a=>a.every(Number.isFinite);
const first=([a,b,,d,e],h)=>(a-8*b+8*d-e)/(12*h);
const second=([a,b,c,d,e],h)=>(-(a-c)+16*(b-c)+16*(d-c)-(e-c))/(12*h*h);

// Evaluate the coating at the *target* dimer index. The normalized determinant
// of the two boundary states stays finite even at a node of the scalar field.
function residual(p,l,n,t,index){
  if(!(index>0&&n>Math.max(p.nc,p.nl)))return NaN;
  const u=weight(p,p.nc)*Math.sqrt(n*n-p.nc*p.nc);
  const v=weight(p,p.nl)*Math.sqrt(n*n-p.nl*p.nl);
  const [a,b]=act(layer(p,index,t/l,1,n),[1,tau*u]);
  return (b/tau-v*a)/(Math.hypot(a,b/tau)*Math.hypot(1,v));
}

function reference(o,l){
  const p=atWavelength(o.p,l,o.material),n=dimerRoot(p,l,1)?.neff;
  return {p,l,n:n>Math.max(p.nc,p.nl)?n:null};
}

// Differentiate in micrometres. Evaluating F along the tangent supplies
// F_ll + 2 F_ln n' + F_nn (n')² without subtracting three large partials.
function coefficients(o,film){
  const h=o.lambda*.0005,dk=.0001*film.index;
  const refs=offsets.map(i=>reference(o,o.lambda+i*h));
  if(refs.some(r=>r.n==null))throw Error('The target reaches cutoff within the derivative interval. Move the centre wavelength.');
  const F=({p,l,n},k)=>residual(p,l,n,film.t,k);
  const Fn=first(offsets.map(i=>F(refs[2],film.index+i*dk)),dk);
  if(!(Math.abs(Fn)>1e-8))throw Error('The boundary condition is insensitive to the coating index here. Choose another coating index or thickness branch.');
  const dl=h/1000;
  const slope=-first(refs.map(r=>F(r,film.index)),dl)/Fn;
  const curvature=-second(refs.map((r,j)=>F(r,film.index+offsets[j]*dl*slope)),dl)/Fn;
  if(!valid([slope,curvature])||Math.abs(F(refs[2],film.index))>1e-8)
    throw Error('The local coating expansion could not be resolved. Choose another thickness branch.');
  return {slope,curvature};
}

function edgeIndex(p,l,edge,film){
  if(!edge||!(film.index>0))return null;
  const lo=Math.max(edge.low,p.nc)+1e-11,hi=edge.high-1e-11;
  return hi>lo?coatedRoot({lo,hi,p,lambda:l,f:period(p)/l},film):null;
}

export function designCoatSlope(o){
  const {p,lambda,index,branch,other,span}=o;
  if(p.linked||Math.abs(p.nc-p.nl)<1e-10)throw Error('Use an independent cladding index that differs from the spacer index. A matched cladding already supports the target without a coating.');
  if(!(p.d1<p.d3&&other>=10&&other<p.d3&&Math.abs(p.d1-other)>1e-7))
    throw Error('Choose two different spacer thicknesses below d₃ so the matched field decays into both crystals.');
  if(!(span>0&&span<1.9*lambda&&index>0&&index<=6&&Number.isInteger(branch)&&branch>=1&&branch<=20))
    throw Error('Check the coating index, thickness order and wavelength span.');
  const centre=reference(o,lambda);
  if(centre.n==null)throw Error('At the centre wavelength the first dimer resonance must lie above both the spacer and cladding indices.');
  const films=coatingSolutions(centre.p,lambda,centre.n,index,0,5000),film=films[branch-1];
  if(!film)throw Error('Found '+films.length+' positive matching thicknesses up to 5000 nm. Try another index or a lower thickness order.');
  const {slope,curvature}=coefficients(o,film);
  const sample=l=>{
    const {p:q,n}=reference(o,l),x=(l-lambda)/1000,k=index+slope*x+.5*curvature*x*x;
    const row={lambda_nm:l,polarization:q.pol,material:o.material??'constant',n_film:q.nh,n_spacer:q.nl,n_cladding:q.nc,
      d2_nm:p.d2,d3_nm:p.d3,d1_A_nm:p.d1,d1_B_nm:other,t_nm:film.t,order:branch,
      n_constant:index,n_quadratic:k,slope_per_um:slope,curvature_per_um2:curvature,target:n};
    for(const [model,ni] of [['constant',index],['quadratic',k]]){
      const e=residual(q,l,n,film.t,ni);
      row['mismatch_'+model]=Number.isFinite(e)?e:null;
    }
    for(const [id,d1] of [['A',p.d1],['B',other]]){
      const cell={...q,d1},edge=n!=null?matchedEdge(cell,l,1):null;
      for(const [model,ni] of [['constant',index],['quadratic',k]]){
        const ne=edgeIndex(cell,l,edge,{...film,index:ni}),key=model+'_'+id;
        row[key]=ne;
        row['shift_'+key]=ne==null?null:ne-n;
      }
    }
    return row;
  };
  const keys=['target','constant_A','constant_B','quadratic_A','quadratic_B'];
  const rows=Array.from({length:41},(_,i)=>{
    const l=lambda+(i-20)*span/40,h=l*.0005,stencil=offsets.map(j=>sample(l+j*h)),row=stencil[2];
    for(const key of keys){
      const ns=stencil.map(r=>r[key]);
      row['ng_'+key]=valid(ns)?ns[2]-l*first(ns,h):null;
      row['D_'+key]=valid(ns)?-l*1e13/299792458*second(ns,h):null;
      if(key!=='target')row['delta_D_'+key]=valid([row.D_target,row['D_'+key]])?row['D_'+key]-row.D_target:null;
    }
    return row;
  });
  const centreModes=keys.map(key=>{
    const m=rows[20];
    if(!valid([m[key],m['ng_'+key],m['D_'+key]])||Math.abs(m[key]-centre.n)>1e-7)
      throw Error('The transfer matrices could not track a guided mode on this coating branch near the centre. Try another thickness or increase the gap by reducing the spacers.');
    return {key,neff:m[key],ng:m['ng_'+key],D:m['D_'+key]};
  });
  const target=centreModes[0];
  const worst=key=>Math.max(...centreModes.slice(3).map(m=>Math.abs(m[key]-target[key])));
  if(worst('ng')>1e-5||worst('D')>.001)
    throw Error('The direct mode derivatives do not confirm the requested local match. Move farther from cutoff or choose a thinner coating.');
  return {p,lambda,film,other,slope,curvature,rows,centreModes};
}

const eq=tex=>'<div class="wind-equation">'+(globalThis.katex?.renderToString(tex,{displayMode:true})??tex)+'</div>';
function derivation(){
  return '<details class="mode-criteria"><summary>How can one coating match the index, group index and dispersion?</summary>'+
    '<p>At each wavelength we calculate the dimer index n<sub>e</sub> for matched cladding. For the actual cladding we launch its decaying solution into the coating. At the first spacer the transmitted field must have the same weighted derivative-to-field ratio as the matched solution.</p>'+
    eq(String.raw`u_j=s_j\sqrt{n_e^2-n_j^2},\qquad (a,b)^T=T_f(t)(1,u_c)^T,\qquad F=b-u_\ell a.`)+
    '<p>The state contains the scalar field and its transverse derivative multiplied by s/k₀. We use s = 1 for E<sub>x</sub> and s = 1/n² for H<sub>x</sub>. Subscripts c, ℓ and f denote the cladding, spacer and coating. Normalizing F by the two field norms gives the dimensionless mismatch plotted above and leaves its zeros unchanged.</p>'+
    '<p>First we choose a positive thickness t that makes F vanish at the centre. For a propagating transverse wave in the coating, its phase obeys</p>'+
    eq(String.raw`q^2=n_f^2-n_e^2,\qquad \tan(k_0qt)=\frac{q(u_c-u_\ell)}{s_f q^2+u_cu_\ell/s_f}.`)+
    '<p>We use the equivalent hyperbolic relation for an evanescent wave and the linear limit at q = 0. Next we keep t fixed and require F and its first two total wavelength derivatives to vanish. The partial derivative with respect to wavelength includes the dimer resonance and the material dispersion of the stack.</p>'+
    eq(String.raw`n_f'=-F_\lambda/F_n,\qquad n_f''=-\frac{F_{\lambda\lambda}+2F_{\lambda n}n_f'+F_{nn}(n_f')^2}{F_n}.`)+
    '<p>Here n denotes the coating index. For a simple guided root with F<sub>n</sub> ≠ 0, the resulting quadratic material law reproduces the matched boundary through second order. The same relation holds for any spacer that keeps this isolated branch localized. We evaluate the derivatives numerically and independently solve the coated edge with transfer matrices.</p>'+
    eq(String.raw`n_g=n_{\rm eff}-\lambda n_{\rm eff}',\qquad D=-\frac{\lambda}{c}n_{\rm eff}''.`)+
    '<p>At each wavelength the five derivative samples are separated by 0.05% of that wavelength. All layers are lossless and isotropic. The exterior index is fixed. A physical implementation requires measured optical constants, including absorption, over the intended band.</p></details>';
}

function sketch(r){
  const {p,film}=r;
  return '<svg class="topology-cell" viewBox="0 0 402 137" role="img" aria-label="Cladding, coating, half spacer and first dimer. Schematic, with propagation along y.">'+
    '<rect x="14" y="46" width="374" height="43" fill="#dbeaf6"/><rect x="14" y="46" width="80" height="43" fill="#f3f5f7"/>'+
    '<rect x="94" y="46" width="60" height="43" fill="#f4c38b"/><path d="M230 46v43h32V46zm84 0v43h32V46z" fill="#25587f"/>'+
    '<g font-size="15" text-anchor="middle" fill="#203549"><text x="54" y="72">Cladding</text><text x="124" y="72">Film</text><text x="192" y="72">d₁/2</text><text x="288" y="72">d₃</text>'+
    '<text x="124" y="30">Coating</text><text x="288" y="30">First dimer</text><text x="124" y="113">'+fmt(film.t)+' nm</text><text x="288" y="113">n = '+fmt(p.nh)+'</text></g>'+
    '<path d="M94 41v53m60 -53v53" stroke="#984500" stroke-width="1.5"/>'+axes(360,116,.85)+'</svg>';
}

function report(r,o,plot){
  const {film,slope,curvature,rows,p,other,lambda,centreModes}=r;
  const labels=['Matched cladding','Constant, A','Constant, B','Quadratic, A','Quadratic, B'];
  const ref=centreModes[0];
  const diff=x=>Math.abs(x)<1e-6?'≈ 0':fmt(x);
  const pair=(title,y,a,b)=>'<div><h3>'+title+'</h3>'+plot(title,'Wavelength (nm)',y,[
    {color:blue,data:rows.map(r=>[r.lambda_nm,r[a]])},
    {color:orange,dash:true,data:rows.map(r=>[r.lambda_nm,r[b]])}
  ])+'</div>';
  const missing=rows.filter(s=>['constant_A','constant_B','quadratic_A','quadratic_B'].some(k=>s['delta_D_'+k]==null)).length;
  return '<section class="target-result"><h2>Required coating dispersion at '+fmt(lambda)+' nm</h2>'+
    '<div class="plot-grid"><div><p>A <strong>'+fmt(film.t)+' nm</strong> coating with centre index <strong>'+fmt(film.index)+'</strong> restores the isolated edge index. To recover the group index and dispersion as well, the coating needs the following local wavelength dependence.</p>'+
    table(['Coating property','Required value'],[['Index slope (µm⁻¹)',fmt(slope)],['Index curvature (µm⁻²)',fmt(curvature)]])+
    eq(String.raw`n_f(\lambda)=n_{f,0}+n'_{f,0}\Delta\lambda+\tfrac12 n''_{f,0}\Delta\lambda^2`)+
    '<p class="hint">Here Δλ is the wavelength offset from '+fmt(lambda)+' nm, expressed in micrometres.</p>'+
    '<p class="hint">This is a material specification. The quadratic curve describes an ideal target.</p></div><div>'+sketch(r)+'<p class="hint">Schematic. The crystal repeats to the right. The cladding index stays at '+fmt(p.nc)+'.</p></div></div>'+
    (slope>0?'<p><strong>Physical limitation.</strong> The required index increases with wavelength. For a passive, homogeneous, local, nonmagnetic dielectric with positive index, this conflicts with normal dispersion in a strictly transparent interval. A lossy candidate would require a complex-index calculation. See <a href="https://doi.org/10.1002/adma.202103946">Shim, Monticone and Miller</a> on dispersion constraints.</p>':
      '<p>The slope alone cannot establish feasibility. Check the index, curvature and absorption of any candidate material over the band.</p>')+'</section>'+
    '<section><h2>Does the same coating work for two spacings?</h2>'+
    '<p>We solve the coated edge for A (d₁ = '+fmt(p.d1)+' nm) and B (d₁ = '+fmt(other)+' nm). Both coatings have the same thickness and centre index. The quadratic coating also has the slope and curvature above.</p>'+
    table(['At '+fmt(lambda)+' nm','n<sub>eff</sub>','Group index','D [fs/(nm cm)]','ΔD from reference'],
      centreModes.map((m,i)=>[labels[i],fmt(m.neff),fmt(m.ng),diff(m.D),i?diff(m.D-ref.D):'—']))+
    '<p>The quadratic coating recovers the first two wavelength derivatives locally. Higher derivatives can still differ, so the two spacings may give different effective indices away from the centre.</p>'+
    '<p class="study-key"><span>Constant coating</span><span>Quadratic coating</span></p><div class="plot-grid">'+
    pair('Coating index','Refractive index','n_constant','n_quadratic')+
    pair('Boundary matching at the dimer index','Normalized mismatch','mismatch_constant','mismatch_quadratic')+
    pair('Index shift for spacing A','Δn_eff','shift_constant_A','shift_quadratic_A')+
    pair('Index shift for spacing B','Δn_eff','shift_constant_B','shift_quadratic_B')+
    pair('Dispersion shift for spacing A','ΔD [fs/(nm cm)]','delta_D_constant_A','delta_D_quadratic_A')+
    pair('Dispersion shift for spacing B','ΔD [fs/(nm cm)]','delta_D_constant_B','delta_D_quadratic_B')+'</div>'+
    '<p class="hint">Each shift is relative to the matched-cladding result at the same wavelength. Vertical scales can differ. Dispersion magnitudes below 10⁻⁶ fs/(nm cm) in the table are shown as approximately zero.</p>'+
    (missing?'<p>At '+missing+' of '+rows.length+' wavelengths at least one branch was unavailable. Gaps in the curves indicate missing data, including loss of guidance or an invalid local material expansion.</p>':'')+
    derivation()+'</section>';
}

export const coatSlopeTool={
  title:'Design the dispersion of a matching coating',step:'Coating dispersion',scope:'uniform',skipMode:true,
  description:'Find the coating thickness, index slope and curvature that recover the dimer spectrum through second order.',
  hint:'The cladding has a fixed index. We place one coating between it and the first half-spacer.',
  method:[
    'We use the first dimer resonance as the target and calculate the allowed coating thicknesses at the centre wavelength.',
    'We differentiate the boundary matching condition to find the required coating dispersion at fixed thickness.',
    'We solve the coated edge for two spacings and compare the result with a coating of constant index.'
  ],
  route:[
    {title:'Crystal and exterior',hint:'Choose an exterior index different from the spacer index and below the first dimer resonance. The crystal extends indefinitely to the right. Use d₁ < d₃.',parts:['operating','materials','layers']},
    {title:'Coating and test band',hint:'Set the coating index at the centre wavelength. We rank positive thickness solutions up to 5000 nm from thinnest to thickest. The second spacer tests the same coating on a different crystal.',parts:['all']}
  ],
  fields:input('csIndex','Coating index at the centre',.1,6)+input('csBranch','Thickness solution',1,20,1,1)+
    input('csOther','Second intercell spacing (nm)',10,800)+input('csSpan','Full wavelength span (nm)',.01),
  defaults:({p,lambda})=>({csIndex:p.nh,csOther:(p.d1+p.d3)/2,csSpan:.04*lambda}),
  read:()=>({index:value('csIndex'),branch:value('csBranch'),other:value('csOther'),span:value('csSpan')}),
  run:designCoatSlope,report
};
