import {readParameter,formatResult} from './parameter-input.js?v=2';
export {formatResult as fmt} from './parameter-input.js?v=2';

export const $=id=>document.getElementById(id);
export const value=id=>readParameter($(id));
export const escapeText=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function input(id,label,min,max,initial,step='any'){
 return `<label><span>${label}</span><input id="${id}" type="number" required step="${step}"${min==null?'':' min="'+min+'"'}${max==null?'':' max="'+max+'"'} value="${initial??''}"></label>`;
}
export function visible(id,show){
 const el=$(id);
 (el.closest('label')||el).hidden=!show;
 el.disabled=!show;
}
export function table(headers,rows){
 return '<div class="stage-scroll"><table class="stage-table"><thead><tr>'+
 headers.map(h=>'<th scope="col">'+h+'</th>').join('')+'</tr></thead><tbody>'+
 rows.map(row=>'<tr>'+row.map((v,i)=>i?'<td>'+v+'</td>':'<th scope="row">'+v+'</th>').join('')+'</tr>').join('')+
 '</tbody></table></div>';
}

export function targetRange(s){
 if(s.objective!=='band'&&s.objective!=='flat')return 'at '+formatResult(s.lambda)+' nm';
 return 'from '+formatResult(s.low??s.lambda-s.band/2)+' to '+formatResult(s.high??s.lambda+s.band/2)+' nm';
}
export function toleranceNote(s,metrics){
 if(!s.tolerance||!metrics)return '';
 const pass=metrics.score<=s.tolerance;
 return `<p>The final mode ${pass?'meets':'misses'} the original dispersion tolerance of ±${formatResult(s.tolerance)} fs/(nm cm) ${targetRange(s)}. We checked ${metrics.wavelengths.length} wavelength samples, including the operating point.${metrics.wavelengths.length>1?' Excursions between samples can be missed.':''}</p>`;
}
