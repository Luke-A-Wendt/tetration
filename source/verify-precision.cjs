/* Base-e contour regression. Run node source/verify-precision.cjs.

   Reference calculation in mpmath at 120 decimal digits, using the decimal
   coefficients of the finite central approximation in tetration.js:
     n = floor(Re z + 1/2), s = (z−n)/2
     u = 1 + log1p(s) + sum(c[j] * s**(j+1))
     repeat n−2 times: u = exp(u)
     q = exp(u), D = u + log(expm1(q)/q)
   Thus D is a continuous logarithm of T(z)−1 where |q| ≤ 1/4. Working
   precision does not imply 120 accurate digits in the coefficients.
   An independent Cauchy integral, kneser_numerics.Kneser(24, 800)(z−2),
   agreed with u to within 1.6e−9 in absolute value at these six points.
*/
'use strict';
const assert = require('node:assert/strict');
require('../assets/tetration.js');
const {evaluate, polar, nearOne} = globalThis.Tetration;

const points = [
  // x, y, Re D, Im D. The first point needs the nonlinear correction.
  [4.5, .207, -1.90798640259227, 117.230009863398],
  [4.6, .300, -127.400067683161, 54.6144619611982],
  [4.6, .400, -66.3916445743508, -7.27357778449582],
  [4.9432, .35103, -30.6252636035865, 628.374987572667],
  [4.8, .150, -3884.85470141280, 1205.60328633414],
  [4.9, .100, -53735.7143966021, 17045.0911140031]
];
for (const [x, y, logAbs, angle] of points) {
  for (const sign of [1, -1]) {
    const w = evaluate(x, sign*y);
    const p = polar(x, sign*y);
    assert.equal(w.status, 'ok');
    assert.equal(p.status, 'ok');
    assert.equal(w.unitLogAbs, p.unitLogAbs);
    assert.equal(w.unitPhase, p.unitPhase);
    assert.equal(w.exponentPhase, p.exponentPhase);
    assert.ok(Math.abs(p.exponentPhase - evaluate(x-2, sign*y).im) < 1e-9);
    const error = Math.hypot(p.unitLogAbs-logAbs, p.unitPhase-sign*angle);
    assert.ok(error < 1e-10 + 1e-13*Math.hypot(logAbs, angle), `D error at (${x}, ${sign*y}): ${error}`);
    if (logAbs < -750) {
      assert.equal(w.re, 1);
      assert.equal(Math.abs(w.im), 0);
      assert.ok(Number.isFinite(w.unitLogAbs) && Number.isFinite(w.unitPhase));
    }
  }
}

// Test the shared correction where its contribution is largest, including
// a full extra turn in the continuous argument of the final exponent q.
const turn = 2.5*Math.PI;
const corrected = nearOne({}, 0, .25, Math.log(.25), turn);
assert.equal(corrected.exponentPhase, turn);
assert.ok(Math.abs(corrected.unitPhase - (turn+.125)) < 1e-14);
assert.ok(Math.abs(corrected.unitLogAbs - Math.log(2*Math.sin(.125))) < 1e-14);
assert.deepEqual(nearOne({}, 0, .26, Math.log(.26), turn), {});
assert.deepEqual(nearOne({}, 0, 0, -1000, NaN), {});

// |T| = 1 uses Re q = 0. Re T = 1 uses Re(exp(q)−1) = 0.
// The two curves are close enough to confuse without the correction.
const circle = polar(4.5, .2124807346848360);
const vertical = polar(4.5, .2124831939100648);
assert.ok(Math.abs(circle.exponentPhase - 73*Math.PI/2) < 1e-10);
assert.ok(Math.abs(vertical.unitPhase - 73*Math.PI/2) < 1e-10);
assert.ok(circle.unitPhase - vertical.unitPhase > 1e-3);
assert.ok(Math.abs(polar(4.5, .2092414934065569).exponentPhase - 37*Math.PI) < 1e-10);

// Solve Im D = kπ/2. Odd k gives Re T = 1 and even k gives Im T = 0.
// Reference roots obtained using mpmath.findroot on the expression above.
const crossings = [
  [4.6, .30237880049296785, 33],
  [4.6, .30102552617602312, 34],
  [4.601091761476249, .4, -5],
  [4.598109432398623, .4, -4],
  [4.9432, .3511323520929768, 399],
  [4.9432, .3510335465113295, 400],
  [4.8, .15001052766775067, 767],
  [4.8, .14998992267759337, 768]
];
for (const [x, y, k] of crossings) {
  const residual = (dx, dy) => polar(x+dx, y+dy).unitPhase - k*Math.PI/2;
  assert.ok(Math.abs(residual(0, 0)) < 1e-8, `Missed crossing k=${k}`);
  const dx = y === .4 ? 1e-7 : 0, dy = dx ? 0 : 1e-7;
  assert.ok(residual(-dx, -dy)*residual(dx, dy) < 0, `No sign change at k=${k}`);
}

// The propagated phase error on these nonreal inputs exceeds the solver's
// tolerance. Do not return an apparent unit contour from an unreliable phase.
for (const [x, y] of [[4.6, .1], [4.8, .4], [4.9, .35]]) {
  for (const solve of [evaluate, polar]) {
    const p = solve(x, y);
    assert.equal(p.status, 'unsupported');
    assert.ok(!Number.isFinite(p.unitPhase));
  }
}
// Higher tower centers. At 160 decimal digits, starting with U = T(z−h−2)
// in the finite strip model, repeat h+1 times:
//   q = exp(U), U ← U+C+log(expm1(q)/q), C ← exp(C), starting with C=0.
// The first case is large enough to detect a missing nonlinear correction.
for(const [x,y,h,logAbs,angle] of [
  [10.86,1.36,2,-2.694081547132109,50.20368381744825],
  [11,1.4,2,-73.02396274961094,42.22503235758714],
  [11.1,1.4,2,-141.35295661124436,-46.59176518958603],
  [11.22,1.25,2,-2160.472630331098,-1007.3202848789736],
  [11.25,1.65,1,-981.1565565150619,1548.0470836521613]
]){
  for(const sign of [-1,1]){
    const p=polar(x,sign*y),w=evaluate(x,sign*y);
    assert.equal(p.status,'ok');
    assert.equal(p.towerHeight,h);
    assert.equal(p.towerLog,h===1?1:Math.E);
    assert.equal(w.offsetPhase,p.offsetPhase);
    assert.equal(w.offsetLogAbs,p.offsetLogAbs);
    assert.ok(Math.hypot(p.offsetLogAbs-logAbs,p.offsetPhase-sign*angle)<1e-9);
    if(logAbs < -750)assert.equal(Math.abs(w.im),0);
  }
}

// Independent roots of Im T(z−h−2) = kπ, from the same high-precision model.
for(const [x,y,h,k] of [
  [11,1.4019938211670941,2,13],
  [11.100321686586634,1.4,2,-15],
  [11.220027444137765,1.25,2,-321],
  [10.9,1.2999988716189979,1,-172],
  [11.45005605917778,1.4,2,-36]
]){
  const p=polar(x,y);
  assert.equal(p.towerHeight,h);
  assert.ok(Math.abs(p.offsetPhase-k*Math.PI)<1e-8);
  assert.ok(Math.abs(p.offsetExponentPhase-k*Math.PI)<1e-8);
  const residual=(a,b)=>polar(a,b).offsetPhase-k*Math.PI;
  const e=1e-8;
  assert.ok(residual(x+e,y)*residual(x-e,y)<0 || residual(x,y+e)*residual(x,y-e)<0);
}

const k=Math.LN2,seed={logRadius:-3,angle:24.8,count:3};
const d=Tetration.towerOffset({},k,seed);
let x=Math.exp(-3)*Math.cos(seed.angle),y=Math.exp(-3)*Math.sin(seed.angle);
for(let j=0;j<3;j++)[x,y]=[Math.exp(k*x)*Math.cos(k*y),Math.exp(k*x)*Math.sin(k*y)];
const r=Math.exp(d.offsetLogAbs);
assert.equal(d.towerHeight,2);
assert.equal(d.towerLog,Math.log(4));
assert.ok(Math.hypot(4+r*Math.cos(d.offsetPhase)-x,r*Math.sin(d.offsetPhase)-y)<1e-14);
assert.deepEqual(Tetration.towerOffset({},1,{...seed,logRadius:1}),{});
assert.deepEqual(Tetration.towerOffset({},1,{...seed,angle:1e13}),{});
console.log('Passed tower offsets, conjugates, underflow, 13 contour crossings and phase guards.');
