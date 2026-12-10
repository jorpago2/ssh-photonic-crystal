import {formatResult as fmt} from './parameter-input.js?v=2';

const blue='#0072b2',orange='#b95200',grey='#536271',purple='#8050a0';
const wavelength='Wavelength λ (nm)',units='fs nm⁻¹ cm⁻¹',index='n<sub>eff</sub>';
const line=(rows,key,color,dash=false)=>({data:rows.map(r=>[r.lambda,r[key]]),color,dash});
const level=(rows,y)=>({data:rows.map(r=>[r.lambda,y]),color:grey,dash:true});
const available=(rows,key)=>rows?.some(r=>Number.isFinite(r[key]));

function legend(items){
  return '<div class="legend">'+items.map(([name,color,dash])=>
    `<span class="key"><svg width="26" height="10" aria-hidden="true"><path d="M0 5H26" stroke="${color}" stroke-width="2.5"${dash?' stroke-dasharray="6 4"':''}/></svg>${name}</span>`
  ).join('')+'</div>';
}

function crossings(rows,key,value){
  const found=[];
  rows.forEach((b,i)=>{
    const a=rows[i-1];
    if(!Number.isFinite(b[key]))return;
    if(b[key]===value)found.push(fmt(b.lambda));
    else if(Number.isFinite(a?.[key])&&(a[key]-value)*(b[key]-value)<0)
      found.push(fmt(a.lambda+(b.lambda-a.lambda)*(value-a[key])/(b[key]-a[key])));
  });
  return found.join(', ');
}

function sweep(result,o){
  const finite=result.data,reference=result.workflow?.sweep;
  const edge=available(reference,'neff')?reference:null;
  const keys=[['Finite waveguide',blue]];
  if(edge)keys.push(['Semi-infinite edge',orange,true]);
  function curves(key){
    const list=[line(finite,key,blue)];
    if(available(edge,key))list.push(line(edge,key,orange,true));
    return list;
  }
  const note=edge
    ? `At ${fmt(o.lambda)} nm, the selected finite mode and the isolated edge mode lie in the same reference bandgap. We follow each mode separately as the wavelength changes. Coupling between the two ends of the finite waveguide can shift its effective index.`
    : reference?'No decaying edge solution was found along the reference sweep. Only the finite mode is shown.':'';
  return {finite,edge,keys,curves,note};
}

function zeroDispersion(rows,name){
  const zeros=crossings(rows,'D',0);
  if(zeros)return `<p>${name} reaches zero dispersion near <strong>${zeros} nm</strong>.</p>`;
  return available(rows,'D')
    ? `<p>${name} shows no zero crossing over the sampled dispersion range.</p>`
    : `<p>Too few consecutive wavelengths were available to calculate dispersion for ${name.toLowerCase()}.</p>`;
}

export function dispersionResults(result,o,plot){
  const {finite,edge,keys,curves,note}=sweep(result,o);
  const panels=[['Effective index','n_eff','neff'],['Group index','n_g','ng'],['Waveguide dispersion',`D (${units})`,'D']];
  return `<section><h2>Wavelength sweep</h2>
    ${note?`<p class="stage-note">${note}</p>`:''}
    ${legend(keys)}
    <div class="plot-grid dispersion-grid">${panels.map(([title,y,key])=>
      `<div><h3>${title}</h3>${plot(title,wavelength,y,curves(key))}</div>`).join('')}</div>
    ${zeroDispersion(finite,'The finite mode')}${edge?zeroDispersion(edge,'The isolated edge mode'):''}
    <p class="hint">The material indices remain fixed. We calculate the group index and dispersion only where the mode is available at two wavelengths on either side. We estimate zero crossings by linear interpolation between adjacent samples.</p>
  </section>`;
}

export function cutoffResults(result,o,plot){
  const {finite,edge,keys,curves,note}=sweep(result,o);
  const valid=finite.filter(r=>Number.isFinite(r.neff)),hits=crossings(finite,'edge',o.threshold);
  const ratio=available(edge,'ratio');
  const guidance=valid.length===finite.length?'The finite mode remains guided at every sampled wavelength.':
    valid.length?`We tracked the finite mode from ${fmt(valid[0].lambda)} to ${fmt(valid.at(-1).lambda)} nm. A missing solution alone does not establish cutoff.`:
    'We could not track the finite mode. The cutoff wavelength remains undetermined.';
  return `<section><h2>Guidance and edge localization</h2>
    ${note?`<p class="stage-note">${note}</p>`:''}
    ${legend([...keys,['Reference levels',grey,true]])}
    <div class="plot-grid${ratio?' dispersion-grid':''}">
      <div><h3>Cladding light line</h3>
        ${plot('Effective index and cladding light line',wavelength,'n_eff',[level(finite,o.p.nc),...curves('neff')])}
        <p>At guidance cutoff, ${index} reaches the cladding index n<sub>c</sub> = ${fmt(o.p.nc)}. ${guidance}</p>
      </div>
      <div><h3>Field near the two ends</h3>
        ${plot('Finite waveguide edge fraction',wavelength,'Edge fraction',[level(finite,o.threshold),line(finite,'edge',blue)])}
        <p>${hits?`The edge fraction reaches ${fmt(o.threshold)} near ${hits} nm.`:`We found no crossing of the chosen threshold (${fmt(o.threshold)}).`} A mode can fall below this threshold and remain guided.</p>
      </div>
      ${ratio?`<div><h3>Decay into the crystal</h3>
        ${plot('Cell factor of the isolated edge mode',wavelength,'Cell factor |ζ|',[level(finite,1),line(edge,'ratio',orange,true)])}
        <p>Each period multiplies the field amplitude by |ζ|. As |ζ| approaches 1, the field penetrates further into the crystal. At 1, it no longer decays from cell to cell.</p>
      </div>`:''}
    </div>
    <p class="hint">The edge fraction is the integral of the squared field magnitude over the outer two cells at each end, divided by the integral over the full profile, including 1.5Λ of cladding on each side. ${o.n<=4?'For this short stack, the numerator covers the entire waveguide core. ':''}The mode selector classifies modes separately by their field distribution.</p>
  </section>`;
}

function bandPlot(best,stages,target,plot){
  const series=[level(best.samples,target)],keys=[['Target',grey,true]];
  if(stages.semi){
    series.push(line(stages.semi.samples,'D',orange,true));
    keys.push(['Semi-infinite edge',orange,true]);
  }
  if(stages.finite){
    series.push(line(stages.finite.samples,'D',purple));
    keys.push(['Finite, same dimensions',purple]);
  }
  series.push({...line(best.samples,'D',blue),dots:true,continuous:true});
  keys.push(['Final finite design',blue]);
  return `<h3>Dispersion across the band</h3>${legend(keys)}
    ${plot('Calculated and target dispersion',wavelength,`D (${units})`,series)}`;
}

export function optimizationResults(result,o,plot){
  const {best,stages={}}=result,band=best.samples.length>1;
  const target=o.targetD??0,joint=Number.isFinite(o.targetIndex);
  const limit=best.d2===o.d2min||best.d2===o.d2max||best.d3===o.d3min||best.d3===o.d3max;
  const values=best.samples.map(s=>s.D),low=Math.min(...values),high=Math.max(...values);
  const worst=best.samples.reduce((a,b)=>Math.abs(a.D-target)>Math.abs(b.D-target)?a:b);
  const signMiss=target>0?low<=0:target<0&&high>=0;
  function row(name,r){
    return `<tr><th scope="row">${name}</th>${[r.d2,r.d3,r.neff,r.D,r.score].map(x=>`<td>${fmt(x)}</td>`).join('')}</tr>`;
  }
  const reason=stages.reason?`<p class="stage-note">${stages.reason} We searched the finite waveguide directly.</p>`:'';
  return `<section class="target-result"><h2>Dispersion design</h2>
    <p class="result-line">The best finite design found uses a film thickness of <strong>${fmt(best.d2)} nm</strong> and a dimer gap of <strong>${fmt(best.d3)} nm</strong>.</p>
    ${stages.finite?`<p class="stage-note">With matched cladding and spacer indices, the dimer sets the effective index of the isolated edge mode as long as it remains localized. We test the same dimer in the finite waveguide, then adjust the film thickness and gap to fit the target.</p>`:reason}
    <div class="stage-scroll"><table class="stage-table">
      <thead><tr><th scope="col">Design</th><th scope="col">d<sub>2</sub> (nm)</th><th scope="col">d<sub>3</sub> (nm)</th><th scope="col">${index}</th><th scope="col">D</th><th scope="col">${band?'RMS':'Absolute'} error in D</th></tr></thead>
      <tbody>
        ${row('Target',{neff:o.targetIndex,D:target})}
        ${stages.semi?row('Semi-infinite edge',stages.semi):''}
        ${stages.finite?row('Finite, same dimensions',stages.finite):''}
        ${row('Final finite design',best)}
      </tbody>
    </table></div>
    <p class="stage-note">${index} and D are evaluated at ${fmt(o.lambda)} nm. D and its error are in ${units}.${band?` The root-mean-square (RMS) error measures the deviation from the constant target D across all ${best.samples.length} sampled wavelengths.`:''}</p>
    ${stages.finite?`<p>At the same dimer dimensions, using the full finite stack shifts ${index} by <strong>${fmt(stages.finite.neff-stages.semi.neff)}</strong> and D by <strong>${fmt(stages.finite.D-stages.semi.D)} ${units}</strong> at the centre wavelength. We then follow the selected finite mode by its order and field overlap. The profile below shows where it is localized after the adjustment.</p>`:''}
    ${stages.finite&&best.d2===stages.finite.d2&&best.d3===stages.finite.d3?'<p class="stage-note">The finite search found no improvement within the region explored, so we kept the initial dimer dimensions.</p>':''}
    ${joint?`<p>The final index differs from its target by ${fmt(Math.abs(best.neff-o.targetIndex))}. To balance the two targets, we divide the index and dispersion errors by ${fmt(o.indexScale??.001)} and ${fmt(o.dispersionScale??1)} ${units}, respectively, and minimize their sum of squares.</p>`:''}
    ${band?`${bandPlot(best,stages,target,plot)}
      <p>In the final design, D ranges from ${fmt(low)} to ${fmt(high)} ${units}. The largest deviation is ${fmt(Math.abs(worst.D-target))} ${units} at ${fmt(worst.lambda)} nm.</p>`:''}
    ${signMiss?`<p class="target-warning">The final design does not provide ${target>0?'anomalous':'normal'} dispersion ${band?'at every sampled wavelength':'at the selected wavelength'}.</p>`:''}
    <p class="hint">${limit?'At least one thickness lies at a search limit. ':''}${band?`We search at ${best.searchSamples} wavelengths and compare the leading designs at ${best.samples.length} wavelengths, including both ends of the band. `:''}Material indices remain fixed.</p>
  </section>`;
}
