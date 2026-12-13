'use strict';
importScripts('tetration.js','regular-base.js','neutral-base.js','outer-base.js','complex-base.js',
  'continued-regular.js','kneser-parameter.js','variable-base.js','tower-orbit.js','atlas-palettes.js','base-field-shading.js','base-field-anchors.js','contour-levels.js','base-field-engine.js');

// Always deliver the coarse view and the root with its final contour scale.
// Later levels may be skipped while earlier snapshots are still in transit.
let pendingFrames=0;
self.onmessage=async ({data})=>{
  if(data.frameReceived){pendingFrames--;return;}
  const known=new WeakMap();
  let nextId=0;
  function publish(grid,frame){
    if(frame?.depth>0 && pendingFrames)return;
    const arrays=[],transfer=new Set();
    function pack(item,key){
      if(ArrayBuffer.isView(item)){
        if(data.progressive && key!=='active'){
          const id=known.get(item);
          if(id!==undefined)return {arrayRef:id};
          // A live patch may still fill neighboring nodes after this frame.
          // Only a final or explicitly sealed sample buffer is reusable.
          if(!frame || frame.sealed){known.set(item,nextId++);arrays.push(item);}
        }
        if(!frame)transfer.add(item.buffer);
        return item;
      }
      if(Array.isArray(item))return item.map(value=>pack(value));
      if(!item || typeof item!=='object')return item;
      const result={};
      for(const name of Object.keys(item))result[name]=pack(item[name],name);
      return result;
    }
    const message={grid:pack(grid)};
    if(data.progressive)message.arrays=arrays;
    if(frame){message.frame=frame;pendingFrames++;}
    self.postMessage(message,[...transfer]);
  }
  try {
    if(data.operation&&!globalThis.SuperFunctions)importScripts('super-roots.js','super-functions.js');
    const grid=await BaseField.grid(data,{
      onProgress:progress=>self.postMessage({progress}),
      onFrame:data.progressive?publish:undefined
    });
    publish(grid,null);
  }catch(error){self.postMessage({error:error.message});}
};
