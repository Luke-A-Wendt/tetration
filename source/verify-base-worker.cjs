/* Run the shipped Web Worker through Node's message ports, including transfers. */
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {Worker:Thread,isMainThread,parentPort}=require('node:worker_threads');
const assets=path.join(__dirname,'../assets');
global.self=global;
global.importScripts=(...files)=>files.forEach(file=>require(path.join(assets,file)));

if(!isMainThread){
  global.postMessage=(data,transfer)=>parentPort.postMessage(data,transfer);
  require(path.join(assets,'base-field-worker.js'));
  parentPort.on('message',data=>global.onmessage({data}));
}else{
  const script='https://example.test/project/assets/base-field-engine.js';
  global.document={currentScript:{src:script}};
  let workerFrames=0, failures=0;
  global.Worker=class {
    constructor(url){
      assert.equal(url,new URL('base-field-worker.js',script).href);
      this.thread=new Thread(__filename);
      this.thread.on('message',data=>{
        if(data.frame)workerFrames++;
        this.onmessage?.({data});
      });
      this.thread.on('error',error=>{failures++;this.onerror?.(error);});
    }
    postMessage(data){this.thread.postMessage(data);}
    terminate(){return this.thread.terminate();}
  };
  require(path.join(assets,'base-field-worker.js'));

  function samples(field){
    const hash=createHash('sha256');
    function visit(obj){
      if(ArrayBuffer.isView(obj)){
        hash.update(Buffer.from(obj.buffer,obj.byteOffset,obj.byteLength));
      }else if(obj && typeof obj==='object'){
        for(const key of Object.keys(obj).sort())visit(obj[key]);
      }
    }
    visit(field);return hash.digest('hex');
  }
  async function compare(spec){
    const priorFrames=workerFrames;
    const frames=[];
    const streamed=await BaseField.grid(spec,{onFrame:(field,meta)=>
      frames.push({field,stage:meta.stage,digest:samples(field)})});
    assert.equal(frames[0].stage,'preview');
    assert.ok(frames.some(frame=>frame.stage==='refining'));
    assert.equal(workerFrames-priorFrames,frames.length);
    assert.equal(failures,0);
    for(const frame of frames)assert.equal(samples(frame.field),frame.digest,'Retained frame changed');
    const direct=await BaseField.raster(spec);
    assert.ok(streamed.patches.length>0);
    assert.deepEqual(streamed.levels,direct.levels);
    assert.equal(samples(streamed),samples(direct),'Transferred samples differ from local result');
  }
  async function verify(){
    await compare({width:13,height:9,xmin:1.5,xmax:2,ymin:-.35,ymax:.35,zRe:-1,zIm:0,
      adaptive:{mode:'contours',quality:'standard',spacing:.5,pixelWidth:320,pixelHeight:215}});
    await compare({width:33,height:21,xmin:-4,xmax:4,ymin:-2.5,ymax:2.5,slice:'height',base:Math.E,
      adaptive:{mode:'magnitude-contours',quality:'standard',magRatio:2,pixelWidth:480,pixelHeight:300}});
    console.log('Passed progressive worker delivery, retained snapshots and direct-raster parity.');
  }
  verify().catch(error=>{console.error(error);process.exitCode=1;});
}
