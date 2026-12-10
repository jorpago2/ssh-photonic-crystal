import {runTask,modes} from './design-engine.js?v=2';
import {classifyDesignModes} from './design-classify.js?v=1';

onmessage=({data})=>{
  try {
    if (data.task==='list') {
      const {p,stack,lambda}=data;
      postMessage(classifyDesignModes(p,stack,lambda,modes(p,stack,lambda)));
    } else {
      postMessage({result:runTask(data)});
    }
  } catch (e) {
    postMessage({error:e.message||String(e)});
  }
};
