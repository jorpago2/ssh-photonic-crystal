import {bisect,tau} from '../physics.js?v=9';

const fmt=x=>Number(x.toFixed(3)).toString();
const svg=(label,content)=>`<svg role="img" aria-label="${label}" viewBox="0 0 520 230" xmlns="http://www.w3.org/2000/svg" style="background:white;display:block;width:100%;height:auto" font-family="Arial,sans-serif" font-size="14" fill="#203547"><rect width="520" height="230" fill="white"/><path d="M58 25V187H493" fill="none" stroke="#30495d" stroke-width="1.5"/>${content}</svg>`;
const draw=(points,x,y)=>points.map(([a,b],i)=>`${i?'L':'M'}${x(a).toFixed(2)} ${y(b).toFixed(2)}`).join('');
const input=(id,label,min,max,step,value,unit)=>`<label for="${id}"><span>${label}</span><output id="${id}Value"></output><input id="${id}" type="range" min="${min}" max="${max}" step="${step}" value="${value}" aria-label="${label}"><small>${unit}</small></label>`;

function dispersion(host){
 host.innerHTML=`<h2>Explore curvature and dispersion</h2><p>We use an illustrative quadratic index curve centred at 1550 nm. Its slope is fixed while its curvature changes. This example does not calculate a waveguide mode.</p><div class="doc-live-controls">${input('docCurvature','Index curvature',-4,4,.1,1,'10⁻⁶ nm⁻²')}</div><div class="doc-live-plot"></div><p class="doc-live-answer" aria-live="polite"></p>`;
 const field=host.querySelector('input'),out=host.querySelector('output'),graph=host.querySelector('.doc-live-plot'),answer=host.querySelector('.doc-live-answer');
 function update(){
  const curvature=Number(field.value)*1e-6,L=1550,c=299792458,D=-1e13*L*curvature/c;
  const X=t=>58+(t-1500)*435/100,Y=n=>187-(n-1.96)*162/.08;
  const points=Array.from({length:101},(_,i)=>{const l=1500+i;return [l,2-.0004*(l-L)+.5*curvature*(l-L)**2];});
  const tangent=[[1500,2.02],[1600,1.98]];
  graph.innerHTML=svg('Illustrative effective index as a function of wavelength',`<path d="${draw(tangent,X,Y)}" fill="none" stroke="#8795a4" stroke-width="2" stroke-dasharray="6 4"/><path d="${draw(points,X,Y)}" fill="none" stroke="#0072b2" stroke-width="3"/><circle cx="${X(L)}" cy="${Y(2)}" r="4" fill="#b84b00"/><text x="275" y="218" text-anchor="middle">Wavelength λ (nm)</text><text x="15" y="106" transform="rotate(-90 15 106)" text-anchor="middle">Effective index</text><text x="58" y="205">1500</text><text x="462" y="205">1600</text><text x="8" y="31">2.04</text><text x="8" y="188">1.96</text>`);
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
 host.innerHTML=`<h2>Design a sampled Gaussian envelope</h2><p>We prescribe the amplitude at nine identical dimers and calculate the eight intervening spacer widths. The example uses d₃ = 200 nm and γ = 5 µm⁻¹ in the matched semi-infinite model.</p><div class="doc-live-controls">${input('docCentre','Envelope centre, dimer number',1,7,1,4,'dimer index')}${input('docWidth','Envelope width σ',3,5,.1,3,'dimers')}</div><div class="doc-live-plot"></div><p class="doc-live-answer" aria-live="polite"></p><p class="doc-live-note">The curve joins discrete amplitudes. The spacings are an analytical prediction, not a finite-waveguide mode calculation.</p>`;
 const [center,width]=host.querySelectorAll('input'),outs=host.querySelectorAll('output'),graph=host.querySelector('.doc-live-plot'),answer=host.querySelector('.doc-live-answer');
 function update(){
  const m0=+center.value,sigma=+width.value,{amplitudes:a,spacers:d}=gaussianSpacers(m0,sigma);
  const X=m=>58+m*435/8,Y=t=>187-t*145;
  const curve=draw(a.map((y,i)=>[i,y]),X,Y);
  graph.innerHTML=svg('Prescribed Gaussian envelope at the nine dimers',`<path d="${curve}" fill="none" stroke="#0072b2" stroke-width="2.5"/>${a.map((v,i)=>`<circle cx="${X(i)}" cy="${Y(v)}" r="4" fill="#b84b00"/>`).join('')}<text x="275" y="218" text-anchor="middle">Dimer number m</text><text x="15" y="106" transform="rotate(-90 15 106)" text-anchor="middle">Relative amplitude</text><text x="55" y="205">0</text><text x="489" y="205">8</text><text x="34" y="46">1</text><text x="34" y="188">0</text>`);
  outs[0].textContent=fmt(m0);outs[1].textContent=fmt(sigma);answer.textContent='Required spacers d₁,ₘ (nm), from left to right: '+d.map(fmt).join(', ')+'.'+(d.some(x=>x<=0)?' A zero or negative spacing is not physically realizable.':'');
 }
 center.oninput=width.oninput=update;update();
}
export function verticalSlab(n,nc,h,lambda,tm){
 const a=h/2,k=tau/lambda,V=k*a*Math.sqrt(n*n-nc*nc),ratio=tm?(n/nc)**2:1;
 const u=bisect(t=>t-Math.atan2(ratio*Math.sqrt(Math.max(0,V*V-t*t)),t),0,Math.min(V,Math.PI/2));
 return Math.hypot(nc,Math.sqrt(Math.max(0,V*V-u*u))/(a*k));
}
function eim(host){
 host.innerHTML=`<h2>Explore the first EIM step</h2><p>We solve the fundamental modes of a symmetric vertical film slab with n<sub>h</sub> = 3.5 and n<sub>c</sub> = 1.6. Change the height or wavelength to see the indices used in the next lateral step.</p><div class="doc-live-controls">${input('docHeight','Film height',.1,1.5,.01,.8,'µm')}${input('docWave','Wavelength',.6,2,.01,1,'µm')}</div><div class="doc-live-plot"></div><p class="doc-live-answer" aria-live="polite"></p><p class="doc-live-note">These are vertical slab indices, not the final effective indices of the 2D modes. Only the fundamental vertical branches are shown.</p>`;
 const [height,wave]=host.querySelectorAll('input'),outs=host.querySelectorAll('output'),graph=host.querySelector('.doc-live-plot'),answer=host.querySelector('.doc-live-answer');
 function update(){
  const h=+height.value,l=+wave.value,te=verticalSlab(3.5,1.6,h,l,false),tm=verticalSlab(3.5,1.6,h,l,true);
  const X=x=>58+(x-.1)*435/1.4,Y=n=>187-(n-1.6)*162/1.9;
  const xs=Array.from({length:71},(_,i)=>.1+i*1.4/70);
  graph.innerHTML=svg('Fundamental vertical slab indices versus film height',`<path d="${draw(xs.map(x=>[x,verticalSlab(3.5,1.6,x,l,false)]),X,Y)}" fill="none" stroke="#0072b2" stroke-width="3"/><path d="${draw(xs.map(x=>[x,verticalSlab(3.5,1.6,x,l,true)]),X,Y)}" fill="none" stroke="#b84b00" stroke-width="3" stroke-dasharray="7 4"/><circle cx="${X(h)}" cy="${Y(te)}" r="4" fill="#0072b2"/><circle cx="${X(h)}" cy="${Y(tm)}" r="4" fill="#b84b00"/><text x="275" y="218" text-anchor="middle">Film height h (µm)</text><text x="15" y="106" transform="rotate(-90 15 106)" text-anchor="middle">Slab effective index</text><text x="58" y="205">0.1</text><text x="475" y="205">1.5</text><text x="27" y="31">3.5</text><text x="27" y="188">1.6</text>`);
  outs[0].textContent=fmt(h)+' µm';outs[1].textContent=fmt(l)+' µm';answer.textContent='Vertical TE₀ = '+fmt(te)+' (solid blue), TM₀ = '+fmt(tm)+' (dashed orange).';
 }
 height.oninput=wave.oninput=update;update();
}

export function mountDesignLive(article,id){
 const render={dispersion,apodization,eim}[id];if(!render)return;
 const host=document.createElement('section');host.className='doc-live-example';
 article.querySelector('.doc-apply').before(host);render(host);
}
