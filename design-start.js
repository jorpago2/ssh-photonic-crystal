import {spectralTasks} from './design-model-routes.js?v=46';

// Classify the first prediction. Numerical root finding and later refinement
// do not change whether a reduced analytical relation supplied that prediction.
const analytical={
  sensitivity:'We differentiate the local dimer response in wavelength and test the predicted dispersion sensitivity against transfer matrices.',
  widthLaw:'The effective number of excited dimers links the scalar mode width to first-order index fluctuations.',
  materialPower:'We integrate the field in one dimer and sum the power in the remaining layers using the exact amplitude ratios.',
  chromatic:'The wavelength dependence of the cladding decay constant determines how the normalized envelope changes.',
  ordering:'We estimate the finite splitting from a quadratic expansion and check the candidate spacer orders with transfer matrices.',
  trim:'We calculate three film thickness changes to first order, then check or refine them in the full multilayer.',
  coatSlope:'We match the boundary field at the centre wavelength and calculate the coating dispersion needed to preserve that match locally.',
  inverse:'With matched cladding, the ratio of adjacent target amplitudes gives each spacer thickness.',
  profile:'We use the dimer decay law to find the spacings that give the requested peak position and width.',
  family:'We use the same dimer resonance and calculate a separate spacer sequence for each target envelope.',
  algebraic:'The prescribed tail sets the spacer sequence through the dimer amplitude ratio. We test whether the infinite tail has finite power.',
  bic:'We use the dimer resonance and the prescribed decay law to construct the spacings, then check the limiting band.',
  coating:'The field matching condition gives the allowed coating thicknesses at the design wavelength.',
  broadCoating:'We calculate the matching thicknesses at the centre wavelength, then search numerically for the best response across the band.'
};

const numerical={
  penetration:'We vary the spacer and solve for the isolated edge mode to find the requested decay length.',
  overlap:'We calculate the guided field across the finite waveguide and its overlap with the target field.',
  isolation:'We solve the finite waveguide to locate the nearest guided mode.',
  minimum:'We solve for the isolated edge mode, then vary the cell count and calculate the finite modes.',
  coupling:'We calculate the isolated edge mode over the spacer range, then solve for the splitting of the finite pair.',
  couplingBand:'We calculate the isolated edge response and follow the finite pair across the wavelength band.',
  origin:'We solve for the Bloch bands and the edge mode. The analytical dimer relation provides an independent check for matched cladding.',
  asymmetry:'We solve for the Bloch fields and the edge mode along both paths, including cells with unequal films.',
  phase:'We calculate the band edges and use the parity of the Bloch fields to determine the Zak phase.',
  bandgap:'We search the allowed dimensions and calculate the band edges of each candidate crystal.',
  transition:'We track the band edges and their field parities as the spacings change.',
  existence:'We solve the field matching condition at the cladding boundary and check decay on both sides.',
  protection:'We recalculate the gap and the edge mode as the selected parameter changes.',
  topoInterface:'We match the decaying Bloch fields on either side of the junction and search the allowed spacer range.',
  interface:'We match the fields across the junction or defect and look for modes that decay into both periodic regions.',
  confinement:'We solve for the finite mode and integrate its guided power over the selected layers.',
  robust:'We solve for the nominal finite mode and evaluate how fabrication errors affect it.'
};

export const startLabels={
  analytical:'Analytical start',
  numerical:'Numerical start',
  either:'Analytical or numerical'
};

// A tool offering both routes belongs in either inclusive method filter.
export function matchesMethod(kind,filter){
  return filter==='all'||kind===filter||kind==='either'&&['analytical','numerical'].includes(filter);
}

// With no selected route, describe the options available on the objective card.
export function startingMethod(task,{custom=false,single,limit,matchedCladding}={}){
  if(analytical[task])return ['analytical',analytical[task]];
  if(numerical[task])return ['numerical',numerical[task]];
  if(['dispersion','cutoff','disorder'].includes(task)){
    return ['numerical',single
      ?'We solve the semi-infinite waveguide numerically by matching the decaying fields at the cladding boundary.'
      :'We start from a guided mode of the finite waveguide and calculate its response numerically.'];
  }
  if(task==='cutoffDesign'){
    if(!limit)return ['either','The starting method depends on the target and the cladding.'];
    if(limit==='guidance')return ['numerical','We locate the guidance cutoff numerically at the cladding light line.'];
    if(limit==='both')return ['numerical','We start with a finite mode. The spacer can also be obtained analytically when the matched-cladding decay law applies.'];
    if(!matchedCladding)return ['numerical','With unmatched cladding, we vary the spacer and solve the edge matching condition numerically.'];
    return ['either','We use the analytical spacer relation if the selected edge branch satisfies the matched-cladding decay law. Otherwise we search numerically.'];
  }
  if(spectralTasks.includes(task)||task==='apodization'){
    if(!custom&&single===undefined)return ['either','Choose the starting model in the first step.'];
    if(custom||!single)return ['numerical','We start from a guided mode of the finite layer stack.'];
    return ['analytical',task==='apodization'
      ?'The matched-cladding amplitude ratio predicts the field at each dimer for the prescribed spacings.'
      :'We start with the analytical dimer resonance for matched cladding. We solve for its effective index and fit the dimensions numerically.'];
  }
  throw Error('Missing starting method for '+task);
}
