import {input,value,visible,$,fmt,table,escapeText} from './design-toolkit.js?v=34';
import {designSpectrum} from './design-spectrum-core.js?v=37';
import {runSpectralFinite,stagedFiniteReport} from './design-spectrum-stage.js?v=37';
import {designCutoff} from './design-cutoff-target.js?v=37';

const units='fs/(nm cm)',blue='#0072b2',orange='#b95200';
const wavelength='Wavelength λ (nm)';
const mode='Choose the finite mode to retain. We follow its mode order and compare field profiles at equal fractions of the stack width.';
const first='If the selected mode has a matched isolated-edge reference, we first vary the dimer in that gap. Otherwise we search the finite waveguide directly.';
const second='We solve the selected finite branch with both boundaries and refine the film thickness and intracell gap. All spacers stay fixed.';
const note='<p class="hint">The material indices remain fixed. The search compares sampled geometries within your limits.</p>';
const common={scope:'identical',mode,run:o=>o.dimer?runSpectralFinite(o):designSpectrum(o),next:'dispersion'};
const dimensions='<h3 class="wide" id="specDimensions">Dimer dimensions</h3>'+
  input('specFilmLo','Minimum film d<sub>2</sub> (nm)',10,600,30)+
  input('specFilmHi','Maximum film d<sub>2</sub> (nm)',10,600,140)+
  input('specGapLo','Minimum gap d<sub>3</sub> (nm)',10,800,120)+
  input('specGapHi','Maximum gap d<sub>3</sub> (nm)',10,800,280);
const defaults=({p})=>({
  specFilmLo:Math.max(10,.3*p.d2),specFilmHi:Math.min(600,1.4*p.d2),
  specGapLo:Math.max(10,.6*p.d3),specGapHi:Math.min(800,1.4*p.d3)
});
function number(id){
  const x=value(id);
  if(!Number.isFinite(x))throw Error('Fill in each numerical target and search limit.');
  return x;
}
function bounds(){
  const d2min=number('specFilmLo'),d2max=number('specFilmHi'),d3min=number('specGapLo'),d3max=number('specGapHi');
  if(d2min<10||d2max>600||d3min<10||d3max>800||d2min>d2max||d3min>d3max)
    throw Error('Order the thickness limits and keep the film within 10–600 nm and the gap within 10–800 nm.');
  return {d2min,d2max,d3min,d3max};
}
const absent=r=>`<section><h2>No selectable design</h2><p>${escapeText(r.reason)}</p></section>`;
const line=rows=>({color:blue,data:rows.map(r=>[r.lambda,r.value])});
const level=(rows,y)=>({color:orange,dash:true,data:[[rows[0].lambda,y],[rows.at(-1).lambda,y]]});
function stages(r,label,metric,spacer=false){
  const row=(name,p,m)=>[name,...(spacer?[fmt(p.d1)]:[]),fmt(p.d2),fmt(p.d3),fmt(metric(m))];
  const rows=[];
  if(r.semi){
    rows.push(row('Isolated edge',r.semi.p,r.semi));
    rows.push(row('Same geometry, finite',r.semi.p,r.seed));
  }
  rows.push(row('Final finite mode',r.p,r.final));
  return table(['Model',...(spacer?['d₁ (nm)']:[]),'d₂ (nm)','d₃ (nm)',label],rows)+
    (r.reason?`<p class="hint">${escapeText(r.reason)}</p>`:'');
}
function indexTool(group){
  const name=group?'group index':'effective index',symbol=group?'n_g':'n_eff';
  return {...common,
    title:group?'Set the group index':'Set the effective index',
    description:group?'Choose the group delay per unit length by setting the group index.':'Set the phase accumulated per unit length at the operating wavelength.',
    step:group?'Group index target':'Effective index target',
    hint:group?'The group delay per unit length is the group index divided by the speed of light in vacuum.':'For a guided mode, choose an index between the cladding and film indices.',
    method:[first,second,group?
      'We calculate the group index from the wavelength derivative of the effective index. The material indices stay fixed.':
      'We compare the achieved effective index with the target and calculate the propagation constant at the operating wavelength.'],
    fields:input('specAim','Target '+name,0,null,group?3.4:2.55)+dimensions,
    defaults:g=>({...defaults(g),specAim:group?g.p.nh-.05*(g.p.nh-g.p.nc):(g.p.nh+g.p.nc)/2}),
    read({p}){
      const target=number('specAim');
      if(group?target<=0:!(target>p.nc&&target<p.nh))throw Error(group?'Enter a positive group index.':'The effective index must lie between the cladding and film indices.');
      return {...bounds(),target};
    },
    report(r,o,plot){
      if(r.noDesign)return absent(r);
      if(r.staged)return stagedFiniteReport(r,o,plot);
      const {value,error,rows}=r.final;
      const meaning=group?`The group delay is ${fmt(value/0.299792458)} ps/mm.`:
        `The propagation constant is ${fmt(2000*Math.PI*value/o.lambda)} rad/µm.`;
      return `<section><h2>Finite ${name} ${fmt(value)}</h2>
        <p>At ${fmt(o.lambda)} nm the target is ${fmt(o.target)} and the absolute difference is ${fmt(error)}. ${meaning}</p>
        ${stages(r,group?'Group index':'Effective index',m=>m?.value)}
        ${plot('Finite '+name,wavelength,symbol,[line(rows),level(rows,o.target)])}
        <p>The dashed line marks the target at ${fmt(o.lambda)} nm. The surrounding wavelengths show how the index varies.</p>${note}</section>`;
    }
  };
}

const bandwidth={
  ...common,title:'Maximize the dispersion bandwidth',step:'Usable bandwidth',
  description:'Find the widest continuous interval around the operating wavelength that meets a dispersion limit.',
  hint:'Set the target dispersion and the maximum deviation on either side. The search window is centred on the operating wavelength.',
  method:[first,second,'Starting at the operating wavelength, we extend the interval in both directions until dispersion leaves tolerance or the mode can no longer be followed.'],
  fields:input('specD','Target D ['+units+']',null,null,0)+input('specTol','Allowed deviation ± ['+units+']',0,null,3)+
    input('specWindow','Full search window (nm)',0,null,300)+dimensions,
  defaults:g=>({...defaults(g),specWindow:.3*g.lambda}),
  read({lambda}){
    const targetD=number('specD'),tolerance=number('specTol'),window=number('specWindow');
    if(tolerance<=0||window<=0||window>=2*lambda)throw Error('Use a positive tolerance and a search window with positive wavelengths.');
    return {...bounds(),targetD,tolerance,window};
  },
  report(r,o,plot){
    if(r.noDesign)return absent(r);
    if(r.staged)return stagedFiniteReport(r,o,plot);
    const {width,low,high,rows,centre}=r.final;
    const clipped=low===rows[0].lambda||high===rows.at(-1).lambda;
    return `<section><h2>${width>0?fmt(width)+' nm of usable bandwidth':'No usable interval found'}</h2>
      <p>${width>0?'The interval extends from '+fmt(low)+' to '+fmt(high)+' nm. ':''}At ${fmt(o.lambda)} nm, D = ${fmt(centre)} ${units}. The allowed range is ${fmt(o.targetD)} ± ${fmt(o.tolerance)} ${units}.</p>
      ${clipped?'<p>The interval reaches the search window boundary. A wider window may reveal additional bandwidth.</p>':''}
      ${stages(r,'Bandwidth (nm)',m=>m?.width)}
      ${plot('Dispersion tolerance',wavelength,'D (fs nm⁻¹ cm⁻¹)',[line(rows),level(rows,o.targetD-o.tolerance),level(rows,o.targetD+o.tolerance)])}
      <p>The dashed lines bound the accepted range. We search at nine wavelengths and check the leading finite designs at 65. We interpolate threshold crossings and stop at gaps in the data. Narrow excursions between samples can be missed.</p>${note}</section>`;
  }
};

const zeros={
  ...common,title:'Place zero-dispersion wavelengths',step:'Zero crossings',
  description:'Target up to three wavelengths where dispersion changes sign.',
  hint:'List the target wavelengths in increasing order. The search radius limits how far a crossing may lie from its target.',
  method:[first,second,'We minimize the root mean square of D at the target wavelengths. Among the leading finite designs we prefer those with more distinct sign changes near the targets.'],
  fields:'<label>Number of targets<select id="specZeroCount"><option>1</option><option>2</option><option>3</option></select></label>'+
    [1,2,3].map(i=>input('specZero'+i,'Target λ'+i+' (nm)',1,null,900+i*100)).join('')+
    input('specRadius','Search radius ± (nm)',0,null,40)+dimensions,
  defaults:g=>({...defaults(g),specZero1:g.lambda,specZero2:g.lambda*1.1,specZero3:g.lambda*1.2,specRadius:.04*g.lambda}),
  refresh(){for(const i of [2,3])visible('specZero'+i,i<=Number($('specZeroCount').value));},
  read(){
    const targets=Array.from({length:Number($('specZeroCount').value)},(_,i)=>number('specZero'+(i+1)));
    const window=number('specRadius');
    if(window<=0||window>=targets[0]||targets.some((x,i)=>i&&x<=targets[i-1]))
      throw Error('Use increasing positive wavelengths and a positive search radius smaller than the first wavelength.');
    return {...bounds(),targets,window};
  },
  report(r,o,plot){
    if(r.noDesign)return absent(r);
    if(r.staged)return stagedFiniteReport(r,o,plot);
    const {rows,found,vector}=r.final,count=found.filter(Number.isFinite).length;
    const hits=o.targets.map((l,i)=>[fmt(l),fmt(vector[i]),found[i]==null?'Not found':fmt(found[i]),found[i]==null?'—':fmt(found[i]-l)]);
    return `<section><h2>${count} of ${found.length} requested crossings located</h2>
      ${table(['Target (nm)','D at target ['+units+']','Crossing (nm)','Offset (nm)'],hits)}
      ${stages(r,'RMS of D ['+units+']',m=>m?.error)}
      ${plot('Zero-dispersion wavelengths',wavelength,'D (fs nm⁻¹ cm⁻¹)',[line(rows),level(rows,0),{color:orange,pointsOnly:true,continuous:true,data:found.filter(Number.isFinite).map(l=>[l,0])}])}
      <p>Each marker denotes a sign change within ±${fmt(o.window)} nm of its nearest target. We bisect sampled sign changes and count each crossing once. A tangency or two crossings between samples can go undetected.</p>${note}</section>`;
  }
};

const cutoffDesign={
  scope:'uniform',next:'cutoff',title:'Design guidance and localization limits',step:'Confinement targets',
  description:'Set the finite guidance cutoff, a penetration threshold for one edge, or both.',
  hint:'Guidance ends at the cladding light line. For localization, choose how much field amplitude remains after one cell. A larger ratio means deeper penetration.',
  mode:'For guidance, choose a higher-order mode with a long-wavelength cutoff. For a penetration target, choose a mode in a gap with an isolated edge solution.',
  method:[
    'For guidance, we vary the dimer and estimate where the isolated edge reaches the cladding light line, when this limit exists.',
    'For localization, we vary the spacer until the single-edge field crosses the chosen cell amplitude ratio at the target wavelength. This is an engineering threshold.',
    'We find the guidance cutoff of the selected finite mode by counting guided solutions near the light line. With both targets active we readjust the spacer for each dimer.'
  ],
  fields:`<label class="wide">Design objective<select id="specLimit"><option value="guidance">Finite guidance cutoff</option><option value="localization">Single-edge penetration threshold</option><option value="both">Both limits</option></select></label>`+
    '<details id="specThresholdHelp" class="wide mode-criteria"><summary>Why use a penetration threshold below one?</summary><p>At an ordinary band edge the field is even or odd about the symmetric cell boundary. Either its derivative or the field itself vanishes there. An evanescent cladding field has both components nonzero at that boundary. A separate transition at |ζ| = 1 would therefore require a degeneracy such as a closing gap, or the cladding light line itself. A smaller ratio sets a measurable penetration length while the isolated mode still decays.</p></details>'+
    input('specGuide','Guidance cutoff (nm)',1,null,2200)+
    input('specLocal','Penetration threshold wavelength (nm)',1,null,1400)+
    input('specRatio','Cell amplitude ratio |ζ|',0,1,.6)+
    input('specSpaceLo','Minimum spacer d<sub>1</sub> (nm)',10,800,10)+
    input('specSpaceHi','Maximum spacer d<sub>1</sub> (nm)',10,800,400)+dimensions,
  defaults:g=>({...defaults(g),specGuide:2.2*g.lambda,specLocal:1.4*g.lambda,specSpaceLo:10,specSpaceHi:Math.min(800,Math.max(g.p.d1,2*g.p.d3))}),
  refresh(){
    const limit=$('specLimit').value;
    for(const id of ['specGuide','specFilmLo','specFilmHi','specGapLo','specGapHi'])visible(id,limit!=='localization');
    $('specDimensions').hidden=limit==='localization';
    for(const id of ['specLocal','specRatio','specSpaceLo','specSpaceHi'])visible(id,limit!=='guidance');
  },
  read({lambda}){
    const limit=$('specLimit').value,opts={limit};
    if(limit!=='localization'){
      Object.assign(opts,bounds(),{guideLambda:number('specGuide')});
      if(opts.guideLambda<=lambda)throw Error('Place the guidance cutoff above the operating wavelength so the returned finite mode remains guided.');
    }
    if(limit!=='guidance'){
      Object.assign(opts,{localLambda:number('specLocal'),ratioTarget:number('specRatio'),d1min:number('specSpaceLo'),d1max:number('specSpaceHi')});
      if(opts.localLambda<=0||opts.ratioTarget<=0||opts.ratioTarget>=1)
        throw Error('Use a positive wavelength and a field ratio strictly between zero and one.');
      if(limit==='both'&&opts.localLambda>=opts.guideLambda)
        throw Error('Place the penetration threshold below the finite guidance cutoff so the finite mode remains guided there.');
      if(opts.d1min<10||opts.d1max>800||opts.d1min>opts.d1max)
        throw Error('Order the spacer limits within 10–800 nm.');
    }
    return opts;
  },
  run:designCutoff,
  report(r,o,plot){
    if(r.noDesign)return absent(r);
    const {cutoff,indices,localization:m,ratios,localIndex,envelope}=r.final;
    let html=`<section><h2>Final dimensions</h2><p>Spacer d₁ = <strong>${fmt(r.p.d1)} nm</strong>, film d₂ = <strong>${fmt(r.p.d2)} nm</strong> and intracell gap d₃ = <strong>${fmt(r.p.d3)} nm</strong>.</p>`;
    if(o.preliminary)html+='<p>We kept the spacer from the single-edge calculation and added the second boundary.</p>';
    if(cutoff!=null){
      html+=`<h3>Finite guidance cutoff at ${fmt(cutoff)} nm</h3>
        <p>The requested cutoff is ${fmt(o.guideLambda)} nm. The signed difference is ${fmt(cutoff-o.guideLambda)} nm.</p>
        ${r.semi?'':'<p>No isolated light-line estimate was available. We searched the finite waveguide directly.</p>'}
        ${stages(r,'Cutoff (nm)',a=>a?.cutoff,true)}
        ${plot('Guidance cutoff',wavelength,'n_eff',[line(indices),level(indices,r.p.nc),{color:orange,pointsOnly:true,continuous:true,data:[[cutoff,r.p.nc]]}])}
        <p>The marker indicates where the selected mode reaches the cladding index. We count guided modes just above the light line at two small index offsets and extrapolate to zero cladding decay. The plotted samples stop when the finite branch is no longer resolved.</p>`;
    }
    if(m){
      const profiles=envelope?plot('Dimer field amplitudes','Dimer number','Normalized peak amplitude',[
        {color:blue,dots:true,data:envelope.map((a,i)=>[i+1,a])},
        {color:orange,dash:true,data:envelope.map((_,i)=>[i+1,m.ratio**i])}
      ]):'';
      html+=`<h3>Single-edge penetration at ${fmt(o.localLambda)} nm</h3>
        <p>The field amplitude ratio ${m.increasing?'rises':'falls'} through <strong>${fmt(m.ratio)}</strong> per cell. The amplitude drops to 1/e over ${fmt(m.depth)} periods. ${localIndex==null?'The selected finite mode is unavailable at this wavelength.':'The finite mode has an effective index of '+fmt(localIndex)+' at this wavelength.'}</p>
        ${plot('Penetration threshold',wavelength,'Cell ratio |ζ|',[line(ratios),level(ratios,o.ratioTarget)])}
        <p>The dashed line marks the chosen threshold. True loss of exponential localization occurs at |ζ| = 1. A finite waveguide has two boundaries, so its field need not follow this single-edge decay law.</p>
        ${profiles?'<h3>Field at the penetration threshold</h3>'+profiles+'<p>Blue points give the peak field magnitude in each finite dimer. The dashed curve shows the isolated left edge. Each profile is normalized to its own peak.</p>':''}
        ${m.matchedLaw?'<p>For this matched branch we verified |ζ| = exp[γ(d₁ − d₃)] near the target, where γ is the field decay constant in the spacer. While γ stays positive, the ratio reaches unity only for d₁ = d₃. Equal spacings close this dimerization gap, so they cannot set an independent localization cutoff at a single wavelength.</p>':''}`;
    }
    return html+note+'</section>';
  }
};

export const tools={indexDesign:indexTool(false),groupIndex:indexTool(true),bandwidth,zeros,cutoffDesign};
