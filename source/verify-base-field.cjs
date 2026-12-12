/* Check the two slice directions at the same base and height. */
'use strict';
const assert = require('node:assert/strict');
for (const file of ['tetration','regular-base','neutral-base','outer-base','complex-base',
  'continued-regular','kneser-parameter','variable-base','tower-orbit',
  'atlas-palettes','base-field-shading','base-field-anchors','base-field-engine']) require('../assets/'+file+'.js');

function close(actual,expected,tolerance) {
  assert.equal(actual.status,'ok');
  const error = Math.hypot(actual.re-expected.re,actual.im-expected.im);
  assert.ok(error <= tolerance*Math.max(1,Math.hypot(expected.re,expected.im)),
    'Unexpected field value at a shared sample: '+JSON.stringify({actual,expected,error}));
}

async function verifyIntegerShading(){
  const a=1.74665,b=-.0260837,p=TowerOrbit.samplePixel(a,b,2,{});
  // Since T(2) = exp(λ Log λ), its logarithmic derivative is 1 + Log λ.
  assert.ok(Math.abs(p.logDerRe-(1+Math.log(Math.hypot(a,b))))<1e-14);
  assert.ok(Math.abs(p.logDerIm-Math.atan2(b,a))<1e-14);
  for(const [span,expected] of [[.02,0],[.000002,1]]){
    const field=await BaseField.grid({integerShade:'phase',width:1,height:1,
      xmin:a-span/2,xmax:a+span/2,ymin:b-span/2,ymax:b+span/2,zRe:13,zIm:0});
    assert.equal(field.valid,expected);
    if(expected){
      const orbit=TowerOrbit.sample(a,b,13);
      assert.equal(field.rgba[0],AtlasPalettes.phaseColor(AtlasPalettes.styles.mono,orbit.phase/(2*Math.PI))[0]);
    }else assert.equal(field.rgba[0],0);
  }
}

function verifyNearOne() {
  const x=3.06404958,y=2.07520615;
  for(const [a,side] of [[-.55,-1],[-.53,1],[-1,-1]]){
    const model=AtlasComplexBase.create(a,-.6),k=model.baseLog;
    const w=BaseField.sample(a,-.6,x,y),p=model.evaluate(x-2,y);
    assert.equal(w.status,'ok');
    assert.equal(w.re,1);
    assert.equal(p.status,'ok');
    // In these fixtures q=Log(λ)T(z−1) is tiny. The difference between
    // log(exp(q)−1) and log(q) is far below the test tolerance.
    const angle=Math.atan2(k.im,k.re)+k.re*p.im+k.im*p.re;
    const logRadius=Math.log(Math.hypot(k.re,k.im))+k.re*p.re-k.im*p.im;
    assert.ok(w.unitLogAbs < -200);
    assert.ok(Math.abs(w.unitLogAbs-logRadius)<5e-8);
    assert.ok(Math.abs(w.unitPhase-angle)<5e-8);
    assert.equal(Math.sign(Math.cos(w.unitPhase)),side);
  }
  const w=AtlasComplexBase.create(.25,.65).evaluate(x,y);
  // Away from underflow compare with ordinary, well-conditioned subtraction.
  const r=Math.exp(w.unitLogAbs);
  assert.ok(Math.hypot(r*Math.cos(w.unitPhase)-(w.re-1),r*Math.sin(w.unitPhase)-w.im)<1e-14);
}

async function verifyAdaptivePartition() {
  const spec={width:13,height:9,xmin:1.5,xmax:2,ymin:-.35,ymax:.35,zRe:-1,zIm:0,
    adaptive:{mode:'contours',quality:'draft',pixelWidth:260,pixelHeight:160,spacing:.5}};
  const root=await BaseField.raster(spec),levels=[root,...root.refinements];
  assert.ok(levels.length>1);
  const last=levels.at(-1),coverage=new Uint8Array((last.width-1)*(last.height-1));
  for(const level of levels){
    const scale=(last.width-1)/(level.width-1);
    for(let r=0;r<level.height-1;r++)for(let c=0;c<level.width-1;c++){
      if(!level.active[r*(level.width-1)+c])continue;
      for(let j=0;j<scale;j++)for(let k=0;k<scale;k++)
        coverage[(r*scale+j)*(last.width-1)+c*scale+k]++;
      const i=r*level.width+c;
      const a=spec.xmin+c*(spec.xmax-spec.xmin)/(level.width-1);
      const b=spec.ymax-r*(spec.ymax-spec.ymin)/(level.height-1);
      const m=BaseField.preimageIndex(a,b,level.re[i],level.im[i]);
      assert.equal(m,AtlasKneserParameter.supports(a,b)?0:Math.sign(b));
    }
  }
  assert.ok(coverage.every(n=>n===1),'Adaptive leaves must cover each pixel once.');
}

// Test the sparse block path against a known boundary between logarithmic
// preimages. Replay leaves on the finest lattice; every cell has exactly one
// owner even where sparse patches overlap their neighbors' interpolation halo.
async function verifyProgressiveTree(){
  const spec={width:13,height:9,xmin:1.5,xmax:2,ymin:-.35,ymax:.35,zRe:-1,zIm:0,
    adaptive:{mode:'contours',quality:'standard',pixelWidth:750,pixelHeight:500,targetPx:1,spacing:.5}};
  const frames=[];
  const root=await BaseField.raster(spec,{onFrame(field,meta){
    frames.push({stage:meta.stage,depth:meta.depth,width:field.width});
  }});
  assert.equal(frames[0].stage,'preview');
  assert.ok(frames[0].width < root.width && frames.some(f=>f.stage==='refining'));
  assert.ok(root.patches.length>0 && root.refinementStats.stopReason==='complete');
  assert.ok(root.refinementStats.finestCellPx>=1 && root.refinementStats.finestCellPx<2);
  const deepest=root.refinementStats.levels;
  const cols=(root.width-1)*2**deepest,rows=(root.height-1)*2**deepest;
  const owners=new Uint8Array(cols*rows);
  let deepLeaves=0;
  for(const f of [root,...root.refinements,...root.patches]){
    const depth=f.depth??Math.log2((f.width-1)/(root.width-1)),size=2**(deepest-depth);
    for(let row=0;row<f.height-1;row++)for(let col=0;col<f.width-1;col++){
      if(!f.active[row*(f.width-1)+col])continue;
      const x=((f.gx||0)+col)*size,y=((f.gy||0)+row)*size;
      for(let j=0;j<size;j++)for(let i=0;i<size;i++)owners[(y+j)*cols+x+i]++;
      if(depth===deepest){
        deepLeaves++;
        const a=spec.xmin+(spec.xmax-spec.xmin)*(x+.5)/cols;
        const b=spec.ymax+(spec.ymin-spec.ymax)*(y+.5)/rows;
        const edge=.45*Math.log(a/Math.exp(1/Math.E));
        assert.ok(Math.abs(Math.abs(Math.atan2(b,a))-edge)<.02,
          'Fine cells concentrate at the two sheet boundaries.');
      }
    }
  }
  assert.ok(deepLeaves>0 && owners.every(n=>n===1));
}

async function verifyHeightSlice(){
  const spec={slice:'height',width:33,height:17,xmin:-3,xmax:5,ymin:-2,ymax:2,base:Math.E,
    adaptive:{mode:'contours',spacing:.1,cutoff:65,pixelWidth:384,pixelHeight:192}};
  const root=await BaseField.raster(spec);
  const axis=8*root.width;
  assert.equal(root.chart[axis],0,'The negative slit has no height value.');
  assert.equal(root.re[axis+8],0,'Height −1 is a zero on the Kneser sheet.');
  assert.equal(root.re[axis+12],1);
  assert.equal(root.logAbs[axis+28],Tetration.polar(4,0).logAbs);
  assert.ok(root.refinementStats.additionalSamples>0);
  for(const f of [root,...root.refinements,...root.patches]){
    const scale=f.depth==null?(f.width-1)/(root.width-1):2**f.depth;
    for(let r=0;r<f.height-1;r++){
      const row=(f.gy||0)+r;
      if(row!==8*scale && row+1!==8*scale)continue;
      for(let c=0;c<f.width-1;c++){
        const cell=r*(f.width-1)+c;
        if(!f.active[cell])continue;
        const col=(f.gx||0)+c;
        if(col<4*scale)assert.ok(f.cut[cell],'Every leaf meeting the Kneser slit is masked.');
        if(col>=5*scale&&col<=11*scale)assert.equal(f.cut[cell],0,'The base-log cut does not apply in z.');
      }
    }
  }
  for(const [base,baseIm,alternate] of [[.7,0,false],[0,1,false],[2,0,true]]){
    const create=alternate?AtlasBases.createAlternate:AtlasBases.create;
    const evaluator=await create(base,baseIm);
    const field=await BaseField.raster({...spec,base,baseIm,alternate,adaptive:null},{evaluator});
    const i=7*field.width+14;
    close({status:'ok',re:field.re[i],im:field.im[i]},evaluator.evaluate(.5,.25),1e-11);
    if(base===.7){
      assert.equal(field.cut[11*32+2],1,'The slit through the lower half-plane is masked.');
      // This oblique slit crosses both horizontal and vertical mesh edges.
      for(let r=0;r<field.height;r++)for(let c=0;c<field.width;c++){
        const x=spec.xmin+c/4,y=spec.ymax-r/4;
        const edges=field.cutEdges[r*field.width+c];
        if(c+1<field.width)assert.equal(!!(edges&1),evaluator.crossesCut(x,y,x+.25,y));
        if(r+1<field.height)assert.equal(!!(edges&2),evaluator.crossesCut(x,y,x,y-.25));
      }
    }
  }
}

async function verify() {
  await verifyHeightSlice();
  await verifyAdaptivePartition();
  await verifyProgressiveTree();
  verifyNearOne();
  close(BaseField.sample(0,1,2,0),{re:Math.exp(-Math.PI/2),im:0},1e-14);
  close(BaseField.sample(0,1,-1,0),{re:4,im:0},1e-10);
  close(BaseField.sample(Math.E,0,-1,0),{re:0,im:0},0);
  assert.equal(BaseField.sample(Math.E,0,4,0).status,'polar-only');
  assert.equal(BaseField.sample(0,0,2,0).chart,0);
  for (const [a,b] of [[Math.E,0],[1.45,0],[2,.1],[0,1],[.7,.02]]) {
    const chart = await AtlasBases.create(a,b);
    const expected = chart.evaluate(.5,.2);
    assert.equal(expected.status,'ok');
    close(BaseField.sample(a,b,.5,.2),expected,2e-5);
  }
  const zRe=1.94421487, zIm=-1.2161155;
  const probe=await AtlasBases.create(1.74665,-.0260837);
  close(BaseField.sample(1.74665,-.0260837,zRe,zIm),probe.evaluate(zRe,zIm),2e-5);

  // At this neighboring base the final exponential is subnormal. Its true
  // angle before reduction is Im(Log(λ) T(z−1)), even after many full turns.
  const a=1.82, b=-.35, previous=BaseField.sample(a,b,zRe-1,zIm);
  assert.equal(previous.status,'ok');
  const kr=Math.log(Math.hypot(a,b)), ki=Math.atan2(b,a);
  const angle=kr*previous.im+ki*previous.re, logRadius=kr*previous.re-ki*previous.im;
  const tiny=BaseField.sample(a,b,zRe,zIm);
  assert.equal(tiny.status,'ok');
  assert.ok(tiny.logAbs < Math.log(2**-1022) && Math.hypot(tiny.re,tiny.im)>0);
  assert.ok(Math.abs(tiny.logAbs-logRadius)<1e-8);
  assert.ok(Math.abs(tiny.rawPhase-angle)<1e-8);
  const wrapped=Math.atan2(Math.sin(angle),Math.cos(angle));
  assert.ok(Math.abs(tiny.phase-wrapped)<1e-8);
  assert.ok(Math.abs(Math.atan2(tiny.im,tiny.re)-wrapped)<1e-7);
  const patch=await BaseField.grid({width:2,height:2,xmin:a,xmax:a+.001,
    ymin:b-.001,ymax:b,zRe,zIm});
  assert.equal(patch.rawPhase[0],tiny.rawPhase);
  assert.equal(patch.logAbs[0],tiny.logAbs);
  const spec = {width:5,height:5,xmin:-1,xmax:1,ymin:-1,ymax:1,zRe:1,zIm:0};
  const field = await BaseField.grid(spec);
  for (let row=0; row<5; row++) {
    for (let col=0; col<5; col++) {
      const i=5*row+col;
      if (row===2 && col===2) assert.equal(field.chart[i],0);
      else {
        assert.equal(field.re[i],-1+col/2);
        assert.equal(field.im[i],1-row/2);
      }
    }
  }
  await verifyIntegerShading();
  console.log('Passed fixed-height slices, chart comparisons, logarithmic range, integer shading and base-plane orientation.');
}
verify().catch(error=>{console.error(error);process.exitCode=1;});
