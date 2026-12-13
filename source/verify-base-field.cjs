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

async function verifyIntegerMetrics(){
  // A later return or overflow does not erase a confirmed first crossing.
  assert.equal(TowerOrbit.metric(-1,.45,6,'passage',8),4);
  assert.equal(TowerOrbit.metric(2,0,1024,'passage',8),3);
  assert.equal(TowerOrbit.metric(2,0,2,'passage',4),2);
  assert.equal(TowerOrbit.metric(2,0,2,'passage',8),0);
  assert.equal(TowerOrbit.metric(2,0,3,'step'),.75);
  assert.ok(Number.isNaN(TowerOrbit.metric(2,0,1024,'step')));
  function pixel(mode,a,n,radius=8){
    return BaseField.grid({integerShade:mode,width:1,height:1,
      xmin:a-.5,xmax:a+.5,ymin:-.5,ymax:.5,zRe:n,zIm:0,radius});
  }
  for(const [mode,a,n,r,expect] of [
    ['passage',2,1,2,239],['passage',2,3,8,86],['passage',2,3,64,0],
    ['step',1,5,8,255],['step',-1,1,8,0]
  ]){
    const field=await pixel(mode,a,n,r);
    assert.equal(field.valid,1);
    assert.equal(field.unresolved[0],0);
    assert.equal(field.rgba[0],expect);
  }
  for(const [mode,a,n] of [['step',2,1024],['passage',0,3],['step',0,3]]){
    const field=await pixel(mode,a,n);
    assert.equal(field.valid,0);
    assert.equal(field.unresolved[0],4);
  }
  for(const mode of ['step','passage']){
    await assert.rejects(pixel(mode,2,0),RangeError);
    const previews=[];
    const field=await BaseField.grid({integerShade:mode,width:159,height:91,
      xmin:-2,xmax:3,ymin:-2,ymax:2,zRe:6,zIm:0,radius:8},
      {onFrame:(data,info)=>previews.push(info.stage)});
    assert.ok(field.valid>0);
    assert.equal(previews[0],'preview');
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

async function verifyComplexHeights(){
  // Independent 120-decimal inverse-orbit linearization, followed by
  // ordinary exponential steps on the same sheet (upper at 3+i).
  close(BaseField.sample(3,1,0,1),{re:7.810253777267966,im:5.790207573522389},2e-12);
  close(BaseField.sample(3,1,.5,0),{re:-1.2078845815261383,im:-.21514937813861154},2e-12);
  const a=3.8693708176724613,b=2.678998908866197;
  close(BaseField.sample(a,b,100,.5),{re:77.38537473841163,im:16.455634712532454},1e-11);
  close(BaseField.sample(a,b,100.028394,.058156),{re:a,im:b},1e-12);
  close(BaseField.sample(a,b,100,1e-12),BaseField.sample(a,b,100,0),1e-12);
  // Fixed point at the selected base vs. different phases of a three-cycle.
  for(const [x,y] of [[100,0],[100.028394,.058156],[100.028394,-.049636],[99.881405,-.049636]]){
    close(BaseField.sample(.950472,-.454507,x,y),{re:.830655362602382,im:-.339733222903457},1e-12);
  }
  close(BaseField.sample(-8,-1,100.028394,.058156),{re:-8.000000052247257,im:-1.000000292872371},1e-12);
  close(BaseField.sample(-8,-1,99.881405,-.049636),{re:-2.73656488458e-9,im:-1.6317898694e-10},1e-17);
  close(BaseField.sample(.03,0,300,.1),{re:.821327373046877,im:0},2e-12);
  assert.equal(BaseField.sample(5,0,2.5,0).im,0);
  assert.equal(BaseField.sample(0,0,.5,.25).chart,0);
  assert.equal(BaseField.sample(2,.02,1000,100).chart,0);
  assert.equal(TowerOrbit.translate(2,.1,2,1,0,AtlasComplexBase.logBase(2,.1),.01,false).status,'unresolved');

  for(const [a,b] of [[2,0],[2,.02],[3,.87],[3,1],[.950472,-.454507],[-8,-1],[.5,0],[.03,0]]){
    const k=AtlasComplexBase.logBase(a,b),full=await AtlasBases.create(a,b);
    for(const [x,y] of [[.5,0],[-.25,.4],[0,1],[0,-1],[.028394,.058156],[0,.5]]){
      const t=BaseField.sample(a,b,x,y),v=full.evaluate(x,y);
      assert.equal(v.status,'ok');
      close(t,v,1e-6);
      const mag=Math.exp(k.re*t.re-k.im*t.im),angle=k.re*t.im+k.im*t.re;
      close(BaseField.sample(a,b,x+1,y),{re:mag*Math.cos(angle),im:mag*Math.sin(angle)},2e-9);
    }
    if(AtlasKneserParameter.supports(a,b)){
      for(const y of [-100,-11,11,100]){
        const v=full.evaluate(0,y);
        assert.equal(v.status,'ok');
        close(BaseField.sample(a,b,0,y),v,1e-7);
        const u=BaseField.sample(a,-b,0,-y);
        close(u,{re:v.re,im:-v.im},1e-7);
      }
    }
  }
  // Compare nodes refined from strip seeds against an independent, full
  // solution at that same base. The patch crosses the strip boundary.
  const spec={width:5,height:5,xmin:4.1,xmax:4.6,ymin:1.14,ymax:1.52,
    zRe:100.028394,zIm:.058156,adaptive:{mode:'modulus',quality:'standard',pixelWidth:48,pixelHeight:40}};
  const grid=await BaseField.raster(spec);
  let checked=0;
  for(const f of grid.refinements){
    for(let j=0;j<f.chart.length && checked<8;j++){
      const c=j%f.width,r=Math.floor(j/f.width);
      if(f.chart[j]!==3 || !(c%2 || r%2) || !Number.isFinite(f.re[j]))continue;
      const a=spec.xmin+c*(spec.xmax-spec.xmin)/(f.width-1),b=spec.ymax-r*(spec.ymax-spec.ymin)/(f.height-1);
      const full=await AtlasBases.create(a,b);
      const t=full.evaluate(spec.zRe,spec.zIm);
      if(t.status!=='ok')continue;
      close({re:f.re[j],im:f.im[j],status:'ok'},t,1e-5);
      checked++;
    }
  }
  assert.equal(checked,8);
  const stable=BaseField.sample(4.5,.75,100.028394,.058156);
  assert.equal(stable.status,'ok');
  assert.ok(stable.unitLogAbs < -500 && Number.isFinite(stable.unitPhase));
}

async function verify() {
  await verifyComplexHeights();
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
  await verifyIntegerMetrics();
  console.log('Passed fixed-height slices, chart comparisons, logarithmic range, integer shading, orbit metrics and base-plane orientation.');
}
verify().catch(error=>{console.error(error);process.exitCode=1;});
