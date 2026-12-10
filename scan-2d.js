import {currentValue,directions,vectorAt} from './scan-input.js?v=58';
import {makeSession} from './dispersion2d-run.js?v=54';
import {differentiate} from './dispersion2d-physics.js?v=48';
import {matchGeometry} from './design2d-match.js?v=49';
import {classifyLocalization} from './finite2d-classify.js?v=47';

const period=v=>v.d1+2*v.d2+v.d3;
const electric=['Ex','Ey','Ez'];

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

export async function run2D(options,onProgress,signal){
  const {v,method,result,index,key,values}=options;
  const cancelled=()=>{if(signal?.aborted)throw new DOMException('Sweep cancelled.','AbortError');};
  cancelled();
  if(!result?.modes?.[index])throw Error('Select a solved 2D mode before running a sweep.');
  const start=currentValue(options),seed=reference(v,result,index);
  const check=matchGeometry(seed.grid,0,seed.grid);
  if(check.index<0)throw Error(check.reason);
  const settings=[];
  const rows=values.map((value,i)=>{
    const row={value,neff:null,beta:null,overlap:null,runnerUp:null,fraction:null,kind:null,
      polarization:null,parity:null,residual:null,reason:''};
    try{
      settings[i]=value===start?v:vectorAt(options,value);
      Object.assign(row,parameters(settings[i]));
    }
    catch(error){row.reason=error.message;}
    return row;
  });
  let done=0;
  for(const row of rows)if(row.value===start){
    accept(row,v,result,index);
    row.overlap=1;
    onProgress?.(++done);
  }
  cancelled();
  const session=makeSession(method),stop=()=>session.stop();
  signal?.addEventListener('abort',stop,{once:true});
  try{
    for(const indices of directions(values,start)){
      let previous=seed,lastValue=start,slope=0,stopped=false;
      for(const i of indices){
        cancelled();
        const row=rows[i];
        if(stopped)row.reason||='Not sampled after tracking stopped on this side of the reference.';
        else if(!row.reason){
          try{
            const next=settings[i];
            // The predictor centres the eigensolver search. Only the field
            // overlap determines which candidate continues the branch.
            const predicted=previous.mode.neff+slope*(row.value-lastValue);
            next.target=Math.max(next.nc,Math.min(next.nh,predicted));
            if(method==='eim')next.family=seed.mode.polarization;
            const solved=await session.solve(next);
            cancelled();
            const match=compare(previous,next,solved);
            row.candidates=solved.modes.length;
            row.overlap=match.overlap;
            row.runnerUp=match.runnerUp;
            if(match.index<0)row.reason=match.reason;
            else{
              accept(row,next,solved,match.index);
              slope=(row.neff-previous.mode.neff)/(row.value-lastValue);
              lastValue=row.value;
              previous=reference(next,solved,match.index);
            }
          }catch(error){
            if(error.name==='AbortError')throw error;
            row.reason=error.message||'The 2D calculation failed.';
          }
        }
        stopped=!!row.reason;
        onProgress?.(++done);
      }
    }
    cancelled();
    if(key==='lambda'&&rows.length>=5){
      const step=values[1]-values[0];
      if(step>0&&values.every((x,i)=>!i||Math.abs(x-values[i-1]-step)<=1e-9*step+16*Number.EPSILON*x))
        return differentiate(rows.map(r=>({...r,lambda:r.value})));
    }
    return rows;
  }finally{
    signal?.removeEventListener('abort',stop);
    stop();
  }
}
