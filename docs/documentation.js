import {fields} from './fields.js?v=51';
import {bulk} from './bulk.js?v=51';
import {boundaries} from './boundaries.js?v=52';
import {applications} from './applications.js?v=51';
import {design} from './design.js?v=51';
import {participation} from './participation.js?v=51';

import {mountDimer} from './dimer-live.js?v=55';
import {mountModelExample} from './model-examples.js?v=83';
import {mountDesignLive} from './design-live.js?v=83';
import {mountRelationExample} from './relations-live.js?v=83';

let liveDimer;
let disposeExampleLayout;
let disposeInteractiveExample;
export const currentDimerGuide=n=>liveDimer?.guide(n);
export const captureDimerProject=n=>liveDimer?.capture(n);
const groups=[
  ['From layers to modes',['fields','bulk','edge','dimer','cutoff','finite','topology']],
  ['Waveguide design',['dispersion','apodization','coupling','coating','power','sensitivity']],
  ['Finite height',['eim']]
];
const byId=new Map([fields,...bulk,...boundaries,...applications,...design,...participation].map(c=>[c.id,c]));
export const chapters=groups.flatMap(([,ids])=>ids.map(id=>byId.get(id)));
const names={bulk:'Infinite crystal',edge:'Semi-infinite waveguide',finite:'Finite 1D waveguide','2d':'Finite 2D waveguide',design:'Design tools'};
const tools={
  dimer:['optimize','Design for a target dispersion'],cutoff:['cutoff','Track cutoff'],
  topology:['origin','Classify an edge mode'],dispersion:['dispersion','Calculate mode dispersion'],
  apodization:['inverse','Design a field envelope'],coupling:['ordering','Choose the spacer order'],
  coating:['coating','Design a matching coating'],power:['materialPower','Redistribute guided power'],
  sensitivity:['widthLaw','Estimate thickness sensitivity'],eim:['dispersion','Calculate dispersion in 2D']
};
const notation=String.raw`<details class="doc-notation"><summary>Symbols and polarization convention</summary>
<dl>
<dt>$x,y,z$</dt><dd>Height, propagation direction and stacking direction. We use $e^{i\beta y-i\omega t}$.</dd>
<dt>$d_1,d_2,d_3$</dt><dd>Spacer between dimers, thickness of each film and gap within a dimer. The period is $\Lambda=d_1+2d_2+d_3$.</dd>
<dt>$n_h,n_\ell,n_c$</dt><dd>Film, spacer and exterior cladding indices.</dd>
<dt>$k_0,\beta,K$</dt><dd>Vacuum wavenumber $2\pi/\lambda$, propagation constant $k_y=k_0n_{\rm eff}$ and transverse Bloch wavenumber $k_z$.</dd>
<dt>$f,b$</dt><dd>Normalized frequency $\Lambda/\lambda$ and normalized propagation constant $b=f n_{\rm eff}$.</dd>
<dt>$\Phi,s_j$</dt><dd>For TE, $\Phi=H_x$ and $s_j=1/n_j^2$. For TM, $\Phi=E_x$ and $s_j=1$. These labels follow the 1D convention of <a href="https://doi.org/10.1002/nap2.70168">da Silva et al.</a></dd>
<dt>$\mathbf u,T_j,B,M$</dt><dd>The continuous field pair $(\Phi,s_j\partial_z\Phi)^T$ and the transfer matrices of a layer, a dimer and one period, respectively.</dd>
<dt>$q_j,\gamma_j,\zeta$</dt><dd>Transverse wavenumber, positive decay constant when $q_j=i\gamma_j$, and signed or complex Bloch multiplier over one period.</dd>
</dl></details>`;

// Only repository-authored text passes through this renderer. Typeset before
// parsing the HTML so inequalities and alignment marks reach KaTeX intact.
export function typeset(text,katex=globalThis.katex){
  return text.replace(/\$\$([\s\S]+?)\$\$|\$([^$]+?)\$/g,(_,block,inline)=>{
    const tex=(block??inline).trim().replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&amp;','&');
    return katex.renderToString(tex,{displayMode:block!==undefined,throwOnError:true,strict:'error',trust:false});
  });
}
export function chapterHTML(c,katex){
  return typeset(`<h1 id="chapterTitle" tabindex="-1">${c.title}</h1>
    <p class="doc-lead">${c.lead}</p>${c.id==='fields'?'<p class="doc-invite"><a href="#view=docs&chapter=dimer">Explore the interactive dimer derivation</a> to see how the same layer matrices predict the mode index and field profile.</p>':''}${notation}${c.body}`,katex);
}

export function showChapter(host,id,viewHash,openChapter,openModel,source){
  liveDimer?.dispose();
  disposeInteractiveExample?.();
  disposeInteractiveExample=null;
  disposeExampleLayout?.();
  disposeExampleLayout=null;
  liveDimer=null;
  const c=byId.get(id)??fields,i=chapters.indexOf(c);
  const chapterLink=(item,text)=>item?`<a href="#view=docs&chapter=${item.id}" ${item===c?'aria-current="page"':''}>${text}</a>`:'<span></span>';
  const list=groups.map(([group,ids])=>`<h2>${group}</h2>${ids.map(key=>chapterLink(byId.get(key),byId.get(key).label)).join('')}`).join('');
  const options=groups.map(([group,ids])=>`<optgroup label="${group}">${ids.map(key=>`<option value="${key}" ${key===c.id?'selected':''}>${byId.get(key).label}</option>`).join('')}</optgroup>`).join('');
  const prev=chapters[i-1],next=chapters[i+1];
  host.classList.toggle('with-dimer',c.id==='dimer');
  host.classList.remove('with-example');
  host.innerHTML=`<div class="doc-index">
      <strong>Documentation</strong>
      <div role="navigation" aria-label="Derivations">${list}</div>
      <label>Chapter<select>${options}</select></label>
    </div>
    <article>
      <div class="doc-context"><span>${c.label}</span><a data-model="${c.model}">Open ${names[c.model]}</a></div>
      ${chapterHTML(c)}
      <div class="doc-apply"><h2>Explore the result</h2>
        <a data-model="${c.model}">Open ${names[c.model]}</a>
        ${tools[c.id]?'<a class="doc-tool" target="_blank" rel="noopener"></a>':''}
      </div>
      <div class="doc-pages" role="navigation" aria-label="Adjacent chapters">
        ${chapterLink(prev,'← '+prev?.label)}${chapterLink(next,next?.label+' →')}
      </div>
    </article>`;
  for(const a of host.querySelectorAll('a[href^="#view=docs"]')){
    const chapter=new URLSearchParams(a.hash.slice(1)).get('chapter');
    a.dataset.chapter=chapter;
    a.hash=viewHash('docs',chapter);
  }
  for(const a of host.querySelectorAll('[data-model]'))a.href=viewHash(a.dataset.model);
  if(tools[c.id]){
    const [tool,label]=tools[c.id],link=host.querySelector('.doc-tool');
    const url=new URL(location.href);
    url.search='';
    url.searchParams.set('tool',tool);
    if(c.id==='eim'){
      url.searchParams.set('model','2d');
      url.searchParams.set('solver','eim');
    }
    url.hash=viewHash('design');
    link.href=url;
    link.textContent=label+' (new tab)';
  }
  host.querySelector('select').onchange=e=>openChapter(e.target.value);
  host.onclick=e=>{
    const a=e.target.closest('a[data-chapter],a[data-model]');
    if(!a||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button>0)return;
    e.preventDefault();
    if(a.dataset.chapter)openChapter(a.dataset.chapter);
    else openModel(a.dataset.model);
  };
  if(c.id==='dimer')liveDimer=mountDimer(host,source,viewHash);
  else {
    const mounted=[mountModelExample(host,c.id,source),
      mountDesignLive(host.querySelector('article'),c.id),mountRelationExample(host,c.id)];
    disposeInteractiveExample=()=>mounted.forEach(example=>example?.dispose?.());
    const example=host.querySelector('.doc-model-example:not(.doc-model-inline), .doc-live-example:not(.doc-stage-inline), .doc-relation:not(.doc-stage-inline)');
    if(example){
      host.classList.add('with-example');
      example.classList.add('doc-example-dock');
      const marker=document.createComment('Interactive example');
      host.querySelector('.doc-lead').after(marker);
      const wide=window.matchMedia('(min-width: 931px)');
      const placeExample=()=>wide.matches?host.append(example):marker.after(example);
      wide.addEventListener('change',placeExample);
      disposeExampleLayout=()=>wide.removeEventListener('change',placeExample);
      placeExample();
    }
  }
  host.querySelector('[aria-current="page"]')?.scrollIntoView({block:'nearest'});
}
