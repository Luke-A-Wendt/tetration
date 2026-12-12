/* Run node source/verify-rendering.cjs from the site root.
   Exercise the actual sampler, marching squares and mask without a browser.
   Record paths before antialiasing so the results are independent of fonts,
   the canvas backend, line widths and the device pixel ratio. */
'use strict';
const assert=require('node:assert/strict');
globalThis.window=globalThis;
for(const file of ['tetration','regular-base','neutral-base','outer-base','complex-base',
  'continued-regular','kneser-parameter','variable-base','tower-orbit','atlas-palettes',
  'base-field-shading','base-field-anchors','contour-levels','base-field-engine','base-field-view','explorer'])
  require('../assets/'+file+'.js');

let lines,mask,dashed;
globalThis.Path2D=class {
  constructor(){this.segments=[];}
  moveTo(x,y){this.x=x;this.y=y;}
  lineTo(x,y){
    this.segments.push([(this.x+x)/2,(this.y+y)/2,this.x,this.y,x,y]);
    this.moveTo(x,y);
  }
};
const context={
  createImageData:(width,height)=>({width,height,data:new Uint8ClampedArray(4*width*height)}),
  putImageData(pixels){mask=pixels;},
  setTransform(){},drawImage(){},setLineDash(pattern){dashed=pattern.length>0;},
  stroke(path){for(const [x,y,...ends] of path.segments)lines.push([x,y,dashed,...ends]);}
};
globalThis.document={createElement:()=>({getContext:()=>context})};

async function render(mode,cx,cy,span,wide){
  const width=720,height=width*6.64/8.45;
  const dx=span/width,dy=dx;
  const config={mode,quality:'standard',spacing:.1,cutoff:65,family:'both',angles:12,
    magRatio:2,phaseLimit:2.2,pixelWidth:width,pixelHeight:height,showMask:true,autoLevels:true};
  const spec={slice:'height',base:Math.E,baseIm:0,width:65,height:51,adaptive:config,
    xmin:cx-span/2,xmax:cx+span/2,ymin:cy-dy*height/2,ymax:cy+dy*height/2};
  const grid=await BaseField.raster(spec);
  lines=[];mask=null;
  const {sampled}=TetrationFieldRenderer.renderField(grid,spec,config,width,height,1);
  assert.equal(grid.refinementStats.stopReason,'complete');
  const color=(x,y)=>mask.data[4*(Math.floor((spec.ymax-y)/dy)*width+Math.floor((x-spec.xmin)/dx))];
  if(wide){
    assert.equal(color(4.943167046,.35102535),26);
    assert.equal(color(4.6,.3),26);
    assert.equal(color(4.6,.4),0);
  }else{
    assert.equal(color(cx,cy),0);
    assert.ok(sampled>.99*64*50);
  }
  let checked=0,worst=0;
  for(const [px,py,dash] of lines){
    const x=spec.xmin+px*dx,y=spec.ymax-py*dy;
    if(!(Tetration.polar(x-1,y).logAbs < -25))continue;
    // With |q| < exp(−25) the angular correction is under 1e−11 rad.
    // Read the angle one height earlier, independently of unitPhase.
    const phase=(a,b)=>Tetration.polar(a-1,b).unwrappedPhase;
    const offset=mode==='magnitude-contours'||mode==='contours'&&!dash?Math.PI/2:0;
    const distance=Math.abs(Math.asin(Math.sin(phase(x,y)-offset)));
    const sx=(phase(x+.025*dx,y)-phase(x-.025*dx,y))/.05;
    const sy=(phase(x,y+.025*dy)-phase(x,y-.025*dy))/.05;
    const speed=Math.hypot(sx,sy);
    assert.ok(distance<Math.PI/4,'Wrong contour family at '+[x,y]);
    assert.ok((mode==='contours'?Math.PI/2:Math.PI)/speed>2,'Aliased contour');
    worst=Math.max(worst,distance/speed);
    checked++;
  }
  assert.ok(checked>500 && worst<.05,JSON.stringify({mode,checked,worst}));
  console.log(mode,span,checked,'near-one segments. Maximum linearized error',worst.toPrecision(3),'px.');
}

async function verifySlit(px,py,scale){
  // Position z = −2 above, below or exactly on a mesh row.
  const width=720,height=566;
  const config={mode:'contours',quality:'standard',spacing:.1,cutoff:65,family:'both',angles:12,
    magRatio:2,phaseLimit:2.2,pixelWidth:width,pixelHeight:height,showMask:true,autoLevels:true};
  const spec={slice:'height',base:Math.E,baseIm:0,width:65,height:51,adaptive:config,
    xmin:-2-px/scale,xmax:-2+(width-px)/scale,ymin:(py-height)/scale,ymax:py/scale};
  const grid=await BaseField.raster(spec);
  lines=[];mask=null;
  TetrationFieldRenderer.renderField(grid,spec,config,width,height,1);
  assert.equal(grid.refinementStats.stopReason,'complete');
  for(const [,,dash,a,b,c,d] of lines){
    if((b-py)*(d-py)<0)assert.ok(a+(py-b)*(c-a)/(d-b)>px,'Contour crossed the branch cut');
  }
  // Find regular tenths directly on both sides of the cut. A cell that
  // borrows a slope from the opposite side can lose a whole row of lines.
  const local=lines.filter(([x,y])=>x<px-25 && x>px-70 && Math.abs(y-py)<28);
  const probe=(x,y)=>Tetration.evaluate(-2+x/scale,-y/scale);
  let count=0,worst=0;
  function test(i,j,dx,dy){
    const key=dy?'im':'re';
    const p=probe(i,j)[key],q=probe(i+dx,j+dy)[key];
    if(Math.floor(10*p)===Math.floor(10*q))return;
    const level=Math.floor(10*Math.max(p,q))/10,t=(level-p)/(q-p);
    const x=px+i+t*dx,y=py+j+t*dy;
    let distance=Infinity;
    for(const [,,dashed,a,b,c,d] of local){
      if(dashed!==!!dy)continue;
      const u=c-a,v=d-b;
      const s=Math.max(0,Math.min(1,((x-a)*u+(y-b)*v)/(u*u+v*v)||0));
      distance=Math.min(distance,Math.hypot(x-a-s*u,y-b-s*v));
    }
    worst=Math.max(worst,distance);count++;
  }
  for(const sign of [-1,1]){
    for(let i=-64;i<=-30;i+=4)for(let j=4;j<=20;j++)test(i,sign*j,0,sign);
    for(let j=4;j<=20;j+=4)for(let i=-64;i<-30;i++)test(i,sign*j,1,0);
  }
  assert.ok(count>60 && worst<.75,JSON.stringify({scale,count,worst}));
  console.log('Branch cut',scale,'px per unit,',count,'crossings. Worst miss',worst.toPrecision(3),'px.');
}

async function verifyWinding(mode,cx,cy,span,steps=3,family="both"){
  const width=518,height=407,step=span/width;
  const config={mode,quality:'standard',spacing:.1,cutoff:65,family,angles:12,
    magRatio:2,phaseLimit:2.2,pixelWidth:width,pixelHeight:height,showMask:true,autoLevels:true};
  const spec={slice:'height',base:Math.E,baseIm:0,width:65,height:51,adaptive:config,
    xmin:cx-span/2,xmax:cx+span/2,ymin:cy-height*step/2,ymax:cy+height*step/2};
  const grid=await BaseField.raster(spec);
  lines=[];mask=null;
  TetrationFieldRenderer.renderField(grid,spec,config,width,height,1);
  const gray=(x,y)=>mask.data[4*(Math.floor((spec.ymax-y)/step)*width+Math.floor((x-spec.xmin)/step))];
  if(span>.5){
    assert.equal(gray(11,1.49),0);
    for(const [x,y] of [[11.1,1.4],[11.2,1.25],[11.42,1.36],[11.25,1.65]])assert.equal(gray(x,y),26);
  }else assert.equal(gray(cx,cy),0);
  if(mode==='magnitude-contours' || family==='real'){
    // This close-up contains no reference radius or real level through e^e.
    assert.equal(lines.length,0);
    return;
  }
  // Near e and e^e the final exponentials preserve the sign of Im q,
  // q = T(z−steps). Its argument survives even if q rounds to zero.
  const phase=(x,y)=>Tetration.polar(x-steps,y).unwrappedPhase,h=.025*step;
  let count=0,worst=0;
  for(const [px,py,dash] of lines){
    const x=spec.xmin+px*step,y=spec.ymax-py*step;
    const q=Tetration.polar(x-steps,y);
    if(!(q.logAbs < -25 && q.logAbs > -1e5))continue;
    assert.ok(mode!=='contours'||dash,'Unexpected real contour near a tower value');
    const err=Math.abs(Math.asin(Math.sin(q.unwrappedPhase)));
    const speed=Math.hypot(phase(x+h,y)-phase(x-h,y),phase(x,y+h)-phase(x,y-h))/.05;
    assert.ok(Math.PI/speed>2,'Aliased contour near a tower value at '+[x,y]);
    worst=Math.max(worst,err/speed);
    count++;
  }
  assert.ok(count>100 && worst<.1,JSON.stringify({mode,span,count,worst}));
  console.log(mode,span,count,'near a tower value. Maximum linearized error',worst.toPrecision(3),'px.');
}

(async()=>{
  for(const mode of ['contours','phase-contours']){
    await verifyWinding(mode,11.1,1.357,.81985);
    await verifyWinding(mode,11.1,1.4,.04);
    await verifyWinding(mode,11.1,-1.4,.04);
    await verifyWinding(mode,11.2,1.25,.001);
    await verifyWinding(mode,11.25,1.65,.00016,2);
  }
  await verifyWinding('magnitude-contours',11.1,1.4,.04);
  await verifyWinding('contours',11.1,1.4,.04,3,'real');
  for(const args of [[362,207,153],[453,230,333],[367,294,185],[360,283,12500]])await verifySlit(...args);
  for(const mode of ['contours','phase-contours','magnitude-contours']){
    await render(mode,4.5759602398513755,.31617103858900936,.81985026535,true);
    await render(mode,4.6,.3,.03,false);
    await render(mode,4.8,.15,.0006,false);
  }
  const known=BaseField.sample(-1.8,.2,11,0);
  assert.ok(known.unitLogAbs < -5000 && Number.isFinite(known.unitPhase));
  const lost=BaseField.sample(-2.1,.1,9,0);
  assert.ok(!Number.isFinite(lost.unitPhase));
  const fixed={mode:'contours',family:'both',spacing:.5,cutoff:65,showMask:true};
  const spec={width:5,height:5,zRe:9,zIm:0,xmin:-2.10000001,xmax:-2.09999999,
    ymin:.09999999,ymax:.10000001,adaptive:{...fixed,pixelWidth:40,pixelHeight:40}};
  const field=await BaseField.raster(spec);
  assert.equal(TetrationFieldRenderer.renderField(field,spec,fixed,40,40,1).sampled,0);
  assert.equal(mask.data[4*820],26);
  console.log('Passed resolved and unknown integer orbit cases.');
})().catch(error=>{console.error(error);process.exitCode=1;});
