// All lengths are in µm. First solve the symmetric vertical slab in each
// material column, then the finite lateral stack with decaying claddings.
import {act,bisect,layer,period,tau,weight} from './physics.js?v=9';
import {nodeCount,periodicStack} from './design-physics.js?v=2';
import {guidedLevel} from './design-boundary-field.js?v=34';

function slab(n,nc,h,lambda,tm){
  if(n===nc)return {index:nc};
  const a=h/2,k=tau/lambda,V=k*a*Math.sqrt((n-nc)*(n+nc));
  const ratio=tm?(n/nc)**2:1;
  const w=u=>Math.sqrt(Math.max(0,(V-u)*(V+u)));
  // Even fundamental branch: u tan(u) = ratio * w, u²+w²=V².
  const u=bisect(t=>t-Math.atan2(ratio*w(t),t),0,Math.min(V,Math.PI/2));
  const decay=w(u)/a;
  return {
    index:Math.hypot(nc,decay/k),higher:V>Math.PI/2,
    // For vertical TM, E_x is proportional to H_z/n² on each side.
    electric:x=>Math.abs(x)<=a?Math.cos(u*x/a):
      ratio*Math.cos(u)*Math.exp(-decay*(Math.abs(x)-a))
  };
}

function grid(span,step,min,max){
  const n=Math.min(max,Math.max(min,2*Math.ceil(span/(2*step))));
  return Float64Array.from({length:n+1},(_,i)=>(i-n/2)*span/n);
}
function normalize(a){
  const peak=Math.max(...a.map(Math.abs));
  if(!(peak>0&&Number.isFinite(peak)))throw Error('The field cannot be sampled reliably. Reduce the display padding or use the full-vector solver.');
  return a.map(x=>x/peak);
}

// Keep evanescent transfers finite. Splitting a homogeneous layer changes
// neither its optical thickness nor the boundary conditions.
function subdivide(stack,maxLength){
  return stack.flatMap(a=>{
    const n=Math.max(1,Math.ceil(a.thickness/maxLength));
    return Array.from({length:n},()=>({index:a.index,thickness:a.thickness/n}));
  });
}

function candidates(p,n,lambda,target,count){
  const maxLength=80*lambda/(tau*p.nh);
  const stack=subdivide(periodicStack(p,n),maxLength);
  const lo=p.nc+1e-9,hi=p.nh-1e-10;
  if(hi<=lo)return [];
  // Sturm ordering gives the levels bracketing the search target without
  // sweeping an index grid that might skip a nearly degenerate even/odd pair.
  const total=nodeCount(p,stack,lambda,lo);
  const above=target<=lo?total:target>=hi?0:nodeCount(p,stack,lambda,target);
  const roots=[];
  for(let level=Math.max(1,above-count);level<=Math.min(total,above+count+1);level++){
    const neff=guidedLevel(p,stack,lambda,level)?.neff;
    if(neff!=null&&neff>lo&&neff<hi)roots.push({level,neff,parity:level%2?'even':'odd'});
  }
  return roots;
}

// Reconstruct one half from both ends, joining where the normalized states
// agree best. Shooting only from the cladding can amplify roundoff through
// many dimers. Reflection imposes the exact parity even for tiny splittings.
function lateral(p,n,lambda,mode,edges){
  const L=period(p),f=L/lambda,x=f*mode.neff,half=n*L/2;
  const g=tau*Math.sqrt(mode.neff**2-p.nc**2)/lambda;
  const pieces=[];
  let z=-half;
  for(const a of periodicStack(p,n)){
    const end=z+a.thickness;
    if(end>1e-12*L)pieces.push({index:a.index,thickness:end-Math.max(0,z)});
    z=end;
  }
  const layers=subdivide(pieces,10*lambda/(tau*p.nh)),N=layers.length;
  const advance=(a,d,v)=>act(layer(p,a.index,d/L,f,x),v);
  const odd=mode.parity==='odd';
  function walk(dir){
    let v=dir===1?(odd?[0,1]:[1,0]):[1,-weight(p,p.nc)*g*L],log=0;
    const states=[];
    for(let i=dir===1?0:N;;i+=dir){
      const norm=Math.hypot(...v);
      if(!(norm>0&&Number.isFinite(norm)))return null;
      log+=Math.log(norm);
      v=v.map(t=>t/norm);
      states[i]={v,log};
      const a=layers[dir===1?i:i-1];
      if(!a)return states;
      v=advance(a,dir*a.thickness,v);
    }
  }
  const left=walk(1),right=walk(-1);
  if(!left||!right)return null;
  let join=0,sign=1,error=Infinity;
  for(let i=0;i<=N;i++){
    const [a,b]=left[i].v,[c,d]=right[i].v,res=Math.abs(a*d-b*c);
    if(res<error){join=i;error=res;sign=Math.sign(a*c+b*d);}
  }
  if(error>1e-6)return null;
  const field=new Float64Array(edges.length-1);
  let j=0,start=0;
  for(let i=field.length/2;i<field.length;i++){
    const t=(edges[i]+edges[i+1])/2;
    let y,index;
    if(t>=half){
      index=p.nc;
      y=sign*right[N].v[0]*Math.exp(right[N].log-right[join].log-g*(t-half));
    }else{
      while(j<N-1&&t>=start+layers[j].thickness)start+=layers[j++].thickness;
      const a=layers[j],forward=j<join,states=forward?left:right;
      const state=states[forward?j:j+1];
      index=a.index;
      const d=t-start-(forward?0:a.thickness);
      y=(forward?1:sign)*Math.exp(state.log-states[join].log)*advance(a,d,state.v)[0];
    }
    // The lateral TE state in the website convention is H_x. Recover E_z
    // from H_x/n². The lateral TM state already gives E_x directly.
    field[i]=weight(p,index)*y;
    field[field.length-1-i]=(odd?-1:1)*field[i];
  }
  return normalize(field);
}

export function solveEIM(v){
  const {n,height,lambda,padding,d1,d2,d3,nh,nl,nc,count,target,family='both'}=v;
  if(![height,lambda,padding,d1,d2,d3,nh,nl,nc,target].every(x=>Number.isFinite(x)&&x>0)||
     !Number.isInteger(n)||n<1||n>40||!Number.isInteger(count)||count<1||count>20||
     !['both','quasi-TE','quasi-TM'].includes(family)||nh<=Math.max(nl,nc))
    throw Error('Check the waveguide dimensions, indices and requested modes.');
  if(nl<nc)throw Error('The spacer index is below the cladding index. Its vertical slab has no guided mode for this reduction. Use the full-vector calculation.');
  const warnings=[],slabs=[],pool=[],modes=[];
  const width=n*period(v),thin=Math.min(d1/2,d2,d3),waveStep=lambda/(20*nh);
  // These uniform pixels sample the analytical solution only. Display
  // padding and pixel counts never enter the eigenvalue calculation.
  const xEdgesUm=grid(width+2*padding,Math.min(thin/6,waveStep),640,2048);
  const yEdgesUm=grid(height+2*padding,Math.min(height/50,waveStep),256,640);
  if(xEdgesUm[1]-xEdgesUm[0]>Math.min(thin/3,2*waveStep)||yEdgesUm[1]-yEdgesUm[0]>height/10)
    warnings.push('The display grid may undersample narrow features. Treat the maps and localization estimates as qualitative. Padding affects only the displayed area.');
  const families=family==='both'?['quasi-TE','quasi-TM']:[family];
  let higher=false,unresolved=false,closePair=false;
  for(const polarization of families){
    const tm=polarization==='quasi-TM';
    const film=slab(nh,nc,height,lambda,tm),spacer=slab(nl,nc,height,lambda,tm);
    higher||=film.higher;
    slabs.push({polarization,film:film.index,spacer:spacer.index});
    const p={d1,d2,d3,nc,nh:film.index,nl:spacer.index,pol:tm?'TM':'TE'};
    const vertical=normalize(Float64Array.from({length:yEdgesUm.length-1},
      (_,i)=>film.electric((yEdgesUm[i]+yEdgesUm[i+1])/2)));
    const roots=candidates(p,n,lambda,target,count);
    for(const mode of roots){
      // Same-parity degeneracy cannot be resolved by reflection alone.
      const near=roots.filter(x=>x!==mode&&Math.abs(x.neff-mode.neff)<1e-12);
      pool.push({...mode,polarization,p,vertical,close:near.length>0,ambiguous:near.some(x=>x.parity===mode.parity)});
    }
  }
  pool.sort((a,b)=>Math.abs(a.neff-target)-Math.abs(b.neff-target)||a.level-b.level);
  for(const mode of pool){
    if(modes.length===count)break;
    const field=mode.ambiguous?null:lateral(mode.p,n,lambda,mode,xEdgesUm);
    if(!field){unresolved=true;continue;}
    closePair||=mode.close;
    const {neff,parity,polarization,vertical}=mode;
    modes.push({neff,parity,polarization,vertical,field});
  }
  if(higher)warnings.push('The film slab also supports higher vertical orders. EIM includes only the fundamental vertical order of each selected polarization.');
  if(closePair)warnings.push('An even and odd pair is nearly degenerate. The splitting may be below numerical resolution.');
  if(unresolved)warnings.push('Some nearby lateral profiles could not be resolved and were omitted. Try the full-vector solver.');
  if(modes.length<count)warnings.push('Fewer guided solutions were resolved than requested for the selected vertical family or families.');
  return {modes,xEdgesUm,yEdgesUm,slabs,warnings};
}
