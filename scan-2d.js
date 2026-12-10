import {currentValue,directions,vectorAt} from './scan-input.js?v=59';
import {makeSession} from './dispersion2d-run.js?v=54';
import {differentiate,maxResidual} from './dispersion2d-physics.js?v=48';
import {matchGeometry} from './design2d-match.js?v=49';
import {classifyLocalization} from './finite2d-classify.js?v=47';

const period=v=>v.d1+2*v.d2+v.d3;
const electric=['Ex','Ey','Ez'];
// Kept on in-memory rows (including derivative copies), outside the CSV.
const replay=Symbol('2D sweep mode');

// At the same geometry the vector solver uses exactly the same mesh. Keep
// 32 signed projections of the electric field to distinguish near-degenerate
// modes without storing a field map for every point. The fixed hash assigns
// each sample to a bin and a sign, including both ends of a symmetric guide.
function fieldSignature(m){
  const bins=new Float64Array(64);
  let k=0;
  for(const key of electric){
    const {real,imaginary}=m.fields[key];
    for(let j=0;j<real.length;j++)for(let i=0;i<real[j].length;i++){
      const h=Math.imul(++k,0x9e3779b1),b=2*(h>>>27),s=h&0x10000?1:-1;
      bins[b]+=s*real[j][i];
      bins[b+1]+=s*imaginary[j][i];
    }
  }
  return bins;
}

// The same mode may return with a different scale or global phase.
function sameField(a,b){
  let aa=0,bb=0,re=0,im=0;
  for(let i=0;i<a.length;i+=2){
    aa+=a[i]**2+a[i+1]**2;
    bb+=b[i]**2+b[i+1]**2;
    re+=a[i]*b[i]+a[i+1]*b[i+1];
    im+=a[i]*b[i+1]-a[i+1]*b[i];
  }
  return re*re+im*im>.9999*aa*bb;
}

export async function resolveScan2D(options,row,signal){
  signal?.throwIfAborted();
  const saved=row?.[replay];
  if(!saved||!Number.isFinite(row.neff))throw Error('Select a resolved mode.');
  const v=vectorAt(options,row.value,row.valueY);
  // The original field is already available. Still update the geometry
  // metadata if the sweep replaced a material law by a constant index.
  if(saved.seed)return {v,result:options.result,index:options.index};
  v.target=saved.target;
  if(options.method==='eim')v.family=row.polarization;
  const session=makeSession(options.method),stop=()=>session.stop();
  signal?.addEventListener('abort',stop,{once:true});
  try{
    const result=await session.solve(v);
    signal?.throwIfAborted();
    const matches=[];
    result.modes.forEach((m,index)=>{
      if(!(Math.abs(m.neff-row.neff)<=1e-8)||m.polarization!==row.polarization)return;
      // The separated slab solution also has an exact lateral parity.
      if(options.method==='eim'?m.parity===row.parity:
        m.residual>=0&&m.residual<=maxResidual&&sameField(saved.field,fieldSignature(m)))matches.push(index);
    });
    if(matches.length!==1)throw Error('The selected mode could not be reproduced uniquely. The waveguide is unchanged.');
    v.target=result.searchTarget??v.target;
    return {v,result,index:matches[0]};
  }finally{
    signal?.removeEventListener('abort',stop);
    stop();
  }
}

// Register corresponding cells and heights before comparing profiles. The
// resulting overlap tracks a branch and is not a physical coupling efficiency.
function registered(v,r,modes){
  return {
    xEdgesUm:Array.from(r.xEdgesUm,z=>z/period(v)),
    yEdgesUm:Array.from(r.yEdgesUm,x=>x/v.height),
    modes
  };
}

// For unequal cell counts, align the left and right ends independently.
// Insert a zero-field interval in the shorter stack. This keeps both norms
// intact and penalizes candidates with substantial energy in the extra cells.
function extendCentre(r,extra){
  // A nominal centre edge can be displaced by roundoff. Snap it before
  // translation to avoid a zero-width pixel in the expanded grid.
  const edges=r.xEdgesUm.map(z=>Math.abs(z)<1e-12?0:z),mid=edges.findIndex(z=>z>=0);
  const split=edges[mid]>0;
  const xEdgesUm=[...edges.slice(0,mid).map(z=>z-extra/2),-extra/2,extra/2,
    ...edges.slice(split?mid:mid+1).map(z=>z+extra/2)];
  function extend(row){
    const out=new Float64Array(xEdgesUm.length-1);
    for(let i=0;i<mid;i++)out[i]=row[i];
    for(let i=mid+1;i<out.length;i++)out[i]=row[i-1-Number(split)];
    return out;
  }
  const expand=f=>({real:f.real.map(extend),imaginary:f.imaginary.map(extend)});
  const modes=r.modes.map(m=>m.field?{...m,field:extend(m.field)}:
    {...m,fields:Object.fromEntries(electric.map(k=>[k,expand(m.fields[k])]))});
  return {...r,xEdgesUm,modes};
}

function reference(v,r,index){
  const m=r.modes[index];
  const mode=m.fields?{...m,fields:Object.fromEntries(electric.map(k=>[k,m.fields[k]]))}:m;
  return {v,mode,grid:registered(v,r,[mode])};
}

function compare(previous,v,result){
  let a=previous.grid,b=registered(v,result,result.modes);
  const change=v.n-previous.v.n;
  if(change>0)a=extendCentre(a,change);
  if(change<0)b=extendCentre(b,-change);
  return matchGeometry(a,0,b);
}

function parameters(v){
  return {lambda:1000*v.lambda,f:period(v)/v.lambda,nh:v.nh,nl:v.nl,nc:v.nc,d1:1000*v.d1,d2:1000*v.d2,
    d3:1000*v.d3,height:1000*v.height,n:v.n};
}

function accept(row,v,result,index){
  const m=result.modes[index];
  if(!(m.neff>v.nc&&m.neff<v.nh))throw Error('The selected mode is outside the guided index range.');
  const {fraction,kind}=classifyLocalization(m,result.xEdgesUm,result.yEdgesUm,v.n*period(v),v.height,v.n);
  const warnings=[...(result.warnings??[])];
  if(result.modes.length===1)warnings.push('Only one candidate was available. Competing branches could not be checked.');
  Object.assign(row,{neff:m.neff,beta:2*Math.PI*m.neff/v.lambda,fraction,kind,
    polarization:m.polarization,parity:m.parity??null,residual:m.residual??null,
    candidates:result.modes.length,warnings:warnings.join(' ')});
}

function emptyRow(){
  return {neff:null,beta:null,overlap:null,runnerUp:null,fraction:null,kind:null,
    polarization:null,parity:null,residual:null,ng:null,D:null,reason:''};
}

function spectralDerivatives(rows,wavelengths){
  const step=wavelengths[1]-wavelengths[0];
  const uniform=step>0&&wavelengths.every((x,i)=>!i||
    Math.abs(x-wavelengths[i-1]-step)<=1e-9*step+16*Number.EPSILON*x);
  if(!uniform)return rows.map(r=>({...r,derivativeNote:'Dispersion requires equally spaced wavelengths.'}));
  // Keep failed matches in place so the stencil cannot bridge a gap.
  // Invalid nonpositive wavelengths must not suppress the rest of the line.
  const first=wavelengths.findIndex(l=>l>0);
  if(first<0)return rows;
  const positive=rows.slice(first).map((r,i)=>({...r,lambda:wavelengths[first+i]}));
  return [...rows.slice(0,first),...differentiate(positive)];
}

export async function run2D(options,onProgress,signal){
  const {v,method,result,index,key,values,keyY,valuesY}=options;
  const cancelled=()=>{if(signal?.aborted)throw new DOMException('Sweep cancelled.','AbortError');};
  cancelled();
  if(!result?.modes?.[index])throw Error('Select a solved 2D mode before running a sweep.');
  const seed=reference(v,result,index);
  const check=matchGeometry(seed.grid,0,seed.grid);
  if(check.index<0)throw Error(check.reason);
  const initial={ref:seed,row:{...emptyRow(),...parameters(v),overlap:1}};
  accept(initial.row,v,result,index);
  const x={key,values,start:currentValue(options)};
  const y=keyY?{key:keyY,values:valuesY,start:currentValue({...options,key:keyY})}:null;
  // Use the same physical path when the axes are interchanged. Keep
  // wavelength on the inner loop so derivatives follow a single branch.
  const order=['lambda','d2','d3','d1','height','nh','nl','nc','n'];
  const swap=y&&order.indexOf(y.key)<order.indexOf(x.key);
  const inner=swap?y:x,outer=swap?x:y;
  const at=(a,b)=>swap?vectorAt(options,b,a):vectorAt(options,a,b);
  const rows=new Array(values.length*(y?valuesY.length:1));
  let done=0;
  const session=makeSession(method),stop=()=>session.stop();
  signal?.addEventListener('abort',stop,{once:true});

  // The prediction only centres the eigensolver search. The field overlap
  // decides whether a candidate belongs to the branch.
  async function advance(previous,next,predicted,row){
    cancelled();
    const settings={...next,target:Math.max(next.nc,Math.min(next.nh,predicted))};
    if(method==='eim')settings.family=seed.mode.polarization;
    const solved=await session.solve(settings);
    cancelled();
    const match=compare(previous,next,solved);
    row.candidates=solved.modes.length;
    row.overlap=match.overlap;
    row.runnerUp=match.runnerUp;
    if(match.index<0)throw Error(match.reason);
    accept(row,next,solved,match.index);
    const ref=reference(next,solved,match.index);
    ref.target=solved.searchTarget??settings.target;
    return ref;
  }

  // Retain only the previous field in each direction and the line anchor.
  // Invalid points on one side leave the opposite side available.
  async function trace(axis,anchor,settingsAt,visit){
    const {start,values}=axis,centre=values.indexOf(start);
    if(centre>=0)await visit(centre,anchor);
    for(const indices of directions(values,start)){
      let previous=anchor.ref,last=start,slope=0;
      for(const i of indices){
        cancelled();
        const value=values[i],row=emptyRow();
        let ref=null;
        try{
          const next=settingsAt(value);
          Object.assign(row,parameters(next));
          if(previous){
            const predicted=previous.mode.neff+slope*(value-last);
            ref=await advance(previous,next,predicted,row);
            slope=(row.neff-previous.mode.neff)/(value-last);
            last=value;
          }else row.reason=anchor.row.reason||'Not sampled after tracking stopped on this side of the reference.';
        }catch(error){
          if(error.name==='AbortError')throw error;
          row.reason=error.message||'The 2D calculation failed.';
        }
        await visit(i,{ref,row});
        previous=ref;
      }
    }
  }

  // Local dispersion keeps both swept coordinates fixed. Recreate the
  // material assignment even at the seed, where a swept index may have
  // replaced a wavelength-dependent law by a constant.
  async function localDispersion(row,ref,geometry){
    const lambda=row.lambda,h=.001*lambda;
    const wavelengths=[-2,-1,0,1,2].map(j=>lambda+j*h);
    const line={start:lambda,values:wavelengths},samples=[];
    await trace(line,{ref,row},l=>vectorAt({v:geometry,linked:geometry.linked,key:'lambda'},l),
      (i,s)=>{samples[i]=s.row;});
    const failed=[1,3,0,4].find(i=>samples[i].reason);
    if(failed!==undefined){
      row.derivativeNote='Local dispersion unavailable at '+Number(wavelengths[failed].toPrecision(7))+
        ' nm. '+samples[failed].reason;
      return;
    }
    const {ng,D,derivativeNote}=spectralDerivatives(samples,wavelengths)[2];
    Object.assign(row,{ng,D,derivativeNote});
  }

  async function line(j,anchor){
    const b=outer?.values[j],lineRows=[];
    const position=i=>swap?i*values.length+j:j*values.length+i;
    await trace(inner,anchor,a=>at(a,b),async(i,sample)=>{
      cancelled();
      const a=inner.values[i];
      const row={...sample.row,value:swap?b:a};
      if(y)row.valueY=swap?a:b;
      if(sample.ref)row[replay]=sample.ref===seed?{seed:true}:{
        target:sample.ref.target,field:method==='vector'?fieldSignature(sample.ref.mode):null
      };
      if(y&&options.dispersion&&inner.key!=='lambda'&&sample.ref)
        await localDispersion(row,sample.ref,at(a,b));
      lineRows[i]=row;
      onProgress?.(++done);
    });
    const output=inner.key==='lambda'?spectralDerivatives(lineRows,inner.values):lineRows;
    output.forEach((row,i)=>{rows[position(i)]=row;});
  }
  try{
    if(outer)await trace(outer,initial,b=>at(inner.start,b),line);
    else await line(0,initial);
    cancelled();
    return rows;
  }finally{
    signal?.removeEventListener('abort',stop);
    stop();
  }
}
