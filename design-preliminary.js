import {sampleIndices,dispersionNote} from './design-materials.js?v=54';
import {isolatedEdges,referenceSweep,sensitivities} from './design-reference.js?v=54';
import {interfaceEstimates} from './design-interface.js?v=1';
import {edgeStart} from './design-edge-start.js?v=54';
import {penetration} from './design-edge-tools.js?v=54';
import {dimerRoot,dimerRoots} from './design-dimer.js?v=54';
import {grid,edgeAt,edgeStencil,curvature} from './design-pair.js?v=54';
import {period} from './physics.js?v=9';
import {fmt,table} from './design-toolkit.js?v=34';
import {envelopes,pairs} from './design-model-routes.js?v=54';
import {envelopeStage,envelopeStageReport} from './design-envelope-stage.js?v=54';
import {boundaryStage,boundaryStageReport} from './design-boundary-stage.js?v=54';

const boundary=['topoInterface','coating','broadCoating','cutoffDesign'];
const decay=(p,e)=>-period(p)/1000/Math.log(Math.abs(e.factor));
// This branch must exist at the threshold wavelength. At the operating
// wavelength it is needed only if the user later adds a second boundary.
const cutoffs=o=>edgeStart({...o,task:'penetration',lambda:o.localLambda,widths:[o.d1min,o.d1max]}).choices;
export function preliminaryChoices(o){
  if(envelopes.includes(o.task)){
    if(Math.abs(o.p.nc-o.p.nl)>1e-8)throw Error('The single-edge envelope requires equal cladding and spacer indices. For an unmatched apodized stack, start from the finite waveguide.');
    return dimerRoots(o.p,o.lambda);
  }
  if(pairs.includes(o.task))return edgeStart(o).choices;
  if(o.task==='cutoffDesign')return cutoffs(o);
  if(boundary.includes(o.task)||o.task==='interface')return [null];
  return isolatedEdges(o.p,o.lambda);
}

export function preliminaryResult(o,choice){
  const {task,p,lambda}=o,order=choice?.order??o.order;
  if(envelopes.includes(task))return envelopeStage({...o,estimate:choice});
  if(boundary.includes(task))return boundaryStage({...o,estimate:choice,order});
  if(task==='interface'){
    const rows=interfaceEstimates(p,lambda,o).map(e=>({gap:e.order,neff:e.neff,
      d1_nm:p.d1,junction:o.interfaceKind,defect_gap_nm:o.interfaceKind==='defect'?o.defect:null,
      left_ratio:Math.abs(e.leftFactor),right_ratio:Math.abs(e.rightFactor)}));
    return {data:{},rows};
  }
  if(task==='dispersion'||task==='cutoff'){
    if(!(o.start>0&&o.start<o.end&&o.start<=lambda&&lambda<=o.end&&Number.isInteger(o.points)&&o.points>=5))
      throw Error('Include the operating wavelength and use at least five equally spaced samples.');
    const waves=grid(o.start,o.end,o.points);
    const rows=referenceSweep(p,lambda,order,waves).map(r=>({
      d1_nm:p.d1,n_cladding:sampleIndices(p,r.lambda).nc,lambda_nm:r.lambda,neff:r.neff,group_index:r.ng,D_fs_per_nm_cm:r.D,amplitude_ratio:r.ratio,
      decay_um:r.ratio>0?-period(p)/1000/Math.log(r.ratio):null,
      above_cladding:r.neff==null?null:r.neff>sampleIndices(p,r.lambda).nc}));
    if(!rows.some(r=>r.neff!=null))throw Error('The selected branch was unavailable on the wavelength grid. Narrow the sweep or add more samples.');
    return {data:{},rows};
  }
  if(task==='disorder'){
    const rows=sensitivities(p,lambda,order,o.disorderKind).map(r=>({
      d1_nm:p.d1,n_cladding:p.nc,neff:choice.neff,parameter:r.key,shift_for_one_percent:r.shift}));
    return {data:{},rows};
  }
  if(task==='minimum'){
    const D=curvature(lambda,edgeStencil(p,lambda,order).map(r=>r.e?.neff));
    return {data:{},rows:[{d1_nm:p.d1,n_cladding:p.nc,neff:choice.neff,D_fs_per_nm_cm:D,amplitude_ratio:Math.abs(choice.factor),decay_um:decay(p,choice)}]};
  }
  const ideal=task==='penetration'?penetration({...o,estimate:choice,even:true,p:{...p,d1:choice.d1}},true):null;
  if(task==='penetration'&&!ideal)throw Error('No decaying solution was found in the allowed spacer interval.');
  const samples=new Set([...grid(...o.widths,65),choice.d1]);
  if(ideal)samples.add(ideal.d);
  // For matched cladding use the dimer index whenever it describes the
  // selected gap. Otherwise tiny TMM roundoff looks like a spacer response
  // when the index axis is scaled to the data.
  const root=p.nc===p.nl?dimerRoot(p,lambda,order):null;
  const rows=[...samples].sort((a,b)=>a-b).map(d1=>{
    const q={...p,d1},e=edgeAt(q,lambda,order);
    const matched=e&&root&&d1<root.limit&&Math.abs(root.neff-e.neff)<1e-8;
    const row={d1_nm:d1,n_cladding:p.nc,neff:matched?root.neff:e?.neff??null,amplitude_ratio:e?Math.abs(e.factor):null,
      decay_um:e?decay(q,e):null,decay_periods:e?-1/Math.log(Math.abs(e.factor)):null};
    if(ideal)row.selected=d1===ideal.d;
    if(task==='couplingBand'){
      const short=edgeAt(q,lambda-o.width/2,order),long=edgeAt(q,lambda+o.width/2,order);
      row.short_wavelength_nm=lambda-o.width/2;
      row.long_wavelength_nm=lambda+o.width/2;
      row.short_decay_um=short?decay(q,short):null;
      row.long_decay_um=long?decay(q,long):null;
    }
    return row;
  });
  return {data:{ideal},rows};
}

const blue='#0072b2',orange='#b95200';
const graph=(plot,rows,x,y,title,xlabel,ylabel,extra=[])=>`<div><h3>${title}</h3>${plot(title,xlabel,ylabel,[
  {data:rows.map(r=>[r[x],r[y]]),color:blue,continuous:true,dots:rows.length<3},...extra])}</div>`;
export function preliminaryReport(o,result,choice,plot){
  const {task,p,lambda}=o,{rows,data}=result;
  if(envelopes.includes(task))return envelopeStageReport(o,result,plot);
  if(boundary.includes(task))return boundaryStageReport(o,result,plot);
  if(task==='interface')return `<section><h2>Modes decaying into both crystals</h2>${rows.length?
    table(['Gap','Effective index','Left amplitude ratio','Right amplitude ratio'],rows.map(r=>[r.gap,fmt(r.neff),fmt(r.left_ratio),fmt(r.right_ratio)])):
    '<p>No interface solution was found in the sampled gaps. A finite waveguide may still have guided modes at its outer edges.</p>'}
    <p>Each ratio measures the field magnitude one period farther from the junction. The two exterior boundaries enter only when we truncate the domains.</p></section>`;
  const heading=`<h2>Isolated edge in gap ${choice.order}</h2><p>${p.pol} polarization at ${fmt(lambda)} nm.</p>`;
  if(task==='disorder'){
    const labels={d1:'Spacer d₁',d2:'Film d₂',d3:'Dimer gap d₃',nh:'Film index',nl:'Spacer and gap index'};
    return `<section>${heading}<p>The unperturbed effective index is ${fmt(choice.neff)}.
      Each row gives the local sensitivity to one uniform change throughout the crystal, with the exterior index held fixed.</p>
      ${table(['Parameter','Estimated Δn<sub>eff</sub> for +1%'],rows.map(r=>[labels[r.parameter],fmt(r.shift_for_one_percent)]))}
      <p class="hint">A dash means the branch could not be followed on both sides of the nominal value. The optional finite calculation models independent errors in individual layers.</p></section>`;
  }
  if(task==='dispersion'||task==='cutoff'){
    const g=(y,title,label,extra)=>graph(plot,rows,'lambda_nm',y,title,'Wavelength (nm)',label,extra);
    const line={data:rows.map(r=>[r.lambda_nm,r.n_cladding]),color:orange,dash:true};
    return `<section>${heading}<div class="plot-grid">
      ${g('neff','Effective index','n_eff',[line])}${task==='cutoff'?g('amplitude_ratio','Decay per period','Amplitude ratio |ζ|'):g('D_fs_per_nm_cm','Dispersion','D [fs/(nm cm)]')}
      ${task==='cutoff'?g('decay_um','Penetration into the crystal','Amplitude decay length (µm)'):g('group_index','Group index','n_g')}
      </div><p>The dashed line marks the cladding index. Guidance requires n<sub>eff</sub> above this line. Localization into the crystal requires |ζ| below one. Losing the tracked branch alone does not identify which condition failed.</p>
      ${task==='dispersion'?'<p>We use five adjacent wavelength samples for the derivatives, so the first and last two points have no derivative. '+dispersionNote(p)+'</p>':''}</section>`;
  }
  if(task==='minimum'){
    const r=rows[0];
    return `<section>${heading}<p>The finite pair must approach n<sub>eff</sub> = ${fmt(r.neff)} within ${fmt(o.tolN)}.
      ${r.D_fs_per_nm_cm==null?'The branch could not be followed at all five wavelengths needed for dispersion.':
        'The isolated dispersion is '+fmt(r.D_fs_per_nm_cm)+' fs/(nm cm).'+(o.tolD?' Both finite modes must remain within '+fmt(o.tolD)+' fs/(nm cm) of this value.':'')}</p>
      ${plot('Field decay','Periods from the edge','Relative amplitude',[{data:grid(0,12,13).map(m=>[m,r.amplitude_ratio**m]),color:blue,dots:true}])}
      <p>The amplitude falls to 1/e over ${fmt(r.decay_um)} µm. We need the second edge to determine the minimum number of cells that satisfies the tolerance.</p></section>`;
  }
  const ideal=data.ideal,units=o.units==='cells'?'periods':'µm',key=o.units==='cells'?'decay_periods':'decay_um';
  const band=task==='couplingBand';
  const extra=ideal?[{data:[[o.widths[0],o.depth],[o.widths[1],o.depth]],color:orange,dash:true},
    {data:[[ideal.d,ideal.ideal]],color:orange,pointsOnly:true,continuous:true}]:band?[
      {data:rows.map(r=>[r.d1_nm,r.short_decay_um]),color:orange,dash:true},
      {data:rows.map(r=>[r.d1_nm,r.long_decay_um]),color:'#8050a0',pointsOnly:true,continuous:true}
    ]:[];
  return `<section>${heading}${ideal?`<p class="result-line">The closest spacer is <strong>${fmt(ideal.d)} nm</strong>. The amplitude falls to 1/e over ${fmt(ideal.ideal)} ${units}, compared with the requested ${fmt(o.depth)} ${units}. The isolated effective index is ${fmt(ideal.index)}.</p>`:
    '<p>The spacer controls how far the field extends towards the opposite edge. The transfer length depends on the splitting of the finite pair, which we calculate next.</p>'}
    <div class="plot-grid">${graph(plot,rows,'d1_nm',key,'Penetration depth','Spacer (nm)','Decay length ('+units+')',extra)}
    ${graph(plot,rows,'d1_nm','neff','Effective index','Spacer (nm)','n_eff')}</div>
    ${band?`<p>The decay plot shows the centre wavelength in blue, ${fmt(lambda-o.width/2)} nm as a dashed line and ${fmt(lambda+o.width/2)} nm as dots. The index plot uses the centre wavelength.</p>`:''}
    <p>We show only spacings where the isolated mode decays.${ideal?' The dashed line marks the target and the dot marks the selected spacer.':''}</p></section>`;
}
