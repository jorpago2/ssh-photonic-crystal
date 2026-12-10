import {act,layer} from './physics.js?v=9';

// At π/Λ the field changes sign after translation by one period, so
// parity at the cut is opposite to parity about the centre of d₃.
function field(s,boundary){
  const parity=boundary?s.boundary_parity:s.centre_parity;
  const n=boundary?s.boundary_neff:s.centre_neff;
  if(!['even','odd'].includes(parity)||!Number.isFinite(n))return null;
  const odd=parity==='odd',p={pol:s.polarization},f=s.normalized_frequency;
  const a=s.d1_nm/(2*s.period_nm),b=a+s.d2_nm/s.period_nm;
  const initial=isOdd=>isOdd?[0,1]:[1,0];
  const arc=(index,start,end,v)=>Array.from({length:81},(_,i)=>{
    const dz=(end-start)*i/80;
    return [start+dz,...act(layer(p,index,dz,f,n*f),v)];
  });
  // Integrate inwards from both symmetry planes. This avoids continuing
  // a small round-off error across the entire evanescent central gap.
  const cut=arc(s.spacer_index,0,a,initial(boundary?!odd:odd));
  const film=arc(s.film_index,a,b,cut.at(-1).slice(1));
  const centre=arc(s.spacer_index,.5,b,initial(odd));
  const [,u,v]=film.at(-1),[,w,t]=centre.at(-1);
  const scale=(u*w+v*t)/(w*w+t*t);
  if(Math.hypot(u-scale*w,v-scale*t)>1e-6*Math.hypot(u,v))return null;
  const half=[...cut,...film.slice(1),...centre.reverse().slice(1).map(([z,y])=>[z,y*scale])];
  const norm=Math.max(...half.map(([,y])=>Math.abs(y)));
  if(!(norm>0&&Number.isFinite(norm)))return null;
  const left=half.map(([z,y])=>[z,y/norm]);
  return {parity,points:[...left,...left.slice(0,-1).reverse().map(([z,y])=>[1-z,odd?-y:y])]};
}

export function parityFigure(s){
  const component=s.polarization==='TM'?'Eₓ':'Hₓ';
  const a=s.d1_nm/(2*s.period_nm),width=s.d2_nm/s.period_nm;
  const x=z=>36+314*z;
  const notes=[];
  function panel(boundary,y){
    const label=boundary?'Zone boundary':'Zone centre',k=boundary?'π/Λ':'0';
    const data=field(s,boundary);
    const missing=boundary&&s.gap_width_neff===0?'Both parities at the crossing':'Field unresolved';
    notes.push(label+' at k z = '+k+', '+(data?.parity??missing));
    const color=data?.parity==='odd'?'#ad4900':'#485f74';
    const curve=data?data.points.map(([z,v])=>x(z).toFixed(2)+','+(y-38*v).toFixed(2)).join(' '):'';
    return `<text x="36" y="${y-55}">${label}, k<tspan baseline-shift="sub" font-size="12">z</tspan> = ${k}</text>
      ${data?`<text x="350" y="${y-55}" text-anchor="end" font-weight="600" fill="${color}">${data.parity}</text>`:''}
      ${[a,1-a-width].map(z=>`<rect x="${x(z)}" y="${y-46}" width="${314*width}" height="92" fill="#dbe8f2"/>`).join('')}
      <path d="M36 ${y}h314" stroke="#90a0ac"/>
      <path d="M193 ${y-46}v92" stroke="#445a6b" stroke-dasharray="4 4"/>
      <rect x="36" y="${y-46}" width="314" height="92" fill="none" stroke="#273745"/>
      ${data?`<polyline points="${curve}" stroke="${color}" stroke-width="2.4" fill="none" stroke-linejoin="round"/>`:
        `<rect x="58" y="${y-16}" width="270" height="32" fill="white"/><text x="193" y="${y+5}" text-anchor="middle">${missing}</text>`}
      ${[1,0,-1].map(v=>`<text x="28" y="${y-38*v+5}" text-anchor="end">${v===-1?'−1':v}</text>`).join('')}`;
  }
  const plots=panel(false,109)+panel(true,244);
  const alt=`Normalized band 1 ${component} across one period. Shading marks the films. The cut is at zero and the dashed line is the inversion centre at half a period. ${notes.join('. ')}.`;
  return `<svg role="img" aria-label="${alt}" viewBox="0 0 376 347"
    style="display:block;width:100%;height:auto;background:white" fill="#273745" font-size="16">
    <text x="36" y="21">Normalized ${component}</text>
    <rect x="268" y="8" width="18" height="13" fill="#dbe8f2" stroke="#99adbc"/>
    <text x="293" y="21">Films</text>
    ${plots}
    <g text-anchor="middle"><text x="36" y="312">0</text><text x="193" y="312">Λ/2</text><text x="350" y="312">Λ</text>
    <text x="36" y="334">Cut</text><text x="193" y="334">Inversion centre</text><text x="350" y="334">z</text></g>
  </svg>`;
}
