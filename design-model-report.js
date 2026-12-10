import {sameGap} from './design-reference.js?v=54';
import {formatResult as fmt} from './parameter-input.js?v=2';

const index='n<sub>eff</sub>';
const ratio=x=>fmt(Math.abs(x));
const table=(heads,rows)=>'<div class="stage-scroll"><table class="stage-table"><thead><tr>'+
 heads.map(h=>'<th scope="col">'+h+'</th>').join('')+'</tr></thead><tbody>'+
 rows.map(row=>'<tr>'+row.map((v,i)=>i?'<td>'+v+'</td>':'<th scope="row">'+v+'</th>').join('')+'</tr>').join('')+'</tbody></table></div>';

export function suggestedMode(reference,list,match){
 if(match>=0)return match;
 const candidates=list.map((mode,i)=>({i,mode,edge:sameGap(reference,mode)})).filter(c=>c.edge);
 for(const c of candidates)c.distance=Math.abs(c.mode.neff-c.edge.neff);
 if(reference.type==='edge'&&reference.periodic){
  const edge=candidates.find(c=>c.mode.kind==='edge-localized');
  if(edge)return edge.i;
 }
 return candidates.sort((a,b)=>a.distance-b.distance)[0]?.i??Math.max(0,list.findIndex(m=>m.kind==='edge-localized'));
}

export function modelReport(o,mode){
 const {reference:r,estimate:e}=o;
 const junction=r.type==='junction';
 const heading=junction?'Two semi-infinite crystals':r.periodic?'One isolated edge':'Periodic reference';
 let detail='';
 if(junction){
  detail=r.list.length?table(['Solution',index,'Left ratio','Right ratio','Finite guidance possible'],
   r.list.map((a,i)=>[i+1,fmt(a.neff),ratio(a.leftFactor),ratio(a.rightFactor),a.neff>r.p.nc?'Above cladding index':'At or below cladding index'])):
   '<p>No solution decaying into both crystals was found at this wavelength.</p>';
  detail+='<p>The ratios give the field amplitude one period farther from the junction on each side. Check where the finite field peaks. Outer edges can also support modes in the gap.</p>';
 }else{
  if(!r.periodic)detail+='<p>The modified stack has no single period. We use the original periodic cell as a reference and keep every actual spacer in the finite calculation.</p>';
  if(e)detail+='<p>At '+fmt(o.lambda)+' nm the single edge gives <strong>'+index+' = '+fmt(e.neff)+'</strong>. The amplitude ratio between consecutive cells is |ζ| = '+ratio(e.factor)+'.</p>';
  else if(r.list.length)detail+='<p>Single-edge solutions at this wavelength have '+index+' = '+r.list.map(a=>fmt(a.neff)).join(', ')+'.</p>';
  else detail+='<p>We found no guided, decaying single-edge solution at this wavelength.</p>';
  if(r.matched&&e)detail+='<p>With matched cladding, changing the spacer thickness changes the decay per cell. The isolated index stays fixed at this wavelength while the mode remains localized.</p>';
  if(!r.matched)detail+='<p>The cladding and spacer indices differ, so the isolated index can depend on the spacer thickness.'+
    (o.task==='optimize'?' We therefore optimize the finite waveguide directly.':o.task==='apodization'?' We calculate the finite field directly.':'')+'</p>';
 }
 const compare=e?'The index shift relative to the nearest reference solution in this gap is '+fmt(mode.neff-e.neff)+' (finite minus reference).':
  'No reference solution above the cladding index shares this gap with the selected mode. Only the finite result is available for this branch.';
 return '<section class="model-report"><div><h3>'+heading+'</h3>'+detail+'</div><div><h3>Finite waveguide with '+o.n+' '+(o.n===1?'cell':'cells')+'</h3><p>The selected mode has <strong>'+index+' = '+fmt(mode.neff)+'</strong>. '+compare+'</p>'+
   (!junction&&e?'<p>The second boundary can shift the index or split the edge mode into two branches. The field plot shows the selected branch.</p>':'')+'</div></section>';
}

export function sensitivityReport(slopes){
 if(!slopes)return '<p class="stage-note">The selected structure or mode has no applicable periodic edge sensitivity. We calculate the random shifts directly in the finite waveguide.</p>';
 const labels={d1:'Spacer d₁',d2:'Film d₂',d3:'Dimer gap d₃',nh:'Film index',nl:'Spacer and gap index'};
 return '<section><h2>Systematic changes at one isolated edge</h2><p>We vary one parameter uniformly throughout the periodic crystal and keep the wavelength and cladding fixed. The table gives the local derivative scaled to a 1% increase. A dash means the edge solution could not be followed on both sides.</p>'+
 table(['Parameter','Estimated Δ'+index+' for +1%'],slopes.map(s=>[labels[s.key],fmt(s.shift)]))+
 '<p>The finite calculation below varies the layers independently. Its spread need not follow these systematic shifts.</p></section>';
}
