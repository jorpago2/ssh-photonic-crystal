import {axes} from '../diagram.js?v=1';

export const fields={
  id:'fields',label:'Fields and transfer matrices',model:'bulk',
  title:'How do we propagate the field through one period?',
  lead:'At a fixed wavelength and trial effective index, two tangential field components determine the field everywhere in a layer. Matching them at each interface gives the transfer matrix of the entire stack.',
  body:String.raw`
  <figure>
    <svg viewBox="0 0 530 188" role="img" aria-label="One period along z. Two high-index films of thickness d₂ enclose a gap d₃. Half a spacer d₁ lies at either end. Light propagates along y, out of the page.">
      <path fill="#e1edf6" d="M75 64h420v62H75z"/>
      <path fill="#2e608d" d="M135 64h78v62h-78zM357 64h78v62h-78z"/>
      <path stroke="#283d50" fill="none" stroke-width="1.5" d="M75 64h420v62H75zM75 47V36h420v11M135 132v9h300v-9"/>
      <path stroke="#b24b0a" stroke-dasharray="5 4" stroke-width="1.8" d="M75 48v92m420-92v92"/>
      <g text-anchor="middle" fill="#203549" font-size="17">
        <text x="285" y="24">Period Λ</text>
        <text x="105" y="91">d₁/2</text><text x="285" y="91">d₃</text><text x="465" y="91">d₁/2</text>
        <text x="105" y="113">nℓ</text><text x="285" y="113">nℓ</text><text x="465" y="113">nℓ</text>
        <g fill="white"><text x="174" y="91">d₂</text><text x="396" y="91">d₂</text>
        <text x="174" y="113">nₕ</text><text x="396" y="113">nₕ</text></g>
        <text x="285" y="162">Dimer</text>
        <text x="75" y="162">0</text><text x="495" y="162">Λ</text>
      </g>
      ${axes(24,109,1.04)}
    </svg>
    <figcaption>We place both reference planes at spacer midpoints. The two dark films and the gap between them form the dimer. Light travels along $y$ while the transfer matrix relates fields at different positions along $z$.</figcaption>
  </figure>
  <h2>Which wavevector does each axis represent?</h2>
  <p>The 1D structure is uniform along $x$ and $y$. We take the time and propagation dependence to be $e^{i\beta y-i\omega t}$. Thus $\beta=k_y=k_0 n_{\rm eff}$ is the longitudinal propagation constant, where $k_0=2\pi/\lambda$ and $\lambda$ is the vacuum wavelength. The transverse Bloch wavevector $K=k_z$ describes the change from one period to the next.</p>
  <p>The period is $\Lambda=d_1+2d_2+d_3$. Dividing both $\omega/c$ and $\beta$ by $2\pi/\Lambda$ gives the two coordinates in the projected band diagram,</p>
  $$ f=\frac{\omega\Lambda}{2\pi c}=\frac{\Lambda}{\lambda},
  \qquad b=\frac{\beta\Lambda}{2\pi}=f n_{\rm eff}. $$
  <div class="result"><p>At a point $(f,b)$ on the diagram, the physical wavelength is $\Lambda/f$ and the effective index is $b/f$. Changing a thickness at fixed $f$ therefore changes $\lambda$ whenever the period changes.</p></div>
  <h2>Which fields are continuous across a layer boundary?</h2>
  <p>We assume isotropic, lossless, nonmagnetic dielectrics without surface currents. At an interface normal to $z$, the tangential electric and magnetic fields are continuous. In this geometry Maxwell’s curl equations separate into two polarizations. We follow the convention of <a href="https://doi.org/10.1002/nap2.70168">da Silva et al.</a>, with the electric field in the $y$–$z$ plane for TE and along $x$ for TM.</p>
  <p>For TE we take $\Phi=H_x$. In layer $j$, the $y$ component of $\nabla\times\mathbf H=-i\omega\epsilon_0 n_j^2\mathbf E$ gives $E_y=i\,\partial_z H_x/(\omega\epsilon_0 n_j^2)$. For TM we take $\Phi=E_x$. The corresponding component of $\nabla\times\mathbf E=i\omega\mu_0\mathbf H$ gives $H_y=-i\,\partial_z E_x/(\omega\mu_0)$.</p>
  <p>At fixed frequency the constant prefactors are the same in every layer. We can therefore carry the two continuous quantities together as</p>
  $$\mathbf u(z)=\begin{pmatrix}\Phi(z)\\s_j\,\partial_z\Phi(z)\end{pmatrix},
  \qquad s_j=\begin{cases}1/n_j^2 & \mathrm{TE},\\1 & \mathrm{TM}.\end{cases}$$
  <p>The first entry is a field component and the second is proportional to the other tangential field. This is why a two-by-two matrix suffices. For TE the unweighted slope can change abruptly at an interface even when both tangential fields are continuous.</p>
  <h2>How does the field vary inside one film?</h2>
  <p>Within a homogeneous layer the scalar Helmholtz equation contains $\partial_y^2\Phi=-\beta^2\Phi$. Removing the common propagation factor leaves</p>
  $$\partial_z^2\Phi+q_j^2\Phi=0,\qquad
  q_j^2=k_0^2 n_j^2-\beta^2.$$
  <p>Let $z=0$ temporarily denote the layer entrance. The two independent solutions are a cosine and a sine. Their coefficients follow directly from the entrance field and its derivative,</p>
  $$\Phi(d)=\Phi(0)\cos(q_jd)+\partial_z\Phi(0)\frac{\sin(q_jd)}{q_j}.$$
  <p>Differentiating this expression and multiplying by $s_j$ gives the second row,</p>
  $$\begin{aligned}
    s_j\partial_z\Phi(d)&=-s_jq_j\sin(q_jd)\,\Phi(0)\\
    &\quad+\cos(q_jd)\,s_j\partial_z\Phi(0).
  \end{aligned}$$
  <div class="result"><p>Collecting the coefficients gives $\mathbf u(d)=T_j(d)\mathbf u(0)$, with</p>
  $$T_j(d)=\begin{pmatrix}
  \cos(q_jd)&\dfrac{\sin(q_jd)}{s_jq_j}\\[5pt]
  -s_jq_j\sin(q_jd)&\cos(q_jd)
  \end{pmatrix}.$$</div>
  <p>If $n_{\rm eff}>n_j$, then $q_j=i\gamma_j$ with $\gamma_j=\sqrt{\beta^2-k_0^2 n_j^2}>0$. The field is evanescent in that material. The cosine becomes $\cosh(\gamma_jd)$ and $\sin(q_jd)/q_j$ becomes $\sinh(\gamma_jd)/\gamma_j$. At $q_j=0$ the latter tends to $d$, so the field is linear within the layer.</p>
  <h2>How do the layer matrices combine?</h2>
  <p>The field leaving one layer is the input to the next. Because $\mathbf u$ is continuous, we can multiply the layer matrices directly, with the first layer acting on the right. Using $h$ for the films and $\ell$ for the low-index material, the dimer and unit cell give</p>
  $$\begin{aligned}
  B&=T_h(d_2)\,T_\ell(d_3)\,T_h(d_2),\\
  M&=T_\ell(d_1/2)\,B\,T_\ell(d_1/2).
  \end{aligned}$$
  <p>Each layer has determinant $\cos^2(q_jd)+\sin^2(q_jd)=1$, so $\det M=1$ as well. This identity will give the two reciprocal Bloch multipliers in the <a href="#view=docs&chapter=bulk">infinite crystal</a>.</p>
  <details><summary>How the code uses normalized lengths</summary>
  <p>The crystal solver uses $z/\Lambda$ and hence stores $\Lambda s_j\partial_z\Phi$ as the second component. Substituting $q_j\Lambda=2\pi\sqrt{n_j^2 f^2-b^2}$ and $d/\Lambda$ into the layer matrix gives precisely this convention. The physical and normalized matrices are related by a change of basis and have the same eigenvalues.</p></details>`
};
