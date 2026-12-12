/* Attracting-fixed-point regular tetration for a positive real base.
 * q = (ln a)(w-c), c = a^c, λ = c ln a. The inverse Koenigs
 * series P satisfies P(λt) = λ expm1(P(t)), P'(0)=1.
 * For λ<0 use Log λ = ln|λ| + iπ. Principal inverse logarithms
 * continue the germ to its slit height chart.
 */
(() => {
  'use strict';
  const lower = Math.exp(-Math.E), upper = Math.exp(1 / Math.E);
  const pi = Math.PI, tau = 2 * pi;
  const unavailable = status => ({re:NaN, im:NaN, logAbs:NaN, phase:NaN, unwrappedPhase:NaN, status});

  // λ exp(-λ)=k is strictly increasing for -1<λ<1.
  function multiplier(k) {
    let low = k < 0 ? -1 : 0, high = k < 0 ? 0 : 1;
    for (let i = 0; i < 110; i++) {
      const mid = (low + high) / 2;
      if (mid === low || mid === high) break;
      if (mid * Math.exp(-mid) < k) low = mid;
      else high = mid;
    }
    return (low + high) / 2;
  }

  function polynomial(coefficients, x) {
    let value = 0, derivative = 0;
    for (let j = coefficients.length - 1; j >= 1; j--) {
      derivative = derivative * x + value;
      value = value * x + coefficients[j];
    }
    return [x * value, value + x * derivative];
  }

  // Power-of-two blocks accelerate short displacements close to a neutral
  // multiplier. Each block is a Taylor expansion of the actual iterate,
  // obtained by polynomial composition with itself at a smaller radius.
  function iterationBlocks(lambda, inverse) {
    if (Math.abs(lambda) < .96) return [];
    const degree = 24, blocks = [];
    const baseRadius = lambda > 0 ? .36 : .48;
    let series = new Float64Array(degree + 1);
    series[1] = inverse ? 1/lambda : lambda;
    for (let j = 2; j <= degree; j++) {
      series[j] = inverse ? series[j-1] * (-baseRadius / lambda) * (j-1)/j
                          : series[j-1] * baseRadius / j;
    }
    const logRate = -Math.log(Math.abs(lambda));
    let radius = baseRadius;
    for (let steps = 1; steps <= 0x40000000 && steps * logRate < .45; steps *= 2) {
      blocks.push({steps, radius, series});
      // The first nonlinear drift is quadratic near +1. Near −1 a
      // pair of steps cancels its quadratic term in the neutral limit.
      const ratio = lambda > 0 ? .5 : Math.SQRT1_2;
      const inner = series.map((c,j) => c * ratio**j);
      const next = new Float64Array(degree+1);
      let power = inner;
      for (let n=1; n<=degree; n++) {
        for (let j=n; j<=degree; j++) next[j] += series[n] * power[j] / ratio;
        const product = new Float64Array(degree+1);
        for (let j=n; j<degree; j++)
          for (let h=1; h<=degree-j; h++) product[j+h] += power[j] * inner[h];
        power = product;
      }
      series = next; radius *= ratio;
    }
    // A single logarithm or exponential is faster than a small block.
    return blocks.filter(b => b.steps>=16).reverse();
  }

  function complexPolynomial(coeff, re, im) {
    let a = coeff[coeff.length-1], b = 0;
    for (let j=coeff.length-2; j>=1; j--) {
      const value = a*re - b*im + coeff[j];
      b = a*im + b*re; a = value;
    }
    return [a*re - b*im, a*im + b*re];
  }

  function regularBase(a) {
    if (!(lower < a && a < upper && a !== 1)) throw RangeError('Base outside the open attracting regimes');
    const k = Math.log(a), lambda = multiplier(k), c = Math.exp(lambda);
    const logLambda = Math.log(Math.abs(lambda)), angleLambda = lambda < 0 ? pi : 0;
    // Scaling keeps the coefficients well conditioned near either neutral endpoint.
    const scale = lambda > 0 ? 1 - lambda : Math.sqrt(1 + lambda);
    const nTerms = 30, coeff = new Float64Array(nTerms + 1);
    const exponential = new Float64Array(nTerms + 1);
    coeff[1] = 1; exponential[1] = scale;
    for (let n = 2; n <= nTerms; n++) {
      let sum = 0;
      for (let j = 1; j < n; j++) sum += j * coeff[j] * exponential[n - j];
      const signedPower = lambda < 0 && (n - 1) % 2 === 1 ? -1 : 1;
      const power = signedPower * Math.exp((n - 1) * logLambda);
      const denominator = signedPower === 1 ? Math.expm1((n - 1) * logLambda) : power - 1;
      coeff[n] = (sum / n) / denominator;
      exponential[n] = scale * coeff[n] * power;
    }
    // Compute the normalization in the local chart from a real orbit, then
    // undo its multiplier in logarithmic coordinates. This avoids subtraction
    // of two almost equal iterates in ordinary w coordinates.
    const forward = iterationBlocks(lambda, false), backward = iterationBlocks(lambda, true);
    let q = -k * Math.expm1(lambda), n = 0, passes = 0;
    while (Math.abs(q) > .16 * scale && passes++ < 120000) {
      const block = forward.find(b => Math.abs(q) < b.radius);
      if (block) {
        q = block.radius * polynomial(block.series,q/block.radius)[0]; n += block.steps;
      } else { q = lambda * Math.expm1(q); n++; }
    }
    const normalizationReached = Math.abs(q) <= .16 * scale;
    const target = q / scale;
    let s = target;
    for (let j = 0; j < 7; j++) {
      const [value, slope] = polynomial(coeff, s);
      const step = (value - target) / slope;
      s -= step;
      if (Math.abs(step) < 2e-16 * Math.abs(s)) break;
    }
    let logSeed = Math.log(Math.abs(s)) - n * logLambda;
    // q at height zero is always negative. The series argument is measured
    // in units of 'scale'; sign is retained separately from its logarithm.
    let validSeed = normalizationReached && Number.isFinite(logSeed) && Math.abs(s) <= .22;
    // With λ near ±1, inverse iteration can amplify rounding at the
    // normalization point. Refine its logarithmic radius using the original
    // condition q(0)=k(1−c) and the derivative of the same inverse sequence.
    function checkNormalization(logRadius) {
      let remaining = Math.max(0, Math.ceil((Math.log(.22)-logRadius)/logLambda));
      if (remaining>2**42) return null;
      const t = -Math.exp(logRadius+remaining*logLambda)*(lambda<0 && remaining%2 ? -1 : 1);
      const [p, derivative] = polynomial(coeff,t);
      let w = p*scale, slope = t*derivative*scale, iterations=0;
      while (remaining>0) {
        if (++iterations>8192) return null;
        const block = backward.find(b=>b.steps<=remaining && Math.abs(w)<b.radius);
        if (block) {
          const [value,d] = polynomial(block.series,w/block.radius);
          slope *= d; w=value*block.radius; remaining -= block.steps;
        } else {
          slope /= lambda+w;
          w = Math.log1p(w/lambda); remaining--;
        }
      }
      return [w,slope];
    }
    if (validSeed && Math.abs(lambda) > .96) {
      const desired = -k*Math.expm1(lambda);
      for (let j=0; j<5; j++) {
        const fit = checkNormalization(logSeed);
        if (!fit || !Number.isFinite(fit[0]) || !Number.isFinite(fit[1])) { validSeed=false; break; }
        const error = Math.abs((fit[0]-desired)/k);
        if (error < 2e-11) break;
        if (j===4) {validSeed=error<1e-6; break;}
        const corrected=logSeed-(fit[0]-desired)/fit[1];
        if (corrected===logSeed) {validSeed=error<1e-6; break;}
        logSeed=corrected;
      }
    }
    const coord = (x, y) => [logLambda * x - angleLambda * y, angleLambda * x + logLambda * y];

    // The first logarithmic singularity is at t=λ^(-2), t=exp(z Log λ).
    // For λ<0 its pullback also produces a cut along the opposite ray.
    function crossedRay(u, v, U, V, origin, minRadius) {
      // Clip to the half-line on which the log-radius exceeds the threshold.
      if (Math.max(u, U) + 2e-13 < minRadius) return false;
      if (Math.min(u, U) < minRadius && u !== U) {
        const p = Math.max(0, Math.min(1, (minRadius - u) / (U - u)));
        if (u < U) v += p * (V - v);
        else V = v + p * (V - v);
      }
      const tolerance = 8 * Number.EPSILON * Math.max(1, Math.abs(v), Math.abs(V));
      return Math.ceil((Math.min(v, V) - origin - tolerance) / tau) <=
             Math.floor((Math.max(v, V) - origin + tolerance) / tau);
    }
    function crossesCut(x, y, X, Y) {
      const [u, v] = coord(x, y), [U, V] = coord(X, Y);
      return crossedRay(u,v,U,V,0,-2*logLambda) ||
        (lambda < 0 && crossedRay(u,v,U,V,pi,-3*logLambda));
    }

    function pack(re, im, polar) {
      if (!Number.isFinite(re) || !Number.isFinite(im)) return unavailable('unsupported');
      if (!polar) return {re, im, status:'ok'};
      const phase = re === 0 && im === 0 ? NaN : Math.atan2(im, re);
      return {logAbs:Math.log(Math.hypot(re, im)), phase, unwrappedPhase:phase, status:'ok'};
    }

    function solve(x, y, polar) {
      if (!Number.isFinite(x) || !Number.isFinite(y) || Math.abs(x) > 1024 || Math.abs(y) > 1e5) return unavailable('unsupported');
      if (y === 0 && Number.isInteger(x) && x >= -1) {
        let w = x === -1 ? 0 : 1;
        for (let j = 0; j < x; j++) w = Math.exp(k * w);
        return pack(w, 0, polar);
      }
      const u = logLambda * x - angleLambda * y, v = angleLambda * x + logLambda * y;
      if (crossedRay(u,v,u,v,0,-2*logLambda) || (lambda < 0 && crossedRay(u,v,u,v,pi,-3*logLambda))) return unavailable('branch-cut');
      if (!validSeed) return unavailable('unsupported');
      const logRadius = logSeed + u;
      const shifts = Math.max(0, Math.ceil((Math.log(.22) - logRadius) / logLambda));
      if (shifts > 2**42) return unavailable('unsupported');
      const radius = -Math.exp(logRadius + shifts * logLambda) * (lambda < 0 && shifts % 2 ? -1 : 1);
      const tRe = radius * Math.cos(v), tIm = radius * Math.sin(v);
      let [re, im] = complexPolynomial(coeff, tRe, tIm);
      re *= scale; im *= scale;
      // Each step reverses q→λ expm1(q). A complex log1p avoids the
      // catastrophic loss of very small displacements near the fixed point.
      let remaining = shifts, iterations = 0;
      while (remaining > 0) {
        if (++iterations > 8192) return unavailable('unsupported');
        if (backward.length && remaining >= 16) {
          const size = Math.hypot(re,im);
          const block = backward.find(b => b.steps<=remaining && size<b.radius);
          if (block) {
            [re, im] = complexPolynomial(block.series,re/block.radius,im/block.radius);
            re *= block.radius; im *= block.radius; remaining -= block.steps;
            continue;
          }
        }
        remaining--;
        const a = re / lambda, b = im / lambda;
        const magnitude = Math.hypot(1 + a, b);
        if (magnitude < 8e-12) return unavailable('unsupported');
        re = Math.abs(a) < .4 && Math.abs(b) < .4
          ? .5 * Math.log1p(2*a + a*a + b*b) : Math.log(magnitude);
        im = Math.atan2(b, 1 + a);
      }
      return pack(c + re / k, im / k, polar);
    }

    return Object.freeze({
      a, fixedPoint:c, multiplier:lambda, normalized:validSeed,
      evaluate:(x,y) => solve(x,y,false), polar:(x,y) => solve(x,y,true),
      crossesCut
    });
  }
  globalThis.AtlasRegularBase = Object.freeze({create:regularBase});
})();
