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
  stroke(path){for(const [x,y,...ends] of path.segments)lines.push([x,y,dashed,...ends,this.globalAlpha??1]);}
};
globalThis.document={createElement:()=>({getContext:()=>context})};

async function render(mode,cx,cy,span,wide){
  const width=720,height=width*6.64/8.45;
  const dx=span/width,dy=dx;
  const config={mode,quality:'standard',spacing:.1,family:'both',angles:12,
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
  const config={mode:'contours',quality:'standard',spacing:.1,family:'both',angles:12,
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

// Near a curved logarithm cut, otherwise smooth leaves used to lose
// every tenth because one neighbor was on the other sheet.
async function verifyComplexSlit(px,py,scale){
  const width=994,height=621;
  const config={mode:'contours',quality:'standard',spacing:.1,family:'both',
    pixelWidth:width,pixelHeight:height,showMask:true,autoLevels:true};
  const spec={slice:'height',base:1.35812,baseIm:.230334,width:65,height:41,adaptive:config,
    xmin:-2-px/scale,xmax:-2+(width-px)/scale,ymin:(py-height)/scale,ymax:py/scale};
  const model=await AtlasBases.create(spec.base,spec.baseIm);
  const grid=await BaseField.raster(spec,{evaluator:model});
  lines=[];mask=null;
  TetrationFieldRenderer.renderField(grid,spec,config,width,height,1);
  assert.equal(grid.refinementStats.stopReason,'complete');
  const at=(x,y)=>model.evaluate(-2+(x-px)/scale,(py-y)/scale);
  const local=lines.filter(([x,y])=>x>px-.8*scale && x<px-.5*scale &&
    y>py+.16*scale && y<py+.31*scale);
  // The reference grid thins near −2. Half units must survive in
  // the annulus where individual tenths no longer fit on the screen.
  let halves=0,faded=0;
  for(const [x,y,dash,,,,,alpha] of lines){
    const r=Math.hypot(x-px,y-py);
    if(r>44 && r<74 && alpha>0 && alpha<1)faded++;
    if(r<23 || r>36 || x<px)continue;
    const v=at(x,y)[dash?'im':'re'];
    if(Math.abs(v-Math.floor(v)-.5)<.03)halves++;
  }
  assert.ok(halves>30 && faded>100,JSON.stringify({halves,faded}));
  // The two banks differ by 2πi/Log λ. No drawn segment may join them.
  for(const [,,,a,b,c,d] of local){
    const start=at(a,b),end=at(c,d);
    assert.ok(Math.hypot(start.re-end.re,start.im-end.im)<1,'Segment crosses a logarithm jump');
  }
  let checked=0,worst=0;
  for(const sign of [-1,1]){
    for(let col=-352;col<=-250;col+=4){
      const x=px+col*scale/459;
      let bank=py+.17*scale;
      while(bank<py+.28*scale && Math.abs(at(x,bank).im-at(x,bank+1).im)<5)bank++;
      assert.ok(bank<py+.28*scale,'Expected the jump between the two strips');
      for(let j=6;j<=24;j++){
        const y=bank+sign*j;
        const u=at(x,y),v=at(x,y+sign);
        for(const key of ['re','im']){
          if(Math.floor(u[key]*10)===Math.floor(v[key]*10))continue;
          const level=Math.floor(Math.max(u[key],v[key])*10)/10;
          if(Number.isInteger(2*level))continue;
          const y0=y+sign*(level-u[key])/(v[key]-u[key]);
          let miss=Infinity;
          for(const [,,dash,a,b,c,d] of local){
            if(dash!==(key==='im'))continue;
            const dx=c-a,dy=d-b;
            const t=Math.max(0,Math.min(1,((x-a)*dx+(y0-b)*dy)/(dx*dx+dy*dy)||0));
            miss=Math.min(miss,Math.hypot(x-a-t*dx,y0-b-t*dy));
          }
          checked++;worst=Math.max(worst,miss);
        }
      }
    }
  }
  assert.ok(checked>100 && worst<.75,JSON.stringify({px,py,scale,checked,worst}));
  console.log('Complex base',scale,'px per unit,',checked,'fine crossings. Worst miss',worst.toPrecision(3),'px.');
}

async function verifyWinding(mode,cx,cy,span,steps=3,family="both"){
  const width=518,height=407,step=span/width;
  const config={mode,quality:'standard',spacing:.1,family,angles:12,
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

async function verifyBaseShading(){
  // A crossing of the chart boundary at Re λ = exp(1/e) used to
  // remove a whole column of valid shades, even at a stable fixed point.
  const width=128,height=64,mode='modulus';
  const config={mode,quality:'standard',pixelWidth:width,pixelHeight:height,showMask:true};
  for(const [zRe,zIm] of [[.5,0],[0,1],[100.028394,.058156]]){
    const spec={width:9,height:5,xmin:1.33,xmax:1.58,ymin:.64,ymax:.765,zRe,zIm,adaptive:config};
    const grid=await BaseField.raster(spec);
    TetrationFieldRenderer.renderField(grid,spec,config,width,height,1);
    const boundary=(AtlasBases.upper-spec.xmin)*width/(spec.xmax-spec.xmin);
    for(let y=1;y<height;y+=7)for(let x=0;x<width;x++){
      const shown=mask.data[4*(x+y*width)];
      assert.ok(shown>55,'Artificial seam at '+[x,y,zRe,zIm]);
      if(Math.abs(x+.5-boundary)<2 || x%5)continue;
      const t=BaseField.sample(spec.xmin+(x+.5)*.25/width,spec.ymax-(y+.5)*.125/height,zRe,zIm);
      assert.ok(Math.abs(BaseIntegerShade.tone(mode,t.logAbs,t.phase)-shown)<2);
    }
  }
  // A failed tail check must keep the true mask color when it is enabled.
  const spec={width:3,height:3,xmin:2,xmax:2.01,ymin:.01,ymax:.02,zRe:1000,zIm:100,adaptive:config};
  const grid=await BaseField.raster(spec);
  for(const showMask of [true,false]){
    TetrationFieldRenderer.renderField(grid,spec,{...config,showMask},width,height,1);
    assert.equal(mask.data[4*width],showMask?26:0);
  }
}

async function verifyLargeValues(){
  // At height one the Base map is the identity. Large real coordinates
  // must still have continuous contours and no artificial gray boundary.
  for(const center of [64,262144,1e6]){
    const config={mode:'contours',spacing:.5,family:'both',showMask:true,autoLevels:true};
    const spec={width:17,height:17,zRe:1,zIm:0,xmin:center-.5,xmax:center+.5,
      ymin:-.5,ymax:.5,levelConfig:config};
    const field=await BaseField.raster(spec);
    lines=[];mask=null;
    TetrationFieldRenderer.renderField(field,spec,config,160,160,1);
    assert.equal(mask.data[4*(80*160+40)],0);
    assert.equal(mask.data[4*(80*160+120)],0);
    assert.ok(lines.some(([x])=>x>120) && lines.every(([x,y])=>Number.isFinite(x+y)));
  }
  console.log('Large finite outputs retain their contours.');
}

async function verifyBaseContractions(){
  // In this n=100 fan, the corners and center of a 16 px cell give
  // credible, similar values after a near-zero iterate. Other bases
  // *inside the same cell* overflow before reaching step 100.
  const width=1024,height=636,xmin=1.67355,ymax=.10224,scale=2352;
  const config={mode:'contours',quality:'standard',spacing:.5,family:'both',angles:12,
    magRatio:2,phaseLimit:2.2,pixelWidth:width,pixelHeight:height,showMask:true,autoLevels:true};
  const spec={width:65,height:41,zRe:100,zIm:0,adaptive:config,xmin,ymax,
    xmax:xmin+width/scale,ymin:ymax-height/scale};
  const at=(x,y)=>BaseField.sample(xmin+x/scale,ymax-y/scale,100,0);
  const pitch=height/40;
  for(const [x,y] of [[416,19],[432,19],[416,20],[432,20],[424,19.5]])
    assert.equal(at(x,y*pitch).chart,1);
  let failed=0;
  for(let i=1;i<8;i++)for(let j=1;j<8;j++)if(!at(416+2*i,(19+j/8)*pitch).chart)failed++;
  assert.ok(failed>=10,'The fixture must contain unresolved interior samples');
  function draw(field,s,c,w,h){
    lines=[];mask=null;
    TetrationFieldRenderer.renderField(field,s,c,w,h,1);
    return (x,y)=>mask.data[4*(y*w+x)];
  }
  let preview=false;
  const grid=await BaseField.raster(spec,{onFrame:(field,meta)=>{
    if(meta.stage==='refining' && meta.depth===0){
      preview=true;
      assert.equal(draw(field,spec,config,width,height)(424,310),26);
    }
  }});
  assert.ok(preview);
  const value=draw(grid,spec,config,width,height);
  // Previously accepted whole 16, 8 and 4 pixel squares. Check the
  // neighboring broad bands too, so a blanket mask cannot pass.
  for(const [x,y] of [[440,294],[468,290],[246,97]])assert.ok(value(x,y)>20);
  for(const [x,y] of [[650,123],[603,29],[497,381]])assert.equal(value(x,y),0);

  // A correct point remains available to the probe, and to each map
  // once the viewport is small enough to resolve its surroundings.
  const cx=xmin+440/scale,cy=ymax-18.5*pitch/scale;
  const point=BaseField.sample(cx,cy,100,0);
  assert.equal(point.status,'ok');
  for(const span of [.01,.00001]){
    const bounds={xmin:cx-span/2,xmax:cx+span/2,ymin:cy-span/2,ymax:cy+span/2,zRe:100,zIm:0};
    for(const mode of ['phase','modulus']){
      const image=await BaseIntegerShade.raster({...bounds,width:1,height:1,integerShade:mode});
      assert.equal(image.valid,span===.01?0:1);
    }
    for(const mode of ['contours','phase-contours','magnitude-contours']){
      const opts={...config,mode,pixelWidth:16,pixelHeight:16,targetPx:16};
      const cell={...bounds,adaptive:opts,width:2,height:2};
      const field=await BaseField.raster(cell);
      assert.equal(draw(field,cell,opts,16,16)(8,8),span===.01?26:0);
    }
  }
  console.log('High integer towers distinguish narrow bands from under-sampled cells.');
}

(async()=>{
  await verifyBaseContractions();
  await verifyLargeValues();
  await verifyBaseShading();
  await verifyComplexSlit(800,196,459);
  await verifyComplexSlit(786.5,203.75,516);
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
  const fixed={mode:'contours',family:'both',spacing:.5,showMask:true};
  const spec={width:5,height:5,zRe:9,zIm:0,xmin:-2.10000001,xmax:-2.09999999,
    ymin:.09999999,ymax:.10000001,adaptive:{...fixed,pixelWidth:40,pixelHeight:40}};
  const field=await BaseField.raster(spec);
  assert.equal(TetrationFieldRenderer.renderField(field,spec,fixed,40,40,1).sampled,0);
  assert.equal(mask.data[4*820],26);
  console.log('Passed resolved and unknown integer orbit cases.');
})().catch(error=>{console.error(error);process.exitCode=1;});
