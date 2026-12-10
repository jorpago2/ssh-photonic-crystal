import {fmt,table} from './design-toolkit.js?v=34';
import {isolatedJunction} from './design-boundary-search.js?v=37';
import {isolatedCoating} from './design-coating.js?v=37';
import {coatingReport} from './design-boundary-tools.js?v=37';
import {isolatedPenetration} from './design-cutoff-target.js?v=37';

const blue='#0072b2',orange='#b95200',grey='#536271';
const index='n<sub>eff</sub>';
const marker=(x,y)=>({data:[[x,y]],pointsOnly:true,continuous:true,color:orange});
const curve=data=>({data,color:blue});

export function boundaryStage(o){
  const {p,lambda}=o;
  const common={polarization:p.pol,n_film:p.nh,n_spacer:p.nl,d2_nm:p.d2,d3_nm:p.d3};
  if(o.task==='topoInterface'){
    const data=isolatedJunction(o);
    const rows=data.scan.map(r=>({...common,lambda_nm:lambda,left_d1_nm:r.d1,
      junction_gap_nm:(r.d1+p.d3)/2,n_eff:r.neff,left_decay_um:r.leftDepth,
      right_decay_um:r.rightDepth,selected:r.d1===data.p.d1}));
    return {data,rows};
  }
  if(o.task==='cutoffDesign'){
    const data=isolatedPenetration(o);
    const rows=data.ratios.map(r=>({...common,n_cladding:p.nc,gap:data.order,d1_nm:data.p.d1,
      lambda_nm:r.lambda,n_eff:r.neff,amplitude_ratio:r.value,
      target_lambda_nm:o.localLambda,target_ratio:o.ratioTarget}));
    return {data,rows};
  }
  if(!['coating','broadCoating'].includes(o.task))throw Error('Choose a boundary design.');
  const broad=o.task==='broadCoating',data=isolatedCoating(o,broad);
  if(data.noDesign)throw Error(data.reason);
  const {best,bare,sweep}=data;
  const film={...common,n_cladding:p.nc,gap:o.order,n_coating:best.film.index,coating_nm:best.film.t};
  const rows=broad?best.rows.map((r,i)=>({...film,d1_nm:p.d1,delta_nm:o.delta,lambda_nm:r.lambda,
    matched_n_eff:r.ideal,bare_n_eff:bare.rows[i].centre,coated_n_eff:r.centre,
    coated_n_minus:r.minus,coated_n_plus:r.plus,bare_sensitivity_per_nm:bare.rows[i].sensitivity,
    coated_sensitivity_per_nm:r.sensitivity}))
    :sweep.map(r=>({...film,lambda_nm:lambda,d1_nm:r.d1,matched_n_eff:data.edge.neff,
      bare_n_eff:r.raw,coated_n_eff:r.coated,coated_amplitude_ratio:r.ratio}));
  return {data,rows};
}

function junctionReport(o,r,plot){
  const {p,ideal,left,right}=r;
  const domain=(name,gap,a,b,ratio)=>[name,fmt(a),fmt(b),gap.zak,fmt(ratio)];
  const response=r.scan.map(s=>[s.d1,s.leftDepth==null?null:Math.max(s.leftDepth,s.rightDepth)]);
  return `<section class="target-result"><h2>Junction between two semi-infinite crystals</h2>
    <p class="result-line">At ${fmt(o.lambda)} nm, a left spacer of <strong>${fmt(p.d1)} nm</strong> gives the shortest sampled 1/e amplitude length of <strong>${fmt(r.depth)} µm</strong>.</p>
    <p>The two half-spacers meet in a gap of ${fmt((p.d1+p.d3)/2)} nm. Matching the tangential fields there gives
    ${index} = ${fmt(ideal.neff)} inside the common first gap (${fmt(r.low)} &lt; ${index} &lt; ${fmt(r.high)}).</p>
    ${table(['Domain','Spacer (nm)','Internal gap (nm)','Zak phase','Amplitude ratio away from junction'],[
      domain('Left',left,p.d1,p.d3,ideal.leftFactor),domain('Right',right,p.d3,p.d1,ideal.rightFactor)
    ])}
    <p>The domains differ by a half-period translation. Their first bands have opposite Zak phases when we use each cell centre as the origin. Both amplitude ratios are below one, so the matched field decays on both sides.</p>
    ${o.lo===o.hi?'':plot('Decay away from the junction','Left spacer thickness (nm)','Amplitude decay length (µm)',[
      curve(response),marker(p.d1,r.depth)
    ])}
    <p class="hint">Only spacings that support a localized interface mode contribute to the search. No exterior cladding enters this calculation. In a finite device we test this spacing first, then maximize the power near the junction subject to guidance in the cladding.</p>
  </section>`;
}

function penetrationReport(o,r,plot){
  const m=r.localization,p=r.p,span=(p.d1+2*p.d2+p.d3)/1000;
  const series=r.ratios.map(s=>[s.lambda,s.value]);
  return `<section class="target-result"><h2>Penetration threshold in gap ${r.order}</h2>
    <p class="result-line">A spacer of <strong>${fmt(p.d1)} nm</strong> gives |ζ| = ${fmt(m.ratio)} at ${fmt(r.localLambda)} nm.
    The amplitude falls to 1/e over ${fmt(m.depth)} periods (${fmt(span*m.depth)} µm).</p>
    <p>At the threshold, ${index} = ${fmt(r.threshold.neff)}.
    As wavelength increases, the amplitude ratio ${m.increasing?'rises':'falls'} through the dashed target line.
    The field still decays into the crystal at this point. Loss of exponential localization would require |ζ| = 1.</p>
    ${plot('Single-edge penetration threshold','Wavelength λ (nm)','Amplitude ratio |ζ|',[
      {data:[[series[0][0],o.ratioTarget],[series.at(-1)[0],o.ratioTarget]],color:grey,dash:true},
      curve(series),marker(r.localLambda,m.ratio)
    ])}
    <p>${m.matchedLaw?'With matched cladding, the spacer follows d₁ = d₃ + ln|ζ|/γ, where γ is the transverse decay constant in the spacer. We check the resulting field ratio on both sides of the target wavelength.':
      'We solve the field matching condition at the actual cladding and vary the spacer until the amplitude ratio crosses the target.'}</p>
    <p class="hint">${r.operating?`At the operating wavelength of ${fmt(o.lambda)} nm, the isolated edge has ${index} = ${fmt(r.operating.neff)}. The finite calculation keeps this spacer and checks a guided branch in the same gap.`:
      `No isolated edge was found in this gap at the operating wavelength of ${fmt(o.lambda)} nm. To continue with a finite branch, choose an operating wavelength where the isolated edge exists.`} A cladding light-line cutoff requires a separate guidance calculation.</p>
  </section>`;
}

export function boundaryStageReport(o,result,plot){
  if(o.task==='topoInterface')return junctionReport(o,result.data,plot);
  if(o.task==='cutoffDesign')return penetrationReport(o,result.data,plot);
  return coatingReport(result.data,o,plot);
}
