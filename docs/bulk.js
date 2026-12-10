import {defaults, spectrum} from '../physics.js?v=9';
import {parityFigure} from '../design-topology-parity.js?v=41';

// Use the same calculated standing waves as the topology tool. The example
// stays fixed when the reader changes the working geometry in a different tab.
function referenceFields(){
  const p=defaults,band=spectrum(p,p.f).bands[0];
  const centre=band.h.k===0?band.h:band.l;
  const boundary=band.h.k===1?band.h:band.l;
  return parityFigure({
    polarization:p.pol,normalized_frequency:p.f,film_index:p.nh,spacer_index:p.nl,
    d1_nm:p.d1,d2_nm:p.d2,period_nm:p.d1+2*p.d2+p.d3,
    centre_neff:centre.x/p.f,boundary_neff:boundary.x/p.f,
    centre_parity:centre.parity,boundary_parity:boundary.parity
  });
}

export const bulk=[
  {
    id:'bulk',label:'Bloch bands',model:'bulk',
    title:'Which effective indices can propagate in the crystal?',
    lead:'At a fixed wavelength, each bulk band spans a range of effective indices. We find that range by asking whether the field can repeat from cell to cell with just a phase shift.',
    body:String.raw`
<h2>Follow the field across one period</h2>
<p>Light propagates along $y$ with propagation constant $\beta=k_0 n_{\rm eff}$. The layers repeat along $z$, so we also need the transverse Bloch wavenumber $K$, labelled $k_z$ in the plots. These two wavenumbers describe changes along different axes.</p>
<p>The <a href="#view=docs&chapter=fields">unit-cell transfer matrix</a> $M$ takes the two tangential field quantities from one spacer midpoint to the next. For a Bloch solution, both quantities acquire the same factor $\zeta$ over that distance.</p>
$$M\mathbf u(z)=\mathbf u(z+\Lambda)=\zeta\,\mathbf u(z)$$
$$\zeta=e^{iK\Lambda}$$
<p>Thus $\zeta$ must be an eigenvalue of $M$. Expanding $\det(M-\zeta I)=0$ gives</p>
$$\zeta^2-(\operatorname{tr}M)\zeta+\det M=0.$$
<p>Each layer matrix has unit determinant, so their product does too. Dividing by $\zeta$ leaves $\zeta+\zeta^{-1}=2\cos(K\Lambda)$ on one side and the trace on the other.</p>
<div class="result">
$$\cos(K\Lambda)=\frac{M_{11}+M_{22}}{2}.$$
<p>At a trial $n_{\rm eff}$ we can evaluate the right-hand side from the layer thicknesses and refractive indices alone.</p>
</div>

<h2>Separate propagating and evanescent Bloch waves</h2>
<p>Let $t$ denote half the trace. In this lossless model $t$ is real, and the two solutions are reciprocal.</p>
$$\zeta_\pm=t\pm\sqrt{t^2-1}$$
<ul>
<li>Within a <strong>band</strong>, $|t|\lt 1$. Both multipliers have unit magnitude. The field extends through the crystal and gains a real Bloch phase per period.</li>
<li>At a <strong>band edge</strong>, $t=+1$ or $-1$. The field repeats with the same sign at $K=0$ or reverses sign at $K=\pi/\Lambda$. Two adjacent bands can also touch there.</li>
<li>In a <strong>gap</strong>, $|t|\gt 1$. One solution decays towards $+z$ and the other towards $-z$. Neither remains bounded in both directions in the infinite crystal.</li>
</ul>
<p>If we terminate the crystal, however, only one of those decay directions may be needed. This is how a gap can accommodate an <a href="#view=docs&chapter=edge">edge mode</a>.</p>

<h2>Read the projected bands</h2>
<figure>
<svg viewBox="0 0 442 218" role="img" aria-label="Two schematic bands versus transverse Bloch wavenumber. Projecting each curve onto the vertical effective index axis gives two allowed intervals separated by a gap." style="background:white;max-width:100%" font-size="15" fill="#20384d">
  <text x="144" y="21" text-anchor="middle" font-weight="600">Bloch bands</text>
  <text x="351" y="21" text-anchor="middle" font-weight="600">Allowed indices</text>
  <g fill="#dbeaf5"><rect x="280" y="50" width="36" height="28"/><rect x="280" y="122" width="36" height="34"/></g>
  <g fill="none" stroke="#30495d" stroke-width="1.3"><rect x="42" y="34" width="203" height="139"/><rect x="280" y="34" width="36" height="139"/>
    <path d="M143.5 173v-5M245 173v-5M42 173v-5"/></g>
  <g fill="none" stroke="#7d95a6" stroke-dasharray="4 4">
    <path d="M144 50H316M245 78H316M245 122H316M144 156H316"/></g>
  <g fill="none" stroke="#106798" stroke-width="3">
    <path d="M42 78C76 78 110 50 143.5 50S211 78 245 78"/>
    <path d="M42 122C76 122 110 156 143.5 156S211 122 245 122"/></g>
  <g text-anchor="middle"><text x="42" y="191">−1</text><text x="143.5" y="191">0</text><text x="245" y="191">1</text><text x="144" y="212">KΛ / π</text></g>
  <text transform="translate(18 104) rotate(-90)" text-anchor="middle">Effective index</text>
  <text x="330" y="69">Band 1</text><text x="330" y="105" fill="#a24100">Gap</text><text x="330" y="144">Band 2</text>
</svg>
<figcaption>One wavelength, shown schematically. Sweeping the real Bloch phase through a full zone fills the two shaded intervals. In the projected map, these same intervals run horizontally at the selected frequency.</figcaption>
</figure>
<p>The site plots normalized frequency $f=\Lambda/\lambda$ against $b=\beta\Lambda/(2\pi)$. Along a horizontal slice, we can therefore read the effective index from $n_{\rm eff}=b/f$. The grey regions collect every solution with real $K$, regardless of its transverse phase.</p>
<p>For example, the default TM cell has $\Lambda=500$ nm and $f=0.5$, hence $\lambda=1000$ nm. Band 1 spans $n_{\rm eff}=2.719$ to $2.777$, while band 2 spans $2.352$ to $2.494$ (rounded). At $n_{\rm eff}=2.619$ we lie between those bands. A wave can decay into the crystal at that index, but we still need the boundary condition to establish a guided mode.</p>

<details><summary>How does the solver locate the band edges?</summary>
<p>The cell is mirror symmetric. At either zone endpoint, a nondegenerate standing wave has definite parity both at the left cut and at the midpoint of $d_3$. We can therefore solve just the left half of the cell. Let $P$ transfer the field from the cut to the midpoint.</p>
$$P=T_\ell(d_3/2)\,T_h(d_2)\,T_\ell(d_1/2)$$
<p>An even field has zero slope at its symmetry plane. An odd field vanishes there. At the left cut we can thus start with $(1,0)^{\mathsf T}$ or $(0,1)^{\mathsf T}$ in arbitrary units. The output is the first or second column of $P$. Setting one output component to zero enforces the corresponding parity at the midpoint.</p>
$$
\begin{array}{c|c|c|c}
\text{Cut}&\text{Midpoint}&\text{Root}&K\Lambda\\ \hline
\text{Even}&\text{Even}&P_{21}=0&0\\
\text{Odd}&\text{Odd}&P_{12}=0&0\\
\text{Even}&\text{Odd}&P_{11}=0&\pi\\
\text{Odd}&\text{Even}&P_{22}=0&\pi
\end{array}
$$
<p>Reflecting successively about the two planes translates the field by one period. The two parity signs therefore multiply to the Bloch factor. The solver searches for each root separately, then checks the trace between adjacent roots. The <a href="#view=docs&chapter=topology">Zak phase</a> uses the parity at the midpoint.</p>
</details>`
  },
  {
    id:'topology',label:'Zak phase and winding',model:'design',
    title:'How do the band fields reveal the SSH phase?',
    lead:'For an isolated band in this mirror-symmetric crystal, two standing waves determine the Zak phase. The first gap also admits a winding construction that connects this bulk result to the decay of the matched edge field.',
    body:String.raw`
<h2>Read the parity from the field</h2>
<p>We first solve the <a href="#view=docs&chapter=bulk">infinite crystal</a> at the zone centre and boundary. At those two points, reflection takes a Bloch wave back to the same transverse wavenumber modulo $2\pi/\Lambda$. If the band is isolated, reflection can therefore only multiply its field by a sign.</p>
<p>We measure that sign about the midpoint $z_0$ of $d_3$. For equal distances $u$ on either side,</p>
$$\Phi(z_0+u)=p\,\Phi(z_0-u).$$
<p>An even profile has $p=+1$ and zero slope at the midpoint. An odd profile has $p=-1$ and a node there. We call the two measured signs $p_0$ at $K=0$ and $p_\pi$ at $K=\pi/\Lambda$.</p>
<figure>
${referenceFields()}
<figcaption>Band 1 of the default TM crystal at 1000 nm. The field is even at the zone centre and odd at the zone boundary. In the lower plot the two ends have opposite signs because translation by one period reverses the field. The next cell starts with the sign reached at the end of this one, so the field stays continuous.</figcaption>
</figure>

<h2>Convert the two signs into a geometric phase</h2>
<p>The Zak phase $\phi_{\rm Zak}$ measures how the periodic part of a Bloch mode changes in phase as we follow one isolated band around a Brillouin zone. Mirror symmetry relates the modes in the two halves of the zone. Their net phase is then fixed by how they join at the endpoints.</p>
$$e^{i\phi_{\rm Zak}}=p_0p_\pi$$
<p>Equal parities give $0$ and opposite parities give $\pi$, modulo $2\pi$. The plotted band therefore has Zak phase $\pi$. The site leaves this label unresolved if a band is incomplete or touches another band.</p>
<details><summary>Why does the integral reduce to the parity product?</summary>
<p>We place the coordinate origin at $z_0$ and write $\Phi_K=e^{iK(z-z_0)}U_K$. The function $U_K$ is periodic in space. We normalize it over one period with the scalar eigenproblem's weight $s$ and choose phases smoothly, identifying the two zone endpoints by the reciprocal lattice translation.</p>
$$\langle U,V\rangle_s=\int_{\rm cell}s(z)U^*(z)V(z)\,dz$$
$$\mathcal A(K)=i\langle U_K,\partial_K U_K\rangle_s$$
<p>Reflection $\mathcal I$ about $z_0$ preserves this inner product. Thus $\mathcal I U_K=e^{i\alpha(K)}U_{-K}$ for a real phase $\alpha$. Differentiating gives a minus sign from the argument $-K$ and a phase derivative from the exponential.</p>
$$\mathcal A(K)+\mathcal A(-K)=-\partial_K\alpha(K)$$
<p>Integrating the two halves together gives</p>
$$\begin{aligned}
\phi_{\rm Zak}&=\int_{-\pi/\Lambda}^{\pi/\Lambda}\mathcal A(K)\,dK\\
&=\alpha(0)-\alpha(\pi/\Lambda).
\end{aligned}$$
<p>At the two endpoints, $e^{i\alpha}$ is the parity sign of the full Bloch field. Since each sign is its own inverse, exponentiating the difference gives their product.</p>
</details>
<p>The choice of origin matters. Moving the symmetry plane by $\Lambda/2$ preserves $p_0$ and reverses $p_\pi$. Both crystals in an interface comparison must therefore use a cell convention tied to the physical junction.</p>

<h2>Construct the winding circle from the matched edge field</h2>
<p>We now specialize to the <a href="#view=docs&chapter=dimer">matched dimer resonance</a> in the first gap, with $n_c=n_\ell$. At this resonance the field amplitude $\Phi_m$ at successive cell cuts obeys</p>
$$\Phi_{m+1}=-\rho \Phi_m,\qquad \rho=e^{\gamma_\ell(d_1-d_3)}.$$
<p>Here $\gamma_\ell=k_0\sqrt{n_{\rm eff}^2-n_\ell^2}$ is evaluated at the resonance. The winding tool uses the positive ratio $\rho$, whereas the signed Bloch multiplier is $\zeta=-\rho$.</p>
<p>To see where the circle comes from, we test a real Bloch phase $\theta=K\Lambda$. A trial field has $\Phi_{m+1}=e^{i\theta}\Phi_m$, so the mismatch in the recurrence, per unit input amplitude, is</p>
$$q(\theta)=\frac{\Phi_{m+1}+\rho \Phi_m}{\Phi_m}=\rho+e^{i\theta}.$$
<p>This $q$ is a dimensionless complex number. Its real part is $\rho+\cos\theta$ and its imaginary part is $\sin\theta$. Hence one zone traces a circle of radius one centred at $\rho$ on the real axis.</p>
<p>The matched edge field itself must satisfy $q=0$. When $0<\rho<1$, this requires a complex Bloch phase $K\Lambda=\pi-i\ln\rho$ modulo $2\pi$. Its positive imaginary part gives decay into the crystal. This explains why the circle drawn for real $K$ surrounds the origin even though none of its points coincides with the origin.</p>
<figure>
<svg viewBox="0 0 450 198" role="img" aria-label="Two circles of radius one on the complex plane. The first encloses the origin and the second misses it. Orange points mark the leftmost value at the zone boundary." style="background:white;max-width:100%" fill="#20384d" font-size="15">
  <g stroke="#778998" stroke-width="1.25" fill="none"><path d="M16 91H205M82 21V162M236 91H435M259 21V162"/></g>
  <g stroke="#126698" stroke-width="3" fill="none"><circle cx="109" cy="91" r="52"/><circle cx="344" cy="91" r="52"/><path d="M119 32l-11 7 11 7M354 32l-11 7 11 7"/></g>
  <g fill="#20384d"><circle cx="82" cy="91" r="4"/><circle cx="259" cy="91" r="4"/></g>
  <g fill="#bf5007"><circle cx="57" cy="91" r="4.5"/><circle cx="292" cy="91" r="4.5"/></g>
  <g stroke="#20384d" stroke-width="2"><path d="M109 86v10M344 86v10"/></g>
  <g text-anchor="middle"><text x="82" y="111">0</text><text x="259" y="111">0</text><text x="109" y="111">ρ</text><text x="344" y="111">ρ</text>
    <text x="82" y="17">Im q</text><text x="259" y="17">Im q</text><text x="191" y="81">Re q</text><text x="423" y="81">Re q</text>
    <text x="109" y="184">ρ &lt; 1, W = 1</text><text x="344" y="184">ρ &gt; 1, W = 0</text></g>
</svg>
<figcaption>The winding number counts net turns about the black origin. The orange point is $q(\pi)=\rho-1$. When it passes through zero, the phase of $q$ is undefined there and the winding can change.</figcaption>
</figure>
$$W=\frac{\Delta_{\rm zone}\arg q}{2\pi}$$
<p>With the positive phase convention above, $\rho\lt1$ gives one turn and a field that decays to the right. For $\rho\gt1$ the circle misses the origin and the matched solution grows to the right. At equal spacings $\rho=1$, the first folded gap closes and the field retains its magnitude from cell to cell.</p>

<h2>Connect the winding to the first band</h2>
<p>The parity calculation follows the actual Bloch band, whereas the circle holds the matched resonance index fixed. For this symmetric cell and a matched resonance strictly inside the first gap, the two calculations agree through the zone-boundary parity.</p>
$$p_0=+1,\qquad p_\pi=\operatorname{sgn}(\rho-1)$$
$$e^{i\phi_{\rm Zak}}=(-1)^W$$
<details><summary>How does the transfer matrix fix the sign at the zone boundary?</summary>
<p>At the matched resonance, the two spacer exponentials acquire the reciprocal factors $-\rho$ and $-1/\rho$ over a cell. To extract $M_{12}$, we launch a mathematical test field with $\Phi=0$ and $s_\ell\partial_z\Phi=1$ at the cut. In the spacer its growing and decaying amplitudes are $+1/(2s_\ell\gamma_\ell)$ and $-1/(2s_\ell\gamma_\ell)$. After one cell their sum gives</p>
$$M_{12}=\frac{\rho^{-1}-\rho}{2s_\ell\gamma_\ell}.$$
<p>Now consider the sign of $M_{12}$ as we scan down in effective index. Above the highest material index the test field grows from zero and $M_{12}$ is positive. Each simple zero reverses that sign and means that both cuts are nodes. Such a solution lies at a band edge because mirror symmetry gives $M_{11}=M_{22}$, so $\det M=1$ forces $M_{11}=M_{22}=\pm1$ when $M_{12}=0$.</p>
<p>The highest-index periodic field is nodeless and even. Of the two standing waves bounding the first open gap, one has a node at the cut and the other has zero slope there. If $M_{12}$ is negative inside the gap, we have already passed the node at the high-index edge. That field is odd about the cut and hence even about the cell centre, since a period reverses its sign. If $M_{12}$ is positive, the node belongs to the lower edge instead. Band 1 is then odd about the centre at the zone boundary. In either case $p_\pi=-\operatorname{sgn}(M_{12})$.</p>
</details>
<div class="result"><p><strong>What can we infer about a particular mode?</strong> The winding identifies the decaying side of this matched first-gap solution. If the exterior index changes, the bulk parities stay the same but the boundary equation changes. We therefore check <a href="#view=docs&chapter=edge">field matching</a> and follow the mode back to the matched reference while the gap remains open and the field stays localized.</p></div>
<p>At an interface between two crystals we need a common gap and matching tangential fields for the solutions that decay away from the junction. A mode can peak at that junction and have an index in the gap even when an ordinary local defect confines it. To identify its topological origin we also need the bulk phases and the termination. The Zak phase alone cannot give the effective index.</p>
<p>For the general relation between inversion parity, Zak phase and surface impedance, see <a href="https://doi.org/10.1103/PhysRevX.4.021017">Xiao, Zhang and Chan, Physical Review X 4, 021017 (2014)</a>. The winding construction above uses the specific matched dimer recurrence.</p>`
  }
];
