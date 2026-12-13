/* From the static site root, run node source/verify-super.cjs. */
'use strict';
const assert=require('node:assert/strict');
for(const name of ['tetration','regular-base','neutral-base','outer-base','complex-base',
  'continued-regular','kneser-parameter','variable-base','tower-orbit','atlas-palettes',
  'base-field-anchors','base-field-shading','contour-levels','base-field-engine','super-roots','super-functions'])
  require('../assets/'+name+'.js');

const {root,inverseChart,prepare}=SuperFunctions;
const E=Math.E,PI=Math.PI;
function check(v,x,y=0,tol=2e-10){
  assert.equal(v.status,'ok');
  assert.ok(Math.hypot(v.re-x,v.im-y)<tol,JSON.stringify({v,x,y}));
}

async function verify(){
  // The same tower as a value, a height, and a base.
  const cube={fn:'ssqrt',axis:'u',ar:1,ai:0,zr:3,zi:0,lift:0};
  const solve=opts=>prepare({...cube,...opts});
  const two={br:2,bi:0,axis:'x',zr:3,zi:0,anchor:2};
  check((await prepare({...two,fn:'sexp'}))(1,0),16);
  check((await prepare({...two,fn:'slog'}))(16,0),3);
  check((await solve())(16,0),2);
  check((await solve({ar:2.34,ai:2.81}))(16,0),2.3396067552975963,2.80779855510088);
  check((await solve({lift:1}))(16,0),2.3829427715791662,.4952441774510934);
  check((await solve())(.25,0),.15669260408452892);
  check((await solve({zr:4}))(65536,0),2);
  check((await solve({zr:1}))(3,1),3,1);
  assert.equal((await solve({zr:0}))(1,0).status,'all-bases');
  assert.equal((await solve({zr:0}))(4,0).status,'height-zero');
  assert.equal((await solve())(0,0).status,'zero-target');
  for(const [zr,zi,ar,x,y] of [
    [.5,0,E,1.6463542337511945,0],[1.5,.25,2,2.6922240357529255,.45364364604134344],
    [0,1,1.25,1.2449189331809183,.32186313345386813]]){
    const setup={...cube,zr,zi,ar},f=await prepare(setup);
    assert.ok(f.home?.span>0);
    const result=await SuperRoots.check(setup,x,y,f(x,y));
    check(result,ar,0,2e-8);
    assert.ok(result.residual<1e-9);
    assert.equal(f(1e6,1e6).status,'outside-disk');
    const dx=.1*f.home.span;
    const near=await SuperRoots.check(setup,x+dx,y,f(x+dx,y));
    assert.equal(near.status,'ok');
    assert.ok(near.residual<1e-9);
    assert.ok(Math.abs(near.re-ar)+Math.abs(near.im)>1e-5);
  }
  const m=Math.exp(-1/E);
  check(root(27,0),3);
  check(root(1,0),1);
  check(root(1,0,1),2.21358342592,3.1139999484);
  check(root(0,1,0,true),-.5121934065,-.113017224692);
  for(const secondary of [true,false]){
    check(root(m,0,0,secondary),1/E);
    check(root(Math.SQRT1_2,0,0,secondary),secondary?.25:.5);
    check(root(Math.exp(-PI/2),0,0,secondary),0,secondary?-1:1);
    assert.equal(root(0,0,0,secondary).status,'zero-target');
  }
  assert.equal(root(1,0,0,true).status,'no-companion');
  assert.equal(root(-1,0,0,true).status,'no-companion');
  check(root(-1,0,-1,true),-1);
  // Recover the original base after principal exponentiation on multiple lifts.
  for(let j=1;j<=5000;j++){
    const x=3*Math.sin(j),y=5*Math.cos(2.43*j);
    const k=AtlasComplexBase.logBase(x,y),u=TowerOrbit.sample(x,y,2);
    const lift=Math.round((x*k.im+y*k.re-u.phase)/(2*PI));
    const primary=root(u.re,u.im,lift),other=root(u.re,u.im,lift,true);
    assert.equal(primary.status,'ok');
    assert.ok([primary,other].some(v=>v.chart && Math.hypot(x-v.re,y-v.im)<2e-10));
  }
  const A=inverseChart(Tetration);
  for(const h of [-1.9,-1,0,.5,1,2,Math.PI])check(A(Tetration.evaluate(h,0).re,0),h);
  check(A(1,.5),.05677280697196,.46406031551699);
  assert.ok(!A(Tetration.fixedPoint.re,Tetration.fixedPoint.im).chart);
  const choices=[0,1].map(h=>inverseChart(Tetration,h)(-1,2.5));
  assert.ok(Math.abs(choices[0].re-choices[1].re)>4);
  for(const v of choices)check(Tetration.evaluate(v.re,v.im),-1,2.5);
  const s={fn:'sexp',br:E,bi:0,xr:1,xi:.5,zr:.5,zi:0,axis:'x',anchor:0};
  const half=await prepare(s);
  check(half(1,0),1.64635423375119);
  check(half(half(1,0).re,0),E);
  const first=half(1,.5);
  check(half(first.re,first.im),E*Math.cos(.5),E*Math.sin(.5));
  check((await prepare({...s,zi:.25}))(1,.5),1.373620332497,1.006492005124);
  const back=await prepare({...s,zr:-1});
  check(back(1,1),Math.log(2)/2,PI/4);
  assert.equal(back(0,0).status,'branch-cut');
  check((await prepare({...s,zr:0}))(-.3,-.1),-.3,-.1);
  check((await prepare({...s,zr:2,br:1}))(2,4),1);
  check((await prepare({...s,zr:1,br:-1}))(.5,0),0,1);
  assert.equal((await prepare({...s,br:1}))(1,0).status,'unit-base');
  for(const [br,bi] of [[E,0],[2,.25],[.8,.6],[0,1],[.5,0]]){
    const setup={...s,br,bi,zi:.25};
    const matrix=await AtlasBases.create(br,bi);
    const h=inverseChart(matrix)(1,.5);
    check(matrix.evaluate(h.re,h.im),1,.5,1e-7);
    const v=(await prepare(setup))(1,.5);
    check((await prepare({...setup,axis:'z'}))(.5,.25),v.re,v.im);
    check((await prepare({...setup,axis:'b'}))(br,bi),v.re,v.im,3e-5);
    for(let n=0;n<3;n++){
      const p=TowerOrbit.sample(br,bi,n);
      check((await prepare({...setup,zr:n,zi:0}))(1,0),p.re,p.im);
    }
  }
  const spec={width:19,height:13,xmin:-1,xmax:2,ymin:-1,ymax:1,
    adaptive:{mode:'contours',family:'both',quality:'draft',spacing:.25,pixelWidth:360,pixelHeight:240}};
  for(const operation of [{fn:'ssqrt',axis:'u',lift:0},{...s,fn:'slog'},s,{...s,axis:'z'},{...s,axis:'b',zr:2}]){
    let frames=0;
    const data=await BaseField.grid({...spec,operation},{onFrame:()=>frames++});
    assert.ok(data.chart.some(Boolean));assert.ok(frames>=1);
    assert.ok(data.center && data.cut && data.levels);
    if(operation.fn==='ssqrt')assert.ok(data.cut.some(Boolean));
  }
  console.log('Passed super-roots, 5000 round trips, inverse branches, arbitrary-input compositions and adaptive complex planes.');
}
verify().catch(e=>{console.error(e);process.exitCode=1;});
