# URL configuration guide for the SSH photonic crystal explorer

This reference describes the URL parameters currently implemented by the website. It is intended for assistants constructing links and using the interface. URLs set up the page. They are not an API for returning numerical results, and loading a URL does not automatically run a 2D solver or a parameter sweep. Read the visible output after calculation rather than inventing results.

Base URL: `https://jorpago2.github.io/ssh-photonic-crystal/`

Use the query string before `#` for tool and sweep options, and the URL fragment after `#` for the model and physical parameters. Encode values using a URL builder rather than concatenating unescaped data. The page may rewrite the fragment as settings change.

## Model selection

The fragment parameter `view` accepts `home`, `bulk`, `edge`, `finite`, `2d`, `design` and `docs`. `bulk` is the infinite crystal, `edge` is the semi-infinite waveguide, and `finite` is the finite 1D waveguide. Example: `#view=edge`.

## Planar geometry and operating point

These fragment keys set the initial 1D model and provide a starting geometry when entering 2D or design tools.

| Key | Meaning | Accepted values / units |
| --- | --- | --- |
| `d1`, `d2`, `d3` | Intercell spacer, film thickness, intracell gap | Each 10–800 nm |
| `nh`, `nl`, `nc` | Film, spacer and cladding refractive indices | Real values 1–4.2 |
| `linked` | Match cladding index to spacer index | `true` or `false`. If true, `nc` follows `nl` |
| `pol` | Polarization | `TE` or `TM` |
| `f` | Normalized frequency Λ/λ | 0.08–0.85 |
| `cells` | Number of finite unit cells | Integer 1–40 |
| `hold` | Quantity held fixed when changing dimensions | `lambda` or `f` |
| `mode` | Initial selected mode | Zero-based index in the current selection, not a persistent mode identity |

The unit-cell period is Λ = d1 + 2 d2 + d3 in nm, and the vacuum wavelength is λ = Λ/f in nm. For example, to start at a chosen wavelength, compute `f` from the supplied dimensions and wavelength. `hold=lambda` preserves that wavelength during subsequent geometry edits. It does not itself specify the wavelength. The film index must exceed the spacer index. Out-of-range initial values can be ignored, and incompatible index combinations can revert to defaults. Always check the displayed values.

Example, 1000 nm at fixed wavelength, TM and matched cladding:

`https://jorpago2.github.io/ssh-photonic-crystal/#view=edge&d1=100&d2=100&d3=200&nh=3.5&nl=1.6&nc=1.6&linked=true&pol=TM&f=0.5&hold=lambda`

For nine finite cells, change `view=edge` to `view=finite` and add `cells=9`. The default parameters are d1 = 100 nm, d2 = 100 nm, d3 = 200 nm, nh = 3.5, nl = nc = 1.6, linked cladding, TM, f = 0.5 and nine finite cells.

## 2D solver

Set `view=2d` in the fragment. Query `solver=eim` selects the effective-index method. Omitting it selects the full-vector solver. Press **Solve modes** in the interface and inspect the resulting mode and classification. The EIM is an approximation that uses fundamental vertical slab modes. It does not replace a full-vector comparison when hybridization or precise dispersion is important.

The 2D page also accepts exact settings copied from its standalone view. Include `from2d=1` in the fragment to activate the `v-` fields. The following dimensions are in **µm**, unlike the 1D dimensions above. Use `v-n` and `v-count` for integer cell and mode counts, and `v-height`, `v-lambda`, `v-padding`, `v-d1`, `v-d2`, `v-d3`, `v-dx`, `v-dz`, `v-nh`, `v-nl`, `v-nc`, `v-target` for the other 2D settings. The UI validates the permitted ranges when solving. `eimFamily` may be `both`, `quasi-TE` or `quasi-TM`, and `component` selects a field component such as `Ex`.

Example, EIM, 800 nm height and 1000 nm wavelength, nine cells:

`https://jorpago2.github.io/ssh-photonic-crystal/?solver=eim#view=2d&from2d=1&v-n=9&v-height=0.8&v-lambda=1&v-d1=0.1&v-d2=0.1&v-d3=0.2&v-nh=3.5&v-nl=1.6&v-nc=1.6&v-target=2.6&v-count=2&eimFamily=both`

`from2d` identifies copied settings. It is not a request to compute a mode or a guarantee that a particular 2D mode has been selected. Check the displayed controls, solve, then select the desired result.

## Sweeps and topology

Query `sweep` selects the first sweep parameter. Query `against` selects a compatible second parameter and prepares a map. Supported keys depend on the model: `d1`, `d2`, `d3`, `n`, `height`, `lambda`, `f`, `nh`, `nl`, `nc` and `delta`. `height` applies to 2D, `n` to finite models, and `delta` and `f` to 1D. Two axes must be independent, so `lambda` and `f` cannot be paired. The parameter sweep remains closed initially. Open it, inspect the ranges and starting mode, then run it. A 2D sweep first requires a solved reference mode.

Example: `https://jorpago2.github.io/ssh-photonic-crystal/?sweep=d2&against=d3#view=edge&hold=lambda`

Optional query parameters `start`, `end`, `points` set the X range and sample count. For a map, `startY`, `endY`, `pointsY` set the Y range and count. `sweepMode` selects a zero-based starting mode, `sweepHold` is `lambda` or `f`, and `sweepDispersion=true` enables the optional 2D local dispersion calculation. Length sweep coordinates use nm, including in 2D. Open the panel and inspect the inputs before starting the calculation. Invalid ranges are reported when the sweep starts. Example:

`https://jorpago2.github.io/ssh-photonic-crystal/?sweep=d2&against=d3&start=80&end=120&points=5&startY=160&endY=240&pointsY=5&sweepMode=0&sweepHold=lambda#view=edge`

Query `phase=1` opens the topology and phase-transition panel in `bulk` or `edge`. It shows a sampled Zak phase and separately calculated bound edge solutions. A gap closing makes the individual band Zak phase undefined. The presence of a bound mode also depends on termination and cladding.

Example: `https://jorpago2.github.io/ssh-photonic-crystal/?phase=1#view=edge&hold=lambda`

## Design tools

Use `#view=design` and query `tool=dispersion` to open mode-dispersion calculation or `tool=optimize` for target-dispersion design. `model=2d` is supported for these two tools. `solver=eim` selects EIM for the 2D route. These links open a guided workflow. Targets, ranges and calculations still need to be set in the interface.

Example: `https://jorpago2.github.io/ssh-photonic-crystal/?tool=dispersion&model=2d&solver=eim#view=design`

## Automation and scientific interpretation

### Browser JavaScript interface

The main page exposes `window.sshExplorer` to code running in that page. It uses the active model and the same solvers and validations as the interface. It is not a network API or an automatically registered WebMCP tool. An assistant needs a browser environment that permits executing page JavaScript. Some browser tools only permit read-only evaluation and cannot invoke these methods. In that case use the visible controls instead.

```js
const explorer = window.sshExplorer;
await explorer.configure1D({view:'edge', d1:100, d2:100, d3:200,
  nh:3.5, nl:1.6, nc:1.6, linked:true, pol:'TM', f:0.5, hold:'lambda'});
const modes = explorer.getModes();
explorer.configureSweep({key:'d2', start:80, end:120, points:5,
  keyY:'d3', startY:160, endY:240, pointsY:5, mode:0, hold:'lambda'});
const result = await explorer.runSweep();
console.log(JSON.stringify(result));
```

`configure1D` accepts the planar parameters listed above and returns the available modes. If a material law is assigned, remove it in the interface before changing its index directly. For 2D, open the desired model and solver with a URL, then use `explorer.configure2D({height:0.8, lambda:1, n:9})`. Its dimensions are in µm and its keys are the `v-` fields above without the prefix, plus `family`. Call `await explorer.solveModes()` before configuring a 2D sweep. The currently selected 2D mode is used by default. `getModes()` returns results for the current model, `sweepStatus()` reports progress, `sweepResults()` returns the latest completed sweep, and `cancelSweep()` cancels an active sweep. `runSweep()` returns a promise and rejects on errors. Calls change the live page state, so save work before running them.

Mode and sweep results have schema identifiers `ssh-modes-v1` and `ssh-sweep-v1`. Sweep results contain axes, complete unrounded samples, geometry, mode information, units and point-level warnings or reasons for missing values. The `geometryLengthUnit` field distinguishes 1D geometry in nm from 2D geometry in µm. JSON can also be downloaded from the mode-results and sweep panels. Field arrays are not included in the mode JSON.

Use the browser's visible controls to change unsupported options and launch calculations. Check the selected model, polarization, geometry, material assignment, units, mode and warnings before using a result. Classifications identify computed field localization and are not by themselves a proof of topological protection. Absorption and gain are not included in the present real-index solvers. Avoid putting proprietary material data into shareable URLs. Assigned material tables and coefficients can be embedded in the fragment and shared with anyone receiving the link.
