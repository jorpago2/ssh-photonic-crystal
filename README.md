# SSH photonic crystal

[Open the interactive explorer](https://jorpago2.github.io/ssh-photonic-crystal/) · [Semi-infinite guide](https://jorpago2.github.io/ssh-photonic-crystal/#view=edge)

We follow the geometry and polarization convention of [H. da Silva et al., Exceptional Light Propagation via Generalized Bulk-Edge Correspondence](https://doi.org/10.1002/nap2.70168). The browser solves the layered wave equation locally. No installation or external simulation service is needed.

## Two experiments

* **Infinite crystal.** Select a band endpoint to see its signed field over three periods. Vary Δ/Λ at fixed period through zero. The first gap closes and reopens. Parity is measured about the centre of the d₃ layer. Its product at the two inversion-symmetric Bloch wavevectors determines the Zak phase of an isolated complete band for this choice of origin.
* **Semi-infinite guide.** Start with the reference geometry, hold the vacuum wavelength at 1000 nm and vary d₁ alone. With matched cladding the guided branch retains its effective index while the penetration changes, as long as it remains localized. Uncheck the cladding match and repeat with index 1.8. The exterior boundary condition now shifts the mode.
* **Finite guide.** Set N between 1 and 12 complete cells, each running from d₁/2 to d₁/2. Identical claddings surround the finite stack. At the selected frequency, find all guided modes by matching the field and its weighted derivative to the decaying cladding field. Even and odd symmetry is measured about the centre. The grey regions show infinite-crystal bands for comparison. Finite modes are plotted at the selected frequency, without a finite dispersion sweep.

The finite-mode selector shows edge-localized modes only. The table also lists other guided modes. A mode is called edge-localized when it lies inside a bounded gap of the reference infinite crystal and its mean squared scalar field in the outer quarters of the finite structure exceeds that in its central half. Modes inside an infinite-crystal band are labelled bulk-like. This is a practical, size-dependent classification, not a proof of topology. Modes that do not meet either category remain separately identified.

Use Copy link to share parameters. Export individual vector plots as SVG or download the numerical results as CSV.

## Model and limits

Propagation is along y. The stack starts at z = 0 with d₁/2, d₂, d₃, d₂, d₁/2. The period Λ is their sum. Normalized frequency is Λ/λ and normalized propagation constant is kᵧΛ/(2π). Their ratio gives the effective index.

Across each interface we propagate the continuous pair of scalar field and weighted transverse derivative. For TE we use Hₓ and weight 1/n². For TM we use Eₓ and weight 1. The half-cell matrix gives the band edges by even or odd symmetry at each end. In a gap we match the decaying Bloch eigenvector to the evanescent cladding field. Its eigenvalue gives the signed amplitude ratio per period. The plotted number of cells only limits the displayed field.

Indices are real, isotropic and wavelength independent. The solver covers planar lossless structures and real guided propagation constants. It excludes finite widths, radiation resonances and absorption. A bulk Zak phase alone does not establish a guided mode for an arbitrary termination.

The projected diagram samples 320 frequencies. Selected frequencies are solved separately by bracketing and bisection. Very narrow bands, nearly coincident roots and modes close to cutoff can be unresolved, particularly at high contrast. Treat the absence of a numerical root near a threshold with care.

The finite solver samples the effective-index range to bracket roots separately by parity. Very narrowly spaced roots of the same parity can be missed. The guided modes have real effective indices above the cladding index. Radiation and leaky modes are not calculated.

## Local use

Run `npm start` with Python available, then open http://127.0.0.1:8080/. Run `npm test` with recent Node.js. Mathematical notation is rendered locally with the bundled KaTeX library. There is no installation or build step.
