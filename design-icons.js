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

export function goalGraphic(task) {
  let drawing;
  switch (task) {
    case 'dispersion':
      drawing=axes('D')+path('M25 37H117','#8598aa',1.2,true)+
        path('M25 57C65 56 73 18 117 17');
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
    case 'disorder':
      drawing=axes('Δn'+sub('eff'),'Sample')+path('M25 37H117',orange,1.6,true)+
        [30,45,20,34,52,24,39,46,29,16,42,33].map((y,i)=>dot(31+7.25*i,y)).join('');
      break;
    default:return '';
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 126 86" aria-hidden="true" focusable="false" style="display:block;width:100%;background:white" font-family="Arial, Helvetica, sans-serif" font-size="13">${drawing}</svg>`;
}
