import {atWavelength} from './design-materials.js?v=54';
import {checkIndices} from './materials-2d.js?v=54';
import {vectorConfig} from './finite2d-common.js?v=48';
import {chooseMatch,differentiate,zeroCrossings} from './dispersion2d-physics.js?v=48';
import {formatResult} from './parameter-input.js?v=2';

const cancelled=()=>new DOMException('The wavelength sweep was cancelled.','AbortError');

// Each worker has one request in flight. Keeping it alive avoids reloading the
// vector solver and its WASM module at every wavelength.
export function makeSession(method){
  if(!['eim','vector'].includes(method))throw Error('Choose a 2D solver.');
  const file=method==='eim'?'./finite2d-eim-worker.js?v=47':'./finite2d-worker.js?v=7';
  const worker=new Worker(new URL(file,import.meta.url),{type:'module'});
  let pending=null,closed=null;
  function close(error){
    if(closed)return;
    closed=error;
    worker.terminate();
    pending?.reject(error);
    pending=null;
  }
  worker.onerror=e=>close(Error(e.message||'The 2D solver could not be loaded.'));
  worker.onmessageerror=()=>close(Error('The browser could not read the mode fields.'));
  worker.onmessage=({data})=>{
    if(!pending)return;
    const request=pending;
    pending=null;
    if(data.error)request.reject(Error(data.error));
    else request.resolve(data.result);
  };
  function request(input){
    if(closed)throw closed;
    if(pending)throw Error('A mode calculation is already running.');
    return new Promise((resolve,reject)=>{
      pending={resolve,reject};
      try{worker.postMessage(input);}catch(e){pending=null;reject(e);}
    });
  }
  return {
    async solve(v){
      if(method==='eim')return request({...v,materials:undefined});
      const config=vectorConfig(v);
      // A predicted shift very close to an eigenvalue can make the
      // shift-invert solve fail. Move only the search shift. Keep the same
      // mesh, materials, wavelength and all field/residual acceptance tests.
      const delta=Math.min(.001,(v.nh-v.nc)/4);
      let failure;
      for(const offset of [0,delta,-delta]){
        const target=v.target+offset;
        if(offset&&(target<=v.nc||target>=v.nh))continue;
        try{
          const result=await request({...config,targetEffectiveIndex:target});
          result.searchTarget=target;
          if(offset)result.warnings=[...(result.warnings||[]),
            'The vector solver retried with a nearby search index. The CSV records the index used at each wavelength.'];
          return result;
        }catch(error){
          if(!error.message?.includes('failed to solve eigenpairs (status 37)'))throw error;
          failure=error;
        }
      }
      throw failure;
    },
    stop:()=>close(cancelled())
  };
}

// The 2D solvers take micrometres. The material model and sweep take nm.
export function atLambda(v,lambda,material='constant',linked=false){
  const {nh,nl,nc}=atWavelength({...v,d1:1000*v.d1,d2:1000*v.d2,d3:1000*v.d3,linked},lambda,material);
  checkIndices({nh,nl,nc});
  return {...v,nh,nl,nc,lambda:lambda/1000};
}

function reference(result,index){
  // Only the preceding electric field is needed for the next overlap.
  const m=result.modes[index],f=m.fields;
  const mode=f?{...m,fields:{Ex:f.Ex,Ey:f.Ey,Ez:f.Ez}}:m;
  return {xEdgesUm:result.xEdgesUm,yEdgesUm:result.yEdgesUm,modes:[mode]};
}

export async function sweep({session,method,v,material='constant',linked=false,centre,index,
  span,points,onProgress,onMode}){
  const mid=(points-1)/2,l0=1000*v.lambda,step=span/(points-1);
  if(!Number.isInteger(points)||!Number.isInteger(mid)||mid<2||!(span>0&&Number.isFinite(span))||l0-span/2<=0||l0+step===l0)
    throw Error('Use a positive wavelength span and an odd sample count of at least five.');
  const seed=centre?.modes?.[index];
  if(!seed||!Number.isFinite(seed.neff))throw Error('Select a guided mode at the centre wavelength.');
  const rows=Array.from({length:points},(_,i)=>{
    const lambda=l0+(i-mid)*step,{nh,nl,nc}=atLambda(v,lambda,material,linked);
    return {lambda,nh,nl,nc,target:null,index:-1,neff:null,ng:null,D:null,polarization:null,parity:null,
      residual:null,overlap:null,runnerUp:null,candidates:0,reason:'',warnings:''};
  });
  const warnings=new Set();
  let done=0;
  const progress=row=>onProgress?.({done:++done,total:points,lambda:row.lambda});
  function record(row,result){
    row.candidates=result.modes.length;
    row.target=result.searchTarget??row.target;
    row.warnings=(result.warnings??[]).join(' ');
    for(const text of result.warnings??[])warnings.add(text);
  }
  function accept(row,settings,result,index){
    const m=result.modes[index];
    Object.assign(row,{index,neff:m.neff,polarization:m.polarization,parity:m.parity??null,residual:m.residual??null});
    onMode?.({lambda:row.lambda,v:settings,result,index});
  }
  const initial=rows[mid];
  if(!(initial.nc<seed.neff&&seed.neff<initial.nh))
    throw Error('The selected mode is outside the guided index range at the centre wavelength.');
  const ref=reference(centre,index),check=chooseMatch(ref,0,ref);
  if(check.index<0)throw Error('The selected reference mode cannot be tracked. '+check.reason);
  initial.target=v.target;
  if(v.count===1)warnings.add('Only one candidate was requested. Increase the mode count to check for competing branches.');
  record(initial,centre);
  accept(initial,atLambda(v,l0,material,linked),centre,index);
  progress(initial);
  for(const direction of [-1,1]){
    let previous=ref,slopeStep=0,stopped=null;
    for(let i=mid+direction;i>=0&&i<points;i+=direction){
      const row=rows[i];
      if(stopped!==null){
        row.reason='Not sampled after tracking stopped at '+stopped+' nm.';
        progress(row);
        continue;
      }
      const settings=atLambda(v,row.lambda,material,linked);
      if(method==='eim')settings.family=seed.polarization;
      // The extrapolated index centres the search only. The complex field
      // overlap determines which candidate (if any) continues the branch.
      const last=previous.modes[0].neff;
      settings.target=row.target=Math.min(row.nh,Math.max(row.nc,last+slopeStep));
      let next;
      try{next=await session.solve(settings);}
      catch(error){
        if(error.name==='AbortError')throw error;
        row.reason=error.message||'The mode solver failed.';
      }
      if(next){
        record(row,next);
        const match=chooseMatch(previous,0,next);
        row.overlap=match.overlap??null;
        row.runnerUp=match.runnerUp??null;
        if(match.index<0)row.reason=match.reason||'No reliable continuation of this mode was found.';
        else if(!(row.nc<next.modes[match.index].neff&&next.modes[match.index].neff<row.nh))
          row.reason='The matching mode is outside the guided index range.';
        else{
          accept(row,settings,next,match.index);
          slopeStep=row.neff-last;
          previous=reference(next,match.index);
        }
      }
      if(row.index<0){
        stopped=formatResult(row.lambda);
        warnings.add('Tracking stopped at '+stopped+' nm. '+row.reason);
      }
      progress(row);
    }
  }
  const output=differentiate(rows);
  return {rows:output,zeros:zeroCrossings(output),warnings:[...warnings]};
}
