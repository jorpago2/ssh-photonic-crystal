# SSH photonic crystal

[Open the interactive explorer](https://jorpago2.github.io/ssh-photonic-crystal/) · [Semi-infinite guide](https://jorpago2.github.io/ssh-photonic-crystal/#view=edge)

We follow the geometry and polarization convention of [H. da Silva et al., Exceptional Light Propagation via Generalized Bulk-Edge Correspondence](https://doi.org/10.1002/nap2.70168). The browser solves the layered wave equation locally. No installation or external simulation service is needed.

## Reference design

The default finite example uses nine periods, nₗ = 1.60, nₕ = 3.50, d₁ = 0.1 µm, d₂ = 0.1 µm and d₃ = 0.2 µm, giving Λ = 0.5 µm and Δ/Λ = 0.05. It follows the finite example in the cited paper. The initial wavelength of 1 µm is an operating point for the app. In the 2D extension, the 0.8 µm height and numerical mesh are additional choices and are not part of the planar 1D paper.

## Experiments

* **Infinite crystal.** Select a band endpoint to see its signed field over three periods. Vary Δ/Λ at fixed period through zero. The first gap closes and reopens. Parity is measured about the centre of the d₃ layer. Its product at the two inversion-symmetric Bloch wavevectors determines the Zak phase of an isolated complete band for this choice of origin.
* **Semi-infinite guide.** Start with the reference geometry, hold the vacuum wavelength at 1000 nm and vary d₁ alone. With matched cladding the guided branch retains its effective index while the penetration changes, as long as it remains localized. Uncheck the cladding match and repeat with index 1.8. The exterior boundary condition now shifts the mode.
* **Finite guide.** Set N between 1 and 40 complete cells, each running from d₁/2 to d₁/2. Identical claddings surround the finite stack. At the selected frequency, find all guided modes by matching the field and its weighted derivative to the decaying cladding field. Even and odd symmetry is measured about the centre. The grey regions show infinite-crystal bands for comparison. Finite modes are plotted at the selected frequency, without a finite dispersion sweep.
* **Finite 2D waveguide.** Choose **Full-vector calculation** (default) or **Effective index method**. The tab imports the finite 1D cell and uses the selected edge index as the initial search target. Both methods use the same height, layer widths and material indices. Each retains its latest result while the settings match. The solver returns up to 20 modes near the target. Mode numbers refer to the current calculation. Compare polarization, parity and field shape when identifying corresponding modes.
  * **Full-vector calculation.** The browser runs the Rust/WASM backend from [Waveguide Mode Solver](https://github.com/jorpago2/waveguide-mode-solver) at commit `9a140c3a7dbddca7b24ec0fbb36dd8fceb02750d`. The finite-difference mesh uses subpixel averaging and hard outer boundaries. The requested Δz and Δx are maximum steps. The solver axes x, y and z correspond to z, x and y here. All six field components are available.
  * **Effective index method (EIM).** We solve the fundamental symmetric slab along the height of each material column. We then solve the finite lateral stack by transfer matrices with decaying cladding fields. A spacer identical to the cladding retains its material index. This reduction requires the spacer index to be at least the cladding index. The map estimates the dominant electric field by multiplying the lateral profile by the vertical film profile. Quasi-TE uses the vertical TE₀ solution and lateral Hₓ to estimate E_z. Quasi-TM uses the vertical TM₀ solution and lateral Eₓ. Higher vertical orders and polarization mixing are omitted. Display padding and sampling do not determine the eigenvalues.
  * **Localization.** We integrate the squared electric field inside the stack, using all three components for the vector solver and the reconstructed dominant component for EIM. An edge label requires a maximum confined to end cells, mean intensity that does not increase towards the centre and at least two thirds of the integral in the outer quarters. The table also identifies bulk-like, ambiguous and unresolved profiles. This spatial diagnostic cannot establish a topological origin.

The finite-mode selector shows edge-localized modes only. The table also lists other guided modes. A mode is called edge-localized when it lies inside a bounded gap of the reference infinite crystal and its mean squared scalar field in the outer quarters of the finite structure exceeds that in its central half. Modes inside an infinite-crystal band are labelled bulk-like. This is a practical, size-dependent classification, not a proof of topology. Modes that do not meet either category remain separately identified.

Use Copy link to share parameters. Export individual vector plots as SVG or download the numerical results as CSV.

[Topological mode classification](https://jorpago2.github.io/ssh-photonic-crystal/?group=topology&tool=origin#view=design) follows the first gap of the bare semi-infinite crystal at fixed wavelength and period. The complex-plane plot uses the reduced matched-dimer coupling q = ρ + exp(i k_z Λ). The solver calculates the first-band Zak phase independently from inversion parities about the centre of d₃. An edge assignment also requires the boundary solution. A failed trace leaves the origin unresolved.

## Model and limits

Propagation is along y. The stack starts at z = 0 with d₁/2, d₂, d₃, d₂, d₁/2. The period Λ is their sum. Normalized frequency is Λ/λ and normalized propagation constant is kᵧΛ/(2π). Their ratio gives the effective index.

Across each interface we propagate the continuous pair of scalar field and weighted transverse derivative. For TE we use Hₓ and weight 1/n². For TM we use Eₓ and weight 1. The half-cell matrix gives the band edges by even or odd symmetry at each end. In a gap we match the decaying Bloch eigenvector to the evanescent cladding field. Its eigenvalue gives the signed amplitude ratio per period. The plotted number of cells only limits the displayed field.

Indices are real, isotropic and wavelength independent. The solver covers planar lossless structures and real guided propagation constants. It excludes finite widths, radiation resonances and absorption. A bulk Zak phase alone does not establish a guided mode for an arbitrary termination.

The projected diagram samples 320 frequencies. Selected frequencies are solved separately by bracketing and bisection. Very narrow bands, nearly coincident roots and modes close to cutoff can be unresolved, particularly at high contrast. Treat the absence of a numerical root near a threshold with care.

The finite solver samples the effective-index range to bracket roots separately by parity. Very narrowly spaced roots of the same parity can be missed. The guided modes have real effective indices above the cladding index. Radiation and leaky modes are not calculated.

The 2D solver permits up to 40 cells. Its copied polygon limit has been raised to 161 regions to represent complete cells even when the spacer and cladding indices differ. The mesh remains limited to 2048 cells per transverse direction, so a long structure can require a coarser mesh. It searches for modes above the homogeneous cladding light line with real, lossless material indices. Hard boundaries and mesh discretization affect the numerical result. The interface displays residuals and the solver's warnings, including rejected eigenpairs.

The copied TypeScript source and its MIT license are in `vendor/mode-solver`, with licenses for bundled dependencies. The worker bundle can be rebuilt with esbuild using the upstream solver's `ml-matrix` and `mathjs` dependencies. The binary `mode_solver_core.wasm` is copied from that upstream checkout. For the real, nonperiodic vector operator used here, the vendored code assembles its local Yee operator into a sparse matrix, checks its action against the original matrix-free operator, and uses the existing Rust sparse LU shift-invert backend. This 2D interface uses a uniform grid with subpixel averaging instead of snapping grid lines to layer interfaces. It also retains all computed Arnoldi candidates until target-based sorting. This avoids accepting inaccurate iterative shift-invert solutions from the upstream backend.

A five-cell test configuration returns modes with algebraic residuals around 10⁻¹⁴. A small algebraic residual is not a mesh or boundary convergence result. In exploratory runs with 128–256 grid cells along the largest dimension, two modes tracked approximately by their transverse electric-field overlap shifted from 1.866 and 1.879 at 128 cells to 1.822 and 1.836 at 256 cells. The 224-to-256 changes were about 0.0011 and 0.0016. The grid sequence was not monotonic, the finite boundary was not separately converged, and quantitative accuracy to three decimals is not established. A separate finite-height dielectric guide gave nₑff ≈ 1.913 for a mode approaching the analytic infinite-height TE slab value 1.918; this comparison does not establish accuracy for the multilayer geometry.

## Local use

Run `npm start` with Python available, then open http://127.0.0.1:8080/. Run `npm test` with recent Node.js. Mathematical notation is rendered locally with the bundled KaTeX library. There is no installation or build step.
