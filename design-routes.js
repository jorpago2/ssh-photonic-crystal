// Each tool owns its inputs and their conditional visibility. A route only
// groups them into steps. The final report is common to all routes.
const step=(title,hint,...parts)=>({title,hint,parts});
const mode=hint=>step('Guided mode',hint,'mode');
const edge=hint=>step('Edge branch',hint,'edge');

const existingGuide=()=>step('Waveguide to analyse',
  'Set the operating point and check the layer sequence. We use this waveguide to find the guided modes.',
  'operating','materials','count','layers');
const startingGuide=()=>step('Starting waveguide',
  'These dimensions define the waveguide used to select the starting mode.','materials','count','layers');
const matchedGuide=()=>step('Reference waveguide',
  'The cladding and spacer must have the same index. The starting geometry determines the available edge branches.','materials','layers');
const profileMode=()=>mode('Choose a finite branch in the same gap as the isolated edge mode.');
const singleMode=()=>mode('Choose the branch to follow as the dimer dimensions change.');
const fixedDimer=()=>step('Materials and dimer',
  'The film thickness and the gap within each dimer stay fixed.','materials','dimer');
const coatingMedia=()=>step('Cladding and spacer',
  'Set the exterior index independently of the spacer. If the two indices already match, the bare edge needs no matching film.','operating','materials');
const pairLimits=()=>step('Cell count and spacing',
  'Equal limits keep that quantity fixed.','all');
const referencePair=()=>edge('Choose the isolated edge gap and the symmetry of the finite mode to keep for further calculations.');
const nominalMode=()=>mode('The selected mode defines the nominal field and effective index before fabrication errors.');
const spectralSearch=target=>[
  target,startingGuide(),
  step('Dimer search limits','Set the allowable film thickness and internal gap. The intercell spacers stay fixed.','all'),
  singleMode()
];

import {topologyRoutes} from './design-topology.js?v=43';

import {studyRoutes} from './design-studies.js?v=45';

export const routes={
  ...studyRoutes,
  ...topologyRoutes,
  dispersion:[
    existingGuide(),
    mode('Choose the mode whose index, group index and dispersion you want to follow.'),
    step('Wavelength sweep','The sweep must include the wavelength used to select the mode.','all')
  ],
  indexDesign:spectralSearch(step('Effective index target',
    'Choose the phase index at the operating wavelength. It must lie between the cladding and film indices.','operating','@specAim')),
  groupIndex:spectralSearch(step('Group index target',
    'The group index sets the delay per unit length. The material indices stay fixed with wavelength.','operating','@specAim')),
  optimize:spectralSearch(step('Dispersion target',
    'Set the dispersion at one wavelength or across a band. You can also constrain the effective index.','operating',
    '@labTargetD','@labObjective','@signHelp','@labBand','@bandHelp','@labFitIndex','@labTargetIndex','@labIndexScale','@labDispersionScale','@scaleHelp')),
  zeros:spectralSearch(step('Zero crossings',
    'The operating wavelength sets the starting mode. List the desired zero crossings in increasing wavelength order.','operating',
    '@specZeroCount','@specZero1','@specZero2','@specZero3','@specRadius')),
  bandwidth:spectralSearch(step('Dispersion tolerance',
    'The search window is centred on the operating wavelength. Set the largest acceptable deviation from the target.','operating',
    '@specD','@specTol','@specWindow')),
  cutoff:[
    existingGuide(),
    mode('Choose the guided mode whose confinement you want to track.'),
    step('Wavelength and confinement',
      'The sweep must include the starting wavelength. The edge fraction measures localization separately from guidance.','all')
  ],
  cutoffDesign:[
    step('Guidance and localization',
      'Set the operating wavelength first. A finite guidance cutoff must lie at a longer wavelength.','operating',
      '@specLimit','@specGuide','@specLocal','@specRatio','@specThresholdHelp'),
    startingGuide(),
    step('Thickness ranges','The available dimensions depend on which confinement limits you selected.','all'),
    mode('For a guidance cutoff, choose a higher-order mode. For a penetration target, choose a branch with an isolated edge solution.')
  ],

  penetration:[
    step('Penetration depth',
      'Specify the distance over which the field amplitude falls to 1/e of its initial value.','operating','@depthUnit','@depthAim'),
    fixedDimer(),
    step('Spacing and finite size',
      'The spacer controls the decay between dimers. The cell count sets the distance to the opposite edge.','count','all'),
    referencePair()
  ],
  profile:[
    step('Field shape',
      'Positions start at the left face. The width is the full width at half the field amplitude.','operating','count',
      '@pfShape','@pfCentre','@pfWidth','@pfOrder','@pfExponent','@pfSecond','@pfRatio','@pfPairNote'),
    matchedGuide(),
    step('Spacer adjustment','Set the allowed internal spacings and choose whether to fit the mode of the finite waveguide.','all'),
    profileMode()
  ],
  inverse:[
    step('Dimer amplitudes',
      'Enter one positive relative field amplitude per dimer, from left to right.','operating','count','@labTarget'),
    matchedGuide(),
    step('Spacer limits','The optional finite fit accounts for coupling to the opposite edge.','all'),
    profileMode()
  ],
  apodization:[
    step('Spacer profile','Choose the number of dimers and how their spacing varies from left to right.','count','all'),
    step('Materials and reference cell','Set the operating point and the original periodic cell. The field calculation uses the modified spacers shown in the drawing.','operating','materials','layers'),
    mode('These modes belong to the waveguide with the new spacers.')
  ],
  overlap:[
    step('Comparison field',
      'Specify the same field component as the guided mode. Positions are measured from the left face.','operating',
      '@ovSource','@ovCentre','@ovWidth','@ovSlope','@ovSamples'),
    startingGuide(),
    mode('The overlap uses the signed field of this mode, including the cladding tails.'),
    step('Alignment and spacing','Keep the fields at their original positions or search for a lateral shift.','all')
  ],
  isolation:[
    existingGuide(),
    mode('Choose the mode to separate from its nearest neighbour. Its field provides the overlap reference.'),
    step('Spacing and mode overlap','The scale factor multiplies all spacers, including the two end layers.','all')
  ],

  minimum:[
    step('Deviation from one edge',
      'Set the largest deviation of either finite mode from the isolated edge value.','operating','@tolN','@checkD','@tolD'),
    step('Periodic cell','Keep the materials and layer thicknesses fixed as the stack grows.','materials','layers'),
    step('Cell count range','Both edge modes must meet the chosen limits at the same cell count.','all'),
    referencePair()
  ],
  coupling:[
    step('Coupling target','Specify either the transfer length between the edges or the effective index splitting.','operating',
      '@pairMetric','@lengthAim','@splitAim'),
    fixedDimer(),pairLimits(),referencePair()
  ],
  couplingBand:[
    step('Coupling across a band',
      'The operating wavelength is the band centre. Compare the coupling length with a fixed target or its value at the centre.','operating',
      '@couplingWidth','@pairRef','@lengthAim'),
    fixedDimer(),pairLimits(),referencePair()
  ],

  interface:[
    step('Junction or defect','Choose the number of cells and where to change the layer sequence. Cells are numbered from the left.','count','all'),
    step('Materials and unit cell','Set the operating point and the dimensions of the unmodified cell. Check the junction or defect in the drawing.','operating','materials','layers'),
    mode('Look for a field peak at the junction or defect. An outer edge can also support a mode in the gap.')
  ],
  topoInterface:[
    step('Junction position','Leave at least two cells on each side. Set the minimum fraction of guided power near the junction.',
      'operating','count','@tiCut','@tiPower'),
    step('Left dimer','The two domains use the same materials. The inner and outer gaps exchange roles on the right.','materials','dimer'),
    step('Left spacer range','The left spacer becomes the internal gap of the right dimer. The search uses the first common gap.','all')
  ],
  coating:[
    coatingMedia(),
    step('Uncoated waveguide','The coating will sit to the left of the first half-spacer. Gap 1 lies between the two highest-index bands.',
      'count','layers','@smOrder','@smDelta'),
    step('Matching film','Choose the coating index and thickness range. Solution 1 is the thinnest available match.','all')
  ],
  broadCoating:[
    coatingMedia(),
    step('Reference gap and band','Gap 1 lies between the two highest-index bands. The wavelength span is centred on the operating wavelength.',
      'count','layers','@bbOrder','@bbWidth','@bbDelta'),
    step('Coating search','Set the available index and thickness ranges for the film at the left boundary.','all')
  ],
  confinement:[
    step('Power confinement','Choose where to concentrate the guided power. Layer numbering starts at the left, including any coating.',
      'operating','count','@pcRegion','@pcLayer'),
    step('Materials and layers','Check the target region against the actual layer sequence. The exterior claddings have no layer numbers.','materials','layers'),
    mode('Choose the mode whose power distribution you want to change.'),
    step('Thickness adjustment','Vary all high-index films together or the thickness of an existing coating.','all')
  ],

  family:[
    step('Shared spectral response','Choose the reference for all designs. A bandwidth of zero specifies a single wavelength.',
      'operating','@familyRef','@familyN','@familyD','@familyBand'),
    step('Field profiles','Enter two to five rows. Each row gives the shape, peak position and full amplitude width at half maximum in micrometres.',
      'count','@familyList','@familyHelp'),
    matchedGuide(),
    step('Dimensions and tolerances','Set the allowed geometry changes and the acceptable errors for each profile.','all'),
    profileMode()
  ],
  algebraic:[
    step('Infinite tail','Choose how the amplitude decays far from the left edge. The finite stack samples only the start of this sequence.',
      'operating','@tailFormula','@tailPower','@tailLog','@tailOffset','@tailLimit'),
    step('Materials and truncation','Match the cladding to the spacer. The cell count determines where the finite structure ends.',
      'materials','count','layers'),
    step('Spacer limits','These bounds apply even beyond the finite sample. They can change the long-range decay.','all'),
    profileMode()
  ],
  disorder:[
    existingGuide(),nominalMode(),
    step('Fabrication errors','Choose which layer property varies and by how much. The same seed reproduces the same samples.','all')
  ],
  robust:[
    existingGuide(),nominalMode(),
    step('Acceptance criteria','Set the optical tolerances a fabricated waveguide must meet.',
      '@robN','@robIndex','@robTol','@robD','@robValue','@robDTol','@shapeFloor'),
    step('Fabrication and search','The design range sets how far the nominal geometry may move. Fabrication errors describe variations around each candidate.','all')
  ]
};

// A finite starting mode is only needed when the user explicitly chooses
// the existing-waveguide path. In the matched path the dimer comes first.
export const matchedDispersion=[
  routes.optimize[0],
  {...step('Materials and dimer','The cladding has the spacer index. Set the fabrication limits for the two identical films and the gap between them. Equal limits fix a dimension.','materials','all'),kind:'bounds'},
  {...step('Dimer spectrum','Choose a resonance if several branches are available.'),kind:'spectrum'},
  {...step('Edge localization','Choose how far the field penetrates into the semi-infinite crystal at the operating wavelength.'),kind:'localization'},
  {...step('Finite waveguide','The second boundary can split the isolated edge mode into two supermodes. Choose the number of cells to check this shift.','count'),kind:'size'},
  mode('Choose a finite mode in the gap of the designed resonance. Symmetry refers to the plotted field about the centre of the waveguide.')
];
