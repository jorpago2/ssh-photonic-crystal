import {defaults,match,edges,spectrum} from '../physics.js?v=9';

// Draw a fixed example using the same two field ratios as the waveguide panel.
// The internal state differentiates with respect to z/Λ, hence the factor 2πf.
function crossing(){
  const p={...defaults,pol:'TM'},f=p.f;
  const root=edges(p,f,spectrum(p,f))[0];
  const x=n=>+(58+380*(n-2.56)/.12).toFixed(2);
  const y=r=>+(234-40*r).toFixed(2);
  const scale=2*Math.PI*f;
  const points=Array.from({length:121},(_,i)=>{
    const n=2.56+.001*i;
    return {n,...match(p,f,n*f)};
  });
  const curve=side=>points.map(r=>x(r.n)+','+y(r[side]/scale)).join(' ');
  const u=x(root.x/f),v=y(root.left/scale);
  return `<figure>
    <svg viewBox="0 0 464 292" width="100%" role="img" aria-label="For the reference TM mode, the cladding and crystal admittances intersect at effective index 2.619." style="background:white;color:#203040" fill="#203040" font-family="sans-serif" font-size="16">
      <path d="M66 15h30" stroke="#1b639a" stroke-width="3"/><text x="104" y="21">Cladding</text>
      <path d="M225 15h30" stroke="#b54807" stroke-width="3" stroke-dasharray="7 4"/><text x="263" y="21">Crystal</text>
      <rect x="58" y="34" width="380" height="200" fill="none" stroke="#203040"/>
      ${[0,1,2,3,4,5].map(t=>`<path d="M58 ${y(t)}h-5" stroke="#203040"/><text x="48" y="${y(t)+5}" text-anchor="end">${t}</text>`).join('')}
      ${[2.56,2.59,2.62,2.65,2.68].map(t=>`<path d="M${x(t)} 234v5" stroke="#203040"/><text x="${x(t)}" y="256" text-anchor="middle">${t}</text>`).join('')}
      <g fill="none" stroke-width="3">
        <polyline points="${curve('left')}" stroke="#1b639a"/>
        <polyline points="${curve('right')}" stroke="#b54807" stroke-dasharray="7 4"/>
      </g>
      <path d="M${u} 234V${v}l28 -34" stroke="#203040" fill="none" stroke-dasharray="3 3"/>
      <circle cx="${u}" cy="${v}" r="5" stroke="white" stroke-width="1.5"/>
      <text x="${u+32}" y="${v-36}">${(root.x/f).toFixed(3)}</text>
      <text x="248" y="280" text-anchor="middle">Trial effective index</text>
      <text transform="translate(20 134) rotate(-90)" text-anchor="middle">Im(Y / Y₀)</text>
    </svg>
    <figcaption>Part of the first gap for the reference TM design at $\\lambda=1$ µm. Each trial index gives one point on each curve. At the intersection we can match both tangential fields with a single choice of amplitude.</figcaption>
  </figure>`;
}

export const boundaries=[
  {
    id:'edge',label:'Semi-infinite waveguide',model:'edge',
    title:'Which mode can propagate along a single edge?',
    lead:'The field must decay away from the boundary on both sides. Of the trial indices that allow decay, only those that also satisfy electric and magnetic field continuity give a guided edge mode.',
    body:String.raw`
<h2>1. The field in the cladding</h2>
<p>We place the boundary at $z=0$, midway through a spacer, with the crystal extending towards positive $z$. At a fixed vacuum wavelength we try a propagation constant $\beta=k_0 n_{\rm eff}$ along $y$. In the uniform cladding, a field that decays towards $z=-\infty$ has the form</p>
$$\Phi_c(z)=A\,e^{+\gamma_c z},\qquad \gamma_c=\sqrt{\beta^2-k_0^2 n_c^2}.$$
<p>The positive sign matters. As we move to the right, we approach the boundary and the field grows. This solution requires $n_{\rm eff}>n_c$ for forward propagation. With $g_c=s_c\gamma_c$, the two continuous quantities at the boundary are therefore</p>
$$\mathbf u_c(0)=A\begin{pmatrix}1\\g_c\end{pmatrix}.$$
<p>In the <a href="#view=docs&chapter=fields">layer convention</a>, the first component is $H_x$ for TE and $E_x$ for TM. The second, $s\,\partial_z\Phi$, is proportional to the other tangential field. Matching both components enforces Maxwell’s boundary conditions.</p>

<h2>2. Which Bloch wave decays into the crystal?</h2>
<p>For the same trial index we form the <a href="#view=docs&chapter=bulk">one-period matrix</a> $M$. In a gap its two Bloch multipliers are reciprocal. With $t=\operatorname{tr}(M)/2$ and $|t|>1$, the solution that decays to the right has</p>
$$\zeta=t-\operatorname{sgn}(t)\sqrt{t^2-1},\qquad |\zeta|\lt 1.$$
<p>At equivalent points one period apart, both field components acquire this same factor. Thus $M\mathbf u_B=\zeta\mathbf u_B$. The first row fixes the ratio of the two components at the crystal surface wherever $M_{12}\ne0$.</p>
$$\frac{u_{B,2}}{u_{B,1}}=\frac{\zeta-M_{11}}{M_{12}}.$$

<h2>3. Continuity of the tangential fields</h2>
<p>We can scale the Bloch field to match $\Phi_c(0)=A$. That choice also fixes its derivative, so the second component must already have the correct ratio to the first. Equivalently, the cladding field itself must reproduce its shape after one cell.</p>
<div class="result">
$$M\begin{pmatrix}1\\g_c\end{pmatrix}=\zeta\begin{pmatrix}1\\g_c\end{pmatrix}.$$
<p>Eliminating $\zeta$ between the rows gives a scalar equation that also works when $M_{12}=0$.</p>
$$M_{21}+(M_{22}-M_{11})g_c-M_{12}g_c^2=0.$$
<p>We solve this equation for $n_{\rm eff}$ and retain a root only if $|M_{11}+M_{12}g_c|\lt 1$. Otherwise the field does not decay into the crystal.</p>
</div>
<p>In the waveguide panel we find the root by comparing these field ratios on the two sides. With the time dependence $e^{-i\omega t}$, Maxwell’s equations give the normalized surface impedance for TE and the normalized surface admittance for TM,</p>
$$\begin{aligned}
 \mathrm{TE}\quad\frac{E_y/H_x}{Z_0}&=\frac{i}{k_0}\frac{u_2}{u_1},\\
 \mathrm{TM}\quad\frac{-H_y/E_x}{Y_0}&=\frac{i}{k_0}\frac{u_2}{u_1}.
\end{aligned}$$
<p>Here $Z_0$ is the free-space impedance and $Y_0=1/Z_0$. For the evanescent solutions considered here, $u_2/u_1$ is real. Hence both normalized ratios are purely imaginary and the plot shows their imaginary parts, using the same coordinate axes on both sides.</p>
${crossing()}
<h2>4. How can the mode lose confinement?</h2>
<p>In the cladding, the amplitude decay length is $1/\gamma_c$. In the crystal, after $m$ cells the amplitude is multiplied by $\zeta^m$. Equating its magnitude to $\exp(-m\Lambda/L_{\rm p})$ gives</p>
$$L_{\rm p}=-\frac{\Lambda}{\ln|\zeta|}.$$
<p>At the <strong>cladding light line</strong>, $\gamma_c$ vanishes and the exterior tail ceases to decay. At a <strong>crystal band edge</strong>, $|\zeta|$ reaches one and the field ceases to decay into the crystal, even if the cladding still confines it. A negative multiplier simply reverses the field sign from one cell to the next.</p>
<p>When the cladding and spacer are identical, the matching equation simplifies considerably. The <a href="#view=docs&chapter=dimer">dimer derivation</a> shows why the effective index and penetration depth can then be adjusted separately.</p>`
  },
  {
    id:'dimer',label:'Matched dimer',model:'edge',
    title:'Why can the spacer change penetration without shifting the effective index?',
    lead:'When the cladding matches the spacer, the two half-spacers simply rescale the field required at the boundary. The dimer must reproduce the ratio of tangential fields. That condition fixes the effective index, while the full cell determines whether the mode decays.',
    body:String.raw`
<p class="doc-invite">Try varying the spacer thickness $d_1$ at fixed wavelength. We follow the same first-gap solution from the unit cell to the band diagram. The cladding tracks the spacer index throughout the interactive calculation.</p>
<div data-live="structure"></div>
<h2>1. Why do the two half-spacers cancel from the mode condition?</h2>
<p>We consider two identical films of index $n_h$ and thickness $d_2$. The gap $d_3$, the spacer $d_1$ and the cladding all have index $n_\ell$. At a fixed wavelength we seek a forward guided mode with $n_\ell\lt n_{\rm eff}\lt n_h$. Its transverse wavenumber in a film and decay constant in a spacer are</p>
$$\begin{aligned}
q_h&=k_0\sqrt{n_h^2-n_{\rm eff}^2},\\
\gamma_\ell&=k_0\sqrt{n_{\rm eff}^2-n_\ell^2}.
\end{aligned}$$
<p>We group the three central layers into the dimer matrix $B$. The physical cell still begins at the midpoint of the spacer.</p>
$$\begin{aligned}
B&=T_h(d_2)T_\ell(d_3)T_h(d_2),\\
M&=T_\ell(d_1/2)\,B\,T_\ell(d_1/2).
\end{aligned}$$
<p>The left cladding requires $\Phi\propto e^{+\gamma_\ell z}$. In the matching spacer this exponential continues unchanged in form. Writing $g=s_\ell\gamma_\ell$, we have</p>
$$\mathbf u_+=\binom{1}{g},\qquad T_\ell(d)\mathbf u_+=e^{\gamma_\ell d}\mathbf u_+.$$
<p>For a <a href="#view=docs&chapter=edge">single-edge mode</a>, $M\mathbf u_+=\zeta\mathbf u_+$. Since the final half-spacer also preserves each exponential separately, any unwanted exponential leaving the dimer would survive to the end of the cell. The dimer must therefore reproduce the field ratio at its entrance.</p>
$$B\mathbf u_+=a\mathbf u_+,\qquad \zeta=a\,e^{+\gamma_\ell d_1}.$$
<p>The scalar $a$ is the signed field amplitude at the dimer exit divided by its value at the entrance. The condition on $B$ contains no $d_1$.</p>

<h2>2. The field across the two films</h2>
<p>At any spacer plane we write the field in terms of amplitudes $A_+$ and $A_-$. We measure the local distance $\xi$ to the right from that plane, so</p>
$$\Phi(\xi)=A_+e^{\gamma_\ell\xi}+A_-e^{-\gamma_\ell\xi}.$$
<p>The signs describe growth and decay along $z$. At the plane, adding the amplitudes gives $\Phi$, while subtracting them gives $s_\ell\partial_z\Phi/g$. Consequently, after crossing a film we recover the amplitudes from the two continuous field components using</p>
$$A_\pm=\tfrac12\left(u_1\pm u_2/g\right).$$
<p>We apply the <a href="#view=docs&chapter=fields">film transfer matrix</a> to each input $(1,\pm g)^T$ and use this sum and difference at the exit. With $t=q_h d_2$ and $R=g/(s_h q_h)$, one film acts on the amplitudes as</p>
$$\binom{A_+}{A_-}_{\!\rm out}
=\begin{pmatrix}P&-C\\C&Q\end{pmatrix}
\binom{A_+}{A_-}_{\!\rm in},$$
$$\begin{aligned}
P&=\cos t+\tfrac12(R-R^{-1})\sin t,\\
Q&=\cos t-\tfrac12(R-R^{-1})\sin t,\\
C&=\tfrac12(R+R^{-1})\sin t.
\end{aligned}$$
<p>The left boundary fixes the input to $(1,0)$ up to scale. The first film produces $(P,C)$. Across the gap, the two amplitudes acquire opposite exponential factors. Thus, with $h=\gamma_\ell d_3$, the second film receives $(P e^h,C e^{-h})$ and produces</p>
$$\begin{aligned}
A_+^{\rm out}&=P^2e^h-C^2e^{-h},\\
A_-^{\rm out}&=C(Pe^h+Qe^{-h}).
\end{aligned}$$

<h2 data-stage="root">3. Which equation determines the effective index?</h2>
<p>We require $A_-^{\rm out}=0$. If $C=0$, both films transmit the input up to a sign and $\zeta=e^{\gamma_\ell(d_1+d_3)}>1$. This solution grows into the crystal. The remaining possibility is $Pe^h+Qe^{-h}=0$. Substituting $P$ and $Q$ gives</p>
$$2\cos t\cosh h+(R-R^{-1})\sin t\sinh h=0.$$
<div class="result">
<p>Dividing by $2\sin t\cosh h$ leaves the dimer equation used for design.</p>
$$\begin{aligned}
F(n_{\rm eff},\lambda)&=\cot(q_h d_2)\\
&-\frac12\left(\frac{s_h q_h}{s_\ell\gamma_\ell}
-\frac{s_\ell\gamma_\ell}{s_h q_h}\right)\\
&\hspace{1em}\times\tanh(\gamma_\ell d_3)=0.
\end{aligned}$$
<p>At a given $\lambda$, we vary $n_{\rm eff}$ in $q_h$ and $\gamma_\ell$ until the two terms agree. The weights are $s_j=1/n_j^2$ for TE and $s_j=1$ for TM. The materials, $d_2$ and $d_3$ set the root.</p>
</div>
<div data-live="root"></div>
<p>For the first gap we search $0\lt q_h d_2\lt \pi$ within the guided index interval. Higher branches occupy successive intervals between the poles of the cotangent. We can use the preceding sine–cosine equation within each open interval to avoid mistaking a pole for a root. A guided root need not exist in every interval.</p>

<h2 data-stage="field">4. When does this root give an edge mode?</h2>
<p>On resonance, $Pe^h=-Qe^{-h}$. Substituting this equality into the surviving amplitude and using the unit determinant $PQ+C^2=1$ gives</p>
$$a=A_+^{\rm out}=-(PQ+C^2)e^{-h}=-e^{-h}.$$
<div class="result">
$$\zeta=-\exp[\gamma_\ell(d_1-d_3)].$$
<p>For this termination the mode decays only when $d_1\lt d_3$. Increasing $d_1$ towards $d_3$ extends the field farther into the crystal. At equality the cell-to-cell amplitude stops decaying, even though the dimer equation can still have a real root.</p>
</div>
<div data-live="field"></div>
<p>As long as the branch stays guided and localized, changing $d_1$ alone leaves the entire function $n_{\rm eff}(\lambda)$ unchanged over the common wavelength range. Its <a href="#view=docs&chapter=dispersion">dispersion</a> is therefore unchanged as well. This comparison holds at fixed physical wavelength. Holding $f=\Lambda/\lambda$ fixed instead changes $\lambda$ when $d_1$ changes.</p>

<h2 data-stage="transition">5. What happens when the two spacings become equal?</h2>
<p>As $d_1$ approaches $d_3$, successive cells carry nearly equal field amplitudes with opposite signs. At equality the two spacings are indistinguishable. The smallest period is now $\Lambda/2$, so the first two bands of the original cell meet at $K\Lambda=\pi$. The dimer root survives, but its field extends through the crystal.</p>
<p>We can see the same transition in the complex plane. Let $\rho=|\zeta|$. The matched field requires $\Phi_{m+1}=-\rho\Phi_m$ at successive cuts. A propagating Bloch wave instead has $\Phi_{m+1}=e^{iK\Lambda}\Phi_m$. The difference between these two amplitude ratios is</p>
$$q(K)=\rho+e^{iK\Lambda}.$$
<p>As real $K$ runs through one Brillouin zone, $q$ traces a unit circle centred at $\rho$. The winding number $W$ counts its turns around the origin. At $\rho=1$ the circle passes through zero, so $W$ is undefined. Beyond this point the gap reopens, but the matched field grows into the crystal and cannot represent a mode bound to this edge.</p>
<div data-live="transition"></div>
<p>This correspondence applies to the matched first-gap branch with the cell cut at the spacer midpoint. The <a href="#view=docs&chapter=topology">Zak phase and winding</a> chapter relates it to the symmetry of the bulk fields.</p>
<h2>6. What changes when the cladding index differs from the spacer index?</h2>
<p>When $n_c\ne n_\ell$, the cladding imposes $g_c=s_c\gamma_c$ at the cut. For a field of unit amplitude there, the two coefficients entering the first film are now</p>
$$A_\pm=\tfrac12(1\pm g_c/g)\,e^{\pm\gamma_\ell d_1/2}.$$
<p>This expression assumes the spacer is still evanescent. Unless $g_c=g$, both terms are present. Changing $d_1$ alters their ratio and generally shifts the root. The full <a href="#view=docs&chapter=edge">boundary equation</a> remains valid even when the spacer supports oscillatory fields.</p>
<p>The table below uses a separate, fixed example so that we can compare matched and unmatched claddings at the same wavelength.</p>
<figure>
<table><thead><tr><th>$n_c$</th><th>$d_1$ (nm)</th><th>$n_{\rm eff}$</th><th>$\zeta$</th></tr></thead>
<tbody>
<tr><td>1.6</td><td>100</td><td>2.619</td><td>−0.272</td></tr>
<tr><td>1.6</td><td>150</td><td>2.619</td><td>−0.521</td></tr>
<tr><td>1.8</td><td>100</td><td>2.625</td><td>−0.272</td></tr>
<tr><td>1.8</td><td>150</td><td>2.621</td><td>−0.522</td></tr>
</tbody></table>
<figcaption>First-gap TM solutions of the full cell equation at 1000 nm. We keep $n_h=3.5$, $n_\ell=1.6$, $d_2=100$ nm and $d_3=200$ nm. Only the matched pair has the same effective index for both spacer widths.</figcaption>
</figure>`
  },
  {
    id:'finite',label:'Finite waveguide',model:'finite',
    title:'What changes when the crystal has a second edge?',
    lead:'In a finite waveguide the field must decay in both exterior claddings. When the fields at the two edges overlap, the isolated edge mode can split into an even and an odd supermode with different propagation constants.',
    body:String.raw`
<h2>1. Decay in both claddings</h2>
<p>We place $N$ complete cells between identical claddings. The first cell begins at $z=0$ and the last ends at $L=N\Lambda$. For $n_{\rm eff}>n_c$ the exterior fields are</p>
$$\begin{aligned}
\Phi(z)&=A\,e^{+\gamma_c z} & (z\lt 0),\\
\Phi(z)&=B_R\,e^{-\gamma_c(z-L)} & (z>L).
\end{aligned}$$
<p>With $\gamma_c=k_0\sqrt{n_{\rm eff}^2-n_c^2}$ and $g_c=s_c\gamma_c$, the signs of the weighted derivatives at the two ends are opposite. We choose $A=1$ and propagate the left field through the stack using the <a href="#view=docs&chapter=bulk">cell matrix</a>.</p>
$$\binom{u_1(L)}{u_2(L)}=M^N\binom{1}{g_c}.$$
<div class="result">
<p>Continuity at the right fixes $B_R=u_1(L)$ and requires $u_2(L)=-g_c B_R$. Eliminating the unknown amplitude gives the finite-waveguide equation</p>
$$\begin{pmatrix}g_c&1\end{pmatrix}M^N\binom{1}{g_c}=0.$$
</div>
<p>At fixed wavelength, each guided root determines $\beta=k_0n_{\rm eff}$. Decay inside the periodic region is optional for a finite stack. Consequently the equation also finds modes that extend across the interior. The projected bulk bands help us distinguish these modes from a pair localized near the edges.</p>

<h2>2. How does mirror symmetry simplify the calculation?</h2>
<p>The index profile is unchanged when we reflect it about $z=L/2$. We can therefore choose $\Phi$ to be even or odd about that plane. An even field has zero derivative at the centre, whereas an odd field vanishes there. Up to normalization we can start with</p>
$$\mathbf u_{\rm even}=\binom{1}{0},\qquad
\mathbf u_{\rm odd}=\binom{0}{1/\Lambda}.$$
<p>For odd $N$ the centre lies in a $d_3$ gap. For even $N$ it lies in a $d_1$ spacer. The solver propagates each starting field from that plane to the right boundary. Reflection then satisfies the left boundary automatically. In the field-matching plot, the even and odd curves cross zero wherever $u_2(L)+g_cu_1(L)=0$.</p>
<details><summary>Why does the plot show a normalized mismatch?</summary>
<p>The code differentiates with respect to $z/\Lambda$. At the right boundary this gives $v_1=u_1(L)$, $v_2=\Lambda u_2(L)$ and $g=\Lambda g_c$. The plotted function is</p>
$$\frac{v_2+g v_1}{\sqrt{v_1^2+v_2^2}\sqrt{1+g^2}}.$$
<p>The denominator keeps the curves bounded as the field amplitude varies. It is positive, so the zeros give precisely the same propagation constants.</p></details>

<h2>3. From index splitting to coupling length</h2>
<figure>
<img src="illustrations/finite.svg" width="320" height="172" alt="The even edge field has equal signed amplitudes near the two ends of a four-cell waveguide." />
<figcaption>The even supermode has the same field sign at reflected points. In the odd supermode the signs are opposite. Parity here describes the scalar field of the entire guide.</figcaption>
</figure>
<p>When both modes exist, a coherent superposition can concentrate light near one edge. As it propagates along $y$, the two components accumulate a relative phase $(\beta_{\rm even}-\beta_{\rm odd})y$. After a phase change of $\pi$, their interference pattern is reflected about the centre. The corresponding transfer length is</p>
$$L_{\rm c}=\frac{\pi}{|\beta_{\rm even}-\beta_{\rm odd}|}
=\frac{\lambda}{2|n_{\rm even}-n_{\rm odd}|}.$$
<p>Here $n_{\rm even}$ and $n_{\rm odd}$ are the two effective indices. This two-mode interpretation assumes coherent excitation and negligible loss. The splitting can be much smaller than the last displayed decimal, so we use the unrounded indices.</p>

<h2>4. The isolated edge in the limit of many cells</h2>
<p>Inside a gap we can write the left boundary field as a sum of the two Bloch solutions. Their amplitudes after $N$ periods scale as $\zeta^N$ and $\zeta^{-N}$, with $|\zeta|\lt 1$. For a parity eigenmode normalized to $\Phi(0)=1$, symmetry fixes $\Phi(L)=+1$ or $-1$. The field and its weighted derivative must therefore stay bounded at the far end.</p>
<p>As $N$ increases, the coefficient of the growing solution at the left must approach zero, provided the branch stays away from a band edge. The remaining field then satisfies exactly the <a href="#view=docs&chapter=edge">single-edge condition</a>. By reflection the right edge has the same limiting index.</p>
<details><summary>How fast does the splitting decrease?</summary>
<p>Let $c_+$ and $c_-$ be the left boundary coefficients of the decaying and growing Bloch eigenvectors, respectively. For a regular choice of eigenvectors, parity and the right boundary condition keep the output vector finite. In that same basis its coefficients are</p>
$$c_+\zeta^N,\qquad c_-\zeta^{-N}.$$
<p>Thus $c_-=O(|\zeta|^N)$. At a simple isolated-edge root $n_*$, the growing coefficient vanishes linearly, so $c_-\simeq c_-'(n_*)(n_{\rm eff}-n_*)$. To leading order both index shifts, and hence their splitting, are of order $|\zeta(n_*)|^N$ or smaller. This estimate loses its usefulness near $|\zeta|=1$.</p></details>
<div class="result"><p>With matched cladding, both edge indices approach the <a href="#view=docs&chapter=dimer">dimer root</a>. At finite $N$, however, changing $d_1$ changes how far the field reaches into the guide. The overlap between the edges changes as a result, and the two indices generally shift.</p></div>`
  }
];
