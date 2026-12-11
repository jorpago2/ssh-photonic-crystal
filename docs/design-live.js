import {bisect,tau} from '../physics.js?v=9';
import {attachExampleStages} from './example-stages.js?v=1';

const fmt=x=>Number(x.toFixed(3)).toString();
const svg=(label,content)=>`<svg role="img" aria-label="${label}" viewBox="0 0 520 230" xmlns="http://www.w3.org/2000/svg" style="background:white;display:block;width:100%;height:auto" font-family="Arial,sans-serif" font-size="14" fill="#203547"><rect width="520" height="230" fill="white"/><path d="M58 25V187H493" fill="none" stroke="#30495d" stroke-width="1.5"/>${content}</svg>`;
const draw=(points,x,y)=>points.map(([a,b],i)=>`${i?'L':'M'}${x(a).toFixed(2)} ${y(b).toFixed(2)}`).join('');
const input=(id,label,min,max,step,value,unit)=>`<label for="${id}"><span>${label}</span><output id="${id}Value"></output><input id="${id}" type="range" min="${min}" max="${max}" step="${step}" value="${value}" aria-label="${label}"><small>${unit}</small></label>`;

function dispersion(host){
 host.innerHTML=`<h2>Explore curvature and dispersion</h2><p>We keep the index and slope at 1550 nm fixed and change its curvature. The dashed line is the common tangent at that wavelength. The solid line is an illustrative index curve, not a calculated mode.</p><div class="doc-live-controls">${input('docCurvature','Index curvature',-4,4,.1,1,'10⁻⁶ nm⁻²')}</div><p class="doc-live-answer" aria-live="polite"></p><div class="doc-live-plot"></div><p class="doc-live-note">The relation D = −(λ/c)d²n<sub>eff</sub>/dλ² uses the curvature at the selected wavelength. The sign of D is opposite to the sign of that curvature.</p>`;
 const field=host.querySelector('input'),out=host.querySelector('output'),graph=host.querySelector('.doc-live-plot'),answer=host.querySelector('.doc-live-answer');
 function update(){
  const curvature=Number(field.value)*1e-6,L=1550,c=299792458,D=-1e13*L*curvature/c;
  const X=t=>58+(t-1500)*435/100,Y=n=>187-(n-1.96)*162/.08;
  const points=Array.from({length:101},(_,i)=>{const l=1500+i;return [l,2-.0004*(l-L)+.5*curvature*(l-L)**2];});
  const tangent=[[1500,2.02],[1600,1.98]];
  graph.innerHTML=svg('Illustrative effective index as a function of wavelength',`<path d="M${X(L)} 25V187" fill="none" stroke="#8a99a7" stroke-width="1" stroke-dasharray="3 4"/><path d="${draw(tangent,X,Y)}" fill="none" stroke="#8795a4" stroke-width="2" stroke-dasharray="6 4"/><path d="${draw(points,X,Y)}" fill="none" stroke="#0072b2" stroke-width="3"/><circle cx="${X(L)}" cy="${Y(2)}" r="4" fill="#b84b00"/><text x="275" y="218" text-anchor="middle">Wavelength λ (nm)</text><text x="15" y="106" transform="rotate(-90 15 106)" text-anchor="middle">Effective index</text><text x="58" y="205">1500</text><text x="275" y="205" text-anchor="middle">1550</text><text x="493" y="205" text-anchor="end">1600</text><text x="8" y="31">2.04</text><text x="8" y="188">1.96</text>`);
  out.textContent=fmt(Number(field.value))+' × 10⁻⁶ nm⁻²';answer.textContent='At 1550 nm, D = '+fmt(D)+' fs/(nm cm). '+(D>0?'Positive D corresponds to anomalous dispersion.':D<0?'Negative D corresponds to normal dispersion.':'Zero curvature gives zero dispersion at this wavelength.');
 }
 field.oninput=update;update();
}
export function gaussianSpacers(m0,sigma,gamma=5,d3=.2){
 const amplitudes=Array.from({length:9},(_,m)=>Math.exp(-((m-m0)**2)/(2*sigma**2)));
 const spacers=Array.from({length:8},(_,m)=>1000*(d3+Math.log(amplitudes[m+1]/amplitudes[m])/gamma));
 return {amplitudes,spacers};
}
function apodization(host){
 host.innerHTML=`<h2>Design a sampled Gaussian envelope</h2><p>We set a target amplitude at nine dimers and use the ratio of each pair of neighbouring amplitudes to find the spacer between them. The example uses d₃ = 200 nm and γ = 5 µm⁻¹.</p><div class="doc-live-controls">${input('docCentre','Envelope centre, dimer number',1,7,1,4,'dimer index')}${input('docWidth','Envelope width σ',3,5,.1,3,'dimers')}</div><p class="doc-live-answer" aria-live="polite"></p><div class="doc-live-plot"></div><div class="doc-spacer-table" aria-label="Required spacer widths"></div><p class="doc-live-note">The dots are target magnitudes, joined for clarity. They do not show field sign or physical distance. These widths describe the matched semi-infinite model; the field of a finite waveguide must be calculated separately.</p>`;
 const [center,width]=host.querySelectorAll('input'),outs=host.querySelectorAll('output'),graph=host.querySelector('.doc-live-plot'),answer=host.querySelector('.doc-live-answer'),table=host.querySelector('.doc-spacer-table');
 function update(){
  const m0=+center.value,sigma=+width.value,{amplitudes:a,spacers:d}=gaussianSpacers(m0,sigma);
  const X=m=>58+m*435/8,Y=t=>187-t*145;
  const curve=draw(a.map((y,i)=>[i,y]),X,Y);
  graph.innerHTML=svg('Prescribed Gaussian envelope at the nine dimers',`<path d="${curve}" fill="none" stroke="#0072b2" stroke-width="2.5"/>${a.map((v,i)=>`<circle cx="${X(i)}" cy="${Y(v)}" r="4" fill="#b84b00"/>`).join('')}<text x="275" y="218" text-anchor="middle">Dimer number m</text><text x="15" y="106" transform="rotate(-90 15 106)" text-anchor="middle">Relative amplitude</text><text x="55" y="205">0</text><text x="489" y="205">8</text><text x="34" y="46">1</text><text x="34" y="188">0</text>`);
  outs[0].textContent=fmt(m0);outs[1].textContent=fmt(sigma);
  answer.textContent=d.some(x=>x<=0)?'A zero or negative spacer width is not physically realizable.':'The spacers narrow towards the right to produce this target envelope.';
  table.innerHTML=d.map((value,i)=>`<span><small>Dimers ${i}–${i+1}</small><strong>${fmt(value)} nm</strong></span>`).join('');
 }
 center.oninput=width.oninput=update;update();
}
export function verticalSlab(n,nc,h,lambda,tm){
 const a=h/2,k=tau/lambda,V=k*a*Math.sqrt(n*n-nc*nc),ratio=tm?(n/nc)**2:1;
 const u=bisect(t=>t-Math.atan2(ratio*Math.sqrt(Math.max(0,V*V-t*t)),t),0,Math.min(V,Math.PI/2));
 return Math.hypot(nc,Math.sqrt(Math.max(0,V*V-u*u))/(a*k));
}
function eim(host){
 host.innerHTML=`<h2>Explore the first EIM step</h2><p>We solve a vertical film slab surrounded by the same cladding above and below, with n<sub>h</sub> = 3.5 and n<sub>c</sub> = 1.6. Change the film height or wavelength to see how its two fundamental slab indices change.</p><div class="doc-live-controls">${input('docHeight','Film height',.1,1.5,.01,.8,'µm')}${input('docWave','Wavelength',.6,2,.01,1,'µm')}</div><p class="doc-live-answer" aria-live="polite"></p><div class="doc-live-plot"></div><p class="doc-live-note">The dots show the chosen height on each curve. These indices are inputs to the subsequent lateral calculation. They are not the effective indices of the final 2D modes. Only the fundamental vertical branches are shown.</p>`;
 const [height,wave]=host.querySelectorAll('input'),outs=host.querySelectorAll('output'),graph=host.querySelector('.doc-live-plot'),answer=host.querySelector('.doc-live-answer');
 function update(){
  const h=+height.value,l=+wave.value,te=verticalSlab(3.5,1.6,h,l,false),tm=verticalSlab(3.5,1.6,h,l,true);
  const X=x=>58+(x-.1)*435/1.4,Y=n=>187-(n-1.6)*162/1.9;
  const xs=Array.from({length:71},(_,i)=>.1+i*1.4/70);
  graph.innerHTML=svg('Fundamental vertical slab indices versus film height',`<path d="M${X(h)} 25V187" fill="none" stroke="#8a99a7" stroke-width="1" stroke-dasharray="3 4"/><path d="${draw(xs.map(x=>[x,verticalSlab(3.5,1.6,x,l,false)]),X,Y)}" fill="none" stroke="#0072b2" stroke-width="3"/><path d="${draw(xs.map(x=>[x,verticalSlab(3.5,1.6,x,l,true)]),X,Y)}" fill="none" stroke="#b84b00" stroke-width="3" stroke-dasharray="7 4"/><circle cx="${X(h)}" cy="${Y(te)}" r="4" fill="#0072b2"/><circle cx="${X(h)}" cy="${Y(tm)}" r="4" fill="#b84b00"/><text x="275" y="218" text-anchor="middle">Film height h (µm)</text><text x="15" y="106" transform="rotate(-90 15 106)" text-anchor="middle">Slab effective index</text><text x="58" y="205">0.1</text><text x="475" y="205">1.5</text><text x="27" y="31">3.5</text><text x="27" y="188">1.6</text>`);
  outs[0].textContent=fmt(h)+' µm';outs[1].textContent=fmt(l)+' µm';answer.textContent='Vertical TE₀ = '+fmt(te)+' (solid blue), TM₀ = '+fmt(tm)+' (dashed orange).';
 }
 height.oninput=wave.oninput=update;update();
}

export function mountDesignLive(article,id){
 const render={dispersion,apodization,eim}[id];if(!render)return;
 const host=document.createElement('section');host.className='doc-live-example';
 article.querySelector('.doc-apply').before(host);render(host);
 return attachExampleStages(article.parentElement,host,id,render);
}
