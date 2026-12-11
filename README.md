# SSH photonic crystal

[Open the interactive explorer](https://jorpago2.github.io/ssh-photonic-crystal/) · [Semi-infinite guide](https://jorpago2.github.io/ssh-photonic-crystal/#view=edge)

[URL configuration for assistants](AI-URL-GUIDE.md) · [AI discovery file](llms.txt)

We follow the geometry and polarization convention of [H. da Silva et al., Exceptional Light Propagation via Generalized Bulk-Edge Correspondence](https://doi.org/10.1002/nap2.70168). The browser solves the layered wave equation locally. No installation or external simulation service is needed.

On mobile, open the menu in the header to change models. Use **Structure**, **Bands**, **Field** and **Results** to switch between the 1D plots and tables. The 2D waveguide has the same controls except for **Bands**.

Select the information icon beside a quantity to see its physical meaning and, where useful, its equation and an example evaluated for the current mode. The documentation link opens in a separate tab so the current calculation stays available. In a parameter sweep, the explanation beside **Plot** follows the selected quantity.

The expand icon opens a full-screen copy of a model plot or sweep. Use **+**, **−** and **Fit** to change the scale. Drag or scroll to pan. Close the viewer to select another point on the live plot.

## Material library

Open **Materials** in the header. Choose a film, spacer and cladding, set the operating wavelength and select **Apply to waveguide**. You can also match the cladding to the spacer. A manual index stays constant. Assigned materials are evaluated at each wavelength in the planar models, 2D solvers and compatible design tools. The inverse light-line cutoff search requires constant indices. Use a direct wavelength sweep for dispersive materials.

The selectors group dielectric films, optical glasses, crystals, semiconductors and halide perovskites. Select a material to see its source, sample type and usable wavelength interval. The limits refer to the index model. Absorption can still be significant within them. Both solvers use a scalar real index, so they omit loss, gain and tensor coupling. For a birefringent crystal, choose a principal index only when that approximation suits the propagation direction and polarization.

The halide group includes CsPbCl₃ films, CsPbBr₃ crystals, CsPbI₃ nanocrystals and methylammonium lead halides. We use the real refractive indices from the [CC0 optical constants database](https://github.com/polyanskiy/refractiveindex.info-database/tree/main/database/data/other/perovskite). The MAPbI₃ film and crystal entries describe different samples. The crystal entry uses the [He et al. fit](https://doi.org/10.1002/crat.201900011) from 840 to 1040 nm. Dispersion estimates depend on the sampling of each table. The real-index model cannot predict propagation loss near an absorption edge.

The CsPbBr₃ / SiO₂ example at 550 nm is available in the [semi-infinite](https://jorpago2.github.io/ssh-photonic-crystal/?v=57#view=edge&example=perovskite) and [finite](https://jorpago2.github.io/ssh-photonic-crystal/?v=57#view=finite&example=perovskite) waveguides. It uses the real index measured on a bulk CsPbBr₃ crystal. Previously saved materials also use only their real index when recalculated.

**Add material** accepts a real constant index, a Cauchy law (n = A + B/λ² + C/λ⁴), a Sellmeier law (n² = 1 + Σ Bᵢλ²/(λ² − Cᵢ)) or measured data. Both formulas use λ in µm. Sellmeier Cᵢ has units of µm². A zero value adds a constant to n². Some empirical fits also use signed coefficients.

For measurements, paste or upload two CSV columns (wavelength and real index), choose nm or µm and stay within the measured range. The plot shows n, group index and material dispersion in fs/(nm cm). These derivatives exclude waveguide dispersion. Noise can dominate the second derivative of an interpolated table. Two points give a straight line and three give a quadratic. A zero curvature from two points carries no information about physical dispersion.

Custom materials are stored in this browser. Projects and shared model links include copies of assigned coefficients or measurements. Check the data before sharing a link, especially for proprietary measurements. Large tables can produce very long links.

## Exploring the 1D models

Open **Live tuning** to vary one parameter while viewing the structure, projected bands and field. The slider edits the active model, so export any sweep you want to keep first. When varying a layer thickness, check whether wavelength or normalized frequency is fixed.

In the infinite crystal and semi-infinite waveguide, open [Topology and phase transitions](https://jorpago2.github.io/ssh-photonic-crystal/?v=67&phase=1#view=edge&hold=lambda). The diagram varies dimerization at fixed period and samples the wavelength. Select a point or play the transition to follow the bands and the symmetry of the fields. The Zak phase refers to the first band in the chosen inversion-symmetric cell. At a band touching the individual band phase is undefined. The semi-infinite edge solution is calculated separately for the termination and cladding. Exploring this diagram leaves the main design unchanged.

## Parameter sweeps

Open **Parameter sweep** in any of the four models. Choose a starting solution and either **One parameter** for a curve or **Two parameters** for a colour map. Set the range and number of points for each axis. In 2D, solve the cross-section first. The sweep leaves the original design unchanged. Select a point to inspect it, switch the plotted quantity without recalculating, or export the plot as SVG and all samples as CSV. Export sweep data before editing the design manually or starting a new sweep. The CSV keeps full precision and gives reasons for missing samples.

Try [varying the intercell spacer at fixed wavelength](https://jorpago2.github.io/ssh-photonic-crystal/?v=58&sweep=d1#view=edge&hold=lambda). With matched cladding, the semi-infinite edge index stays fixed while the penetration depth changes. Holding Λ/λ fixed instead also changes the wavelength. Sweeping an index replaces that material law by a constant for each sample. Sweeping the cladding index temporarily releases the match.

In the infinite crystal we follow a band edge by symmetry and order. The semi-infinite solver follows the selected gap. The finite 1D solver follows the mode order at fixed N. When N varies, it requires a starting mode in an internal gap and matches parity within that gap. Both 1D waveguides estimate group index and dispersion at each sample using a local five-point wavelength derivative at fixed geometry.

In 2D we compare electric fields after aligning the cells and scaling the height. When N changes, we align the two ends separately. The overlap measures how reliably we can follow a branch. It depends on the sampled candidates and is unsuitable for estimating coupling efficiency. A failed match stops that side of the sweep. For a wavelength scan, five consecutive matched samples enable dispersion estimates. Inspect the fields near degeneracies and use smaller steps if mode identification is uncertain.

### Apply a sampled point

Select a point on the plot or use the sliders. The preview below the plot shows the corresponding structure and field without changing the working design. In 1D the layer strip shares the transverse coordinate of the field. In 2D the solver recovers the selected mode and displays its dominant electric field component. Only the current preview is retained.

**Apply point and show mode** updates the structure, wavelength and material settings with the full precision of that sample. The waveguide displays the corresponding field. If the solver found a mode but could not evaluate its dispersion, you can still inspect the mode. Points without a resolved mode cannot be applied.

Use **Back to map** or **Back to sweep** to try another point without repeating the sweep. The reference marker stays at the original design. To use the applied structure as a new starting point, choose **Start a new sweep from this structure**.

### Two-parameter maps

Try the [dispersion map versus film thickness and intracell spacing](https://jorpago2.github.io/ssh-photonic-crystal/?v=67&sweep=d2&against=d3#view=edge&hold=lambda). Open **Parameter sweep** and select **Calculate map**. The example uses the semi-infinite TM waveguide at a fixed vacuum wavelength of 1000 nm with a 100 nm intercell spacer and matched cladding. Each coloured cell represents one calculated sample. Select a hatched cell to inspect why the plotted quantity is unavailable.

Open **Contour lines** to overlay several targets, such as zero dispersion and an effective index. The lines interpolate between neighbouring samples with valid values for both the background and the contour. An intersection gives a candidate geometry. Select a nearby point to inspect its calculated mode.

With **Refine region**, select two opposite corners or enter the bounds and sample counts. **Calculate refined map** solves the waveguide again on the new grid. In 2D, tracking starts from a reproduced mode near the centre of the region. **Previous map** restores the preceding grid without recalculating it. Only **Apply point and show mode** changes the waveguide.

The planar waveguides identify each point by the same mode labels used in the corresponding line sweep. They calculate dispersion from wavelength derivatives at fixed geometry, even when both map axes are dimensions. If you hold normalized frequency fixed instead, the operating wavelength changes across the map as the period changes.

For a finite 2D cross-section, solve a reference mode first. If one axis is wavelength, the solver uses five consecutive matched wavelengths along that axis. Otherwise, **Calculate group index and dispersion** adds four wavelength solves per matched point, at ±0.1% and ±0.2% around the operating wavelength. This option starts enabled for EIM and disabled for the more expensive full-vector solver. The 2D map follows neighbouring fields from the reference, so ambiguous matches can leave part of the grid unresolved. Interchanging the axes preserves the tracking order.

## Projects and exports

Open **Projects** in the header to save a named copy of the active calculation. **Saved projects** lets you inspect archived figures and tables, reopen the model, or delete a copy. Projects live in IndexedDB for this browser, device and site. Clearing site data removes them. No project data is uploaded or synced.

**Use this structure** transfers compatible periodic layers, refractive indices, polarization, physical wavelength and cell count to another model. The destination uses its own mode selection and solver settings. An apodized or defective stack stays in its design tool. Opening the interactive dimer matches the cladding to the spacer.

A project records the active view. Planar models regenerate their plots when reopened. Finite 2D saves the current solver result and selected field when available. Design tools retain the active calculation rather than every temporary design in the tab. Large vector fields may exceed the browser storage quota.

Download individual figures as SVG and data as CSV. Tables use displayed precision, whereas numerical datasets use the solver values. **Preview / Save PDF** prepares a report with figures and tables. Choose **Print / Save PDF** and select the PDF destination in the browser.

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

* **[Calculate mode dispersion in 2D](https://jorpago2.github.io/ssh-photonic-crystal/?tool=dispersion&model=2d&solver=eim#view=design).** In Design tools, choose a finite 2D waveguide with identical cells. Alternatively, select a mode in Finite 2D and open its dispersion sweep directly. Both methods support constant indices or wavelength-dependent Si₃N₄ and SiO₂. We follow the selected field from the centre wavelength in both directions. Ambiguous matches interrupt that side of the sweep. Five consecutive effective indices give the group index and D in fs/(nm cm). The CSV retains full precision and records missing samples. Near a crossing, check the candidate modes and wavelength spacing. Vector dispersion also depends on mesh spacing and boundary placement.

* **[Design for a target dispersion in 2D](https://jorpago2.github.io/ssh-photonic-crystal/?tool=optimize&model=2d&solver=eim#view=design).** Start with a finite cross-section or carry a uniform finite 1D design into EIM. Choose a mode and set D in fs/(nm cm), an allowed error and the dimensions to vary. For a band, the 2D search minimizes the largest sampled absolute error. Two extra wavelengths on either side keep the five-point derivatives centred. The search uses local sensitivities to propose geometries and evaluates each with the selected solver. A missed target does not establish infeasibility.
  * **Vector refinement.** The EIM design supplies the geometry and an approximate reference field. We rank vector candidates by squared electric field overlap on the physical cross-section and ask for a manual choice if the match is ambiguous. Check the field, then evaluate the geometry or refine it. The overlap is a tracking diagnostic. It does not measure optical coupling efficiency. Check the mesh, cladding padding and wavelength spacing for your design. The CSV files retain unrounded values.

The finite-mode selector in the 1D waveguide shows edge-localized modes only. The table also lists other guided modes. A mode is called edge-localized when it lies inside a bounded gap of the reference infinite crystal and its mean squared scalar field in the outer quarters of the finite structure exceeds that in its central half. Modes inside an infinite-crystal band are labelled bulk-like. This is a practical, size-dependent classification, not a proof of topology. Modes that do not meet either category remain separately identified.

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
