import {period} from './physics.js?v=9';
import {complexProfile} from './complex-modes.js?v=56';
import {alphaFromKappa,extinctionAt} from './material-laws.js?v=56';
import {formatResult as fmt} from './parameter-input.js?v=2';

const $=id=>document.getElementById(id);
const blue='#0069a6',orange='#c04e05',purple='#7b3294';
const dB=10/Math.LN10;
const phase=(re,im)=>Math.atan2(im,re)*180/Math.PI;
const label=seed=>seed.parity?'Mode '+seed.number+' ('+seed.parity+', '+seed.kind+')':'Gap '+seed.order;
const effect=a=>a>0?'Loss':a<0?'Gain':'Transparent';
const signed=a=>(a>0?'+':'')+fmt(a);

export function createComplexView({chart,metric,table,line,rect,path,sw,onReady,onChange}){
  let key='',worker=null,p,N,seeds=[],kappa,modes=[],selected=0,profile=[],profileIndex=-1,profileError='';
  const lambda=()=>period(p)/p.f;
  const alpha=m=>alphaFromKappa(m.neff[1],lambda());
  const length=()=>$('powerLength').valueAsNumber;
  const quantity=()=>$('complexQuantity').value;

  function clear(){
    worker?.terminate();
    worker=null;key='';modes=[];profile=[];profileIndex=-1;profileError='';
  }
  function set(guide,count,refs){
    const {d1,d2,d3,nh,nl,nc,pol,f}=guide;
    const params={d1,d2,d3,nh,nl,nc,pol,f},k=extinctionAt(guide,period(guide)/f);
    const next=JSON.stringify([params,count,k]);
    if(next===key)return;
    clear();key=next;p=params;N=count;seeds=refs;kappa=k;
    if(!seeds.length)return;
    const active=new Worker('./complex-worker.js?v=56',{type:'module'});
    worker=active;
    const finish=result=>{
      if(worker!==active)return;
      active.terminate();worker=null;modes=result;
      onReady();
    };
    active.onmessage=e=>finish(e.data);
    active.onerror=()=>finish(seeds.map(()=>({error:'The complex solver could not run. Reload the page and try again.'})));
    active.postMessage({p,N,seeds,kappa});
  }
  function select(index){
    selected=index;
    if(worker||profileIndex===index)return;
    profileIndex=index;profile=[];profileError='';
    const m=modes[index];
    if(!m||m.error)return;
    try{
      const raw=complexProfile(p,p.f,N,m,kappa);
      // Fix a single phase reference for both plotted components and the export.
      const peak=raw.reduce((best,row)=>Math.hypot(row[1],row[2])>Math.hypot(best[1],best[2])?row:best,raw[0]);
      const mag=Math.hypot(peak[1],peak[2]),c=peak[1]/mag,s=peak[2]/mag;
      profile=raw.map(([z,re,im,q])=>[z,c*re+s*im,c*im-s*re,q]);
    }
    catch(e){profileError=e.message||'The field could not be reconstructed.';}
  }
  function drawField(){
    const m=modes[selected],kind=quantity(),component=p.pol==='TE'?'H_x':'E_x';
    $('fieldTitle').textContent='Mode profile';
    $('mode').replaceChildren(...seeds.map((s,i)=>new Option(label(s)+(modes[i]?.error?' (unresolved)':''),i)));
    $('mode').hidden=!seeds.length;$('mode').value=selected;
    $('complexQuantity').disabled=!profile.length;
    if(!profile.length){
      const empty=document.createElement('div');
      empty.className='empty';
      empty.textContent=worker?'Solving for the complex propagation constants…':profileError||m?.error||
        'No bound reference mode was found at this wavelength. Try a different wavelength or layer thickness.';
      $('field').replaceChildren(empty);$('fieldText').textContent='';
      return;
    }
    const left=N?-N/2:0,right=N?N/2:7,L=period(p),a=p.d1/(2*L),b=p.d2/L;
    const titles={components:'Normalized '+component,magnitude:'Normalized |'+component+'|',phase:'Phase of '+component+' (°)',heat:'Relative absorption density'};
    const limits=kind==='phase'?[-190,190]:kind==='magnitude'?[-.04,1.08]:[-1.1,1.1];
    chart('field',left-1.5,right+(N?1.5:0),...limits,'Transverse position  z / Λ',titles[kind],(X,Y,l,r,t,h)=>{
      let s=rect(l,t,X(left)-l,h-t,'#f1edf6');
      if(N)s+=rect(X(right),t,r-X(right),h-t,'#f1edf6');
      for(let j=left;j<right;j++){
        for(const q of [a,1-a-b])s+=rect(X(j+q),t,X(j+q+b)-X(j+q),h-t,'#d7e7f4');
        s+=line(X(j),t,X(j),h,'#657385',1,'4 5');
      }
      s+=line(l,Y(0),r,Y(0),'#9ca8b1');
      if(kind==='phase'){
        let prev=null,segment=[];
        const flush=()=>{if(segment.length>1)s+=path(segment,purple,2);segment=[];};
        for(const [z,re,im] of profile){
          if(Math.hypot(re,im)<1e-5){flush();prev=null;continue;}
          const deg=phase(re,im);
          if(prev!==null&&Math.abs(deg-prev)>180)flush();
          segment.push([X(z),Y(deg)]);prev=deg;
        }
        flush();
      }else if(kind==='components'){
        s+=path(profile.map(([z,re])=>[X(z),Y(re)]),blue,2.1);
        s+=path(profile.map(([z,,im])=>[X(z),Y(im)]),orange,2).replace('<path ','<path stroke-dasharray="6 4" ');
      }else{
        s+=path(profile.map(([z,re,im,q])=>[X(z),Y(kind==='heat'?q:Math.hypot(re,im))]),blue,2.1);
      }
      return s;
    });
    const hints={
      components:sw(blue,'Real')+' &nbsp; '+sw(orange,'Imaginary (dashed)')+'. We set the phase to zero at the field maximum. Both components use the same normalization.',
      magnitude:'The field magnitude is normalized to its peak. The shaded blue regions are the films.',
      phase:'Phase relative to the field at its largest magnitude. We omit points below 10⁻⁵ of the peak and break the curve at phase wraps.',
      heat:'Positive values indicate absorption and negative values indicate amplification. We normalize Im(εᵣ)|E|² to its largest absolute value in the plotted window.'
    };
    $('fieldText').innerHTML=hints[kind]+(N?'':' The crystal continues beyond the seven periods shown.');
  }

  function drawPower(){
    const m=modes[selected],mm=length();
    $('rightTitle').textContent='Power along the waveguide';
    $('detail').replaceChildren();$('detailText').textContent='';
    if(!m||m.error)return;
    if(!(Number.isFinite(mm)&&mm>0&&mm<=1e6)){
      $('detailText').textContent='Enter a distance above zero and up to 1,000,000 mm.';return;
    }
    const change=-dB*alpha(m)*mm/10;
    const span=Math.max(.001,Math.abs(change));
    chart('detail',0,mm,Math.min(0,change)-span*.1,Math.max(0,change)+span*.1+(!change?span:0),
      'Propagation distance  y (mm)','Power change (dB)',(X,Y)=>line(X(0),Y(0),X(mm),Y(change),blue,2.5));
    $('detailText').innerHTML='After '+fmt(mm)+' mm the modal power changes by <strong>'+signed(change)+
      ' dB</strong>. The material response is uniform along y. We exclude coupling and scattering losses and any gain saturation.';
  }

  function draw(index){
    select(index);
    const m=modes[index],ok=m&&!m.error,a=ok?alpha(m):0;
    $('edgeExplanation').hidden=true;$('edgeCriterion').hidden=true;
    $('additionalTitle').textContent='Propagation loss and gain';
    $('metrics').innerHTML=metric('Re(n<sub>eff</sub>)',ok?fmt(m.neff[0]):'—')+
      metric('Im(n<sub>eff</sub>)',ok?fmt(m.neff[1]):'—')+
      metric(ok&&a<0?'Modal gain (cm⁻¹)':'Modal loss (cm⁻¹)',ok?fmt(Math.abs(a)):'—')+
      metric('Power change (dB/cm)',ok?signed(-a*dB):'—');
    const unresolved=modes.filter(v=>v.error).length;
    $('complexSummary').textContent=worker?'Following the guided modes as absorption or gain increases…':
      (seeds.length===1&&!unresolved?'The solver found one guided mode.':(modes.length-unresolved)+' of '+seeds.length+' reference modes resolved.')+
      (unresolved?' Select an unresolved branch to see why it stopped.':'')+
      (ok&&m.factor?' The field retains '+fmt(100*Math.hypot(...m.factor))+'% of its amplitude per period. Its transverse 1/e penetration depth is '+fmt(-period(p)/1000/Math.log(Math.hypot(...m.factor)))+' µm.':'');
    $('complexIndices').textContent='At '+fmt(lambda())+' nm, κ is '+fmt(kappa.nh)+' in the films, '+fmt(kappa.nl)+' in the spacers and '+fmt(kappa.nc)+' in the cladding.';
    drawField();drawPower();
    if(worker||!seeds.length){
      $('results').textContent=worker?'Solving…':'No bound reference modes at this wavelength.';
      return;
    }
    const heads=['Reference branch','Re(n<sub>eff</sub>)','Im(n<sub>eff</sub>)','Response','Loss or gain (cm⁻¹)','Power change (dB/cm)',
      ...(N?[]:['|ζ|','Penetration (µm)']),'Residual'];
    $('results').innerHTML=table(heads,seeds.map((seed,i)=>{
      const v=modes[i],name=i===index?'<strong>'+label(seed)+'</strong>':label(seed);
      if(v.error)return [name,'—','—','Unresolved',...Array(heads.length-4).fill('—')];
      const a=alpha(v),r=v.factor&&Math.hypot(...v.factor);
      return [name,fmt(v.neff[0]),fmt(v.neff[1]),effect(a),fmt(Math.abs(a)),signed(-dB*a),
        ...(N?[]:[fmt(r),fmt(-period(p)/1000/Math.log(r))]),fmt(v.residual)];
    }));
  }

  function csv(){
    const rows=[['solver','complex guided modes continued from real-index roots'],['wavelength_nm',lambda()],
      ['film_kappa',kappa.nh],['spacer_kappa',kappa.nl],['cladding_kappa',kappa.nc],
      ['convention','exp(i beta y - i omega t). Positive alpha means power loss. Positive dB change means gain.'],[],
      ['reference_branch','reference_neff','neff_real','neff_imag','alpha_cm^-1','power_change_dB_per_cm','zeta_real','zeta_imag','residual','status']];
    modes.forEach((m,i)=>{
      const seed=seeds[i],base=[label(seed),seed.x/p.f];
      rows.push(m.error?[...base,'','','','','','','',m.error]:[...base,...m.neff,alpha(m),-dB*alpha(m),...(m.factor||['','']),m.residual,'resolved']);
    });
    const m=modes[selected];
    if(m&&!m.error){
      if(length()>0&&length()<=1e6)rows.push([],['distance_mm',length()],['power_change_dB',-dB*alpha(m)*length()/10]);
      if(profileError)rows.push(['profile_error',profileError]);
      rows.push([],['field_component',p.pol==='TE'?'Hx':'Ex'],['z_over_period','normalized_field_real','normalized_field_imag','magnitude','phase_deg','normalized_absorbed_power_density'],...profile.map(([z,re,im,q])=>[z,re,im,Math.hypot(re,im),Math.hypot(re,im)<1e-5?'':phase(re,im),q]));
    }
    return rows;
  }
  $('complexQuantity').onchange=onChange;
  $('powerLength').onchange=onChange;
  return {set,clear,draw,csv,get pending(){return !!worker;}};
}
