/* Numerical base-e Kneser tetration, for classic scripts and Web Workers.
 * Method/coefficients: D. Kouznetsov, "Tetrational as special function" (2010),
 * https://mizugadro.mydns.jp/PAPERS/2010vladie.pdf (eqs. 10, 25, 29).
 * Full precision numerical tables: github.com/lukaszgryglicki/cpptet/blob/master/cpptet.cc
 */
(() => {
  'use strict';

  // Coefficients of T(z) - log(2+z) in powers of z/2, starting at degree 1.
  // Its constant is exactly 1-log(2), fixing T(0)=1.
  const zeroCoefficients = [
    1.1835347025166434, 1.5859328516067832, 1.3662926520767207, 1.3626460182398004,
    1.2173424668951542, 1.1098181608355953, 0.9667469297476985, 0.8408987259866844,
    0.7135321096680475, 0.6016854850400137, 0.4992857428144052, 0.41140086629121764,
    0.335061956651785, 0.27104779243942234, 0.21728554054610033, 0.17311050207880035,
    0.1369001603852657, 0.10765949732729711, 0.08413804539743193, 0.06542450487497341,
    0.05060001212013485, 0.038956554939778176, 0.02985084640296329, 0.02277908979501017,
    0.01730960309240667, 0.013103896155897679, 0.009882511307337628, 0.0074273593536727835,
    0.0055629642626372055, 0.0041533447810346335, 0.0030911615313784354, 0.0022938752966400865,
    0.0016972997639829565, 0.0012524588504163547, 0.0009217280909536855, 0.0006766115242963836,
    0.0004954412748534199, 0.0003619212858918152, 0.00026376927786672476, 0.0001918084004526757,
    0.00013917553105723647, 0.00010077412023867018, 0.00007281884753121133, 0.00005251474516228446,
    0.00003779882770351268, 0.00002715594536867241, 0.00001947408515177282, 0.00001394059355016322,
    0.00000996213949015693, 0.0000071071387229271, 0.00000506199803708578, 0.00000359960968975399,
    0.00000255569149787694, 0.00000181175810338313, 0.0000012824583153843, 9.0647322737496e-7,
    6.3980422418981e-7, 4.5095738191441e-7, 3.1741772125007e-7, 2.2312521183625e-7,
    1.5663840476155e-7, 1.098230101323e-7, 7.690305934973e-8, 5.378502675604e-8,
    3.757126131521e-8, 2.621429405247e-8, 1.826909956818e-8, 1.271754463425e-8,
    8.84310192977e-9, 6.14230041407e-9, 4.26177146865e-9, 2.95386817285e-9,
    2.04522503591e-9, 1.41464900426e-9, 9.7750884878e-10, 6.7478454029e-10,
    4.6535930671e-10, 3.2062550784e-10, 2.2069891976e-10, 1.5177557961e-10,
    1.0428189463e-10, 7.158597119e-11, 4.90980671e-11, 3.364531769e-11,
    2.303635851e-11, 1.575933679e-11, 1.077213757e-11, 7.35717912e-12,
    5.02077719e-12, 3.42362421e-12, 2.33271256e-12, 1.58818623e-12,
    1.08046566e-12, 7.3450488e-13, 4.9894945e-13, 3.3868911e-13,
    2.2973789e-13, 1.5572383e-13, 1.0548054e-13, 7.13984e-14
  ];
  // Real/imaginary coefficient pairs at 3i, in powers of (z-3i)/2.
  const upperCoefficients = [
    0.3709065890322851, 1.336821670788914, 0.036600965375984555, 0.13922215389950499,
    -0.16888431840641535, 0.0971853361962927, -0.1268131504868087, -0.11831628767028628,
    0.042358093103239264, -0.10520930088320722, 0.05848306393563178, -0.008102245244960804,
    0.023400316652948474, 0.018077770118203752, 0.003442609847013751, 0.018151037556359145,
    -0.008036958144416722, 0.009174284670349954, -0.007046955281687742, -0.0009395850672747269,
    -0.001846179630953055, -0.0032234258318167646, 0.0005406488544309739, -0.001896720610156055,
    0.0010224364808880675, -0.0005596865717924316, 0.0006471439639804875, 0.0002598066193582712,
    0.00010444455593372213, 0.00037199472598828116, -0.00011178535404343476, 0.00016786687552190863,
    -0.00010630158710808594, 0.00002072200033125881, -0.00005078098819110608, -0.00003575913005741248,
    -0.0000031474299869027, -0.00003523185937587781, 0.00001347661344130504, -0.00001333034137448205,
    0.00000980239082395275, 4.7607184151673e-7, 0.00000355493475454698, 0.00000389816212201278,
    -2.1552652645735e-7, 0.00000296273413237997, -0.0000013167390362782, 9.7381354534333e-7,
    -8.3401960806066e-7, -1.8663858711081e-7, -2.2869610981361e-7, -3.7497716770031e-7,
    5.372584613379e-8, -2.3060136585176e-7, 1.1406656653786e-7, -6.569510293486e-8,
    6.663595460757e-8, 2.326630571343e-8, 1.396786846375e-8, 3.315118300198e-8,
    -6.84890556421e-9, 1.713041981611e-8, -9.16619598268e-9, 4.03886083652e-9,
    -5.02933384276e-9, -2.22121299478e-9, -8.4484352792e-10, -2.73668661113e-9,
    7.0086729861e-10, -1.24687683156e-9, 7.055810171e-10, -2.1962577544e-10,
    3.5900951951e-10, 1.8774741308e-10, 5.248658571e-11, 2.1201177126e-10,
    -6.264758835e-11, 9.059171879e-11, -5.333473585e-11, 1.006078866e-11,
    -2.432138144e-11, -1.506937008e-11, -3.31880379e-12, -1.544700067e-11,
    5.0165257e-12, -6.58967459e-12, 4.01214135e-12, -3.6708383e-13,
    1.58629111e-12, 1.19885992e-12, 1.9668766e-13, 1.06532662e-12,
    -3.635573e-13, 4.7229527e-13, -2.9920206e-13, 1.251827e-14,
    -1.030555e-13, -9.571381e-14, -9.10369e-15, -7.08768e-14
  ];
  const Lr = 0.31813150520476413, Li = 1.3372357014306894;
  const Rr = 1.0779614375280, Ri = -0.94654096394782;
  const asymptoticCoefficients = [
    1, 0,
    -0.15131489715565174, -0.2967488367322413,
    -0.03697630940906762,  0.09873054431149697,
     0.02581159797314014, -0.017386962126530755,
    -0.0079444196,          0.00057925018
  ];

  function polynomial(x, y, terms, stride) {
    let re = 0, im = 0;
    for (let k = terms.length - stride; k >= 0; k -= stride) {
      const previousRe = re;
      re = previousRe * x - im * y + terms[k];
      im = im * x + previousRe * y + (stride === 2 ? terms[k + 1] : 0);
    }
    return [re, im];
  }

  // Complex log(1+z) with accurate behavior when z is close to zero.
  function log1p(x, y) {
    const real = Math.abs(x) < 0.5 && Math.abs(y) < 0.5
      ? 0.5 * Math.log1p(2 * x + x * x + y * y)
      : Math.log(Math.hypot(1 + x, y));
    return [real, Math.atan2(y, 1 + x)];
  }

  function centralMinusOne(x, y) {
    const a = x / 2, b = y / 2;
    const [pr, pi] = polynomial(a, b, zeroCoefficients, 1);
    const [lr, li] = log1p(a, b);
    return [lr + a * pr - b * pi, li + b * pr + a * pi];
  }

  function asymptotic(x, y) {
    const radius = Math.exp(Lr * x - Li * y + Rr);
    if (radius === 0) return [Lr, Li];
    const angle = Li * x + Lr * y + Ri;
    const a = radius * Math.cos(angle), b = radius * Math.sin(angle);
    let [pr, pi] = polynomial(a, b, asymptoticCoefficients, 2);
    const periodic = Math.exp(-2 * Math.PI * y);
    const c = periodic * Math.cos(2 * Math.PI * x);
    const d = periodic * Math.sin(2 * Math.PI * x);
    pr += 0.12233176 * c + 0.02366108 * d;
    pi += 0.12233176 * d - 0.02366108 * c;
    return [Lr + a * pr - b * pi, Li + a * pi + b * pr];
  }

  function failure(status) {
    return {re: NaN, im: NaN, phase: NaN, logAbs: NaN, unwrappedPhase: NaN, status};
  }

  // Let u = T(z−2), q = exp(u) and w = exp(q). For |q| ≤ 1/4,
  // log(w−1) = u + log(1 + q/2! + q²/3! + …) on a continuous sheet.
  // Keep u even when q underflows or the real part of w rounds to 1.
  function nearOne(value, x, y, logRadius, angle, sign = 1) {
    if (!(logRadius <= -2 * Math.LN2) || !Number.isFinite(logRadius) ||
        !Number.isFinite(angle) || !Number.isFinite(x) || !Number.isFinite(y)) return value;
    let re = 1, im = 0;
    for (let n = 13; n >= 3; n--) {
      const r = 1 + (x * re - y * im) / n;
      im = (x * im + y * re) / n;
      re = r;
    }
    const [dr, di] = log1p((x * re - y * im) / 2, (x * im + y * re) / 2);
    value.unitLogAbs = logRadius + dr;
    value.unitPhase = sign * (angle + di);
    value.exponentPhase = sign * angle;
    return value;
  }

  // If an earlier iterate was exp(u), its small displacement from 0
  // can reappear around 1, a, a^a, ... . For a fixed real base a > 1,
  // k = ln(a), update w = C + exp(D) without subtracting C from w.
  //   C' = exp(k C),  D' = k C + Log(exp(k exp(D)) − 1).
  // Only use the small-exponent series on its validated disk. The
  // ordinary iteration still supplies the value and its error checks.
  function towerOffset(out, k, seed) {
    let {logRadius, angle, count} = seed;
    const logK = Math.log(k);
    let center = 0, towerLog, inputPhase;
    const step = {};
    for (let j = 0; j < count; j++) {
      const logScale = logRadius + logK;
      if (!(logScale <= -2*Math.LN2) || !Number.isFinite(logScale) ||
          !(Math.abs(angle) < 4e12) || !Number.isFinite(center)) return out;
      const size = Math.exp(logScale);
      inputPhase = angle;
      nearOne(step, size*Math.cos(angle), size*Math.sin(angle), logScale, angle);
      towerLog = k*center;
      logRadius = towerLog + step.unitLogAbs;
      angle = step.unitPhase;
      center = Math.exp(towerLog);
    }
    if (Number.isFinite(towerLog) && Number.isFinite(logRadius)) {
      out.towerLog = towerLog;
      out.towerHeight = count - 1;
      out.offsetLogAbs = logRadius;
      out.offsetPhase = angle;
      out.offsetExponentPhase = inputPhase;
    }
    return out;
  }

  function solve(x, y, wantPolar) {
    if (!Number.isFinite(x) || !Number.isFinite(y) || Math.abs(x) > 1024) {
      return failure('unsupported');
    }
    if (x <= -2 && y === 0) return failure('branch-cut');
    const sign = y < 0 ? -1 : 1;
    const h = Math.abs(y);
    let steps = Math.floor(x + 0.5), re, im;
    if (h > 4.5) {
      // Keep the asymptotic expansion parameter at most exp(-5.2). Evaluating
      // it at the target where possible avoids losing a tiny perturbation by
      // rounding it to the exponential fixed point before multiple iterations.
      steps = Math.max(0, Math.ceil(x - (Li * h - Rr - 5.2) / Lr));
      [re, im] = asymptotic(x - steps, h);
    } else if (h > 1.5) {
      [re, im] = polynomial((x - steps) / 2, (h - 3) / 2, upperCoefficients, 2);
    } else {
      [re, im] = centralMinusOne(x - steps, h);
      if (steps < 0) {
        [re, im] = log1p(re, im);
        steps++;
      } else {
        re += 1;
      }
    }

    let finalExponent, unitLogRadius, unitAngle, seed;
    let error = 6e-15; // Local absolute uncertainty, propagated through exp.
    for (; steps < 0; steps++) {
      const angle = Math.atan2(im, re);
      re = Math.log(Math.hypot(re, im));
      im = angle;
    }
    for (; steps > 0; steps--) {
      // Large imaginary errors make the next phase indeterminate. This is
      // a rendering precision guard, not a singularity of the function.
      if (error > 1e-3 && h !== 0) return failure('unsupported');
      if (steps > 2 && re <= -2 * Math.LN2)
        seed = {logRadius:re, angle:sign*im, count:steps-1};
      if (steps === 2 && re <= -2 * Math.LN2) {
        unitLogRadius = re;
        unitAngle = im;
      }
      if (steps === 1) {
        const phase = Math.atan2(Math.sin(im), Math.cos(im));
        finalExponent={logAbs:re, phase:sign*phase, rawPhase:sign*im};
        if (unitLogRadius !== undefined) nearOne(finalExponent, re, im, unitLogRadius, unitAngle, sign);
        else if (seed) towerOffset(finalExponent, 1, seed);
        if(wantPolar)return {...finalExponent,unwrappedPhase:sign*im,status:'ok'};
      }
      const magnitude = Math.exp(re);
      if (!Number.isFinite(magnitude)) return failure('overflow');
      if (magnitude === 0 && steps === 1) return failure('overflow');
      error = magnitude * (error + 3 * Number.EPSILON);
      re = magnitude * Math.cos(im);
      im = magnitude * Math.sin(im);
    }
    im *= sign;
    if (!wantPolar) return {re, im, ...finalExponent, status: 'ok'};
    const phase = re === 0 && im === 0 ? NaN : Math.atan2(im, re);
    return {phase, logAbs: Math.log(Math.hypot(re, im)), unwrappedPhase: phase, status: 'ok'};
  }

  // Phase is in radians; logAbs = ln |T|. A zero has phase NaN and logAbs -∞.
  // Optional unitPhase and unitLogAbs describe the unwrapped arg and ln |T−1|.
  // exponentPhase is the unwrapped arg of the last exponent q in w = exp(q).
  // offsetPhase and offsetLogAbs describe T(z)−T(towerHeight).
  // offsetExponentPhase describes the angle before the last correction.
  globalThis.Tetration = Object.freeze({
    fixedPoint: Object.freeze({re:Lr, im:Li}),
    nearOne, towerOffset,
    evaluate: (x, y) => solve(x, y, false),
    polar: (x, y) => solve(x, y, true)
  });
})();
