import {fmt} from './design-toolkit.js?v=34';
import {parityFigure} from './design-topology-parity.js?v=41';

// KaTeX is already bundled by the explorer. The worker and Node tests
// can import the same report without a DOM or a typesetting dependency.
const math=({raw:[source]})=>`<div class="wind-equation">${globalThis.katex
  ?globalThis.katex.renderToString(source,{displayMode:true}):source}</div>`;


function cellSketch(){
  return `<svg viewBox="0 0 400 132" role="img" aria-label="One period from one spacer midpoint to the next. The two blue films enclose the central gap.">
    <g font-size="15" fill="#203549" text-anchor="middle">
      <rect x="28" y="46" width="344" height="36" fill="#deedf7"/>
      <path d="M92 46h58v36H92z M250 46h58v36h-58z" fill="#2e608d"/>
      <path d="M28 34v59m344-59v59M28 38H372" stroke="#203549"/>
      <path d="M200 45V87" stroke="#ad4900" stroke-dasharray="4 3"/>
      <text x="28" y="24">Aₘ</text><text x="372" y="24">Aₘ₊₁</text>
      <text x="200" y="26">One period Λ</text>
      <text x="60" y="69">d₁/2</text><text x="340" y="69">d₁/2</text>
      <text x="121" y="69" fill="white">d₂</text><text x="279" y="69" fill="white">d₂</text>
      <text x="200" y="103">d₃</text>
      <text x="200" y="125" fill="#934005">Inversion centre</text>
    </g></svg>`;
}

function transferProof(){
  return `<details class="wind-proof"><summary>How do the two films give this multiplier?</summary>
    <p>In the low-index material the field is a sum of two exponentials. At each face we set the local coordinate u to zero and write</p>
    ${math`\phi(u)=A e^{\gamma u}+B e^{-\gamma u}.`}
    <p>The left cladding extends towards negative z. Only the first term decays there, so B = 0 at the start of the first cell. A spacer of thickness g multiplies the two coefficients by reciprocal factors.</p>
    ${math`P(g)=\mathrm{diag}(e^{\gamma g},e^{-\gamma g}).`}
    <p>Let F transfer these coefficients across one film, including its two interfaces. We obtain F by matching the tangential fields at both faces. Its determinant is one. Writing T = exp(γd₃), the dimer gives</p>
    ${math`F=\begin{pmatrix}a&b\\c&f\end{pmatrix},\qquad D=F P(d_3)F.`}
    <p>To reproduce the same field shape one period later we need B = 0 again. Multiplying the matrices gives the term that converts A into B,</p>
    ${math`D_{21}=c(aT+f/T).`}
    <p>On the first dimer branch c is nonzero. We therefore solve aT + f/T = 0 for the reference effective index. Substitution, using af − bc = 1, gives</p>
    ${math`D=\mathrm{diag}(-1/T,-T).`}
    <p>Thus the dimer multiplies A by −exp(−γd₃). The two half-spacers together contribute exp(γd₁). Their product gives the signed amplitude ratio from one cut to the next.</p>
  </details>`;
}

function parityProof(){
  return `<details class="wind-proof"><summary>Why does the sign of q(π) tell us the band parity?</summary>
    <p>We can check the link directly with the transfer matrix M of the symmetric cell. Here M acts on the field φ and its weighted slope s∂<sub>z</sub>φ, where s = 1 for E<sub>x</sub> and s = 1/n² for H<sub>x</sub>. At the matched dimer root, the two exponentials acquire the factors −ρ and −1/ρ. At the cut we have φ = A + B and s∂<sub>z</sub>φ = s<sub>ℓ</sub>γ(A − B). Expressing the output field −ρA − B/ρ in terms of these two inputs gives</p>
    ${math`M_{12}=\frac{\rho^{-1}-\rho}{2s_\ell\gamma}.`}
    <p>Its sign is opposite to that of q(π) = ρ − 1. To see what this means for parity, imagine setting the field to zero and its weighted slope to one at the left cut. The field at the right cut is then M₁₂. A zero of M₁₂ therefore means a node at both cuts.</p>
    <p>Mirror symmetry gives equal diagonal entries. Since det M = 1, a zero of M₁₂ requires both diagonal entries to be +1 or both to be −1. Such a node can therefore occur only at a band edge.</p>
    <p>We scan downwards in effective index, starting above the film index. There the field grows from zero with positive slope, so M₁₂ starts positive. The first periodic field has no nodes. The first possible sign change is therefore at the zone boundary of band 1. If there is a node at the cut, M₁₂ crosses zero there because the two-node boundary problem has simple eigenvalues.</p>
    <p>At that boundary a translation by Λ reverses the field. Thus a field even about the centre is odd about the cut, and vice versa.</p>
    <ul><li>If M₁₂ is negative inside gap 1, we have already passed the node. Band 1 is even about the centre at π/Λ.</li>
    <li>If M₁₂ is positive, the node belongs to the other edge of the gap. Band 1 is odd about the centre at π/Λ.</li></ul>
    <p>Combining the two signs gives the link for a dimer root strictly inside the first gap,</p>
    ${math`p_{\pi}=-\mathrm{sgn}(M_{12})=\mathrm{sgn}\,q(\pi).`}
    <p>For the general connection between inversion parity and the Zak phase, see <a href="https://doi.org/10.1103/PhysRevX.4.021017">Xiao, Zhang and Chan</a>. The sign argument here uses our particular cell and first gap.</p>
  </details>`;
}

export function derivation(r){
  const n=r.rows.length;
  return `<div class="wind-guide">
    <h3 tabindex="-1">From the layer thicknesses to the Zak phase</h3>
    <p>We calculate two phases. The angle of the orange line measures the phase of a complex number q. The Zak phase describes how the Bloch field changes across a band. The connection comes from the sign of q at the zone boundary.</p>
    ${n>1?`<div class="wind-cases" role="group" aria-label="Compare three spacings in the derivation">
      <button type="button" data-wind-row="0">d₁ &gt; d₃</button>
      <button type="button" data-wind-row="${(n-1)/2}">Equal spacing</button>
      <button type="button" data-wind-row="${n-1}">d₁ &lt; d₃</button></div>`:''}
    <p id="windGeometry"></p>
    <details open><summary>1. How does the field change over one period?</summary>
      <div class="plot-grid"><div>${cellSketch()}
        <p class="hint">Aₘ is the field at the left cut of cell m. We use Eₓ for TM and Hₓ for TE. The drawing shows the layer order along z. Light propagates along y.</p></div>
        <div><p>We first set the cladding index equal to the spacer index. At the dimer resonance, the field has the same shape in successive cells. Its sign reverses and its magnitude changes by a factor ρ.</p>
        ${math`A_{m+1}=-\rho A_m,\quad \rho=e^{\gamma(d_1-d_3)}.`}
        <p>Here γ is the transverse decay constant in the spacer. We evaluate it at n<sub>*</sub>, the effective index that reproduces the field shape after the dimer. The spacer index is n<sub>ℓ</sub>.</p>
        ${math`\gamma=\frac{2\pi}{\lambda}\sqrt{n_*^2-n_\ell^2}.`}
        <p id="windRatio" class="wind-value"></p></div></div>
      ${transferProof()}
    </details>
    <details><summary>2. Where does q = ρ + exp(iθ) come from?</summary>
      <p>The transfer calculation predicts −ρAₘ at the next cut. Subtracting that prediction from the trial amplitude Aₘ₊₁ gives a difference that must vanish for the matched field,</p>
      ${math`\rho A_m+A_{m+1}=0.`}
      <p>To see how this combination acts on a periodic array, we try a Bloch field. It acquires a factor exp(iθ) in one cell, where θ = k<sub>z</sub>Λ is the transverse Bloch phase. Substituting this trial field gives</p>
      ${math`\rho A_m+A_{m+1}=(\rho+e^{i\theta})A_m.`}
      <p>We call the difference per unit input amplitude q(θ). The real term ρ comes from the layers. The rotating term comes from the Bloch phase that we try. We keep the dimer index fixed throughout this test.</p>
      ${math`q(\theta)=\rho+e^{i\theta}.`}
      <p><strong>Why do we plot nonzero values of q?</strong> The circle tests all real Bloch phases over one zone. The edge condition itself requires q = 0, so exp(iθ) = −ρ. For ρ &lt; 1 this requires a complex transverse wavevector and gives decay into the crystal. Only at ρ = 1 can a real Bloch wave satisfy the same condition.</p>
    </details>
    <details><summary>3. Why is the curve a circle, and what does W count?</summary>
      <p>Euler’s formula separates the real and imaginary parts. Subtracting ρ from the real part leaves a cosine, while the imaginary part is a sine.</p>
      ${math`q=(\rho+\cos\theta)+i\sin\theta.`}
      ${math`(\mathrm{Re}\,q-\rho)^2+(\mathrm{Im}\,q)^2=1.`}
      <p>That is a circle of radius one centred at (ρ, 0). The radius always rotates once as θ runs from 0 to 2π. To obtain W we follow the orange line from the <strong>origin</strong> to the moving point and count its net turns.</p>
      ${math`W=\frac{\Delta\arg q}{2\pi}.`}
      <p>The rightmost point q(0) = ρ + 1 is always positive. The leftmost point q(π) = ρ − 1 decides whether the circle encloses zero.</p>
      <p id="windTurn" class="wind-value"></p>
    </details>
    <details><summary>4. How do we calculate the Zak phase from the fields?</summary>
      <div class="plot-grid"><div id="windParityFields"></div><div>
        <p>The Zak phase is the geometric phase of a Bloch band over one Brillouin zone. In this inversion-symmetric crystal we can obtain it from just two standing waves of band 1.</p>
        <p>We solve the periodic cell at k<sub>z</sub> = 0 and π/Λ. At each point we compare the field on either side of the centre of d₃. An even field keeps its sign under reflection (p = +1). An odd field reverses sign (p = −1).</p>
        ${math`e^{i\phi_{\mathrm{Zak}}}=p_0\,p_\pi.`}
        <p>Equal parities give phase 0. Opposite parities give π. This calculation uses the Bloch fields of the infinite crystal, independently of the circle.</p>
        <p id="windParityValue" class="wind-value"></p>
      </div></div>
      <details class="wind-proof"><summary>Why are two parities enough?</summary>
        <p>Inversion pairs each Bloch wave at k with the one at −k. Here k denotes the transverse wavevector. When we follow an isolated band around the zone, the two halves are mirror images. The remaining geometric phase is set by how the fields join at the two inversion-symmetric points.</p>
        <p>More explicitly, let u(k) be the normalized periodic part of the Bloch field in a smooth Bloch gauge with the usual reciprocal-period identification. Inversion about d₃ maps it to u(−k) up to a phase α(k).</p>
        ${math`\mathcal I u(k)=e^{i\alpha(k)}u(-k).`}
        <p>For the Berry connection ℬ(k) = i⟨u(k), ∂ₖu(k)⟩, differentiating this relation gives</p>
        ${math`\mathcal B(k)+\mathcal B(-k)=-\partial_k\alpha.`}
        <p>Integrating over half the zone now includes both halves. With K = π/Λ the Zak phase is α(0) − α(K) modulo 2π. At each endpoint the inversion factor is just the field parity, +1 or −1. Each is its own inverse, so their ratio equals their product.</p>
      </details>
      <p class="hint">The Wannier centre in the table is the Zak phase divided by 2π, in units of Λ and modulo one period. It describes the bulk band. The peak of an edge mode depends on the boundary and its field profile.</p>
    </details>
    <details><summary>5. Why does one turn correspond to a Zak phase of π?</summary>
      <p>For the first band the field at the zone centre is even, so p₀ = +1. The only remaining question is the parity at π/Λ. With our cut and a dimer root in the first open gap, the transfer matrix gives</p>
      ${math`p_\pi=\mathrm{sgn}\,q(\pi)=\mathrm{sgn}(\rho-1).`}
      <p>When the circle encloses zero, its leftmost point is negative. The zone-boundary field is then odd, so the Zak phase is π. When the circle misses zero, that point is positive and the field is even, giving phase 0. At the transition the two bands touch, and neither indicator is defined for the isolated branch.</p>
      ${math`e^{i\phi_{\mathrm{Zak}}}=(-1)^W.`}
      ${math`\phi_{\mathrm{Zak}}=\pi W\pmod{2\pi}.`}
      <p>This explains the factor of two. One full turn advances the angle of q by 2π. The corresponding change in the sign of the parity product gives a geometric phase of π.</p>
      <p id="windBridge" class="wind-value"></p>
      ${parityProof()}
      <p class="hint">We use the centre of d₃ as origin and the positive Bloch phase convention. W belongs to the reduced field recurrence. This argument applies to the first gap under the stated conditions. With a different cladding, we still need to solve the boundary problem for the actual mode.</p>
    </details>
  </div>`;
}

export function bindDerivation(host,onSpacing){
  const get=id=>host.querySelector('#'+id);
  const buttons=host.querySelectorAll('[data-wind-row]');
  for(const button of buttons)button.onclick=()=>onSpacing(Number(button.dataset.windRow));
  return (s,i)=>{
    for(const button of buttons)button.setAttribute('aria-pressed',String(Number(button.dataset.windRow)===i));
    const a=s.dimer_ratio,w=s.winding,closed=s.gap_width_neff===0;
    const available=Number.isFinite(a);
    const inside=s.gap_low_neff!=null&&s.dimer_neff>s.gap_low_neff&&s.dimer_neff<s.gap_high_neff;
    get('windGeometry').textContent=`Selected cell at ${fmt(s.wavelength_nm)} nm with d₁ = ${fmt(s.d1_nm)} nm and d₃ = ${fmt(s.d3_nm)} nm.`;
    get('windRatio').textContent=available?
      `For this cell the dimer index is ${fmt(s.dimer_neff)} and ρ = ${fmt(a)}. The matched field ${a<1?'decays':a>1?'grows':'keeps its magnitude'} from cell to cell.`:
      'No evanescent dimer root was resolved here. We leave the circle undefined.';
    get('windTurn').textContent=!available?'No reference circle is available.':
      `Here q(π) = ${fmt(a-1)}. ${w===1?'The angle advances by 2π, so W = 1.':w===0?'The angle returns with zero net rotation, so W = 0.':'The curve goes through zero. Its angle there and W are undefined.'}`;
    get('windParityFields').innerHTML=parityFigure(s);
    get('windParityValue').textContent=s.zak?
      `The field is ${s.centre_parity} at the zone centre and ${s.boundary_parity} at the boundary. The parity product is ${s.parity_product>0?'+1':'−1'}, giving a Zak phase of ${s.zak}.`:
      closed?'At the crossing, either parity is possible. Band 1 has no separate Zak phase.':'We could not resolve both parities for an isolated band.';
    get('windBridge').textContent=closed&&a===1?'Here q(π) = 0 and the first gap closes. Both indicators are undefined.':
      !inside||w==null||s.zak==null?'The first-gap comparison is unavailable here. It needs an isolated band and a resolved dimer root inside the gap.':
      `For these spacings, q(π) = ${fmt(a-1)}, W = ${w} and the independently calculated Zak phase is ${s.zak}.`;
  };
}
