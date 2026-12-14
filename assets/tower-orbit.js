/* Integer exponential iteration in the principal-log base plane. Shared by the
   worker, the file:// fallback and the selected orbit. A chart can supply
   the initial value, logarithm and absolute uncertainty at a noninteger height. */
(() => {
  'use strict';
  const eps = Number.EPSILON;
  const defaultTolerance = .08;
  const limit = Math.log(Number.MAX_VALUE);
  const neutral = [];
  for (let j = 0; j <= 960; j++) {
    const t = 2 * Math.PI * j / 960;
    const scale = Math.exp(-Math.cos(t));
    const theta = t - Math.sin(t);
    const size = Math.exp(scale * Math.cos(theta));
    neutral.push([size * Math.cos(scale * Math.sin(theta)), size * Math.sin(scale * Math.sin(theta))]);
  }
  function finish(out, j, status, x, y, logAbs, phase, change) {
    out.step = j; out.status = status; out.re = x; out.im = y;
    out.logAbs = logAbs; out.phase = phase; out.change = change;
    return out;
  }
  function iterate(a,b,n,radius,early,trace,out,differential=false,captureUnit=false,seedRe=1,seedIm=0,seed=null) {
    const phaseTolerance=seed?.tolerance??defaultTolerance;
    out.rawPhase = 0; out.first = null; out.uncertainCrossing = false; out.smallDisk = false;
    // Pixel samples reuse out. Clear even on a rejected base.
    if(differential){out.logLower=NaN;out.logUpper=NaN;out.turnRadius=Infinity;}
    if ((!a && !b) || !Number.isFinite(a) || !Number.isFinite(b))
      return finish(out,0,'zero-base',NaN,NaN,NaN,NaN,NaN);
    const normalized=!seed && seedRe===1 && seedIm===0;
    let x=seedRe,y=seedIm,logAbs=normalized?0:Math.log(Math.hypot(x,y)),
        phase=normalized?0:(x||y?Math.atan2(y,x):NaN),change=NaN,error=seed?.error??0;
    if(!normalized)out.rawPhase=seed?.rawPhase??phase;
    if(seed){
      // A fractional seed can underflow even though its logarithm is known.
      logAbs=seed.logAbs;
      if(!(error>=0 && Number.isFinite(error)))return finish(out,0,'unresolved',NaN,NaN,NaN,NaN,NaN);
    }
    let invR,invI,derR=0,derI=0;
    if(differential) {
      const size=Math.hypot(a,b);
      invR=(a/size)/size;invI=-(b/size)/size;
      out.logDerRe=0;out.logDerIm=0;
    }
    if (trace) trace.push({re:x,im:y,logAbs,phase});
    const kx = seed?.baseLog.re ?? Math.log(Math.hypot(a,b)), ky = seed?.baseLog.im ?? (b === 0 && a < 0 ? Math.PI : Math.atan2(b,a));
    const absK = Math.hypot(kx,ky), threshold = Math.log(radius);
    for (let j = 1; j <= n; j++) {
      const ox = x, oy = y;
      if(differential) {
        // d Log(w_j)/dλ = w_(j−1)/λ + Log(λ) w′_(j−1).
        out.logDerRe=ox*invR-oy*invI+kx*derR-ky*derI;
        out.logDerIm=oy*invR+ox*invI+kx*derI+ky*derR;
      }
      out.smallDisk = false;
      if ((normalized && (j === 1 || (a === -1 && b === 0))) || (a === 1 && b === 0)) {
        x = a; y = b; logAbs = kx; phase = ky; out.rawPhase = (j===1 ? ky : ky*ox+kx*oy);
        if (out.first === null && Math.hypot(a,b) >= radius) out.first = j;
      } else {
        const p = kx*x - ky*y, q = ky*x + kx*y;
        const e = absK*error + 8*eps*(absK*Math.hypot(x,y));
        if(differential && j===n){out.logLower=p-e;out.logUpper=p+e;}
        if (!Number.isFinite(p) || !Number.isFinite(q) || !Number.isFinite(e))
          return finish(out,j,'unresolved',NaN,NaN,NaN,NaN,NaN);
        // A strongly negative intermediate exponent sends w_j near zero
        // and w_(j+1) near one. Its final value can hide arbitrarily fast
        // switches between contraction and growth inside one mesh cell.
        // For P = k w_(j-1) = p+iq, P' is the log derivative of w_j.
        // Estimate distance to Re P = 0 in angle coordinates, before
        // exponentiation loses both the winding and the derivative.
        if(differential && j<n && p < -2){
          const speed=Math.hypot(out.logDerRe,out.logDerIm)/Math.hypot(p,q);
          const margin=Math.atan2(-p,Math.abs(q));
          const distance=margin/speed;
          out.turnRadius=Math.min(out.turnRadius,Number.isNaN(distance)?0:distance);
        }
        if (out.first === null && !out.uncertainCrossing) {
          if (Math.abs(p-threshold)<=e && e>32*eps*Math.max(1,Math.abs(p))) {
            out.uncertainCrossing = true;
            if (early) return finish(out,j,'unresolved',NaN,NaN,NaN,NaN,NaN);
          } else if (p >= threshold) out.first = j;
        }
        if (early && out.first !== null) return finish(out,j,'crossed',NaN,NaN,p,NaN,NaN);
        const realPower = !seed && b === 0 && y === 0 && (a > 0 || Number.isSafeInteger(x));
        let c, s;
        if (realPower) {
          c = a < 0 && Math.abs(x%2) === 1 ? -1 : 1; s = 0;
        } else if (e <= phaseTolerance) {
          c = Math.cos(q); s = Math.sin(q);
        } else {
          c = s = NaN;
        }
        // At the last step logAbs and rawPhase still describe the previous
        // iterate. A small disk with an unknown direction supplies no phase.
        if(captureUnit && j===n && Math.abs(p)<=.25 && Math.abs(q)<=.25 &&
           Number.isFinite(out.rawPhase) && Number.isFinite(logAbs) && e<=phaseTolerance)
          globalThis.Tetration?.nearOne(out,p,q,Math.log(absK)+logAbs,Math.atan2(ky,kx)+out.rawPhase);
        phase = Number.isFinite(c) ? Math.atan2(s,c) : NaN;
        out.rawPhase = e<=phaseTolerance && Math.abs(q)<=4e12 ? q : NaN;
        logAbs = e <= phaseTolerance || realPower && e <= 1e-12*Math.max(1,Math.abs(p)) ? p : NaN;
        if (Number.isFinite(p) && p+e < -42 && (e > phaseTolerance || p < -744)) {
          // A disk around zero bounds an underflowed or directionally unresolved
          // small value. It can still determine the next iterate near 1.
          out.smallDisk = true;
          x = 0; y = 0; error = Math.max(Number.MIN_VALUE,Math.exp(p+e));
        } else if (p > limit || e > phaseTolerance || !Number.isFinite(c)) {
          if (trace && (Number.isFinite(logAbs) || Number.isFinite(phase)))
            trace.push({re:NaN,im:NaN,logAbs,phase});
          return finish(out,j,j===n && (Number.isFinite(logAbs) || Number.isFinite(phase))?'polar-only':'unresolved',NaN,NaN,logAbs,phase,NaN);
        } else {
          const mag = Math.exp(p);
          x = mag*c; y = mag*s;
          error = mag*(Math.expm1(e) + 8*eps);
        }
      }
      if(differential && j<n){
        derR=x*out.logDerRe-y*out.logDerIm;
        derI=y*out.logDerRe+x*out.logDerIm;
      }
      if(!differential)change = Math.hypot(x-ox,y-oy) / Math.max(1, Math.hypot(ox,oy), Math.hypot(x,y));
      if (trace) trace.push({re:x,im:y,logAbs,phase});
      if (early && out.first !== null) break;
    }
    return finish(out,n,'ok',x,y,logAbs,phase,change);
  }
  // Convert a translated seed to the common chart API. Underflow can
  // retain a logarithm, but its disk center must not become a zero.
  function translate(a,b,n,x,y,baseLog,error,polar,logAbs=Math.log(Math.hypot(x,y)),rawPhase=Math.atan2(y,x)){
    const seed={baseLog,error,tolerance:1e-3,logAbs,rawPhase};
    const v=iterate(a,b,n,8,false,null,{},false,true,x,y,seed);
    if((v.status!=='ok'&&v.status!=='polar-only') || !Number.isFinite(v.logAbs)||!Number.isFinite(v.rawPhase))
      return finish({},n,'unresolved',NaN,NaN,NaN,NaN,NaN);
    if(!polar && (v.smallDisk||v.status==='polar-only'))return finish({},n,'overflow',NaN,NaN,NaN,NaN,NaN);
    v.status='ok';v.unwrappedPhase=v.rawPhase;
    return v;
  }
  // For first passage, 0 means all n steps were tested without a crossing.
  // A missing result stays NaN so the renderer can mask it independently.
  function metric(a,b,n,mode,radius=8,out={}){
    const passage=mode==='passage';
    const o=iterate(a,b,n,radius,passage,null,out);
    if(passage && o.first!==null)return o.first;
    if(o.status!=='ok')return NaN;
    return passage ? (o.uncertainCrossing?NaN:0) : o.change;
  }
  function tone(o, spec) {
    if (spec.mode === 'passage') {
      if (o.first !== null) return Math.round(239 - 153*Math.log(o.first)/Math.log(Math.max(2,spec.n)));
      return o.status === 'ok' && !o.uncertainCrossing ? 27 : 0;
    }
    if (o.status !== 'ok' && o.status !== 'polar-only') return 0;
    let t;
    if (spec.mode === 'phase') t = (1+Math.cos(o.phase))/2;
    else if (spec.mode === 'magnitude') t = .5+Math.atan(o.logAbs/2)/Math.PI;
    else t = Number.isFinite(o.change) ? Math.min(1,Math.max(0,-Math.log10(Math.max(1e-12,o.change))/12)) : NaN;
    return Number.isFinite(t) ? Math.round(24+220*t) : 0;
  }
  function row(spec, y, out, offset=0) {
    const o = {}, pitch = spec.span/spec.width;
    const b = spec.cy + (spec.height/2-y-.5)*pitch;
    for (let x=0; x<spec.width; x++) {
      const a = spec.cx + (x+.5-spec.width/2)*pitch;
      const v = tone(iterate(a,b,spec.n,spec.radius,spec.mode==='passage',null,o),spec);
      out[offset++] = v; out[offset++] = v; out[offset++] = v; out[offset++] = 255;
    }
  }
  globalThis.TowerOrbit = Object.freeze({
    sample:(a,b,n,radius=8)=>iterate(a,b,n,radius,false,null,{},false,true),
    from:(a,b,n,x,y)=>iterate(a,b,n,8,false,null,{},false,true,x,y),
    translate,
    sampleMesh:(a,b,n)=>iterate(a,b,n,8,false,null,{},true,true),
    samplePixel:(a,b,n,out)=>iterate(a,b,n,8,false,null,out,true),
    trace(a,b,n,radius=8) {
      const points=[];
      const result=iterate(a,b,n,radius,false,points,{});
      return {points,result};
    },
    row, neutral, metric
  });
})();
