import {routes,matchedDispersion} from './design-routes.js?v=54';

export const spectralTasks=['optimize','indexDesign','groupIndex','zeros','bandwidth'];
export const envelopes=['inverse','profile','algebraic','apodization','family'];
export const pairs=['minimum','coupling','couplingBand','penetration'];
const step=(title,hint,...parts)=>({title,hint,parts});
const result=(title,hint)=>({...step(title,hint),kind:'preliminary'});
const size=()=>step('Finite waveguide','Choose the number of cells before solving the waveguide with both boundaries.','count');
const cell=()=>step('Periodic cell','Set the material indices and the thicknesses of one period. The crystal extends to the right.','operating','materials','layers');
const branch=()=>step('Finite mode','The second boundary can split the isolated edge into two modes. Choose the guided branch to follow and check its field profile.','mode');
const edge=()=>result('Isolated edge','Choose a gap that supports a guided, decaying edge mode.');
const envelope=()=>result('Predicted envelope','The spacer sequence sets the relative amplitudes at successive dimers. The far boundary enters only in the finite calculation.');
const sample=()=>step('Dimer and termination','Match the cladding to the spacer. Half of the reference spacer lies between the cladding and the first dimer.','materials','layers');
const limits=()=>step('Spacer limits','Set the range of internal spacings available for the requested profile.','all');
const film=t=>[routes[t][0],{...routes[t][1],title:t==='coating'?'Periodic cell and gap':'Periodic cell, gap and band',parts:routes[t][1].parts.filter(x=>x!=='count')},routes[t][2],
  result('Coated edge','We match the tangential fields at one boundary and check that the solution decays into the crystal.'),size()];
const pair=t=>[routes[t][0],routes[t][1],
  step('Spacer range','We look for a decaying edge branch in this interval.','@minSpace','@maxSpace'),edge(),
  step('Finite pair','Choose the cell count range. Both edges are needed to calculate coupling.','all')];
const sweep=t=>[cell(),step('Wavelength sweep','Choose an interval that includes the operating wavelength. We follow the same edge branch in both wavelength directions.','all'),
  result(t==='cutoff'?'Guidance and localization':'Isolated edge spectrum','The curves stop where we can no longer follow a guided mode that decays into the crystal.'),
  t==='cutoff'?step('Finite waveguide','The edge fraction is measured over a finite waveguide. It is separate from the cladding light line.','count','@labThreshold','@thresholdHelp'):size(),branch()];

export const firstModel={
  dispersion:sweep('dispersion'),cutoff:sweep('cutoff'),
  disorder:[cell(),step('Perturbed property','First we estimate the response to a uniform change. Independent layer errors enter the finite calculation.','@labDisorder'),
    result('Edge sensitivity','We estimate the index shift for a uniform 1% change in each parameter, one at a time.'),size(),branch(),
    step('Random errors','We now perturb individual layers and follow the selected finite mode.','all')],
  penetration:[routes.penetration[0],routes.penetration[1],
    step('Spacer range','We fit the spacer to the target decay length at one edge.','@minSpace','@maxSpace'),
    result('Isolated decay length','Choose the edge branch. We report the closest length found in the allowed range.'),
    step('Finite waveguide','Use at least four cells to measure decay from the first two dimer peaks.','count','@depthFit')],
  minimum:[routes.minimum[0],routes.minimum[1],edge(),routes.minimum[2]],
  coupling:pair('coupling'),couplingBand:pair('couplingBand'),
  inverse:[routes.inverse[0],sample(),limits(),envelope(),
    step('Finite mode','These modes belong to the predicted spacer sequence. You can also refine the design for the second boundary.','@labRefine','@jointOptions','mode')],
  profile:[routes.profile[0],sample(),limits(),envelope(),
    step('Finite mode','Choose the mode of the predicted structure. Optional refinement adjusts the spacers for this branch.','@pfRefine','@pfJoint','@pfA','@pfD','mode')],
  algebraic:[routes.algebraic[0],step('Dimer and sampled tail','Choose how many dimers to show. The tail law continues beyond this sample.','materials','count','layers'),
    routes.algebraic[2],result('Infinite tail','The long-range decay determines whether the field has finite power.'),
    step('Truncated waveguide','We terminate the sequence after the sampled dimers and calculate the guided modes.','mode')],
  apodization:[routes.apodization[0],{...routes.apodization[1],
    hint:'Match the cladding to the spacer. We propagate the dimer field through the specified gaps to predict its amplitude at each dimer.'},envelope(),routes.apodization[2]],
  family:[routes.family[0],routes.family[1],sample(),step('Spacer limits','Use the same fabrication limits for every profile.','@familyMin','@familyMax'),
    envelope(),step('Finite fitting limits','Set the allowed dimer changes and the tolerances for the finite designs.','all'),
    step('Reference mode','Select the branch of the original finite reference. Each new profile has its own layer sequence and finite modes.','mode')],
  interface:[step('Junction or defect','Choose how the two semi-infinite regions meet. Their matching condition is independent of the outer boundaries.','operating','@labInterface','@labDefect'),
    step('Periodic domains','Set the materials and dimensions of the original unit cell.','materials','layers'),
    result('Interface solutions','We match the fields that decay into the two domains.'),
    step('Finite boundaries','Set the number of cells, the junction position and the outer cladding.','count','exterior','@labCell'),routes.interface[2]],
  topoInterface:[step('Left unit cell','The right domain exchanges the two gaps. Both sides extend indefinitely from the junction.','operating','materials','dimer'),
    step('Left spacer range','We look for a localized solution in the first common gap.','@tiLo','@tiHi'),
    result('Isolated junction','We choose the spacer that gives the shortest amplitude decay length away from the junction.'),
    step('Finite junction','Set the two outer boundaries and the minimum power near the junction. The finite search can change the spacer to improve confinement.','count','exterior','@tiCut','@tiPower')],
  coating:film('coating'),broadCoating:film('broadCoating'),
  cutoffDesign:[routes.cutoffDesign[0],step('Materials and dimer','The dimer is fixed. We search the spacer range for the requested localization threshold.','materials','dimer'),
    step('Spacer range','Select the allowed spacer thicknesses.','all'),
    result('Penetration threshold','Choose the gap at the threshold wavelength. We adjust the spacer until the field reaches the requested amplitude ratio per period.'),size(),branch()]
};

export function spectralRoute(task){
  const target=routes[task][0];
  const hint=task==='zeros'
    ?'List the target wavelengths in increasing order. The operating wavelength identifies the resonance and sets the point where we design its localization.'
    :target.hint;
  return [{...target,hint},...matchedDispersion.slice(1)];
}
