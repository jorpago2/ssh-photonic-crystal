const chapters={
  fields:'Fields and transfer matrices',bulk:'Bloch bands',topology:'Zak phase and winding',
  edge:'The semi-infinite waveguide',dimer:'The matched dimer',finite:'The finite waveguide',
  dispersion:'Chromatic dispersion',eim:'The effective index method'
};

// Each entry gives the physical interpretation, an optional equation, a
// practical reading of the result, and the corresponding documentation chapter.
export const topics={
  neff:['Effective index','The effective index gives the phase accumulated along the propagation direction y. A larger index gives a shorter guided wavelength at the same optical frequency.',
    'n_{\\rm eff}=\\frac{\\beta}{k_0},\\qquad k_0=\\frac{2\\pi}{\\lambda}',
    'Here λ is the vacuum wavelength. Two modes can have very similar effective indices and different transverse fields.','fields'],
  beta:['Propagation constant','The propagation constant β is the phase shift per unit length along y.',
    'e^{i\\beta y},\\qquad \\beta=2\\pi n_{\\rm eff}/\\lambda',
    'The sweep reports β in inverse micrometres.','fields'],
  frequency:['Normalized frequency','The period Λ sets the length scale. The vertical axis of the band diagram gives the ratio of this period to the vacuum wavelength.',
    '\\frac{\\omega\\Lambda}{2\\pi c}=\\frac{\\Lambda}{\\lambda}',
    'At fixed normalized frequency, increasing the period also increases the wavelength. Keep λ fixed to compare geometries at the same wavelength.','bulk'],
  wavelength:['Vacuum wavelength','This is the wavelength in free space. It sets the frequency at which we evaluate the material indices and solve for the mode.',
    '\\lambda=2\\pi c/\\omega','The wavelength along the waveguide is λ divided by the effective index.','fields'],
  dimer:['Dimerization','Each unit cell contains two films of thickness d₂. The gap d₃ separates the films within a dimer. The spacer d₁ separates adjacent dimers.',
    '\\frac{\\Delta}{\\Lambda}=\\frac{d_3-d_1}{4\\Lambda},\\quad \\Lambda=d_1+2d_2+d_3',
    'Moving this slider widens one gap and narrows the other by the same amount. The period and film thickness stay fixed. At zero, both gaps are equal.','bulk'],
  polarization:['Polarization in the planar model','Light propagates along y, the layers alternate along z and the structure is uniform along x.',
    '\\mathrm{TE}:\\ H_x,\\qquad \\mathrm{TM}:\\ E_x',
    'We follow the photonic crystal convention of da Silva et al. The field plot shows the signed component indicated above, normalized to its peak magnitude.','fields'],
  bands:['Reading the projected bands','At the selected frequency, each grey interval contains extended Bloch waves of the infinite crystal. The intervals between bands are gaps.',
    '\\frac{k_y\\Lambda}{2\\pi}=n_{\\rm eff}\\frac{\\Lambda}{\\lambda}',
    'Divide the horizontal coordinate by the vertical coordinate to read the effective index. A waveguide mode in a gap must also satisfy the boundary conditions at the termination.','bulk'],
  zak:['Zak phase','The Zak phase measures how a Bloch mode changes over one Brillouin zone. For an isolated band with inversion symmetry, we can read it from the field parity at the zone centre and boundary.',
    'e^{i\\theta_{\\rm Zak}}=\\xi(0)\\,\\xi(\\pi/\\Lambda)',
    'Even parity gives ξ = +1 and odd parity gives ξ = −1. Equal signs give 0 and opposite signs give π. We use the centre of d₃ as the origin. A shift by half a period swaps the labels.','topology'],
  parity:['Field symmetry','We compare the same field component at equal distances on either side of the centre of the structure.',
    '\\phi(-z)=+\\phi(z)\\ \\text{or}\\ -\\phi(z)',
    'An even field keeps its sign. An odd field reverses sign and vanishes at the centre. Both can have symmetric intensity profiles.','finite'],
  factor:['Cell amplitude ratio','The Bloch factor ζ compares the signed field at equivalent positions in successive cells of the semi-infinite crystal.',
    '\\phi(z+\\Lambda)=\\zeta\\,\\phi(z)',
    'A magnitude below one means that the field decays into the crystal. A negative sign means a π phase shift per cell. The squared field scales by |ζ|².','edge'],
  depth:['Amplitude decay length','This distance measures how far the mode penetrates into the crystal. The field envelope falls to 1/e of its initial amplitude over one decay length.',
    '\\frac{\\ell}{\\Lambda}=-\\frac{1}{\\ln|\\zeta|}',
    'The squared field falls to 1/e over half this distance. The structure panel reports the amplitude decay length in periods. The table and sweep use micrometres.','edge'],
  matching:['Matched cladding','When the cladding and spacer have the same index, the left boundary continues the spacer material.',
    'n_{\\rm c}=n_{\\ell}',
    'In the semi-infinite guide, varying d₁ changes penetration without shifting the effective index, provided the mode remains localized and λ, d₂, d₃ and the material indices stay fixed. A finite guide can also couple its two edges.','dimer'],
  localization:['Edge localization in 1D','We first check whether the mode lies in an internal gap of the infinite crystal. We then compare the integrated squared field in the two outer quarters of the stack with that in the central half.',
    'F_{\\rm out}=\\frac{\\int_{\\rm outer}|\\phi|^2\\,dz}{\\int_{\\rm stack}|\\phi|^2\\,dz}',
    'We label a gap mode as edge-localized when the outer quarters contain more than half of this integral. The test excludes the claddings. Localization alone does not establish a topological origin.','finite'],
  group:['Group index','The group index gives the delay of a narrowband pulse per unit propagation length. It includes the wavelength dependence of the mode index.',
    'n_g=n_{\\rm eff}-\\lambda\\frac{dn_{\\rm eff}}{d\\lambda}',
    'Divide the group index by the speed of light in vacuum to obtain the delay per unit length.','dispersion'],
  dispersion:['Chromatic dispersion','Dispersion measures how the group delay per unit length changes with vacuum wavelength. We follow the same mode and hold the geometry fixed when differentiating.',
    'D=-\\frac{\\lambda}{c}\\frac{d^2n_{\\rm eff}}{d\\lambda^2}',
    'Positive D corresponds to anomalous dispersion and negative D to normal dispersion. The map uses fs/(nm cm). Where shown, the zero contour interpolates between samples.','dispersion'],
  eim:['Effective index method','We first solve the vertical slab for its fundamental mode. Its effective index then enters the lateral waveguide calculation.',
    '', 'This approximation separates the vertical and lateral field profiles. The full-vector solver includes coupling between field components across the cross-section.','eim'],
  target2d:['Search index','Both solvers look for modes near this trial effective index. The effective index method keeps the nearest modes across the selected polarization families.',
    '\\beta_{\\rm target}=k_0 n_{\\rm target}',
    'Changing the target or requesting more modes can reveal other solutions of the same guide. The solver classifies the modes after finding them.','eim'],
  polarization2d:['Polarization in 2D','Light propagates along y. The electric field of a quasi-TE mode is predominantly along z. For a quasi-TM mode it is predominantly along x.',
    '', 'A vector mode can contain both components. The effective index method assigns the polarization from the slab family.','eim'],
  localization2d:['Edge localization in 2D','We integrate the squared electric field over the stack cross-section. The outer fraction measures how much lies in the first and last quarters of its width.',
    'F_{\\rm out}=\\frac{\\int_{\\rm outer}|\\mathbf E|^2\\,dA}{\\int_{\\rm stack}|\\mathbf E|^2\\,dA}',
    'The classification also checks the position of the peak and the decay towards the centre. The slab approximation uses the reconstructed dominant component. This test alone cannot establish a topological origin.','eim'],
  residual:['Eigenmode residual','The residual measures how closely the numerical mode satisfies the discretized field equations.',
    '', 'A small residual indicates that the numerical solver has satisfied those equations closely. The mesh spacing and boundary position can still affect the effective index.','eim'],
  overlap:['Field overlap','We compare the electric field of each candidate with the mode at the preceding sweep point, after aligning the structures.',
    '', 'Values near one indicate similar field profiles. Near a crossing, inspect the fields because two modes may have similar overlaps. This quantity is used for mode tracking and does not give coupling efficiency.','eim']
};

export function info(key){
  const [title]=topics[key];
  return '<button type="button" class="info-button" data-info="'+key+'" title="'+title+'" aria-label="About '+title.toLowerCase()+'" aria-haspopup="dialog"><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="7.6"/><path d="M10 9.5V14"/><circle cx="10" cy="6.5" r=".6"/></svg></button>';
}

export function setExample(root,key,text){
  const trigger=root.querySelector('button[data-info="'+key+'"]');
  if(trigger)trigger.dataset.example=text;
}

export function installHelp(){
  if(document.getElementById('contextHelp'))return;
  const dialog=document.createElement('dialog');
  dialog.id='contextHelp';
  dialog.setAttribute('aria-labelledby','contextTitle');
  dialog.innerHTML='<div class="info-heading"><h2 id="contextTitle"></h2><button type="button" aria-label="Close explanation" autofocus>×</button></div><p></p><div class="formula"></div><p></p><p class="info-example"></p><a target="_blank" rel="noopener"></a>';
  document.body.append(dialog);
  document.querySelectorAll("[data-help]").forEach(el=>el.insertAdjacentHTML("beforeend",info(el.dataset.help)));
  const [heading,lead,formula,note,example,link]=dialog.children;
  heading.querySelector('button').onclick=()=>dialog.close();
  dialog.onclick=e=>{
    const r=dialog.getBoundingClientRect();
    if(e.target===dialog&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))dialog.close();
  };
  document.addEventListener('click',event=>{
    const trigger=event.target.closest('button[data-info]');
    if(!trigger)return;
    const [title,body,equation,detail,chapter]=topics[trigger.dataset.info];
    heading.firstElementChild.textContent=title;
    lead.textContent=body;
    note.textContent=detail;
    example.textContent=trigger.dataset.example||'';
    example.hidden=!example.textContent;
    formula.hidden=!equation;
    if(equation)window.katex.render(equation,formula,{displayMode:true});
    const url=new URL(document.getElementById('modelNav')?location.href:'index.html',location.href);
    const params=new URLSearchParams(location.hash.slice(1));
    params.set('view','docs');
    params.set('chapter',chapter);
    params.delete('experiment');
    url.hash=params.toString();
    link.href=url;
    link.textContent=chapters[chapter]+' ↗';
    link.setAttribute('aria-label','Read '+chapters[chapter]+' in Documentation (opens in a new tab)');
    dialog.showModal();
    dialog.scrollTop=0;
    const r=trigger.getBoundingClientRect(),w=dialog.offsetWidth,h=dialog.offsetHeight;
    const clamp=(n,max)=>Math.max(12,Math.min(n,max-12));
    dialog.style.left=clamp(r.left+r.width/2-w/2,document.documentElement.clientWidth-w)+'px';
    dialog.style.top=clamp(r.bottom+h+16<innerHeight?r.bottom+6:r.top-h-6,innerHeight-h)+'px';
  });
}
