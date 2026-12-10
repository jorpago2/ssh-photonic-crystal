// Equations use the physical transverse coordinate z throughout.
export const design=[
{
  id:'dispersion', label:'Chromatic dispersion', model:'design',
  title:'How does the mode index determine dispersion?',
  lead:'The mode index and its wavelength derivative determine the group delay per unit length. The curvature of the index curve determines how that delay varies with wavelength.',
  body:String.raw`
<h2>From phase to group delay</h2>
<p>After propagating a distance $L$ along $y$, a monochromatic field accumulates a phase $\beta L$. Here $\beta=(\omega/c)n_{\mathrm{eff}}$ and $c$ is the speed of light in vacuum. For a narrow pulse on the same mode, differentiating this phase gives the group delay $\tau_g=L\,d\beta/d\omega$. We define the group index by $n_g=c\tau_g/L$.</p>
<p>The solver gives us $n_{\mathrm{eff}}$ as a function of vacuum wavelength $\lambda$. Since $\lambda=2\pi c/\omega$, we have $d\lambda/d\omega=-\lambda/\omega$. The chain rule then gives</p>
$$\begin{aligned}
n_g &= n_{\mathrm{eff}}+\omega\,\frac{dn_{\mathrm{eff}}}{d\omega}\\
    &= n_{\mathrm{eff}}-\lambda\,\frac{dn_{\mathrm{eff}}}{d\lambda}.
\end{aligned}$$
<h2>From group delay to the dispersion parameter</h2>
<p>We compare the arrival times of neighbouring wavelengths per unit length. When we differentiate $n_g$, the two terms containing the first derivative cancel. Hence</p>
<div class="result">
$$D=\frac{1}{L}\frac{d\tau_g}{d\lambda}
=\frac{1}{c}\frac{dn_g}{d\lambda}
=-\frac{\lambda}{c}\frac{d^2n_{\mathrm{eff}}}{d\lambda^2}.$$
<p>A straight segment of the index curve can have a substantial slope and still give $D=0$. To identify a zero crossing, we also check whether the curvature changes sign.</p>
</div>
<figure>
<svg viewBox="0 0 520 163" role="img" aria-label="Two decreasing index curves with the same slope at the centre. The concave-down curve lies below its tangent and gives positive dispersion. The concave-up curve lies above its tangent and gives negative dispersion." xmlns="http://www.w3.org/2000/svg">
<rect width="520" height="163" rx="6" fill="white"/>
<g fill="none" stroke="#30495d" stroke-width="1.3">
<path d="M37 36H234V132H37Z M297 36H494V132H297Z"/>
<path d="M47 54L224 102 M307 66L484 114" stroke="#718496" stroke-dasharray="6 4" stroke-width="2"/>
<path d="M47 65Q135.5 67 224 113" stroke="#0072b2" stroke-width="3"/>
<path d="M307 55Q395.5 101 484 103" stroke="#bd5100" stroke-width="3"/>
</g>
<circle cx="135.5" cy="78" r="3.6" fill="#0072b2"/><circle cx="395.5" cy="90" r="3.6" fill="#bd5100"/>
<g fill="#203547" font-size="16" font-family="Arial, sans-serif" text-anchor="middle">
<text x="135" y="23">Anomalous, D &gt; 0</text><text x="395" y="23">Normal, D &lt; 0</text>
<text x="135" y="153">Wavelength</text><text x="395" y="153">Wavelength</text>
<text transform="translate(21 84) rotate(-90)">Mode index</text><text transform="translate(281 84) rotate(-90)">Mode index</text>
</g></svg>
<figcaption>The dashed lines are tangents at the marked wavelengths. The two curves have the same local slope but opposite curvature.</figcaption>
</figure>
<p>With all lengths in metres, $D$ has units of $\mathrm{s/m^2}$. The app differentiates with respect to the numerical wavelength $\lambda_{\mathrm{nm}}$ in nanometres. With $c$ in metres per second, the value displayed in $\mathrm{fs/(nm\,cm)}$ is therefore</p>
$$D_{\mathrm{display}}=-\frac{10^{13}\lambda_{\mathrm{nm}}}{c}
\frac{d^2n_{\mathrm{eff}}}{d\lambda_{\mathrm{nm}}^2}.$$
<p>The factor combines $10^9$ from the wavelength conversion with $10^4$ from converting $\mathrm{s/m^2}$ to $\mathrm{fs/(nm\,cm)}$.</p>

<h2>How the dimer enters the derivative</h2>
<p>For a matched semi-infinite crystal, let $F(n,\lambda)=0$ denote the <a href="#view=docs&chapter=dimer">dimer resonance equation</a>, with $n=n_{\mathrm{eff}}$. We hold all physical dimensions fixed. If a material is dispersive, we substitute its index law into $F$ before taking derivatives.</p>
<p>Along a smooth, isolated branch the resonance condition continues to hold as $\lambda$ varies. We denote the partial derivatives at fixed wavelength and fixed trial index by $F_n$ and $F_\lambda$, respectively. A prime gives the total wavelength derivative along the mode branch. Hence</p>
$$0=\frac{dF}{d\lambda}=F_n n'+F_\lambda.$$
<p>At a simple root, $F_n\ne0$, so $n'=-F_\lambda/F_n$. Differentiating the same identity once more gives</p>
$$0=F_n n''+F_{nn}(n')^2+2F_{n\lambda}n'+F_{\lambda\lambda}.$$
<p>The mixed term appears twice because both partial derivatives change along the branch. We can now solve for the curvature and substitute it in $D$.</p>
$$n''=-\frac{F_{\lambda\lambda}+2F_{n\lambda}n'+F_{nn}(n')^2}{F_n}.$$
<p>Neither the resonance nor its derivatives contain the inter-dimer spacing $d_1$. Consequently, two matched structures have the same $D$ wherever the same branch remains localized in both. This comparison holds at the same physical wavelength. Holding $f=\Lambda/\lambda$ fixed while varying $d_1$ changes the wavelength.</p>

<h2>What the wavelength sweep computes</h2>
<p>The same dispersion definition also applies when we have only sampled mode indices, as in a <a href="#view=docs&chapter=finite">finite waveguide</a>. At an interior point, let $n_j=n_{\mathrm{eff}}(\lambda+j\,\delta\lambda)$. Five equally spaced samples give the centred estimate</p>
$$n''\simeq\frac{-n_{-2}+16n_{-1}-30n_0+16n_1-n_2}{12(\delta\lambda)^2}.$$
<p>The sweep uses unrounded indices and follows the mode from one wavelength to the next. Differentiating across a switch to another mode can produce a spurious dispersion peak. Near a crossing, the field maps help us check the branch. Small index errors also become more visible as the wavelength step decreases because the denominator scales as $(\delta\lambda)^2$.</p>
<p>Fixed material indices give waveguide dispersion alone. When the sweep updates the material indices, the derivative includes their wavelength dependence as well.</p>
`
},
{
  id:'apodization', label:'Spacer apodization', model:'design',
  title:'How do we choose the spacers for a target field profile?',
  lead:'We specify one positive field amplitude per dimer. The ratio between two successive amplitudes then fixes the spacer between those dimers.',
  body:String.raw`
<h2>Sample the field at equivalent positions</h2>
<p>We start from the <a href="#view=docs&chapter=dimer">matched dimer resonance</a> at the design wavelength. The left cladding, spacers and internal gaps have index $n_\ell$. Every dimer contains the same two films separated by a gap $d_3$. Only the inter-dimer spacing $d_{1,m}$ varies. It separates dimers $m$ and $m+1$, starting at $m=0$.</p>
<p>Let $C_m$ be the signed value of $\Phi$ at the entrance to dimer $m$. Each dimer reproduces the same internal field up to this scale factor. Thus $A_m=|C_m|$ gives the same relative envelope as the peak of $|\Phi|$ in each dimer. If the target specifies squared field magnitude, we first take its square root.</p>
<figure>
<svg viewBox="0 0 532 208" role="img" aria-label="Three identical dimers separated by a longer spacer and a shorter spacer. Orange samples increase then decrease, so the middle dimer has the largest amplitude." xmlns="http://www.w3.org/2000/svg">
<rect width="532" height="208" rx="6" fill="white"/>
<g fill="#eaf2f8"><rect x="28" y="110" width="477" height="48"/></g>
<path d="M55 110v48m80-48v48m106-48v48m80-48v48m54-48v48m80-48v48" stroke="#32658d" stroke-width="20"/>
<g fill="none" stroke="#63778a" stroke-width="1.4">
<path d="M45 77v33m186-72v72m134-33v33" stroke-dasharray="4 4"/>
<path d="M145 166v12m86-12v12m-86-6h86m100-6v12m34-12v12m-34-6h34"/>
<path d="M65 134h60m-60-5v10m60-10v10"/>
<path d="M45 77L231 38L365 77" stroke="#ba5000" stroke-width="2.5"/>
<path d="M465 82V53m-4 5 4-5 4 5m-4 24h30m-5-4 5 4-5 4"/>
</g>
<circle cx="465" cy="82" r="5" fill="white" stroke="#63778a"/><circle cx="465" cy="82" r="1.6" fill="#63778a"/>
<g fill="#ba5000"><circle cx="45" cy="77" r="5"/><circle cx="231" cy="38" r="5"/><circle cx="365" cy="77" r="5"/></g>
<g font-size="17" font-family="Arial, sans-serif" fill="#203547" text-anchor="middle">
<text x="45" y="60">A₀</text><text x="231" y="22">A₁</text><text x="365" y="60">A₂</text>
<text x="95" y="126">d₃</text><text x="188" y="198">Longer spacer</text><text x="348" y="198">Shorter spacer</text>
<text x="465" y="44">x</text><text x="450" y="94">y</text><text x="507" y="87">z</text>
</g></svg>
<figcaption>We sample the field at the left face of the first film in each pair. The orange line connects envelope samples. The field inside each dimer can change sign.</figcaption>
</figure>
<h2>Propagate from one dimer to the next</h2>
<p>On the matched resonance, a dimer multiplies the field by $a=-\exp(-\gamma_\ell d_3)$, where $\gamma_\ell=k_0\sqrt{n_{\mathrm{eff}}^2-n_\ell^2}$. The field that decays towards the left cladding grows as $\exp(+\gamma_\ell z)$ when followed towards increasing $z$. Each dimer returns the field to that same exponential solution. The next spacer therefore multiplies it by $\exp(+\gamma_\ell d_{1,m})$.</p>
$$\frac{C_{m+1}}{C_m}
=-\exp\!\left[\gamma_\ell(d_{1,m}-d_3)\right].$$
<p>The minus sign fixes a phase reversal between successive samples. A longer spacer allows more growth before the next dimer, so the envelope rises wherever $d_{1,m}>d_3$. It falls wherever $d_{1,m}\lt d_3$. With a uniform spacing this ratio reduces to the Bloch multiplier $\zeta$. A varying sequence instead has a separate ratio at each step.</p>
<h2>Invert the amplitude ratio</h2>
<p>Taking the logarithm of the magnitude isolates the spacer width. We can therefore work directly from the desired samples.</p>
<div class="result">
$$d_{1,m}=d_3+\frac{1}{\gamma_\ell}\ln\!\frac{A_{m+1}}{A_m}.$$
<p>Only relative amplitudes enter the design. To place the maximum inside the array, we use spacers wider than $d_3$ before the peak and narrower ones after it.</p>
</div>
<p>For example, suppose we want a Gaussian in the dimer number, centred at $m_0$ with width parameter $\sigma$. Substitution gives</p>
$$A_m=A_\mathrm{pk}\exp\!\left[-\frac{(m-m_0)^2}{2\sigma^2}\right],$$
$$d_{1,m}=d_3-\frac{m+1/2-m_0}{\gamma_\ell\sigma^2}.$$
<p>The required widths decrease linearly. This is a Gaussian in $m$. A Gaussian in physical distance requires an extra step because the sample positions obey $z_{m+1}-z_m=2d_2+d_3+d_{1,m}$. In that case the requested ratio itself depends on the spacer we are solving for.</p>

<h2>Can the profile extend indefinitely?</h2>
<p>A local increase in field amplitude can coexist with confinement. Multiplying the successive ratios gives the amplitude after $m$ spacers as a function of their accumulated widths.</p>
$$\frac{A_m}{A_0}=\exp\!\left[\gamma_\ell\sum_{j=0}^{m-1}(d_{1,j}-d_3)\right].$$
<p>Each identical dimer contributes an integrated squared field proportional to $A_m^2$. For bounded positive spacers, the field between dimers also has a bounded contribution relative to the adjacent amplitudes. Thus the semi-infinite mode has finite transverse norm precisely when</p>
$$\sum_{m=0}^{\infty} A_m^2\lt\infty.$$
<p>A falling envelope alone is insufficient. For a pure algebraic tail $A_m\propto(m+1)^{-p}$, we sum $(m+1)^{-2p}$. This series converges exactly when $p>1/2$. Other tails require the general sum. The cladding condition $n_{\mathrm{eff}}>n_c$ is still necessary for decay on the left.</p>
<h2>Check the realizable widths and the second boundary</h2>
<p>An exact zero sample would require a singular amplitude ratio. Even a smooth target can exceed the allowed spacer range. For example, extending the Gaussian above far enough would require a negative width. We can instead design a finite section and join it to a decaying tail.</p>
<p>The inverse tool limits requested widths to the specified fabrication range. For $N$ dimers, $N-1$ internal spacers set successive ratios. The <a href="#view=docs&chapter=finite">finite waveguide</a> must also satisfy the right cladding condition, which can shift both the mode index and the envelope. We therefore solve the finished stack and compare its normalized dimer peaks with the requested samples.</p>
`
},
{
  id:'eim', label:'Effective index method', model:'2d',
  title:'How do we include the waveguide height?',
  lead:'We first solve a vertical slab through each material column. The slab indices then replace the material indices in a lateral calculation. This gives an approximate mode of the finite cross-section.',
  body:String.raw`
<h2>Separate the vertical and lateral confinement</h2>
<p>In the 1D model the films extend indefinitely along $x$. In the 2D cross-section they have height $h$, with the same cladding above and below. Light still propagates along $y$. To estimate the effect of this extra boundary, we temporarily extend one column along $z$ and solve its symmetric slab mode.</p>
<figure>
<svg viewBox="0 0 540 240" role="img" aria-label="Left, a vertical cut through the first film of a finite array. Right, an even vertical slab field decaying on both sides. Below, the lateral stack retains each original width and uses the slab indices." xmlns="http://www.w3.org/2000/svg">
<rect width="540" height="240" rx="6" fill="white"/>
<rect x="41" y="33" width="196" height="100" fill="#ece7f4"/>
<rect x="60" y="56" width="149" height="54" fill="#c6ddea"/>
<path d="M75 56v54m42-54v54m35-54v54m42-54v54" stroke="#32658d" stroke-width="16"/>
<path d="M75 35v96" stroke="#c3540b" stroke-width="3" stroke-dasharray="6 3"/>
<path d="M41 107v26h28m-32-21 4-5 4 5m19 17 5 4-5 4" fill="none" stroke="#263b4b" stroke-width="1.5"/>
<circle cx="41" cy="133" r="5" fill="white" stroke="#263b4b"/><circle cx="41" cy="133" r="1.6" fill="#263b4b"/>
<path d="M245 56h9m-4.5 0v54m-4.5 0h9" fill="none" stroke="#263b4b" stroke-width="1.4"/>
<rect x="344" y="56" width="161" height="54" fill="#c6ddea"/>
<path d="M351 31v104m-5-79h160m-160 54h160" fill="none" stroke="#566f80" stroke-dasharray="4 3"/>
<path d="M355 31Q365 48 400 56Q518 83 400 110Q365 118 355 135" fill="none" stroke="#c3540b" stroke-width="3"/>
<rect x="41" y="181" width="196" height="29" fill="#ece7f4"/><rect x="60" y="181" width="149" height="29" fill="#c6ddea"/>
<path d="M75 181v29m42-29v29m35-29v29m42-29v29" stroke="#32658d" stroke-width="16"/>
<path d="M135 144v28m-5-6 5 6 5-6" fill="none" stroke="#30495d" stroke-width="1.8"/>
<g fill="#203547" font-size="16" font-family="Arial, sans-serif">
<text x="41" y="21">Finite cross-section</text><text x="342" y="21">Vertical slab field</text>
<text x="23" y="112">x</text><text x="24" y="150">y</text><text x="75" y="144">z</text><text x="259" y="88">h</text>
<text x="41" y="231">Equivalent lateral stack</text>
<text x="305" y="186">Same layer widths</text><text x="305" y="209">Slab indices in each column</text>
</g></svg>
<figcaption>The dashed orange line marks the vertical cut. We repeat the slab calculation through the spacer if its index exceeds the cladding index. The lateral calculation keeps the original film positions.</figcaption>
</figure>
<h2>Find the fundamental slab mode</h2>
<p>Let $n_j$ be the film or spacer index and let $\bar n_j$ be the effective index of its vertical slab. For $n_c\lt\bar n_j\lt n_j$, the field oscillates inside the slab and decays outside. We denote the vertical oscillation and decay constants by $k_{x,j}$ and $\alpha_j$.</p>
$$\begin{aligned}
k_{x,j} &= k_0\sqrt{n_j^2-\bar n_j^2},\\
\alpha_j &= k_0\sqrt{\bar n_j^2-n_c^2}.
\end{aligned}$$
<p>With the origin at mid-height and $t=h/2$, the fundamental mode is even. Choosing unit amplitude at the centre gives the scalar slab field</p>
$$\psi(x)=\begin{cases}
\cos(k_{x,j}x), & |x|\le t,\\
\cos(k_{x,j}t)e^{-\alpha_j(|x|-t)}, & |x|>t.
\end{cases}$$
<p>For the vertical TE slab we take $\psi=E_z$. Its derivative is continuous, so matching at $x=t$ gives $k_{x,j}\sin(k_{x,j}t)=\alpha_j\cos(k_{x,j}t)$. For vertical TM we take $\psi=H_z$. Now $(1/n^2)\partial_x H_z$ is continuous, so the ratio of squared indices enters the same equation.</p>
$$k_{x,j}\tan(k_{x,j}t)=
\begin{cases}
\alpha_j, & \text{vertical TE},\\
(n_j/n_c)^2\alpha_j, & \text{vertical TM}.
\end{cases}$$
<p>We solve this scalar equation for $\bar n_j$ on the fundamental branch $0\lt k_{x,j}t\lt\pi/2$. When $n_j=n_c$ the column is homogeneous, so we simply use $\bar n_j=n_c$. If a spacer has $n_j\lt n_c$, it has no guided vertical slab mode and the app directs us to the full-vector solver.</p>

<h2>Use the slab indices in the lateral stack</h2>
<p>The vertical calculation supplies one index per column for each polarization. To find the index of the entire waveguide, we now solve the <a href="#view=docs&chapter=finite">finite 1D matching problem</a> along $z$. In each film or spacer we use</p>
$$q_j^2=k_0^2\bigl(\bar n_j^2-n_{\mathrm{eff}}^2\bigr).$$
<p>The name of each slab polarization depends on the plane of confinement. The dominant electric component makes the correspondence explicit when we change from the vertical to the lateral problem.</p>
<ul>
<li><strong>Quasi-TE.</strong> The vertical TE slab gives $E_z$. In the lateral problem we propagate $\Phi=H_x$ with $s_j=1/\bar n_j^2$. Maxwell’s equations give the lateral electric profile $E_z\propto H_x/\bar n_j^2$.</li>
<li><strong>Quasi-TM.</strong> The vertical TM slab gives $H_z$, from which $E_x\propto H_z/n^2(x)$. In the lateral problem we propagate $\Phi=E_x$ directly, with $s_j=1$.</li>
</ul>
<p>Matching to decaying fields at both lateral boundaries determines $n_{\mathrm{eff}}$. The app then reconstructs a field map by multiplying the lateral electric profile by the vertical electric profile of the film slab. For quasi-TM, the factor $1/n^2(x)$ gives the expected jump in the normal electric field at the horizontal interfaces.</p>

<h2>When do we need the full-vector calculation?</h2>
<div class="result"><p>The slab equations are exact for each isolated, laterally uniform column. The approximation enters when we replace the finite cross-section by these independent slabs and reconstruct the field as a product. We retain only the fundamental vertical order of each polarization.</p></div>
<p>This reduction cannot describe hybridization between polarization families or coupling to higher vertical orders. It can also shift the predicted cutoff. For a <a href="#view=docs&chapter=dispersion">dispersion fit</a>, we recalculate the slab indices at every wavelength because vertical confinement changes even with constant material indices. We can then follow the corresponding full-vector mode by comparing its electric field with the EIM estimate. A similar field pattern alone does not guarantee similar spectral curvature.</p>
`
}
];
