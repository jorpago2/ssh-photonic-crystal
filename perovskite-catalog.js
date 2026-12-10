import {samples} from './perovskite-data.js?v=56';

export const perovskites=[];
export const perovskiteInfo={};

function add(id,name,points,citation,url,note,extinction){
  const model={id,name,kind:'table',min:points[0][0],max:points.at(-1)[0],points};
  if(extinction)model.extinction=extinction;
  perovskites.push(model);
  perovskiteInfo[id]={citation,url,note};
}

function measured(id,name,key,citation,note){
  const [book,page]=key.split('/');
  const data=samples[key],points=data.map(([w,n])=>[w,n]);
  const extinction={kind:'table',points:data.map(([w,,k])=>[w,k])};
  add(id,name,points,citation,'https://refractiveindex.info/?shelf=other&book='+book+'&page='+page,
    note+' The source gives passive n and κ. Dispersion estimated from the tabulated n is sensitive to rounding and sampling.',extinction);
}

measured('cspbcl3','CsPbCl₃ (film)','CsPbCl3/Zhang','Zhang et al. (2023)',
  'Vapor-deposited 198 nm film on glass at room temperature.');
measured('cspbbr3','CsPbBr₃ (crystal)','CsPbBr3/Brennan','Brennan et al. (2024)',
  'Polished, melt-grown orthorhombic crystal at room temperature. The source reports an extinction coefficient of 3 × 10⁻⁶ at 1550 nm.');
measured('cspbi3','CsPbI₃ (nanocrystals)','CsPbI3/Aftenieva','Aftenieva et al. (2023)',
  'These data describe a nanocrystal sample. Its optical response depends on the preparation and packing of the nanocrystals.');
measured('mapbcl3','MAPbCl₃ (crystal)','CH3NH3PbCl3/Brennan','Brennan et al. (2024)',
  'Solution-grown CH₃NH₃PbCl₃ single crystal, ⟨100⟩ orientation, at room temperature. The extinction coefficient is 2.6 × 10⁻⁵ at 1550 nm.');
measured('mapbbr3','MAPbBr₃ (crystal)','CH3NH3PbBr3/McCleese','McCleese et al. (2024)',
  'Solution-grown CH₃NH₃PbBr₃ single crystal, ⟨100⟩ orientation, at room temperature. The extinction coefficient is 1.76 × 10⁻⁵ at 1550 nm.');
measured('mapbi3-film','MAPbI₃ (film)','CH3NH3PbI3/Phillips','Phillips et al. (2015)',
  'CH₃NH₃PbI₃ film deposited on silicon. These optical constants come from an ellipsometry fit. The single-crystal entry uses a separate sample.');

// He et al., Eq. (1) and Table 2. Sample the full fit, including its λ²
// term, so every solver and saved project can use the existing table law.
const iodideFit=Array.from({length:21},(_,i)=>{
  const nm=840+10*i,x=(nm/1000)**2;
  return [nm,Math.sqrt(4.132+.645/(x-.223)+.347*x)];
});
add('mapbi3','MAPbI₃ (crystal)',iodideFit,'He et al. (2019), Tables 1–2',
  'https://doi.org/10.1002/crat.201900011',
  'Tetragonal CH₃NH₃PbI₃ single crystal at 24 °C. We sample the published fit every 10 nm over the measured interval. With λ in µm, n² = 4.132 + 0.645/(λ² − 0.223) + 0.347λ². This fit supplies only n. Supply κ separately to model absorption or gain in this crystal.');
