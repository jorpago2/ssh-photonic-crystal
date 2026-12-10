import {axes} from './diagram.js?v=1';
import {fmt,table} from './design-toolkit.js?v=34';
import {amplitudeRatio} from './design-dimer.js?v=36';
import {decayValue} from './design-dispersion-flow.js?v=37';

const blue='#0072b2',orange='#b95200',grey='#536271';
const index='n<sub>eff</sub>',units='fs/(nm cm)',wave='Wavelength λ (nm)';

// Draw only the two films and the gap. There is no period at this stage.
export function dimerSketch(p,c){
  const width=254*c.d2/(2*c.d2+c.d3);
  const mids=[43+width/2,170,297-width/2];
  const labels=['Film d₂','Gap d₃','Film d₂'];
  const sizes=[c.d2,c.d3,c.d2];
  return `<svg role="img" aria-label="Two identical films separated by the gap within one dimer"
    viewBox="0 0 340 177" style="display:block;width:100%;max-width:440px;margin:auto;background:white;color-scheme:light"
    fill="#263a4b" font-size="14">
    <rect x="10" y="12" width="320" height="43" fill="#e4eff7"/>
    <g fill="#2e608d"><rect x="43" y="12" width="${width}" height="43"/>
      <rect x="${297-width}" y="12" width="${width}" height="43"/></g>
    ${mids.map((x,i)=>{
      const tx=59+111*i;
      return `<path d="M${x} 55v8L${tx} 79" fill="none" stroke="#718297"/>
        <text x="${tx}" y="96" text-anchor="middle">${labels[i]}</text>
        <text x="${tx}" y="114" text-anchor="middle">${fmt(sizes[i])} nm</text>`;
    }).join('')}
    <rect x="16" y="132" width="13" height="13" fill="#2e608d"/>
    <text x="38" y="143">Film index ${fmt(p.nh)}</text>
    <rect x="16" y="152" width="13" height="13" fill="#e4eff7" stroke="#a9bacc"/>
    <text x="38" y="163">Gap and spacer index ${fmt(p.nl)}</text>
    ${axes(280,151)}
  </svg>`;
}

function bandResponse(c,target,plot){
  const rows=c.samples,first=rows[0].lambda,last=rows.at(-1).lambda;
  const worst=rows.reduce((a,b)=>Math.abs(a.D-target)>Math.abs(b.D-target)?a:b);
  const points=key=>({data:rows.map(r=>[r.lambda,r[key]]),color:blue,dots:true,continuous:true});
  return `<section><h2>Response from ${fmt(first)} to ${fmt(last)} nm</h2>
    <div class="plot-grid">
      <div>${plot('Effective index of the dimer branch',wave,'n_eff',[points('neff')])}</div>
      <div>${plot('Dispersion and target',wave,'D ('+units+')',[
        {data:[[first,target],[last,target]],color:grey,dash:true},points('D')
      ])}</div>
    </div>
    <p>The dashed line marks the target. Across ${rows.length} sampled wavelengths, the RMS error in D is ${fmt(c.score)} ${units}.
    The largest absolute deviation is ${fmt(Math.abs(worst.D-target))} ${units} at ${fmt(worst.lambda)} nm.</p>
  </section>`;
}

export function dimerReport(o,c,plot){
  const target=o.targetD??0,joint=Number.isFinite(o.targetIndex);
  const signMiss=c.samples.some(r=>target!==0&&r.D*target<=0);
  const limit=(o.d2min!==o.d2max&&(c.d2===o.d2min||c.d2===o.d2max))||
    (o.d3min!==o.d3max&&(c.d3===o.d3min||c.d3===o.d3max));
  return `<section class="target-result">
    <h2>Dimer for gap ${c.order}</h2>
    <div class="model-report">
      <div>${dimerSketch(o.p,c)}</div>
      <div>
        <h3>${o.p.pol} polarization at ${fmt(o.lambda)} nm</h3>
        ${table(['Quantity','Target','Calculated'],[
          [index,joint?fmt(o.targetIndex):'Free',fmt(c.neff)],
          ['D ['+units+']',fmt(target),fmt(c.D)]
        ])}
        <p>At this wavelength the absolute error in D is ${fmt(Math.abs(c.D-target))} ${units}.${joint?' The absolute index error is '+fmt(Math.abs(c.neff-o.targetIndex))+'.':''}</p>
        ${signMiss?`<p class="target-warning">The requested ${target>0?'anomalous':'normal'} dispersion is missing at ${c.samples.length>1?'one or more sampled wavelengths':'this wavelength'}.</p>`:''}
      </div>
    </div>
    <p class="stage-note">With the cladding matched to the spacer, the dimer determines the spectrum of the isolated edge mode.
    The field decays into the crystal only if successive dimers are separated by less than the gap within each dimer (d₁ &lt; d₃).</p>
    <p class="hint">${limit?'A layer thickness reached a search limit. ':''}The material indices are constant with wavelength. D includes waveguide dispersion only.</p>
  </section>${c.samples.length>1?bandResponse(c,target,plot):''}`;
}

export function localizationReport(o,c,d1,plot){
  const upper=Math.min(800,c.limit);
  const interval=`10 nm ≤ d₁ ${c.limit<=800?'&lt;':'≤'} ${fmt(upper)} nm`;
  if(!(d1>=10&&d1<=800&&d1<c.limit)){
    return `<section><h2>Spacer outside the design range</h2><p>Choose ${interval}. At d₁ = d₃ the field no longer decays into the crystal.</p></section>`;
  }
  const ratio=amplitudeRatio(c.root,d1),period=d1+2*c.d2+c.d3;
  const periods=decayValue(c,d1,'periods');
  const ratioText=ratio>.9995?'just below 1':fmt(ratio);
  const last=Math.min(40,Math.max(6,Math.ceil(3*periods)));
  const curve=Array.from({length:121},(_,i)=>{
    const d=10+(upper-10)*i/120;
    return [d,amplitudeRatio(c.root,d)];
  });
  const envelope=Array.from({length:last+1},(_,m)=>[m,Math.exp(-m/periods)]);
  return `<section class="target-result"><h2>Isolated edge in gap ${c.order}</h2>
    <p class="result-line">With a <strong>${fmt(d1)} nm spacer</strong>, the field amplitude falls to 1/e over
    <strong>${fmt(decayValue(c,d1,'length'))} µm</strong> (${fmt(periods)} periods) at ${fmt(o.lambda)} nm.</p>
    <p>For this ${o.p.pol} mode, ${index} stays at ${fmt(c.neff)} and D stays at ${fmt(c.D)} ${units}.
    The period is Λ = d₁ + 2d₂ + d₃ = ${fmt(period)} nm.</p>
    <div class="plot-grid">
      <div><h3>Effect of the spacer</h3>
        ${plot('Amplitude ratio versus spacer thickness','Spacer d₁ (nm)','Amplitude ratio |ζ|',[
          {data:[[10,1],[upper,1]],color:grey,dash:true},
          {data:curve,color:blue},
          {data:[[d1,ratio]],color:orange,pointsOnly:true,continuous:true}
        ])}
        <p>The dot marks the selected spacer, where |ζ| is ${ratioText}. The allowed range is ${interval}. As d₁ approaches d₃, |ζ| approaches the dashed line at unity and the field spreads deeper into the crystal.</p>
      </div>
      <div><h3>Decay from the first dimer</h3>
        ${plot('Field envelope at equivalent positions in successive dimers','Periods from the first dimer','Relative field magnitude',[
          {data:[[0,1/Math.E],[last,1/Math.E]],color:grey,dash:true},
          {data:envelope,color:blue,dots:true}
        ])}
        <p>Each dot gives the field magnitude at the same position within a dimer. The dashed line marks 1/e. The structure continues beyond the plotted cells.</p>
      </div>
    </div>
    <details class="mode-criteria"><summary>How the spacer sets the penetration depth</summary>
      <p>From one dimer to the next, the field is multiplied by ζ = −exp[γ(d₁ − d₃)].
      Here γ = (2π/λ)√(${index}² − n<sub>ℓ</sub>²) = ${fmt(1000*c.root.gamma)} µm⁻¹ is the transverse decay constant in the spacer.</p>
      <p>The minus sign means that the field reverses sign each period. Its magnitude scales by |ζ|.
      The 1/e amplitude length is −Λ/ln|ζ|. The corresponding intensity length is half as large.</p>
    </details>
  </section>`;
}
