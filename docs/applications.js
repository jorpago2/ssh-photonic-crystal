export const applications=[
{
 id:'cutoff',label:'Guidance and localization',model:'edge',
 title:'What sets the cutoff wavelength?',
 lead:'An isolated edge mode must decay in two different media. The cladding light line tests confinement on the outside. The Bloch multiplier tests confinement inside the crystal.',
 body:String.raw`
 <figure><svg viewBox="0 0 540 156" role="img" aria-label="On the left the field decays into the cladding. On the right the envelope decreases from one crystal cell to the next.">
 <rect x="12" y="37" width="170" height="89" fill="#f3f0fa"/><rect x="182" y="37" width="346" height="89" fill="#e1edf6"/>
 <path stroke="#6488a9" stroke-width="12" d="M194 37v89m38-89v89m46-89v89m38-89v89m46-89v89m38-89v89m46-89v89m38-89v89"/>
 <path stroke="#263b50" d="M182 28v107M12 118h516"/>
 <path stroke="#b94d06" fill="none" stroke-width="3" d="M12 117C112 117 151 107 182 46C242 86 349 110 528 116"/>
 <g fill="#203549" font-size="16" text-anchor="middle"><text x="90" y="21">Cladding decay</text><text x="358" y="21">Cell-to-cell decay</text><text x="182" y="151">z = 0</text><text x="521" y="146">z</text></g></svg>
 <figcaption>The orange line sketches the amplitude envelope. The field can oscillate and change sign within the crystal.</figcaption></figure>
 <h2>When does the field spread into the cladding?</h2>
 <p>The left tail is proportional to $e^{\gamma_c z}$ for $z<0$, with $\gamma_c=k_0\sqrt{n_{\rm eff}^2-n_c^2}$. Its amplitude falls by a factor $e$ over $1/\gamma_c$. As $n_{\rm eff}$ approaches $n_c$ from above, this length diverges. Below the cladding light line in effective index, the transverse wavenumber is real and the exterior supports propagating waves.</p>
 <h2>When does the field spread into the crystal?</h2>
 <p>After $m$ periods the amplitude at equivalent planes scales as $|\zeta|^m$. Equating this to $\exp(-m\Lambda/L_{\rm pen})$ gives $L_{\rm pen}=-\Lambda/\ln|\zeta|$. Thus the penetration length diverges at $|\zeta|=1$, even if the exterior still supports an evanescent field.</p>
 <p>For the <a href="#view=docs&chapter=dimer">matched dimer</a>, $\ln|\zeta|=\gamma_\ell(d_1-d_3)$. Increasing $d_1$ to $d_3$ at fixed wavelength therefore removes edge localization while $n_{\rm eff}$ can remain above $n_c$. By contrast, if $d_1<d_3$ stays fixed and the branch reaches the matched light line, $\gamma_\ell=\gamma_c\to0$ and both decay lengths diverge together.</p>
 <h2>Can we predict the matched light-line wavelength?</h2>
 <p>At the threshold $n_{\rm eff}=n_c=n_\ell$. Write $q_*=k_0\sqrt{n_h^2-n_\ell^2}$ for the film wavenumber there. In the dimer equation, $\tanh(\gamma_\ell d_3)/\gamma_\ell\to d_3$ while $\gamma_\ell\tanh(\gamma_\ell d_3)\to0$. The limiting equation is therefore</p>
 $$\cot(q_*d_2)=\frac{s_h q_*d_3}{2s_\ell}.$$
 <div class="result"><p>With constant material indices we first solve for $t=q_*d_2$ on the branch of interest. For the first branch $0<t<\pi/2$. We then recover</p>
 $$\lambda_{\rm cut}=\frac{2\pi d_2}{t}\sqrt{n_h^2-n_\ell^2}.$$</div>
 <p>For the site's TM reference cell, $n_h=3.5$, $n_\ell=1.6$, $d_2=100$ nm and $d_3=200$ nm. Hence $\cot t=t$ and $\lambda_{\rm cut}\simeq2.273$ µm. This is a threshold of the ideal semi-infinite model with fixed indices. With dispersive materials the indices must be evaluated at the unknown cutoff wavelength.</p>
 <p>A finite stack has a second exterior boundary. Its guided modes can extend across all the cells while still decaying into both claddings. We therefore use the <a href="#view=docs&chapter=finite">finite mode equation</a> to locate their light-line thresholds. Loss of an edge peak alone does not establish radiation or a bound state in the continuum.</p>`
},
{
 id:'coupling',label:'Coupling between edges',model:'finite',
 title:'How does an index splitting give a coupling length?',
 lead:'A symmetric and an antisymmetric mode accumulate different phases along the waveguide. When their relative phase changes by π, a field launched at one edge can appear at the other.',
 body:String.raw`
 <h2>Build a field on the left edge</h2>
 <p>Consider a mirror-symmetric finite waveguide with a well-isolated edge pair. Let $u_S$ and $u_A$ be equally power-normalized symmetric and antisymmetric fields, with signs chosen to add at the left edge. Their sum and difference define two orthogonal combinations,</p>
 $$u_L=(u_S+u_A)/\sqrt2,\qquad u_R=(u_S-u_A)/\sqrt2.$$
 <p>For weakly overlapping edges these combinations are concentrated on opposite sides. After propagation over a distance $y$, each supermode acquires its own phase $\beta_{S,A}y$. Substituting $u_S$ and $u_A$ back into the sum gives</p>
 $$u(y)=e^{i\bar\beta y}\left[u_L\cos(\kappa y)+i u_R\sin(\kappa y)\right],$$
 <p>where $\bar\beta=(\beta_S+\beta_A)/2$ and $\kappa=(\beta_S-\beta_A)/2$. The power in the right combination is therefore $\sin^2(\kappa y)$ for unit input power.</p>
 <div class="result"><p>The first maximum occurs at $|\kappa|L_c=\pi/2$. Since $\beta=k_0n_{\rm eff}$,</p>
 $$L_c=\frac{\pi}{2|\kappa|}=\frac{\lambda}{2|n_S-n_A|}.$$
 <p>The full beat length is $2L_c$. Complete transfer between the two combinations need not put all the power in one physical end cell.</p></div>
 <figure><svg viewBox="0 0 480 196" role="img" aria-label="Power in the left and right combinations interchanges after one coupling length and returns after two.">
 <rect x="42" y="31" width="396" height="124" fill="#fff" stroke="#253746"/>
 <path d="M240 31v124" stroke="#526276" stroke-dasharray="4 4"/>
 <path d="M42 31C112 31 170 155 240 155S368 31 438 31" fill="none" stroke="#0068a6" stroke-width="3"/>
 <path d="M42 155C112 155 170 31 240 31S368 155 438 155" fill="none" stroke="#b54d08" stroke-width="3" stroke-dasharray="7 4"/>
 <g font-size="16" fill="#203549" text-anchor="middle"><text x="94" y="20" fill="#0068a6">Left</text><text x="240" y="20" fill="#a44609">Right</text><text x="24" y="37">1</text><text x="24" y="159">0</text><text x="42" y="177">0</text><text x="240" y="177">L<tspan baseline-shift="sub" font-size="12">c</tspan></text><text x="438" y="177">2L<tspan baseline-shift="sub" font-size="12">c</tspan></text><text x="461" y="177">y</text></g></svg>
 <figcaption>Fractional power in the two combinations as light propagates along $y$. The left combination is solid and the right one is dashed.</figcaption></figure>
 <h2>Why can the two displayed indices look identical?</h2>
 <p>At $\lambda=1$ µm the reference TM stack with four cells gives $|n_S-n_A|\simeq1.525\times10^{-3}$, so $L_c\simeq328$ µm. With nine cells the splitting falls to $2.262\times10^{-6}$ and $L_c$ rises to about 221 mm. Both indices then round to 2.619. We always evaluate the difference before rounding.</p>
 <h2>Why does the order of the spacers matter?</h2>
 <p>In the matched structure, let $C_i$ be the field just before dimer $i$ at the isolated resonance $n_e$. The ratio of the first and last amplitudes depends only on the sum of the spacer thicknesses. However, the finite mode condition also contains paths that switch between the two spacer exponentials at different dimers.</p>
 <details><summary>Derive the weak-splitting estimate used to rank spacer orders</summary>
 <p>For a trial effective index $n$, mirror symmetry makes the two off-diagonal entries of the dimer matrix opposite in the growing and decaying exponential basis. We write</p>
 $$B_{\rm exp}(n)=\begin{pmatrix}a&g\\-g&d\end{pmatrix}.$$
 <p>At $n_e$, $g=0$ and $ad=1$. The physical solution enters in the growing component, which decays towards the left exterior. At the right exterior this component must vanish, so we solve $T_{11}=0$ for the complete stack.</p>
 <p>Divide $T_{11}$ by the nonzero amplitude of the path that stays in the growing component throughout. That path now contributes 1. The next term switches at dimers $i$ and $j$, with a factor $-g^2$. Between the switches every propagation factor is inverted at resonance. Relative to the original path, the factor is therefore $|C_i/C_j|^2$. The same expression includes the two endpoint dimers because their diagonal entries are reciprocal.</p>
 $$H=\sum_{i<j}|C_i/C_j|^2.$$
 <p>Here $g'(n_e)$ denotes the derivative with respect to the trial index at fixed wavelength. Expanding $g(n)\simeq g'(n_e)(n-n_e)$ gives the leading equation $1-g'(n_e)^2 H(n-n_e)^2\simeq0$. The two roots have opposite shifts to this order. Their half-splitting gives</p>
 $$|\kappa|\simeq\frac{k_0}{|g'(n_e)|\sqrt H}.$$
 <p>Permuting the spacers changes $H$ even when the total length stays fixed. We use this local expansion to rank candidate orders and solve the finite waveguide to obtain the actual splitting. The estimate can fail near cutoff or when other modes approach the pair.</p></details>`
},
{
 id:'coating',label:'Matching with a coating',model:'design',
 title:'Can a coating recover the matched edge resonance?',
 lead:'A coating can transform the tangential fields at the crystal entrance. If their ratio matches the one supplied by an infinite spacer, the original dimer resonance is recovered at the design wavelength.',
 body:String.raw`
 <figure><svg viewBox="0 0 510 133" role="img" aria-label="The coating lies between the exterior and the first half-spacer.">
 <rect x="12" y="42" width="486" height="53" fill="#dfedf7"/><rect x="12" y="42" width="100" height="53" fill="#eeeaf5"/>
 <rect x="112" y="42" width="89" height="53" fill="#f5cc94"/><path fill="#2e608d" d="M273 42h46v53h-46zM387 42h46v53h-46z"/>
 <path d="M112 30v74m89-74v74" stroke="#203549" stroke-dasharray="4 3"/>
 <g fill="#203549" font-size="16" text-anchor="middle"><text x="62" y="75">Cladding</text><text x="156" y="75">Coating</text><text x="237" y="75">d₁/2</text><text x="353" y="75">d₃</text><text x="156" y="24">Thickness t</text><text x="353" y="24">First dimer</text><text x="112" y="122">−t</text><text x="201" y="122">0</text><text x="490" y="122">z</text></g></svg>
 <figcaption>At $z=-t$ the cladding sets the field ratio. At $z=0$ we require the ratio of the matched spacer.</figcaption></figure>
 <h2>Specify the required fields</h2>
 <p>We first solve the <a href="#view=docs&chapter=dimer">matched dimer equation</a> for $n_e$ and check $|\zeta|<1$. To recover that solution with a different exterior we also need $n_e>n_c$ so that the external field decays. Define $u=s_c\gamma_c$ and $v=s_\ell\gamma_\ell$, with $\gamma_j=k_0\sqrt{n_e^2-n_j^2}$. The normalized input vector is $(1,u)^T$. The required output is proportional to $(1,v)^T$.</p>
 <h2>Propagate through the coating</h2>
 <p>Let the coating have thickness $t$, index $n_f$, polarization weight $s_f$ and $q^2=k_0^2(n_f^2-n_e^2)$. Applying the layer matrix gives the output field $P$ and weighted derivative $Q$,</p>
 $$\begin{aligned}
 P&=\cos(qt)+u\,\frac{\sin(qt)}{s_f q},\\
 Q&=-s_f q\sin(qt)+u\cos(qt).
 \end{aligned}$$
 <p>Matching the two vectors requires $F=Q-vP=0$. We group the terms multiplying the sine into a single coefficient $C=s_f q^2+uv/s_f$. The matching condition then reads</p>
 <div class="result">$$F=(u-v)\cos(qt)-C\,\frac{\sin(qt)}{q}=0.$$</div>
 <p>This equation specifies a combination of index and thickness. It also shows why an arbitrary coating index need not give an acceptable thickness.</p>
 <h2>Which thicknesses are possible?</h2>
 <p>When $q$ is real and positive, the transverse field oscillates. Using the two-argument arctangent keeps the correct quadrant,</p>
 $$t_m=\frac{\operatorname{atan2}\!\left(q(u-v),C\right)+m\pi}{q},\qquad m\in\mathbb Z.$$
 <p>We keep positive thicknesses within the fabrication limits. When $q=i\alpha$ with $\alpha>0$, the equation becomes $\tanh(\alpha t)=\alpha(u-v)/C$ for $C\ne0$. A finite positive solution requires the right side to lie strictly between zero and one. For $C=0$ we check $F$ directly. At $q=0$, the limit is $u-v-Ct=0$.</p>
 <h2>Does a match at one wavelength preserve dispersion?</h2>
 <p>Even with constant material indices, $qt$ changes with wavelength. To make the match follow the original branch locally, evaluate $F$ along $n_e(\lambda)$ at fixed thickness. Let $F(\lambda,n_f)$ include all the other wavelength dependences. Differentiating $F(\lambda,n_f(\lambda))=0$ once and then twice gives, for $F_{n_f}\ne0$,</p>
 $$n_f'=-F_\lambda/F_{n_f},$$
 $$n_f''=-\frac{F_{\lambda\lambda}+2F_{\lambda n_f}n_f'
      +F_{n_fn_f}(n_f')^2}{F_{n_f}}.$$
 <p>For a simple guided root these conditions match the effective index through second order in wavelength. They specify the required local material dispersion. A physical film must also have suitable loss and measured optical constants over the intended band.</p>`
}
];
