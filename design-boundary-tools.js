import {$,escapeText,fmt,input,table,value,visible} from './design-toolkit.js?v=34';
import {designCoating} from './design-coating.js?v=54';
import {designInterface,designConfinement} from './design-boundary-search.js?v=54';

const blue='#0072b2',orange='#b95200',neff='n<sub>eff</sub>';
const pct=x=>fmt(100*x)+'%',round=x=>Math.round(x*100)/100;
const note=r=>r.reason?`<p class="target-warning">${escapeText(r.reason)}</p>`:'';
const series=(rows,x,y,dash=false)=>({data:rows.map(r=>[r[x],r[y]]),color:dash?orange:blue,dash});
const powerNote='We integrate the longitudinal Poynting flux in each layer and include both cladding tails to infinity.';
const limits=(prefix,name,max)=>input(prefix+'Lo','Minimum '+name+' (nm)',.01,max)+input(prefix+'Hi','Maximum '+name+' (nm)',.01,max);
const bounds=prefix=>({lo:value(prefix+'Lo'),hi:value(prefix+'Hi')});
const atLimit=(x,o)=>x===o.lo||x===o.hi?' The best value lies at a search limit.':'';

function interfaceReport(r,o,plot){
  if(r.noDesign)return note(r);
  const parity=(name,b)=>[name,b.centre,b.boundary,b.zak];
  return `<section><h2>Mode at the junction</h2>
    ${o.preliminary?`<p>The two semi-infinite domains gave the shortest penetration at d₁ = ${fmt(o.preliminary.data.p.d1)} nm.
    We tested that spacing first, then searched for the largest fraction of guided power near the finite junction.
    ${r.p.d1===o.preliminary.data.p.d1?'The original spacing gave the best result.':'The finite search changed the left spacer to '+fmt(r.p.d1)+' nm.'}</p>`:''}
    <p>The best sampled structure puts <strong>${pct(r.fraction)}</strong> of the guided power in the four films nearest the junction and their three intervening gaps. The field peaks in this region.${atLimit(r.p.d1,o)}</p>
    ${table(['Domain','Cells','Outer gap (nm)','Central gap (nm)'],[
      ['Left',o.cut,fmt(r.p.d1),fmt(r.p.d3)],['Right',o.n-o.cut,fmt(r.p.d3),fmt(r.p.d1)]
    ])}
    <p>The cells meet halfway through their outer gaps. The two half-gaps form a spacer of ${fmt((r.p.d1+r.p.d3)/2)} nm at the junction.</p>
    <h3>Why this mode is associated with band inversion</h3>
    ${table(['Highest-index band','Parity at K = 0','Parity at K = π/Λ','Zak phase'],[
      parity('Left',r.left),parity('Right',r.right)
    ])}
    <p>We measure parity about the centre of each cell. Reversing the dimerization changes the Zak phase by π in this convention. The two crystals are translations of one another, so the physical cut matters.</p>
    <p>Both crystals have a gap for ${fmt(r.low)} &lt; ${neff} &lt; ${fmt(r.high)}. At this junction the two decaying fields match at ${neff} = ${fmt(r.ideal.neff)}. Their amplitudes fall by a factor of ${fmt(r.ideal.leftFactor)} per period away from the junction. The finite mode lies in the same gap at ${neff} = ${fmt(r.selected.neff)}.</p>
    <p class="stage-note">Together, the parity change, field matching and localization support a topological interface interpretation for this termination. The Zak phase alone does not fix the modal index or guarantee a state for every cut.</p>
    ${o.lo===o.hi?'':plot('Power near the junction','Left spacer thickness (nm)','Junction power fraction',[series(r.rows,'d1','fraction')])}
    <p class="hint">The integration region extends from z = ${fmt(r.a)} to ${fmt(r.b)} nm. ${powerNote} We only plot guided modes in the gap whose field peaks in this region.</p>
  </section>`;
}

export function coatingReport(r,o,plot){
  if(!r.best)return note(r);
  const {edge,best,bare,sweep}=r,{index,t}=best.film;
  const paired=(title,x,y,rows,axis,key,uncoated)=>plot(title,x,y,[series(rows,axis,key),series(rows,axis,uncoated,true)]);
  const sensitivity=x=>Number.isFinite(x)?fmt(x):'Incomplete branch';
  const matched=o.p.nc===o.p.nl;
  const shift=x=>x==null?null:Math.abs(x-edge.neff)<1e-12?0:x-edge.neff;
  const offsets=sweep?.map(r=>({d1:r.d1,coated:shift(r.coated),raw:shift(r.raw)}));
  return `<section><h2>Coating at the left boundary</h2>
    ${o.preliminary&&r.selected?'<p>We kept the coating from the isolated edge and added the second cladding after '+o.n+' cells.</p>':''}
    <p>We place a <strong>${fmt(t)} nm</strong> layer with index <strong>${fmt(index)}</strong> between the cladding and the first half-spacer. At ${fmt(o.lambda)} nm it reproduces the tangential field ratio of a cladding with the spacer index.</p>
    ${matched?'<p class="stage-note">The bare cladding already matches the spacer. No coating is needed to remove the isolated mode’s sensitivity to spacer thickness.</p>':''}
    <p>The isolated edge recovers ${neff} = ${fmt(edge.neff)} with |ζ| = ${fmt(edge.factor)} at the nominal spacer thickness. ${r.selected?`In the finite waveguide we find ${neff} = ${fmt(r.selected.neff)}. The second boundary can shift this value.`:''}</p>
    ${note(r)}
    ${sweep?`<h3>Changing the spacer at fixed wavelength</h3>
      <p>We plot the index shift relative to the matched edge. The coated edge retains the same index while it remains bound. Its penetration changes because |ζ| sets the amplitude remaining after one period. The bare edge is dashed orange and the coated edge is solid blue.${matched?' The two index curves coincide.':''}</p>
      <div class="plot-grid"><div>${paired('Isolated edge index shift','Spacer thickness (nm)','Δn_eff',offsets,'d1','coated','raw')}</div>
      <div>${plot('Coated edge decay','Spacer thickness (nm)','Cell factor |ζ|',[series(sweep,'d1','ratio')])}</div></div>
      <p class="hint">The field in the coating is ${index>edge.neff?'oscillatory':index<edge.neff?'evanescent':'linear in the transverse coordinate'}. ${matched&&index===o.p.nl?'All three indices coincide, so any coating thickness works. We use the lower limit.':`We use solution ${o.solution} of ${r.possible} in order of increasing positive thickness. Matching at one wavelength does not fix dispersion.`} The plot rounds index shifts below 10⁻¹² to zero.</p>`:
    `<h3>Sensitivity across the band</h3>
      ${table(['Isolated edge','RMS sensitivity (nm⁻¹)'],[['Bare',sensitivity(bare.rms)],['Coated',sensitivity(best.rms)]])}
      <p>At each wavelength we subtract the index at d<sub>1</sub> − ${fmt(o.delta)} nm from that at d<sub>1</sub> + ${fmt(o.delta)} nm and divide by ${fmt(2*o.delta)} nm. The table gives the root-mean-square value over 17 wavelengths.</p>
      ${paired('Spacer sensitivity','Wavelength λ (nm)','Index sensitivity (nm⁻¹)',best.rows.map((v,i)=>({...v,raw:bare.rows[i].sensitivity})),'lambda','sensitivity','raw')}
      <p>The solid blue curve shows the coated edge. The dashed orange curve shows the bare edge. We require exact matching at the centre and minimize the sampled sensitivity elsewhere. This does not impose a target dispersion.</p>
      <p class="hint">We sample coating indices, test the allowed matching thicknesses and refine the best index locally. The coating index is constant across the band. A missing value means the requested branch could not be followed throughout the spacer test.</p>`}
    <p class="hint">The curves describe one isolated edge. ${r.selected?'For the finite field we use the closest guided index in the gap among modes with power at the coated end. ':''}All calculations use unrounded dimensions.</p>
  </section>`;
}

const regions={film:'All high-index films',low:'All spacers and dimer gaps',coating:'Left coating',layer:'One layer',cladding:'Both outer claddings'};
function confinementReport(r,o,plot){
  if(r.noDesign)return note(r);
  const name=o.variable==='film'?'Film thickness':'Coating thickness';
  const target=o.region==='layer'?`Layer ${o.layerNumber} (${escapeText(r.stack[o.layerNumber-1].kind)})`:regions[o.region];
  return `<section><h2>${target}</h2>
    <p>The largest sampled power fraction is <strong>${pct(r.fraction)}</strong> at a thickness of <strong>${fmt(r.t)} nm</strong>.${atLimit(r.t,o)}</p>
    ${table(['Design',name+' (nm)',neff,'Power fraction'],[
      ['Input',fmt(r.initialThickness),fmt(o.selected.neff),pct(r.initial)],
      ['Best in range',fmt(r.t),fmt(r.selected.neff),pct(r.fraction)]
    ])}
    ${plot('Power confinement',name+' (nm)','Power fraction',[series(r.rows,'t','fraction'),{data:[[r.t,r.fraction]],pointsOnly:true,color:orange,continuous:true}])}
    <p class="hint">${powerNote} We retain the input mode order and require a normalized field overlap of at least 0.5 after scaling the transverse coordinate to the stack width. The orange point marks the best sampled thickness. Changes in thickness can also shift the mode index.</p>
  </section>`;
}

function coatingTool(broad){
  const prefix=broad?'bb':'sm',id=name=>prefix+name;
  return {
    title:broad?'Reduce spacer sensitivity across a band':'Match the cladding with a coating',
    description:broad?'Choose one coating to keep the edge index insensitive to spacer changes over a wavelength band.':'Recover the isolated edge index when the cladding and spacer materials differ.',
    step:broad?'Set the band and coating limits':'Choose a coating material',
    hint:'Gap 1 lies between the two highest-index bands. The coating goes on the left, before the first half-spacer.',
    scope:'uniform',skipMode:true,mode:'',next:'confinement',
    method:['We find the isolated edge mode with the cladding index set equal to the spacer index, then restore the actual cladding.',
      broad?'We test coatings that match at the centre wavelength and minimize the change in effective index when the spacer thickness varies.':'We propagate both tangential fields through the coating and solve for the thickness that restores their ratio at the first spacer.',
      'We check the decaying Bloch solution and solve the finite waveguide with a coating at its left end.'],
    fields:input(id('Order'),'Bandgap number',1,40,1,1)+input(id('Delta'),'Spacer change ± (nm)',.01,800)+
      (broad?input(id('Width'),'Full wavelength span (nm)',.01)+input(id('Min'),'Minimum coating index',1,4.2)+input(id('Max'),'Maximum coating index',1,4.2):
        input(id('Index'),'Coating index',1,4.2)+input(id('Solution'),'Thickness solution (1 is thinnest)',1,1000,1,1))+
      limits(prefix,'coating thickness',5000),
    defaults({p,lambda}){
      const defaults={[id('Order')]:1,[id('Delta')]:round(p.d1/10),[id('Lo')]:1,[id('Hi')]:Math.min(5000,round(lambda))};
      return broad?{...defaults,[id('Width')]:round(lambda*.04),[id('Min')]:1,[id('Max')]:Math.max(p.nh,3.5)}:
        {...defaults,[id('Index')]:p.nh,[id('Solution')]:1};
    },
    read(){
      const {lo:tMin,hi:tMax}=bounds(prefix);
      return {order:value(id('Order')),delta:value(id('Delta')),tMin,tMax,
        ...(broad?{width:value(id('Width')),indexMin:value(id('Min')),indexMax:value(id('Max'))}:
          {index:value(id('Index')),solution:value(id('Solution'))})};
    },
    run:o=>designCoating(o,broad),report:coatingReport
  };
}

export const tools={
  topoInterface:{
    title:'Design a topological interface',description:'Join opposite dimerizations and concentrate a guided mode at their junction.',
    step:'Choose the junction and spacer range',scope:'uniform',skipMode:true,mode:'',next:'confinement',
    hint:'We exchange the two gaps on the right. At least two cells are needed on each side. The search uses the first bandgap.',
    method:['We vary the left spacer and exchange the inner and outer gaps on the right. We check the band parities and the common gap.',
      'At the physical junction we match the two Bloch fields that decay into the opposite domains.',
      'In the finite waveguide we look for a guided mode that peaks near the junction and maximize the power there.'],
    fields:input('tiCut','Cells to the left of the junction',2,38,4,1)+limits('ti','left spacer',800)+
      input('tiPower','Minimum power near the junction (%)',0,100,40),
    defaults:({p,n})=>({tiCut:Math.max(2,Math.floor(n/2)),tiLo:Math.max(10,round(.6*p.d1)),tiHi:Math.min(800,round(1.5*p.d1)),tiPower:40}),
    read:()=>({...bounds('ti'),cut:value('tiCut'),minPower:value('tiPower')/100}),
    run:designInterface,report:interfaceReport
  },
  coating:coatingTool(false),broadCoating:coatingTool(true),
  confinement:{
    title:'Maximize power confinement',description:'Concentrate guided power in a material, a single layer or the outer claddings.',
    step:'Choose where to concentrate the power',scope:'any',next:'dispersion',
    hint:'Layer numbers start at 1 on the left, including any coating and the first half-spacer. The exterior claddings are excluded from the numbering.',
    mode:'Choose the guided mode whose power distribution you want to change.',
    method:['We integrate the longitudinal power flow in the chosen region and over the full cross section.',
      'We vary all high-index films together or change the thickness of an existing coating.',
      'We follow the selected finite mode and keep the thickness with the largest power fraction in the requested region.'],
    fields:`<label>Target region<select id="pcRegion">${Object.entries(regions).map(([v,s])=>`<option value="${v}">${s}</option>`).join('')}</select></label>`+
      input('pcLayer','Layer number from the left',1,200,1,1)+
      '<label>Thickness to vary<select id="pcVariable"><option value="film">All high-index films</option><option value="coating">Left coating</option></select></label>'+
      limits('pc','thickness',5000),
    defaults:({p})=>({pcRegion:'film',pcVariable:'film',pcLayer:1,pcLo:round(.7*p.d2),pcHi:round(1.3*p.d2)}),
    refresh(guide){
      const coated=guide.stack?.[0]?.kind==='coating';
      for(const id of ['pcRegion','pcVariable']){
        const el=$(id);
        el.querySelector('option[value="coating"]').disabled=!coated;
        if(!coated&&el.value==='coating')el.value='film';
      }
      visible('pcLayer',$('pcRegion').value==='layer');
    },
    read:()=>({...bounds('pc'),region:$('pcRegion').value,variable:$('pcVariable').value,layerNumber:value('pcLayer')}),
    run:designConfinement,report:confinementReport
  }
};
