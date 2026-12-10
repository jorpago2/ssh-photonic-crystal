import {perovskites,perovskiteInfo} from './perovskite-catalog.js?v=55';
import {dielectrics,dielectricInfo} from './dielectric-catalog.js?v=55';
import {semiconductors,semiconductorInfo} from './semiconductor-catalog.js?v=55';

// Keep citations separate from the numerical descriptors copied into projects,
// workers and share links. Preserve the original three descriptors verbatim.
const air={id:'air',name:'Air (n = 1)',kind:'constant',n:1,min:1,max:1e6};
const films=[
  {id:'silica',name:'SiO₂ (fused silica)',kind:'sellmeier',min:310,max:3700,
    terms:[[.6961663,.0684043**2],[.4079426,.1162414**2],[.8974794,9.896161**2]]},
  {id:'nitride',name:'Si₃N₄',kind:'sellmeier',min:310,max:3700,
    terms:[[3.0249,.1353406**2],[40314,1239.842**2]]},
  {id:'alumina-ald',name:'Al₂O₃ (ALD film)',kind:'sellmeier',min:400,max:1800,
    terms:[[.31838,0],[1.32052,.121594**2]]},
  {id:'hafnia',name:'HfO₂ (evaporated film)',kind:'cauchy',min:200,max:2000,
    A:1.875,B:.00628,C:.00058},
  {id:'tantala',name:'Ta₂O₅ (sputtered film)',kind:'sellmeier',min:500,max:5000,
    terms:[[.033,.368**2],[3.212,.1639**2],[3.747,14.5**2]]}
];
const moreSemiconductors=[
  {id:'aln-o',name:'AlN (ordinary)',kind:'sellmeier',min:220,max:5000,
    terms:[[2.1399,0],[1.3786,.1715**2],[3.861,15.03**2]]},
  {id:'aln-e',name:'AlN (extraordinary)',kind:'sellmeier',min:220,max:5000,
    terms:[[2.0729,0],[1.6173,.1746**2],[4.139,15.03**2]]},
  {id:'ge',name:'Ge (germanium)',kind:'sellmeier',min:2000,max:14000,
    terms:[[.4886331,1.393959],[14.5142535,.1626427],[.0091224,752.190]]}
];

// Bond's room-temperature rutile data, via the CC0 refractiveindex.info database.
// Retain the measured wavelengths. A sparse table limits estimates of curvature.
const rutileWavelengths=[450,500,600,700,800,900,1000,1200,1400,1600,1800,2000,2200,2400];
function rutile(axis,values){
  return {id:'rutile-'+axis[0],name:'TiO₂ rutile ('+axis+')',kind:'table',min:450,max:2400,
    points:rutileWavelengths.map((w,i)=>[w,values[i]])};
}
const crystals=[...dielectrics,
  rutile('ordinary',[2.8087,2.7058,2.6034,2.5514,2.5213,2.4995,2.4880,2.4647,2.4514,2.4413,2.4320,2.4238,2.4157,2.4088]),
  rutile('extraordinary',[3.1465,2.9990,2.8900,2.8255,2.7866,2.7612,2.7430,2.7193,2.7024,2.6902,2.6793,2.6698,2.6600,2.6501])
];
export const materialGroups=[
  ['Reference medium',[air]],
  ['Silica and dielectric films',films],
  ['Semiconductors',[...semiconductors,...moreSemiconductors]],
  ['Halide perovskites',perovskites],
  ['Optical glasses and dielectric crystals',crystals]
];
export const builtins=materialGroups.flatMap(([,models])=>models);

const ri=(book,page)=>'https://refractiveindex.info/?shelf=main&book='+book+'&page='+page;
export const materialInfo={
  ...dielectricInfo,...semiconductorInfo,...perovskiteInfo,
  air:{note:'Ideal air with a constant index of 1. This approximation neglects the dispersion of air.'},
  silica:{citation:'Malitson (1965)',url:ri('SiO2','Malitson'),
    note:'Bulk fused silica. Deposited oxides can have different indices.'},
  nitride:{citation:'Luke et al. (2015)',url:ri('Si3N4','Luke'),
    note:'Silicon nitride film on thermal oxide. The index depends on composition and deposition conditions.'},
  'alumina-ald':{citation:'Kumar et al. (2009), Table 1',url:'https://doi.org/10.1364/AO.48.005407',
    note:'Alumina grown by atomic layer deposition on silicon. For crystalline alumina, select sapphire.'},
  hafnia:{citation:'Al-Kuhaili (2004)',url:ri('HfO2','Al-Kuhaili'),
    note:'Electron-beam evaporated hafnium oxide. The Cauchy fit describes the real index only.'},
  tantala:{citation:'Black et al. (2021), Eq. (1)',url:'https://doi.org/10.1364/OL.414095',
    note:'Ion-beam-sputtered tantalum pentoxide. The fit comes from an 800 nm film on thermal oxide.'},
  ge:{citation:'Burnett et al. (2016)',url:ri('Ge','Burnett'),
    note:'Germanium at 295 K. This infrared fit starts at 2 µm.'}
};
for(const axis of ['o','e']){
  materialInfo['aln-'+axis]={citation:'Pastrňák and Roskovcová (1966)',url:ri('AlN','Pastrnak-'+axis),
    note:'Single-crystal aluminium nitride. Choose the principal index for your crystal orientation. The solver treats it as a scalar.'};
  materialInfo['rutile-'+axis]={citation:'Bond (1965)',url:ri('TiO2','Bond-'+axis),
    note:'Bulk rutile at room temperature. We use one principal index as a scalar. The 14 measured points give only a rough estimate of material dispersion.'};
}
