/* Contour spacing is chosen from output values, independently of grid density. */
'use strict';
const assert=require('node:assert/strict');
for(const file of ['tetration','regular-base','neutral-base','outer-base','complex-base',
  'continued-regular','kneser-parameter','variable-base','tower-orbit','base-field-anchors',
  'contour-levels','base-field-engine'])require('../assets/'+file+'.js');
const {plan}=TetrationLevels;
const line=fn=>Float64Array.from({length:101},(_,i)=>fn(i/100));
const phase={mode:'phase-contours',angles:12};
const mag={mode:'magnitude-contours',magRatio:2};

function verifyLevels(){
  const close=TetrationLevels.axis(-1.8750005,-1.8749995,1e-7,'Re λ');
  assert.equal(close.title,'(Re λ + 1.875) × 10⁷');
  assert.equal(new Set(close.ticks.map(t=>t.label)).size,close.ticks.length);
  assert.equal(close.ticks[5].label,'0');
  assert.equal(TetrationLevels.axis(-4,4,1,'Re z').ticks[3].label,'−1');
  const unwrap=line(t=>(t-.5)/100);
  const acrossCut=unwrap.map(a=>Math.atan2(-Math.sin(a),-Math.cos(a)));
  const rays=plan({phase:acrossCut},phase).angles;
  assert.equal(rays,plan({phase:unwrap},phase).angles);
  assert.ok(rays>12 && Number.isInteger(rays/12));

  const hugeAngles={phase:unwrap,rawPhase:line(t=>1e12+t*.01)};
  assert.equal(plan(hugeAngles,phase).changed,false);

  const small={re:line(t=>50+t*.001),im:line(t=>-50+t*.001)};
  const fixed=[-.125,0,.125];
  const manual=plan(small,{autoLevels:false,cartLevels:fixed,spacing:.125});
  assert.deepEqual(manual.cartLevels,fixed);
  assert.equal(manual.spacing,.125);
  const auto=plan(small);
  assert.ok(auto.cartLevels.length<64);
  assert.ok(auto.spacing<.001);
  for(const v of [-50,50])assert.ok(auto.cartLevels.filter(x=>x>=v&&x<=v+.001).length>=7);

  // Ignore invalid samples, near-constant solver noise, and isolated outliers.
  const constant=line(t=>1+t*Number.EPSILON);
  for(const cfg of [{},phase,mag]){
    assert.equal(plan({re:constant,im:constant,phase:constant,logAbs:constant},cfg).changed,false);
  }
  const data=line(t=>1e8+t);
  const before=plan({logAbs:data},mag);
  data[0]=NaN;data[1]=1e300;
  const after=plan({logAbs:data},mag);
  assert.ok(after.changed && Number.isSafeInteger(after.magFirst) && after.magLast-after.magFirst<32);
  assert.equal(after.logRatio,before.logRatio);
  assert.equal(plan({logAbs:data,chart:new Uint8Array(data.length)},mag).changed,false);
}

async function verifyWindows(){
  const root={width:41,height:27,zRe:1.31611570,zIm:.82933895,levelConfig:mag};
  const zoomed=await BaseField.raster({...root,xmin:-2.611,xmax:-1.139,ymin:.242,ymax:1.224});
  const wide=await BaseField.raster({...root,xmin:-.95,xmax:1.23,ymin:-1.03,ymax:.43});
  assert.equal(wide.levels.changed,false);
  const {logRatio,magFirst,magLast}=zoomed.levels;
  const low=Math.min(...zoomed.logAbs),high=Math.max(...zoomed.logAbs);
  const count=step=>Math.floor(high/step)-Math.floor(low/step);
  assert.equal(count(Math.LN2),2);
  assert.ok(count(logRatio)>=8 && magFirst*logRatio<=low && magLast*logRatio>=high);
  assert.ok(Number.isInteger(Math.LN2/logRatio));

  const h={width:25,height:17,slice:'height',base:Math.E,levelConfig:{mode:'contours',spacing:.1}};
  const near=await BaseField.raster({...h,xmin:.124,xmax:.125,ymin:.211,ymax:.212});
  assert.ok(near.levels.changed && near.levels.spacing<.001);
  const flat=await BaseField.raster({...h,base:1,xmin:-2,xmax:1,ymin:-1,ymax:1});
  assert.equal(flat.levels.changed,false);
}
verifyLevels();
verifyWindows().then(()=>console.log('Passed both contour windows, wrapped phases, constant fields and manual spacing.'))
  .catch(error=>{console.error(error);process.exitCode=1;});
