/* Regression tests for the real-axis base chart selection.
   From the release root: node source/verify-continuity.cjs */
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const template = fs.readFileSync(path.join(__dirname, 'template.html'), 'utf8');
const scripts = Array.from(template.matchAll(/<script defer src="(assets\/[a-z0-9-]+\.js)"/g), m => m[1]);
const end = scripts.indexOf('assets/variable-base.js');
assert.ok(end >= 0, 'Expected the base dispatcher in the page');
for (const file of scripts.slice(0, end + 1)) require(path.join(__dirname, '..', file));

function result(model, x, y) {
  const value = model.evaluate(x, y);
  assert.equal(value.status, 'ok', 'Unable to evaluate height ' + x + ' + ' + y + 'i');
  assert.ok(Number.isFinite(value.re) && Number.isFinite(value.im));
  return value;
}

function distance(left, right) {
  return Math.hypot(left.re - right.re, left.im - right.im);
}

function exponentialStep(baseRe, baseIm, value) {
  const k = AtlasComplexBase.logBase(baseRe,baseIm);
  const r = Math.exp(k.re * value.re - k.im * value.im);
  const angle = k.im * value.re + k.re * value.im;
  return {re:r * Math.cos(angle), im:r * Math.sin(angle)};
}

async function verify() {
  const heights = [[0.5,0], [0.35,-0.4], [-1.5,0.125]];
  // Include a real chart with genuinely complex fractional values on the real height axis.
  for (const a of [0.5, Math.SQRT2, 2, Math.E]) {
    const reference = await AtlasBases.create(a,0);
    for (const b of [-1e-7,1e-7]) {
      const perturbed = await AtlasBases.create(a,b);
      for (const [x,y] of heights) {
        const actual = result(perturbed,x,y);
        const realBase = result(reference,x,y);
        const scale = Math.max(1,Math.hypot(realBase.re,realBase.im));
        assert.ok(distance(actual,realBase) < 8e-6*scale, 'Wrong limiting chart for ' + a + ' + ' + b + 'i');
        const advanced = result(perturbed,x+1,y);
        const expected = exponentialStep(a,b,actual);
        assert.ok(distance(advanced,expected) < 1e-7*Math.max(1,Math.hypot(expected.re,expected.im)),
          'Failed one-step recurrence after varying the base');
      }
    }
  }

  // The unit chart covers all heights, even where neighboring charts differ.
  const unit=await AtlasBases.create(1);
  for(const [x,y] of [[-4,0],[-2,.3],[-1,0],[.5,.7],[20,-3]]){
    assert.deepEqual(result(unit,x,y),{re:1,im:0,status:'ok'});
    assert.deepEqual(unit.polar(x,y),{phase:0,logAbs:0,unwrappedPhase:0,status:'ok'});
  }
  const eps=1e-8;
  for(const b of [-1,-.121,-.1,.1,.121,1]){
    const center=await AtlasBases.create(1,b),w=result(center,.5,.25);
    assert.equal(center.method,'continued-attracting');
    for(const a of [1-eps,1+eps]){
      const side=await AtlasBases.create(a,b);
      assert.ok(distance(result(side,.5,.25),w)<3*eps,'Artificial jump along Re λ = 1');
      assert.equal(result(side,-1,0).re,0);
    }
  }
  for(const b of [1e-12,-1e-22,1e-175,-1e-300]){
    const near=await AtlasBases.create(1,b),w=result(near,-.5,.25);
    assert.equal(near.method,'continued-attracting');
    assert.ok(distance(w,{re:1,im:0})<3*Math.sqrt(Math.abs(b)));
    const next=exponentialStep(1,b,result(near,-1.5,.25));
    assert.ok(distance(w,next)<2e-13);
    assert.equal(result(near,-1,0).re,0);
  }
  const nearNeutral=await AtlasBases.create(1,2);
  assert.equal(nearNeutral.method,'complex-repelling');
  assert.ok(nearNeutral.fallbackReason);
  assert.ok(distance(result(nearNeutral,1.5,0),exponentialStep(1,2,result(nearNeutral,.5,0)))<1e-10);

  // A genuine perturbation of the base also changes fractional-height values.
  // Compare its directional derivative against variations along the real axis.
  const a = 2, delta = 1e-4;
  const points = [[a + delta,0], [a - delta,0], [a,delta], [a,-delta]];
  const values = await Promise.all(points.map(async ([re,im]) => result(await AtlasBases.create(re,im),0.35,0.25)));
  const [right,left,up,down] = values;
  const dx = {re:(right.re-left.re)/(2*delta), im:(right.im-left.im)/(2*delta)};
  const dyOverI = {re:(up.im-down.im)/(2*delta), im:-(up.re-down.re)/(2*delta)};
  assert.ok(Math.hypot(dx.re,dx.im) > 0.1);
  assert.ok(distance(dx,dyOverI) < 5e-4, 'Two-sided complex base derivative');

  // Paulsen, “Tetration for complex bases” (2019), Table 1, Sheldon base.
  const sheldon = result(await AtlasBases.create(1.525982338517,0.0178411853321),0.5,0);
  assert.ok(distance(sheldon,{re:1.2917120821999289,im:0.007331110061961335}) < 1e-8,
    'Complex Kneser strip at a published fractional-height reference');

  const standard = result(await AtlasBases.create(2,1e-8),0.5,0);
  const alternate = result(await AtlasBases.createAlternate(2,1e-8),0.5,0);
  assert.ok(distance(standard,alternate) > 0.25, 'The alternate branch should remain separately selectable');
  const positive = result(await AtlasBases.create(2,delta),0.35,0.4);
  const negative = result(await AtlasBases.create(2,-delta),0.35,-0.4);
  assert.ok(distance(positive,{re:negative.re,im:-negative.im}) < 1e-7,
    'Joint conjugation for the real-symmetric chart at a = 2');
  console.log('Passed two-sided base-limit, unit-shift, branch, derivative and conjugation checks.');
}

verify().catch(error => {console.error(error); process.exitCode = 1;});
