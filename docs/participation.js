export const participation=[
{
 id:'power',label:'Mode width and power',model:'design',
 title:'Does a wider mode carry less power in the films?',
 lead:'In the matched semi-infinite model, changing the spacers can redistribute power among dimers while leaving the total fraction in the films unchanged. The distinction follows from integrating the field over the entire structure.',
 body:String.raw`
 <h2>Separate the dimer profile from its amplitude</h2>
 <p>Let $C_m$ be the signed scalar field at the entrance to dimer $m$, starting at $m=0$. In the <a href="#view=docs&chapter=apodization">apodized matched structure</a>, every dimer has the same internal profile $\phi$, normalized to unity at its entrance. Its exit field is $a C_m$ with $a=-e^{-\gamma_\ell d_3}$. Thus the integral of $|\Phi|^{2p}$ within that dimer is $|C_m|^{2p}\int_{\rm dimer}|\phi|^{2p}dz$. We need $p=1$ for intensity and $p=2$ for the scalar effective width.</p>
 <h2>Include the spacers and the exterior tail</h2>
 <p>In spacer $m$, the field grows as $e^{\gamma_\ell z}$ towards the next dimer. Its integral is therefore the difference of the endpoint values divided by the exponential rate,</p>
 $$\int_{\mathrm{spacer}\ m}|\Phi|^{2p}dz=
 \frac{|C_{m+1}|^{2p}-|a C_m|^{2p}}{2p\gamma_\ell}.$$
 <p>The integral over the left cladding and the first half-spacer adds $|C_0|^{2p}/(2p\gamma_\ell)$. For a normalizable sequence, summing over all the spacers now gives</p>
 $$\begin{aligned}
 I_p&=\int_{-\infty}^{\infty}|\Phi|^{2p}dz=B_p\sum_m|C_m|^{2p},\\
 B_p&=\int_{\rm dimer}|\phi|^{2p}dz+\frac{1-|a|^{2p}}{2p\gamma_\ell}.
 \end{aligned}$$
 <h2>Count the dimers that contribute appreciably</h2>
 <p>Define $w_m=|C_m|^2/\sum_j|C_j|^2$. If the field had equal magnitude in exactly $J$ dimers, each weight would be $1/J$ and $\sum_m w_m^2=1/J$. This motivates the participation number $N_{\rm part}=1/\sum_m w_m^2$ for any profile. Substitution gives</p>
 <div class="result">$$W_{\rm eff}=\frac{I_1^2}{I_2}=\frac{B_1^2}{B_2}N_{\rm part}.$$
 <p>The dimer fixes the length scale $B_1^2/B_2$. The spacer sequence controls how many dimers contribute. This width refers to the scalar field along $z$ and has units of length.</p></div>
 <h2>Convert the field to guided power</h2>
 <p>From the time-averaged Poynting vector, the longitudinal flux density is $\beta|E_x|^2/(2\omega\mu_0)$ for TM and $\beta|H_x|^2/(2\omega\epsilon_0 n_j^2)$ for TE. Both are proportional to $s_j|\Phi|^2$. We integrate across $z$ to obtain power per unit height.</p>
 <p>Let $J_h$ be the integral of $|\phi|^2$ over the two high-index films of one dimer. Their contribution to $B_1$ is $J_h$ and the remaining $B_1-J_h$ lies in the low-index material. Both terms multiply the same sum of squared amplitudes, which cancels in the ratio,</p>
 $$\frac{P_{\rm films}}{P_{\rm total}}=
 \frac{s_h J_h}{s_h J_h+s_\ell(B_1-J_h)}.$$
 <p>A detector confined to one region can still see a large change in power. The cancellation applies only when we collect the contributions of all identical films under the matched semi-infinite assumptions.</p>`
},
{
 id:'sensitivity',label:'Thickness sensitivity',model:'design',
 title:'Which dimers set the sensitivity to fabrication errors?',
 lead:'A small thickness change has the largest effect where the mode has the largest amplitude. For identical matched dimers we can calculate the weight of each perturbation and use the same result to tune dispersion.',
 body:String.raw`
 <h2>How much does one dimer contribute?</h2>
 <p>At a fixed wavelength, let $n_e$ denote the effective index of a simple, isolated edge mode in the matched semi-infinite waveguide. We number the dimers from $m=0$. Both films in dimer $m$ change together by $\delta d_{2,m}$. To first order, their perturbation mixes the two spacer exponentials. Since every unperturbed dimer has the same transfer matrix, the unwanted amplitude generated at its exit is proportional to $C_m\,\delta d_{2,m}$, where $C_m$ is the entrance field.</p>
 <p>To impose a single boundary condition, we refer each contribution back to the first dimer. In the exponential basis the unperturbed matrices between equivalent entrance planes are diagonal at resonance and have unit determinant. If the desired component acquires the factor $C_m/C_0$ going forward, the unwanted component acquires the same factor going backward. The contribution at the first plane is therefore proportional to $C_m^2\,\delta d_{2,m}$. We can choose all amplitudes real in this lossless model.</p>
 <p>For a uniform thickness change the coefficients must sum to the derivative $S=\partial n_e/\partial d_2$ of the <a href="#view=docs&chapter=dimer">matched edge resonance</a>. This fixes the common factor,</p>
 <div class="result">$$\delta n_e\simeq S\sum_m w_m\,\delta d_{2,m},\qquad
 w_m=\frac{|C_m|^2}{\sum_j|C_j|^2}.$$</div>
 <h2>When does spreading the field reduce index fluctuations?</h2>
 <p>Suppose each thickness error has variance $\sigma_d^2$ and a fraction $r$ of this variance is common to every dimer. The covariance of two errors is $\sigma_d^2[(1-r)\delta_{ij}+r]$, where $\delta_{ij}$ is one for $i=j$ and zero otherwise. Taking the variance of the weighted sum and using $\sum_m w_m=1$ gives</p>
 $$\sigma_n^2\simeq\sigma_d^2 S^2
 \left(\frac{1-r}{N_{\rm part}}+r\right).$$
 <p>Independent errors average down as the <a href="#view=docs&chapter=power">participation number</a> increases. A common thickness bias shifts the entire branch by the same amount for every envelope. Neither result describes scattering from variations along the propagation direction.</p>
 <h2>How can three thickness changes tune dispersion?</h2>
 <p>We adjust the first three dimers and write $G_m(\lambda)=S(\lambda)w_m(\lambda)$. Since the fabricated dimensions are independent of wavelength, the derivatives act on $G_m$, including the wavelength dependence of the weights. At $\lambda_0$ we can keep both $n_e$ and $n_g=n_e-\lambda n_e'$ fixed to first order by cancelling the index shift and its first derivative. The remaining curvature sets the desired change $\Delta D$,</p>
 $$\begin{aligned}
 \sum_{m=0}^2 G_m\,\delta d_{2,m}&=0,\\
 \sum_{m=0}^2 G_m'\,\delta d_{2,m}&=0,\\
 \sum_{m=0}^2 G_m''\,\delta d_{2,m}&=-c\,\Delta D/\lambda_0.
 \end{aligned}$$
 <p>We use consistent units in these equations. If lengths are in metres, $\Delta D$ must be in s/m². The three equations determine the three changes when their coefficient matrix is nonsingular. Nearly dependent rows can require impractically large changes. We therefore check the modified structure with transfer matrices and retain the actual shifts in index and dispersion.</p>`
}
];
