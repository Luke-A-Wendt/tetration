/* Complex and positive real bases. The dynamics of the integer orbit and the selected
   analytic continuation in height are separate pieces of information. */
(() => {
  'use strict';
  const lower = Math.exp(-Math.E);
  const upper = Math.exp(1 / Math.E);
  const models = new Map();
  const building = new Map();

  function checkBase(a,b=0) {
    if (!Number.isFinite(a) || !Number.isFinite(b) || (a === 0 && b === 0))
      throw new RangeError('Enter a nonzero base with two finite components.');
  }

  // Solve lambda exp(-lambda) = ln a on the branch -1 <= lambda <= 1.
  function realLimit(a,b=0) {
    if (b !== 0 || !Number.isFinite(a) || a < lower || a > upper) return null;
    if (a === lower) return 1 / Math.E;
    if (a === upper) return Math.E;
    if (a === 1) return 1;
    const k = Math.log(a);
    let left = a < 1 ? -1 : 0, right = a < 1 ? 0 : 1;
    for (let j = 0; j < 60; j++) {
      const lambda = (left + right) / 2;
      if (lambda * Math.exp(-lambda) < k) left = lambda;
      else right = lambda;
    }
    return Math.exp((left + right) / 2);
  }

  // The boundary of k = lambda exp(-lambda), |lambda| < 1, has polar
  // angle t - sin t and radius exp(-cos t). Check in the log-base plane.
  function inAttractingRegion(k) {
    const angle = Math.abs(Math.atan2(k.im,k.re));
    let lo = 0, hi = Math.PI;
    for (let i = 0; i < 58; i++) {
      const t = (lo + hi) / 2;
      const boundaryAngle = t<1e-3 ? t*t*t*(1/6-t*t/120) : t-Math.sin(t);
      if (boundaryAngle < angle) lo = t; else hi = t;
    }
    return Math.log(Math.hypot(k.re,k.im)) + Math.cos((lo+hi)/2) < -2e-13;
  }

  // Continue the attracting multiplier from k=0, then verify the equation.
  function attractingLimit(k) {
    let u=0,v=0;
    for (let j=1; j<=12; j++) {
      const kr=k.re*j/12, ki=k.im*j/12;
      for (let i=0; i<20; i++) {
        const mag=Math.exp(u), c=mag*Math.cos(v), s=mag*Math.sin(v);
        const wr=kr*c-ki*s, wi=kr*s+ki*c;
        const fr=u-wr, fi=v-wi, dr=1-wr, di=-wi, den=dr*dr+di*di;
        if(Math.hypot(fr,fi)<2e-15)break;
        u-=(fr*dr+fi*di)/den;
        v-=(fi*dr-fr*di)/den;
      }
    }
    const q={re:Math.exp(u)*Math.cos(v),im:Math.exp(u)*Math.sin(v)};
    const residual=Math.hypot(u-(k.re*q.re-k.im*q.im),v-(k.im*q.re+k.re*q.im));
    return Math.hypot(u,v)<1 && residual<1e-12 ? q : null;
  }

  function describe(a,b=0) {
    checkBase(a,b);
    if (b!==0 || a<0) {
      const k=AtlasComplexBase.logBase(a,b);
      // On the vertical through the upper cusp, 1−|lambda| has a positive
      // leading term of order sqrt(|b|). At the lower endpoint,
      // 1−|lambda|² ~ (4e−5)/(8e²) (b/a)². Either signal may round away
      // in the generic boundary comparison for very small nonzero b.
      const endpointInterior=(a===upper||a===lower)&&b!==0&&Math.abs(b)<1e-7*a;
      const inside=inAttractingRegion(k)||endpointInterior, terminating=a===-1 && b===0;
      const nearby=(a>lower&&a<=upper)||(a>0&&a<=lower&&Math.abs(b)<=.12*a);
      const q=inside && nearby && globalThis.AtlasContinuedRegular
        ? AtlasContinuedRegular.fixedPoint(a,b)
        : inside?attractingLimit(k):terminating?{re:-1,im:0}:null;
      const convergence=inside?'Integer towers converge to an attracting fixed point.':
        terminating?'The integer orbit reaches −1 at height one and stays there.':
        'The attracting-region test does not establish a finite tower limit here.';
      const info={base:a,baseIm:b,branch:'complex',label:'Complex repelling chart · hemisphere itinerary',
        convergence,limit:null,complexLimit:q,converges:inside||terminating?true:null,
        cut:false,realSymmetry:false,upperFixed:null,lowerFixed:null};
      if(nearby && b!==0) {
        if(a<=lower)return {...info,branch:'complex-repelling-matched',label:'Upper repelling itinerary continued from the real base'};
        if(a===upper && Math.abs(b)<=1e-6)
          return {...info,branch:'complex-parabolic',label:'Parabolic base limit · local parameter approximation',cut:true};
        if(inside || (Math.abs(b)<1e-7 && a>lower))
          return {...info,branch:'complex-attracting',label:'Attracting chart · normalized at height zero'};
      }
      const strip=globalThis.AtlasKneserParameter;
      if(strip?.supports(a,b)) {
        // A failed fixed-point solve affects the figure, not the validity of
        // the input base. The model builder reports its numerical diagnosis.
        let pair;
        try{pair=strip.fixedPair(a,b);}catch{pair=null;}
        return {...info,branch:'complex-strip',label:'Two-fixed-point strip continued from the real base',
          cut:true,upperFixed:pair?.upper??null,lowerFixed:pair?.lower??null};
      }
      return info;
    }
    const limit = realLimit(a), fixed = a > upper ? globalThis.AtlasOuterBase.closestFixed(a) : null;
    let branch, label, convergence;
    if (a === 1) {
      branch = 'constant'; label = 'Constant extension';
      convergence = 'Every tower value equals 1.';
    } else if (a < lower || a === lower) {
      branch = 'repelling'; label = 'Complex repelling fixed-point branch';
      convergence = a === lower
        ? 'Integer heights converge slowly to 1/e, alternating around the limit.'
        : 'Even and odd integer heights approach different limits.';
    } else if (a < upper) {
      branch = 'attracting'; label = a < 1 ? 'Attracting branch · arg μ = +π' : 'Real attracting branch';
      convergence = a < 1 ? 'Integer heights alternate toward the attracting limit.' : 'Integer heights increase toward the attracting limit.';
    } else if (a === upper) {
      branch = 'parabolic'; label = 'Real parabolic branch';
      convergence = 'Integer heights increase slowly to e.';
    } else {
      branch = a === Math.E ? 'kneser-e' : 'kneser-strip';
      label = a === Math.E ? 'Kneser · base e' : 'Kneser-type Cauchy strip';
      convergence = 'Integer heights grow without bound.';
    }
    if(a!==upper && a>=upper-1e-7 && a<upper+.012){
      branch='near-critical-real';
      label='Near-critical real base · local parameter interpolation';
    }
    return {base:a, baseIm:0, branch, label, convergence, limit, converges:limit !== null,
      cut:a > 1, realSymmetry:a >= 1, upperFixed:fixed, lowerFixed:fixed && {re:fixed.re, im:-fixed.im}};
  }

  const constant = Object.freeze({
    evaluate(x,y) { return Number.isFinite(x) && Number.isFinite(y) ? {re:1,im:0,status:'ok'} : {re:NaN,im:NaN,status:'unsupported'}; },
    polar(x,y) { return Number.isFinite(x) && Number.isFinite(y) ? {phase:0,logAbs:0,unwrappedPhase:0,status:'ok'} : {phase:NaN,logAbs:NaN,unwrappedPhase:NaN,status:'unsupported'}; }
  });

  function create(a,b=0) {
    const {branch} = describe(a,b);
    const key = b===0 ? a : a+','+b;
    if (models.has(key)) {
      // A chart shared with the curve or comparison table may outlive the
      // complex plot selection that started it. Let that shared solve finish.
      building.delete(key);
      return models.get(key);
    }
    const controller = (branch === 'kneser-strip' || branch === 'complex-strip') && typeof AbortController === 'function' ? new AbortController() : null;
    if (controller) building.set(key, controller);
    const model = Promise.resolve().then(() => {
      switch (branch) {
        case 'near-critical-real': return globalThis.AtlasContinuedRegular.nearCritical(a);
        case 'complex': return globalThis.AtlasComplexBase.create(a,b);
        case 'complex-repelling-matched': return globalThis.AtlasComplexBase.create(a,b,{upperItinerary:true});
        case 'complex-attracting': {
          try{return globalThis.AtlasContinuedRegular.create(a,b);}
          catch(error){
            // A near-neutral orbit may exceed the validated inverse-iteration
            // budget. The independent repelling model retains its own identity.
            if(!(error instanceof RangeError))throw error;
            const other=globalThis.AtlasComplexBase.create(a,b);
            return Object.freeze({...other,fallbackReason:error.message});
          }
        }
        case 'complex-parabolic': return globalThis.AtlasContinuedRegular.endpoint(a,b);
        case 'complex-strip': return globalThis.AtlasKneserParameter.create(a,b,{signal:controller?.signal});
        case 'constant': return constant;
        case 'kneser-e': return globalThis.Tetration;
        case 'kneser-strip': return globalThis.AtlasOuterBase.create(a,{signal:controller?.signal});
        case 'attracting': {
          const regular=globalThis.AtlasRegularBase.create(a);
          if(!regular.normalized) throw new RangeError('The attracting chart is too close to a neutral multiplier for a reliable normalization at this base.');
          return regular;
        }
        default: return globalThis.AtlasNeutralBase.create(a);
      }
    });
    models.set(key,model);
    // Bound the memory retained by solved strips while exploring many bases.
    if (models.size > 5) models.delete(models.keys().next().value);
    model.catch(() => { if (models.get(key) === model) models.delete(key); })
      .finally(() => { if (building.get(key) === controller) building.delete(key); });
    return model;
  }

  function cancelPreparation(a,b=0) {
    const key=b===0?a:a+','+b;
    const controller=building.get(key);
    if (!controller) return;
    controller.abort();
    building.delete(key);
    models.delete(key);
  }
  const orbitData=(a,b,n)=>globalThis.AtlasComplexBase.orbit(a,b,n);
  const orbit=(a,b,n)=>orbitData(a,b,n).points;
  function describeAlternate(a,b=0) {
    if(b!==0||a<0)return {...describe(a,b),branch:'alternate',label:'Alternate complex repelling chart · hemisphere itinerary',
      cut:false,realSymmetry:false,upperFixed:null,lowerFixed:null};
    return {...describe(a),branch:'alternate',label:'Alternate complex repelling branch',cut:false,realSymmetry:false,upperFixed:null,lowerFixed:null};
  }
  async function createAlternate(a,b=0) {
    checkBase(a,b);
    if(b!==0||a<0)return globalThis.AtlasComplexBase.create(a,b);
    return a===1 ? constant : globalThis.AtlasNeutralBase.createRepelling(a);
  }
  globalThis.AtlasBases = Object.freeze({lower,upper,realLimit,describe,create,orbit,orbitData,cancelPreparation,describeAlternate,createAlternate});
})();
