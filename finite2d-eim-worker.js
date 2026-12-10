import {solveEIM} from './finite2d-eim.js?v=47';

self.onmessage=({data})=>{
  try{
    self.postMessage({result:solveEIM(data)});
  }catch(error){
    self.postMessage({error:error instanceof Error?error.message:String(error)});
  }
};
