/* From the release root: node source/verify-bases.cjs */
'use strict';
const assert = require('node:assert/strict');
for (const name of ['tetration', 'regular-base', 'neutral-base', 'outer-base', 'complex-base', 'continued-regular', 'kneser-parameter', 'variable-base'])
  require('../assets/' + name + '.js');

async function verify() {
  const {lower,upper,create,realLimit} = globalThis.AtlasBases;
  assert.equal(realLimit(lower), 1 / Math.E);
  assert.equal(realLimit(upper), Math.E);
  assert.equal(realLimit(Math.E), null);
  assert.equal(realLimit(0.05), null);
  assert(Math.abs(realLimit(Math.SQRT2) - 2) < 1e-14);

  // Independent high-precision reference values at height 1/2.
  for (const [a, re, im] of [[0.5, 0.629786228396125, 0.217861863125084],
                             [Math.SQRT2, 1.243621627668522, 0],
                             [upper, 1.257153075054171, 0]]) {
    const t = (await create(a)).evaluate(0.5, 0);
    assert.equal(t.status, 'ok');
    assert(Math.hypot(t.re-re,t.im-im) < 2e-11, 'Half-height reference at base ' + a);
  }
  for (const a of [0.05,lower,0.5,1,Math.SQRT2,upper,1.5,2,Math.E,10]) {
    const f = await create(a), k = Math.log(a);
    const t = f.evaluate(0.25,0.2), next = f.evaluate(1.25,0.2);
    assert.equal(t.status, 'ok');
    assert.equal(next.status, 'ok');
    const r = Math.exp(k*t.re), angle=k*t.im;
    assert(Math.hypot(next.re-r*Math.cos(angle), next.im-r*Math.sin(angle)) < 1e-7*Math.max(1,r),
      'Unit-shift recurrence at base ' + a);
  }
  // Exercise the real-base animation handoffs, including adjacent floats.
  for(const offset of [-1.01e-7,-1e-7,-Number.EPSILON,0,Number.EPSILON,.0001,.003,.011999,.012]){
    const a=upper+offset,chart=await create(a);
    for(const [x,y] of [[0,0],[.25,.3],[-.8,1],[.49,3],[-1.6,-.4]]){
      const w=chart.evaluate(x,y),v=chart.evaluate(x+1,y),p=chart.polar(x,y);
      assert.equal(w.status,'ok','value at '+[offset,x,y]);
      assert.equal(v.status,'ok');
      assert.equal(p.status,'ok');
      const r=Math.exp(Math.log(a)*w.re),theta=Math.log(a)*w.im;
      assert(Math.hypot(v.re-r*Math.cos(theta),v.im-r*Math.sin(theta))<3e-6);
      assert(Math.abs(p.logAbs-Math.log(Math.hypot(w.re,w.im)))<3e-7);
      if(x===0)assert.equal(w.re,1);
    }
    const left=chart.evaluate(.5-1e-8,.8),right=chart.evaluate(.5+1e-8,.8);
    assert(Math.hypot(left.re-right.re,left.im-right.im)<1e-5,'strip seam at '+offset);
  }
  const overlap=upper+.01,bridge=await create(overlap),direct=await AtlasOuterBase.create(overlap);
  for(const y of [0,.5,1,3]){
    const w=bridge.evaluate(.25,y),ref=direct.evaluate(.25,y);
    assert(Math.hypot(w.re-ref.re,w.im-ref.im)<2e-4,'independent strip comparison');
  }
  const imaginary=await create(0,1);
  const second=imaginary.evaluate(2,0);
  assert.equal(second.status,'ok');
  assert(Math.hypot(second.re-Math.exp(-Math.PI/2),second.im)<2e-14);
  const half=imaginary.evaluate(.5,0);
  assert(Math.hypot(half.re+.15172021246,half.im+.33904791322)<3e-10);
  const positive=imaginary.evaluate(.25,.5);
  const conjugate=(await create(0,-1)).evaluate(.25,-.5);
  assert(Math.hypot(positive.re-conjugate.re,positive.im+conjugate.im)<1e-11);
  assert(AtlasBases.orbitData(-1,0,100).points.slice(1).every(w=>w.re===-1 && w.im===0));
  assert.throws(()=>AtlasBases.describe(0,0),RangeError);
  console.log('Passed real and complex convergence, fractional-height, branch and recurrence checks.');
}
verify().catch(e => {console.error(e);process.exitCode=1;});
