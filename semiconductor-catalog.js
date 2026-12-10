// The library writes n² = 1 + Σ Bλ²/(λ² − C), with λ in µm.
// A pair [B, 0] therefore adds a constant B to n².
const T=295;

// Frey et al., Table 5. Evaluate both the strengths and the resonance
// wavelengths at the same fixed temperature before squaring the latter.
const polynomial=(a,b,c,d,e)=>a+T*(b+T*(c+T*(d+T*e)));
const siliconTerms=[
  [polynomial(10.4907,-2.08020e-4,4.21694e-6,-5.82298e-9,3.44688e-12),
    polynomial(.299713,-1.14234e-5,1.67134e-7,-2.51049e-10,2.32484e-14)**2],
  [polynomial(-1346.61,29.1664,-.278724,1.05939e-3,-1.35089e-6),
    polynomial(-3517.10,42.3892,-.357957,1.17504e-3,-1.13212e-6)**2],
  [polynomial(4.42827e7,-1.76213e6,-7.61575e4,678.414,103.243),
    polynomial(1.71400e6,-1.44984e5,-6.90744e3,-39.3699,23.5770)**2]
];

// Wei et al., Eq. (3), Table 2. Rewrite B/(λ² − C) exactly as
// (B/C)λ²/(λ² − C) − B/C, and likewise for the infrared term.
const A=10.926+7.0787e-4*T+1.8594e-7*T*T;
const B=.53718+5.8035e-5*T+1.9819e-7*T*T;
const C=.0911014;
const D=1504+.25935*T-.00023326*T*T;
const E=758.048;

export const semiconductors=[
  {id:'silicon',name:'Si (crystalline)',kind:'sellmeier',min:1200,max:5600,terms:siliconTerms},
  {id:'gaas',name:'GaAs',kind:'sellmeier',min:970,max:17000,
    terms:[[4.372514,0],[5.466742,.4431307**2],[.02429960,.8746453**2],[1.957522,36.9166**2]]},
  {id:'inp',name:'InP',kind:'sellmeier',min:950,max:10000,
    terms:[[6.255,0],[2.316,.6263**2],[2.765,32.935**2]]},
  {id:'gap',name:'GaP',kind:'sellmeier',min:700,max:12500,
    terms:[[A-1-B/C-D/E,0],[B/C,C],[D/E,E]]},
  {id:'alas',name:'AlAs',kind:'sellmeier',min:600,max:2200,
    terms:[[1.0792,0],[6.084,.2822**2],[1.9,27.62**2]]},
  {id:'gan-o',name:'GaN (ordinary)',kind:'sellmeier',min:500,max:5100,
    terms:[[4.199,.1753**2],[3.625,17.05**2]]},
  {id:'gan-e',name:'GaN (extraordinary)',kind:'sellmeier',min:500,max:5100,
    terms:[[4.347,.1781**2],[2.964,15.23**2]]},
  {id:'sic-4h-o',name:'4H-SiC (ordinary)',kind:'sellmeier',min:404.7,max:5000,
    terms:[[.20075,-12.07224],[5.54861,.02641],[35.65066,1268.24708]]}
];

const ri=(book,page)=>'https://refractiveindex.info/?shelf=main&book='+book+'&page='+page;
const gaN={citation:'Bowman et al. (2014)',url:'https://doi.org/10.1364/OME.4.001287'};
export const semiconductorInfo={
  silicon:{
    citation:'Frey et al. (2006), Table 5',
    url:'https://arxiv.org/pdf/physics/0606168#page=5',
    note:'Bulk crystalline silicon at 295 K. The published fit starts at 1100 nm. We use it from 1200 nm to avoid the absorption edge.'
  },
  gaas:{
    citation:'Skauli et al. (2003)',
    url:ri('GaAs','Skauli'),
    note:'Gallium arsenide at 22 °C. The model omits free-carrier absorption and changes in index due to doping.'
  },
  inp:{
    citation:'Pettit and Turner (1965) and Pikhtin and Yas’kov (1978)',
    url:ri('InP','Pettit'),
    note:'Indium phosphide at room temperature. We use the Handbook of Optics fit to both datasets.'
  },
  gap:{
    citation:'Wei et al. (2018), Eq. (3) and Table 2',
    url:'https://doi.org/10.1364/OME.8.000485',
    note:'Gallium phosphide. We evaluate the temperature-dependent coefficients at 295 K.'
  },
  alas:{
    citation:'Fern and Onton (1971)',
    url:ri('AlAs','Fern'),
    note:'Aluminium arsenide. The published fit starts at 560 nm. We use it from 600 nm to avoid the absorption edge.'
  },
  'gan-o':{...gaN,note:'Bulk wurtzite gallium nitride at room temperature. We use the ordinary principal index for an electric field perpendicular to the crystal c-axis.'},
  'gan-e':{...gaN,note:'Bulk wurtzite gallium nitride at room temperature. We use the extraordinary principal index for an electric field parallel to the crystal c-axis.'},
  'sic-4h-o':{
    citation:'Wang et al. (2013)',
    url:ri('SiC','Wang-4H-o'),
    note:'Hexagonal 4H silicon carbide. This entry supplies the ordinary principal index for an electric field perpendicular to the crystal c-axis.'
  }
};
