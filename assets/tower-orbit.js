/* Integer exponential iteration in the principal-log base plane. Shared by the
   worker, the file:// fallback and the selected orbit. No fractional heights. */
(() => {
  'use strict';
  const eps = Number.EPSILON;
  const phaseTolerance = .08;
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
  function iterate(a,b,n,radius,early,trace,out,differential=false,captureUnit=false) {
    out.rawPhase = 0; out.first = null; out.uncertainCrossing = false; out.smallDisk = false;
    if ((!a && !b) || !Number.isFinite(a) || !Number.isFinite(b))
      return finish(out,0,'zero-base',NaN,NaN,NaN,NaN,NaN);
    let x = 1, y = 0, logAbs = 0, phase = 0, change = NaN, error = 0;
    let invR,invI,derR=0,derI=0;
    if(differential) {
      const size=Math.hypot(a,b);
      invR=(a/size)/size;invI=-(b/size)/size;
      out.logDerRe=0;out.logDerIm=0;
      out.logLower=NaN;out.logUpper=NaN;
    }
    if (trace) trace.push({re:x,im:y,logAbs,phase});
    const kx = Math.log(Math.hypot(a,b)), ky = b === 0 && a < 0 ? Math.PI : Math.atan2(b,a);
    const absK = Math.hypot(kx,ky), threshold = Math.log(radius);
    for (let j = 1; j <= n; j++) {
      const ox = x, oy = y;
      if(differential) {
        // d Log(w_j)/dλ = w_(j−1)/λ + Log(λ) w′_(j−1).
        out.logDerRe=ox*invR-oy*invI+kx*derR-ky*derI;
        out.logDerIm=oy*invR+ox*invI+kx*derI+ky*derR;
      }
      out.smallDisk = false;
      if (j === 1 || (a === 1 && b === 0) || (a === -1 && b === 0)) {
        x = a; y = b; logAbs = kx; phase = ky; out.rawPhase = (j===1 ? ky : ky*ox+kx*oy);
        if (out.first === null && Math.hypot(a,b) >= radius) out.first = j;
      } else {
        const p = kx*x - ky*y, q = ky*x + kx*y;
        const e = absK*error + 8*eps*(absK*Math.hypot(x,y));
        if(differential && j===n){out.logLower=p-e;out.logUpper=p+e;}
        if (!Number.isFinite(p) || !Number.isFinite(q) || !Number.isFinite(e))
          return finish(out,j,'unresolved',NaN,NaN,NaN,NaN,NaN);
        if (out.first === null && !out.uncertainCrossing) {
          if (Math.abs(p-threshold)<=e && e>32*eps*Math.max(1,Math.abs(p))) {
            out.uncertainCrossing = true;
            if (early) return finish(out,j,'unresolved',NaN,NaN,NaN,NaN,NaN);
          } else if (p >= threshold) out.first = j;
        }
        if (early && out.first !== null) return finish(out,j,'crossed',NaN,NaN,p,NaN,NaN);
        const realPower = b === 0 && y === 0 && (a > 0 || Number.isSafeInteger(x));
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
    samplePixel:(a,b,n,out)=>iterate(a,b,n,8,false,null,out,true),
    trace(a,b,n,radius=8) {
      const points=[];
      const result=iterate(a,b,n,radius,false,points,{});
      return {points,result};
    },
    row, neutral
  });
})();
