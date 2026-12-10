import {runPlanar} from './scan-planar.js?v=59';

self.onmessage=({data})=>{
  try{
    const total=data.values.length*(data.valuesY?.length??1);
    const interval=Math.max(1,Math.floor(total/250));
    const rows=runPlanar(data,progress=>{
      if(progress===total||progress%interval===0)self.postMessage({progress});
    });
    self.postMessage({rows});
  }catch(error){
    self.postMessage({error:error.message});
  }
};
