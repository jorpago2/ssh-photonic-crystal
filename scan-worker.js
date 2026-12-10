import {runPlanar} from './scan-planar.js?v=58';

self.onmessage=({data})=>{
  try{
    const rows=runPlanar(data,progress=>self.postMessage({progress}));
    self.postMessage({rows});
  }catch(error){
    self.postMessage({error:error.message});
  }
};
