// Schematic previews only. The plots in the wizard use the actual mode data.
const blue = '#0072b2', orange = '#bd5300', ink = '#263b4d', pale = '#e4eff7';
const path = (d, color = blue, width = 2.4, dashed = false) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}"${dashed ? ' stroke-dasharray="5 4"' : ''}/>`;
const box = (x, y, w, h, color) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${color}"/>`;
const dot = (x, y, color = blue) =>
  `<circle cx="${x}" cy="${y}" r="2.9" fill="${color}" stroke="white" stroke-width=".8"/>`;
const label = (x, y, text) =>
  `<text x="${x}" y="${y}" text-anchor="middle" fill="${ink}">${text}</text>`;
const sub = text => `<tspan baseline-shift="-0.28em" font-size="10">${text}</tspan>`;
const axes = (y, x = 'λ') =>
  path('M24 10H118V64H24Z',ink,1.25) + label(11,40,y) + label(71,80,x);
const films = (positions,y,height) =>
  positions.map(x=>box(x-2,y,4,height,'#2e608d')).join('');
const grey = '#708395', warm = '#fbe5cf';
const span = (x1,x2,y) => path(`M${x1} ${y-4}v8m0 -4H${x2}m0 -4v8`,orange,1.7);
const target = (x,y) => path(`M25 ${y}H${x}V63`,orange,1.6,true)+dot(x,y);
const stack = (xs,y,h) => box(4,y,118,h,pale)+films(xs,y,h);

export function goalGraphic(task) {
  let drawing;
  switch (task) {
    case 'sensitivity':
      drawing=axes('δD','m')+path('M25 42H117',grey,1)+path('M26 30Q42 2 62 42T116 43')+path('M26 38H62Q74 66 83 44T116 42',orange,2,true);
      break;
    case 'widthLaw':
      drawing=axes('σ','w')+path('M29 15Q43 48 110 56')+path('M29 36H110',orange,2,true);
      break;
    case 'materialPower':
      drawing=stack([14,21,43,50,73,80,103,110],16,49)+path('M5 61Q17 -22 31 61Q47 5 61 61Q77 26 91 61Q106 43 122 61',orange)+label(65,81,'z');
      break;
    case 'chromatic':
      drawing=axes('A','m')+path('M26 18H52Q67 54 115 59')+path('M26 18H52Q76 40 115 47',orange,2,true);
      break;
    case 'ordering':
      drawing=stack([10,17,26,33,57,64,88,95,104,111],12,22)+stack([10,17,41,48,57,64,73,80,104,111],47,22);
      break;
    case 'trim':
      drawing=axes('D')+path('M27 58L114 13')+path('M27 41L114 24',orange,2,true)+path('M70 11V63',grey,1,true);
      break;
    case 'coatSlope':
      drawing=axes('n')+path('M26 17Q76 19 115 58')+path('M26 30H115',orange,2,true)+dot(72,30);
      break;
    case 'asymmetry':
      drawing=axes('δ','d₁ − d₃')+path('M33 53H109',blue,2,true)+
        path('M33 53V20H109V53',orange)+dot(71,53,ink)+dot(33,53)+dot(109,53);
      break;
    case 'origin':
      drawing=axes('n','Δ / Λ')+path('M25 14L117 59',grey,2,true)+path('M25 59L117 14',orange,2)+
        path('M71 36.5Q96 33 117 36',blue,3)+dot(113,35.6,blue);
      break;
    case 'phase':
      drawing=path('M25 10H117V64H25Z',ink,1.3)+
        '<path d="M26 11H116L26 63Z" fill="#cfe6f5"/><path d="M116 11V63H26Z" fill="#fbe1c8"/>'+
        path('M26 63L116 11',ink,1.4,true)+label(52,30,'π')+label(90,52,'0')+
        label(12,40,'d₃')+label(71,81,'d₁');
      break;
    case 'bandgap':
      drawing=box(25,27,92,21,pale)+axes('n','k'+sub('z'))+
        path('M25 27C65 27 82 15 117 15M25 48C59 48 90 59 117 59')+
        path('M25 27H117M25 48H117',orange,1.6,true)+label(70,42,'Δn');
      break;
    case 'transition':
      drawing=axes('n','Δ / Λ')+path('M25 13L117 60')+path('M25 60L117 13',orange,2.4,true)+
        dot(71,36.5,ink)+label(41,42,'π')+label(102,42,'0');
      break;
    case 'existence':
      drawing=box(25,11,92,15,pale)+box(25,47,92,16,pale)+axes('n','d₁')+
        path('M25 26H117M25 47H117',grey,1.3)+path('M25 36C56 36 68 36 85 47')+
        dot(85,47)+path('M25 57L117 40',orange,1.8,true);
      break;
    case 'protection':
      drawing=axes('n','Perturbation')+path('M25 20H117M25 52H117',grey,1.6)+
        path('M25 33C54 33 75 38 93 52')+dot(93,52,orange)+path('M93 52V64',orange,1.5,true);
      break;
    case 'bic':
      drawing=stack([9,16,24,31,42,49,62,69,83,90,105,112],64,14)+
        path('M6 38H120',grey,1.2)+path('M8 9Q22 26 44 29T118 35M8 60Q22 49 44 46T118 41',orange,1.6,true)+
        path('M8 38Q12 -12 19 38Q27 68 36 38Q46 21 55 38Q66 51 77 38Q87 28 99 38Q109 46 118 38');
      break;
    case 'dispersion':
      drawing=axes('D')+path('M25 37H117','#8598aa',1.2,true)+
        path('M25 57C65 56 73 18 117 17');
      break;
    case 'indexDesign':
      drawing=axes('n'+sub('eff'))+path('M25 17C58 22 85 48 117 55')+
        target(71,35)+path('M71 12V28M78 35H117',orange,1.6,true);
      break;
    case 'groupIndex':
      drawing=axes('β','ω')+path('M25 59Q63 43 77 30T117 13')+
        path('M42 60L98 12',orange,1.9,true)+dot(77,30)+label(98,51,'n'+sub('g'));
      break;
    case 'zeros':
      drawing=axes('D')+path('M25 37H117',grey,1.25)+
        path('M25 57Q31 45 39 37C53 17 58 21 71 37S90 57 103 37Q110 27 117 15')+
        [39,71,103].map(x=>dot(x,37,orange)).join('');
      break;
    case 'bandwidth':
      drawing=box(25,27,92,19,pale)+axes('D')+
        path('M25 27H117M25 46H117',grey,1.2,true)+
        path('M25 57L42 46C63 33 82 43 101 27L117 13')+
        span(42,101,19)+dot(42,46,orange)+dot(101,27,orange);
      break;
    case 'optimize':
      drawing=box(48,11,45,52,pale)+axes('D')+path('M25 25H117',orange,2,true)+
        path('M25 56C45 22 57 25 72 25S99 22 117 45')+dot(72,25);
      break;
    case 'cutoff':
      drawing=box(25,49,92,14,pale)+axes('n'+sub('eff'))+
        path('M25 49H117',orange,1.8,true)+label(105,41,'n'+sub('c'))+
        path('M25 16C65 17 70 49 90 49')+dot(90,49);
      break;
    case 'cutoffDesign':
      drawing=box(25,49,92,14,pale)+axes('n'+sub('eff'))+
        path('M25 49H117',grey,1.4)+path('M25 15C49 19 75 49 99 49')+
        path('M52 11V63M99 11V63',orange,1.7,true)+dot(52,26)+dot(99,49)+
        label(67,24,'λ'+sub('1'))+label(85,24,'λ'+sub('2'));
      break;
    case 'penetration':
      drawing=stack([11,19,37,45,63,71,89,97],58,17)+
        path('M10 55H119',ink,1.2)+path('M11 7C29 27 42 39 63 45S99 52 118 53')+
        path('M11 37H47V55',grey,1.3,true)+dot(47,37)+
        span(11,47,49)+label(72,32,'1/e');
      break;
    case 'profile':
      drawing=axes('A','z')+path('M25 59C51 59 50 16 78 16S101 59 117 59')+
        path('M78 16V38',grey,1.15,true)+span(49,102,38)+
        label(77,54,'w')+dot(78,16,orange);
      break;
    case 'overlap':
      drawing=axes('F','z')+path('M25 37H117',grey,1.2)+
        path('M25 37C43 37 40 14 55 14S75 60 89 60S102 37 117 37')+
        path('M25 37C47 37 52 19 65 19S84 55 98 55S109 37 117 37',orange,2,true);
      break;
    case 'isolation':
      drawing=axes('n'+sub('eff'))+path('M25 18L117 24M25 51L117 47M25 59L117 56',grey,1.65)+
        path('M25 34L117 40')+path('M62 20V36M58 20H66M58 36H66',orange,1.7)+
        dot(62,36)+label(88,34,'Δn');
      break;
    case 'minimum':
      drawing=box(25,30,92,14,pale)+axes('n'+sub('eff'),'N')+
        path('M25 37H117',grey,1.25,true)+path('M30 15Q52 36 113 37M30 59Q52 38 113 37')+
        path('M61 11V63',orange,1.7,true)+dot(61,30)+dot(61,44);
      break;
    case 'coupling':
      drawing=axes('P','y')+
        path('M25 16C46 16 50 58 71 58S96 16 117 16')+
        path('M25 58C46 58 50 16 71 16S96 58 117 58',orange,2,true)+
        dot(71,16,orange)+label(72,42,'L'+sub('c'));
      break;
    case 'couplingBand':
      drawing=box(43,11,57,52,pale)+axes('L'+sub('c'))+
        path('M25 57Q78 48 117 14',grey,1.7,true)+
        path('M25 45C52 29 92 43 117 28')+span(43,100,19);
      break;
    case 'apodization':
      drawing=box(4,32,118,35,pale)+films([10,18,31,39,58,66,95,103],32,35)+
        path('M20 17v10m0 -5h9m0 -5v10M41 17v10m0 -5h15m0 -5v10M68 17v10m0 -5h25m0 -5v10',orange,1.7);
      break;
    case 'inverse': {
      const centres=[15,39,63,87,111];
      drawing=box(4,60,118,17,pale)+films(centres.flatMap(x=>[x-4,x+4]),60,17)+
        path('M5 53C34 53 42 10 63 10S92 53 121 53',orange,2,true)+
        centres.map((x,i)=>{const y=[51,30,10,30,51][i];return path(`M${x} 57V${y}`,blue,1.6)+dot(x,y);}).join('');
      break;
    }
    case 'interface':
      drawing=box(4,51,118,23,pale)+films([10,27,35,52,74,82,99,107],51,23)+
        path('M63 5V79',orange,1.8,true)+path('M4 43C44 43 48 10 63 10S82 43 122 43');
      break;
    case 'topoInterface':
      drawing=stack([9,17,36,44,63,82,90,109,117],53,21)+
        path('M8 28H118',grey,1.15)+
        path('M8 28Q13 17 18 28C24 28 31 44 40 41S53 5 63 5S76 44 86 41S102 28 108 28Q113 17 118 28')+
        path('M63 49V79',orange,2,true)+label(23,16,'A')+label(103,16,'B');
      break;
    case 'coating':
      drawing=box(4,48,30,27,'#ddd7ef')+box(34,48,12,27,orange)+
        box(46,48,76,27,pale)+films([58,66,85,93,112],48,27)+
        path('M5 41C30 41 35 33 43 27S57 7 63 7S75 43 84 34S91 16 98 34Q102 44 121 41')+
        span(34,46,81);
      break;
    case 'broadCoating':
      drawing=box(44,11,55,52,warm)+axes('Δn','λ')+
        path('M25 37H117',grey,1.15)+path('M25 59L117 15',grey,1.8,true)+
        path('M25 48Q48 32 71 37T117 27')+span(44,99,19);
      break;
    case 'confinement':
      drawing=stack([18,30,54,66,90,102],53,20)+box(50,9,20,64,warm)+
        box(52,53,4,20,orange)+box(64,53,4,20,orange)+
        path('M5 46Q16 46 20 39T31 40T42 43C47 43 49 10 54 10S58 30 60 30S61 10 66 10S74 44 80 44Q84 44 89 38T101 40T122 46')+
        path('M5 47H122',ink,1.1);
      break;
    case 'family':
      drawing=stack([12,20,36,44,60,68,84,92,108,116],30,10)+
        stack([12,20,40,48,67,75,90,98,108,116],70,10)+
        path('M4 26Q10 5 16 5C29 5 31 26 121 26')+
        path('M4 66C46 66 53 45 71 45S88 66 121 66',orange,2.4);
      break;
    case 'algebraic':
      drawing=axes('A','m')+
        path('M25 15C31 42 43 52 117 56',grey,1.8,true)+
        path('M25 15C32 29 49 39 117 47')+label(85,30,'m')+
        '<text x="91" y="23" font-size="10" fill="'+ink+'">−p</text>';
      break;
    case 'robust':
      drawing=box(53,11,36,52,pale)+axes('P','Δn'+sub('eff'))+
        path('M25 60C35 59 44 30 63 30S88 59 117 60',grey,1.8,true)+
        path('M25 60C59 60 60 16 71 16S82 60 117 60')+
        path('M53 11V63M89 11V63',orange,1.3,true);
      break;
    case 'disorder':
      drawing=axes('','Sample')+'<g transform="rotate(-90 11 37)">'+label(11,41,'Δn'+sub('eff'))+'</g>'+
        path('M25 37H117',orange,1.6,true)+
        [30,45,20,34,52,24,39,46,29,16,42,33].map((y,i)=>dot(31+7.25*i,y)).join('');
      break;
    default:return '';
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 126 86" aria-hidden="true" focusable="false" style="display:block;width:100%;background:white" font-family="Arial, Helvetica, sans-serif" font-size="13">${drawing}</svg>`;
}
