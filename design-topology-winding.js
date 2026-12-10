import {fmt,table} from './design-toolkit.js?v=34';

const pi=Math.PI;
export function circlePoint(rho,t){
  const angle=pi*t,x=rho+Math.cos(angle),y=t===0||t===1||t===2?0:Math.sin(angle);
  // Follow the phase continuously from the positive real axis. At the
  // crossing only the local argument on either side is meaningful.
  const phase=x===0&&y===0?null:Math.atan2(y,x)/pi+(rho<1&&t>1?2:0);
  return {x,y,phase};
}

function diagram(s,t){
  const a=s.dimer_ratio;
  if(!Number.isFinite(a))return '<p>No evanescent dimer root was resolved. The reference circle is unavailable at this wavelength.</p>';
  const {x,y,phase}=circlePoint(a,t);
  const scale=Math.min(96,323/(Math.max(0,1-a)+a+1));
  const left=Math.max(0,1-a),O=196+(left-a-1)*scale/2,C=O+a*scale,Y=128;
  const X=O+x*scale,V=Y-y*scale;
  const trace=t===0?'':t===2?`<circle cx="${C}" cy="${Y}" r="${scale}"/>`:
    `<path d="M${C+scale} ${Y}A${scale} ${scale} 0 ${t>1?1:0} 0 ${X} ${V}"/>`;
  const turn=s.winding===1?'One turn around zero':s.winding===0?'Zero lies outside the circle':'The circle passes through zero';
  const ticks=[-1,1].map(n=>`<path d="M${O-4} ${Y-n*scale}h8" stroke="#45576a"/><text x="${O-9}" y="${Y-n*scale+5}" text-anchor="end">${n}</text>`).join('');
  return `<svg viewBox="0 0 408 264" role="img" aria-label="${turn}. Real part ${fmt(x)}, imaginary part ${fmt(y)}.">
    <g fill="#203549" font-size="15">
      <rect x="1" y="1" width="406" height="262" fill="white" stroke="#536576"/>
      <path d="M12 ${Y}H395M${O} 249V12" stroke="#778998"/>
      <text x="${O+7}" y="21">Im q</text><text x="396" y="117" text-anchor="end">Re q</text>
      ${scale>20?ticks:''}
      <circle cx="${C}" cy="${Y}" r="${scale}" stroke="#8495a5" stroke-dasharray="5 4" stroke-width="2" fill="none"/>
      <g fill="none" stroke="#0072b2" stroke-width="3">${trace}</g>
      <path d="M${C+7} ${Y-scale-5}l-12 5 12 5z" fill="#0072b2"/>
      <path d="M${O} ${Y}L${X} ${V}" stroke="#a64708" stroke-width="2.4"/>
      <path d="M${C-4} ${Y-4}l8 8m-8 0l8 -8" stroke="#253746" stroke-width="2"/>
      <circle cx="${O}" cy="${Y}" r="4" fill="#142d42"/>
      <text x="${O-7}" y="${Y+19}" text-anchor="end">0</text>
      <circle cx="${X}" cy="${V}" r="6" stroke="white" stroke-width="1.5" fill="#b14d00"/>
    </g></svg>
    <p class="origin-argument">${phase==null?'q = 0. Its phase is undefined.':`q = ${fmt(x)} ${y<0?'−':'+'} ${fmt(Math.abs(y))}i &nbsp; &nbsp; Phase = ${fmt(phase)}π`}</p>`;
}

function relation(s,matched){
  const a=s.dimer_ratio,w=s.winding,closed=s.gap_width_neff===0;
  const zak=s.zak??(closed?'Undefined':'Unresolved');
  const centre=s.centre_parity??'—',boundary=closed?'degenerate':s.boundary_parity??'—';
  const product=s.parity_product;
  const sign=v=>v===1?'+1':v===-1?'−1':'—';
  const same=w!=null&&s.zak!=null&&product!=null&&w===(s.zak==='π'?1:0)&&product===(w?-1:1);
  const title=w===1?'The circle encloses the origin':w===0?'The origin lies outside the circle':
    a===1?'The circle passes through the origin':'Winding unavailable';
  const why=a===1?'At the zone boundary q vanishes. The reference field has the same magnitude in every cell.':
    w==null?'The Bloch parities can still be inspected independently.':
    `The radius is one and the centre is ρ = ${fmt(a)}. The phase of q ${w?'advances by 2π':'returns to its starting value with zero net change'} over one Brillouin zone. The matched dimer solution ${w?'decays':'grows'} into the crystal.`;
  return `<h3>${title}</h3><p>${why}</p>
    ${table(['Quantity','Selected spacing'],[
      ['Winding number W',w??(a===1?'Undefined':'—')],
      ['Band 1 parity at 0 and π/Λ',centre+' / '+boundary],
      ['Parity product',sign(product)],
      ['Zak phase of band 1',zak],
      ['Wannier centre / Λ (mod 1)',fmt(s.polarization_mod_1)],
      ['Probe reflection at upper / lower gap edge',sign(s.reflection_high)+' / '+sign(s.reflection_low)],
      ['Guided mode with this cladding',s.neff==null?'None resolved':'n<sub>eff</sub> = '+fmt(s.neff)]
    ])}
    <p>${same?'Here the two calculations agree. The parity product equals (−1)<sup>W</sup>, so the Zak phase is πW modulo 2π.':
      closed?'When the bands touch, band 1 alone has no well-defined Zak phase.':
      'We cannot establish agreement between the two indicators at this point.'}</p>
    ${matched?'':'<p>The circle uses the matched reference. Changing the cladding leaves the bulk indicators unchanged but can remove the guided mode.</p>'}`;
}

export function windingPanel(r){
  const s=r.rows[r.selected],multi=r.rows.length>1;
  return `<section class="origin-winding"><h2>How the winding number relates to the Zak phase</h2>
    <p>The winding number counts how many times the curve goes around zero. As you vary the Bloch wavevector, the orange line follows the phase of q. The table compares this rotation with the parities calculated from the Bloch fields.</p>
    ${multi?`<div class="origin-controls wind-spacing"><label for="windSpacing">Dimerization Δ/Λ</label>
      <input id="windSpacing" type="range" min="0" max="${r.rows.length-1}" step="1" value="${r.selected}">
      <output for="windSpacing" id="windDelta">${fmt(s.delta_over_period)}</output></div>`:''}
    <div class="plot-grid"><div>
      <div id="windDiagram">${diagram(s,2)}</div>
      <div class="origin-controls"><label for="windK">k<sub>z</sub>Λ / π</label>
        <input id="windK" type="range" min="0" max="200" value="200" step="1">
        <output for="windK" id="windAngle">2</output></div>
      <p class="hint">The dot traces q = ρ + exp(i k<sub>z</sub>Λ). The cross marks the centre ρ. We follow the angle continuously from k<sub>z</sub> = 0 whenever the circle avoids zero.</p>
    </div><div id="windRelation">${relation(s,r.p.nc===r.p.nl)}</div></div>
    <details class="mode-criteria"><summary>Where does the circle come from?</summary>
      <p>For matched cladding, the transfer matrices give the field recurrence ρX<sub>m</sub> + X<sub>m+1</sub> = 0 at the dimer resonance. X is an evanescent field coefficient sampled at the same face of each dimer. The ratio is ρ = exp[γ(d₁ − d₃)], where γ is the transverse decay constant in the spacer at that resonance.</p>
      <p>To examine the periodic coupling we insert a Bloch wave with X<sub>m+1</sub> = exp(i k<sub>z</sub>Λ)X<sub>m</sub>. The coefficient of X<sub>m</sub> is then q. Real k<sub>z</sub> traces the circle. The edge solution instead satisfies q = 0 at a generally complex wavevector, and its amplitude changes by −ρ per cell.</p>
      <p>We obtain the Zak phase independently from the two Bloch parities. Dividing it by 2π gives the Wannier centre in periods, measured from the centre of d₃ modulo one period. This describes the bulk band and does not locate the peak of the edge field.</p>
      <p>W refers to this reduced coupling and the stated orientation. Its agreement with the first-band parity test is specific to this cell convention and branch. Neither quantity alone checks the exterior boundary.</p>
    </details>
    <details class="mode-criteria"><summary>How does reflection reveal the parity exchange?</summary>
      <p>Imagine probing the crystal from the left with a plane wave. We choose a probe medium that supports propagation at the same longitudinal wavevector. The actual guided mode has an evanescent cladding field, so the signs in the table refer to this auxiliary measurement.</p>
      <p>We define r as reflected divided by incident scalar field (E<sub>x</sub> for TM or H<sub>x</sub> for TE) at the cut. At an open gap edge an even field about the cut has zero derivative, giving r = +1 (phase 0). An odd field vanishes there, giving r = −1 (phase π).</p>
      <p>The table measures Bloch parity at the cell centre. The cut is half a period away. At the zone boundary the field changes sign after one period, so moving the symmetry plane to the cut reverses the parity. The reflection signs therefore exchange when the bands invert. Upper and lower refer to effective index.</p>
    </details></section>`;
}

export function bindWinding(host,r,onSpacing){
  const get=id=>host.querySelector('#'+id),k=get('windK'),spacing=get('windSpacing');
  let s=r.rows[r.selected];
  k.oninput=()=>{
    const t=Number(k.value)/100;
    get('windAngle').textContent=fmt(t);
    get('windDiagram').innerHTML=diagram(s,t);
  };
  if(spacing)spacing.oninput=()=>onSpacing(Number(spacing.value));
  return i=>{
    s=r.rows[i];
    if(spacing){
      spacing.value=i;
      get('windDelta').textContent=fmt(s.delta_over_period);
      spacing.setAttribute('aria-valuetext',fmt(s.delta_over_period));
    }
    k.disabled=!Number.isFinite(s.dimer_ratio);
    get('windRelation').innerHTML=relation(s,r.p.nc===r.p.nl);
    k.oninput();
  };
}
