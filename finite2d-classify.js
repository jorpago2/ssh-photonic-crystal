const overlap=(a,b,c,d)=>Math.max(0,Math.min(b,d)-Math.max(a,c));
const unresolved=()=>({kind:'undetermined',fraction:null,ratio:null,peaks:[],reason:'The electric field could not be resolved inside the stack.'});

// This is a conservative spatial diagnostic. The thresholds are stated in
// the UI. Neither the finite field profile nor its polarization proves a gap.
export function classifyLocalization(mode,xEdges,yEdges,width,height,n){
  if(!Number.isInteger(n)||n<1||!(width>0&&height>0))return unresolved();
  const separable=mode.field&&mode.vertical;
  if(!separable&&!mode.fields)return unresolved();
  const components=separable?null:['Ex','Ey','Ez'].map(k=>mode.fields[k]);
  const rows=[];
  let verticalIntegral=0;
  for(let j=0;j<yEdges.length-1;j++){
    const dy=overlap(yEdges[j],yEdges[j+1],-height/2,height/2);
    if(!dy)continue;
    // The EIM field is a product. Its vertical intensity integral is the
    // same for every column, so the 2D array need never be reconstructed.
    if(separable)verticalIntegral+=mode.vertical[j]**2*dy;
    else rows.push({j,dy});
  }
  const cells=new Float64Array(n),period=width/n;
  let outer=0,center=0,coarse=false;
  // Integrate over the height once per column. Exact overlap lengths then
  // split mesh columns at both the quarter boundaries and the unit cells.
  for(let i=0;i<xEdges.length-1;i++){
    const a=Math.max(xEdges[i],-width/2),b=Math.min(xEdges[i+1],width/2);
    if(b<=a)continue;
    if(b-a>period*(1+1e-10))coarse=true;
    let column=separable?mode.field[i]**2*verticalIntegral:0;
    for(const {j,dy} of rows){
      for(const field of components){
        const re=field.real[j][i],im=field.imaginary[j][i];
        column+=(re*re+im*im)*dy;
      }
    }
    const middle=overlap(a,b,-width/4,width/4);
    outer+=column*(b-a-middle);
    center+=column*middle;
    for(let m=0;m<n;m++){
      const left=-width/2+m*period;
      cells[m]+=column*overlap(a,b,left,left+period);
    }
  }
  const total=outer+center;
  if(!(total>0&&Number.isFinite(total)))return unresolved();
  const fraction=outer/total,ratio=center>0?outer/center:Infinity;
  // Group cells at equal distances from the nearest end. For odd N the
  // central cell contributes its own intensity, not half its intensity.
  const inward=Array.from({length:Math.ceil(n/2)},(_,i)=>(cells[i]+cells[n-1-i])/(2*total));
  const peak=Math.max(...cells),peaks=[];
  cells.forEach((v,i)=>{if(peak-v<=1e-6*peak)peaks.push(i+1);});
  const result=(kind,reason)=>({kind,reason,fraction,ratio,peaks});
  if(coarse)return result('undetermined','The mesh is too coarse to distinguish adjacent unit cells.');
  if(inward.length<3)return result('ambiguous','Fewer than five cells give too few samples to establish inward decay.');
  const atEnd=peaks.every(i=>i===1||i===n);
  const decays=inward.every((v,i)=>!i||v<=inward[i-1]+1e-8);
  if(atEnd&&decays&&fraction>=2/3-1e-12)
    return result('edge-localized','The field peaks in an end cell and the mean cell intensity decreases towards the centre.');
  if(!atEnd&&fraction<=.5+1e-10)
    return result('bulk-like','The outer quarters contain at most half the integrated intensity, with no distinct end peak.');
  if(!atEnd){
    const where=peaks.length===1?'cell '+peaks[0]:'cells '+peaks.join(', ');
    return result('ambiguous','The outer quarters contain more than half the integrated intensity. The maximum occurs in '+where+', including at least one interior cell.');
  }
  if(!decays)return result('ambiguous','The mean cell intensity rises again towards the centre.');
  return result('ambiguous','The end peak is too weak to meet the concentration criterion.');
}
