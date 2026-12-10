// The solver takes one real index per region. Keep the two principal
// indices separate so a TE/TM label never selects a crystal axis implicitly.
const records=[];
export const dielectricInfo={};

function add(id,name,min,max,terms,book,page,citation,note,shelf='main'){
  records.push({id,name,kind:'sellmeier',min,max,terms});
  const url='https://refractiveindex.info/?shelf='+shelf+'&book='+book+'&page='+page;
  dielectricInfo[id]={citation,url,note};
}

function crystal(id,name,min,max,ordinary,extraordinary,book,page,citation,note){
  for(const [suffix,axis,terms] of [['o','ordinary',ordinary],['e','extraordinary',extraordinary]]){
    add(id+'-'+suffix,name+' ('+axis+')',min,max,terms,book,page+'-'+suffix,citation,
      note+' The solver uses the '+axis+' principal index as a scalar. Choose the axis for your crystal orientation. The full dielectric tensor is omitted.');
  }
}

crystal('sapphire','Al₂O₃ sapphire',200,5000,
  [[1.4313493,.0726631**2],[.65054713,.1193242**2],[5.3414021,18.028251**2]],
  [[1.5039759,.0740288**2],[.55069141,.1216529**2],[6.5927379,20.072248**2]],
  'Al2O3','Malitson','Malitson and Dodge (1972), coefficients in Dodge (1986)',
  'Synthetic single-crystal sapphire at 20 °C.');

add('caf2','CaF₂ (calcium fluoride)',230,9700,
  [[.5675888,.050263605**2],[.4710914,.1003909**2],[3.8484723,34.649040**2]],
  'CaF2','Malitson','Malitson (1963)','Bulk calcium fluoride at 24 °C.');

crystal('linbo3','LiNbO₃',400,5000,
  [[2.6734,.01764],[1.2290,.05914],[12.614,474.60]],
  [[2.9804,.02047],[.5981,.0666],[8.9543,416.08]],
  'LiNbO3','Zelmon','Zelmon, Small and Jundt (1997)',
  'Undoped, congruently grown lithium niobate at 21 °C.');

crystal('mgf2','MgF₂',200,7000,
  [[.48755108,.04338408**2],[.39875031,.09461442**2],[2.3120353,23.793604**2]],
  [[.41344023,.03684262**2],[.50497499,.09076162**2],[2.4904862,23.771995**2]],
  'MgF2','Dodge','Dodge (1984)','Crystalline magnesium fluoride at 19 °C.');

add('n-bk7','N-BK7 (SCHOTT)',300,2500,
  [[1.03961212,.00600069867],[.231792344,.0200179144],[1.01046945,103.560653]],
  'SCHOTT-optical','N-BK7','SCHOTT optical glass catalog (2017)',
  'Borosilicate crown glass at 20 °C. These coefficients apply to the SCHOTT N-BK7 grade.','specs');

add('yag','YAG (undoped)',400,5000,
  [[2.282,.01185],[3.27644,282.734]],
  'Y3Al5O12','Zelmon','Zelmon, Small and Page (1998)',
  'Undoped yttrium aluminum garnet (Y₃Al₅O₁₂). The model excludes gain and dopant absorption.');

export const dielectrics=records;
