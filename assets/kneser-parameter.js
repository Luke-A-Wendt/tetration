/* A two-sided Cauchy strip for complex bases near the real supercritical family.
   Each cap and each wall is evaluated independently. Complex conjugation is
   a relation between two different bases, not a symmetry imposed on a strip.
   Kouznetsov (2009), Paulsen & Cowgill (2017), Paulsen (2019). */
(() => {
  'use strict';
  const critical = Math.exp(1 / Math.E);
  const tau = 2 * Math.PI;
  const unavailable = (status = 'unsupported') => ({
    status, re: NaN, im: NaN, phase: NaN, unwrappedPhase: NaN, logAbs: NaN
  });
  const divide = (r, i, a, b) => {
    const den = a*a + b*b;
    return [(r*a + i*b)/den, (i*a - r*b)/den];
  };
  const stepExp = (k, r, i) => {
    const mag = Math.exp(k.re*r - k.im*i), angle = k.re*i + k.im*r;
    return [mag*Math.cos(angle), mag*Math.sin(angle)];
  };
  const baseLog = (a,b) => ({re:Math.log(Math.hypot(a,b)), im:Math.atan2(b,a)});

  function supports(a,b) {
    return a > critical && Number.isFinite(a) && Number.isFinite(b) &&
      Math.abs(Math.atan2(b,a)) <= Math.min(.30, .45*Math.log(a/critical));
  }

  function fixedPair(a,b) {
    const k = baseLog(a,b), anchor = Math.log(a);
    const real = AtlasOuterBase.closestFixed(a);
    function follow(sign) {
      let r = real.re*anchor, i = sign*real.im*anchor;
      // Transport the two roots separately in the logarithm of the base.
      for (let j=1; j<=4; j++) {
        const kr = anchor+(k.re-anchor)*j/4, ki = k.im*j/4;
        for (let iter=0; iter<25; iter++) {
          const mag = Math.exp(r), c = mag*Math.cos(i), s = mag*Math.sin(i);
          const er = kr*c-ki*s, ei = ki*c+kr*s;
          const [dr,di] = divide(r-er,i-ei,1-er,-ei);
          r -= dr; i -= di;
          if (Math.hypot(dr,di) < 3e-15*Math.max(1,Math.hypot(r,i))) break;
        }
      }
      const [re,im] = divide(r,i,k.re,k.im);
      const [er,ei] = stepExp(k,re,im);
      if (!(Math.hypot(re-er,im-ei) < 2e-11*Math.max(1,Math.hypot(re,im))))
        throw Error('The two fixed points could not be followed at this base.');
      return {re,im,angle:Math.atan2(i,r)};
    }
    return {upper:follow(1),lower:follow(-1)};
  }

  // Eight-point Gauss–Legendre panels for one-off parameter survey samples.
  // The fine single-base chart retains its original 16-point quadrature.
  function surveyQuadrature(H) {
    const u=[-.9602898564975363,-.7966664774136267,-.525532409916329,-.1834346424956498,.1834346424956498,.525532409916329,.7966664774136267,.9602898564975363];
    const v=[.1012285362903763,.2223810344533745,.3137066458778873,.362683783378362,.362683783378362,.3137066458778873,.2223810344533745,.1012285362903763];
    const count=Math.ceil(H/1.4), radius=H/(2*count), nodes=[], weights=[];
    for(let j=0;j<count;j++) for(let k=0;k<u.length;k++) {
      nodes.push((2*j+1+u[k])*radius);
      weights.push(radius*v[k]/tau);
    }
    return {nodes,weights};
  }

  function* construct(a,b,options,survey) {
    if (!supports(a,b)) throw RangeError('This complex strip is outside its local base neighborhood.');
    const k=baseLog(a,b), kp=Math.hypot(k.re,k.im), L=fixedPair(a,b);
    const logK=Math.log(kp),argK=Math.atan2(k.im,k.re);
    if (!(L.upper.angle>0 && L.lower.angle<0)) throw Error('The two limiting fixed points are unresolved.');
    const decay=Math.min(L.upper.angle,-L.lower.angle);
    const H=survey ? Math.min(50,Math.max(13,16/decay)) : Math.min(96,Math.max(17,28/decay));
    const {nodes,weights:halfWeights}=survey ? surveyQuadrature(H) : AtlasOuterBase.quadrature(H,H<=36 ? 1 : 1.5);
    const n=2*nodes.length;
    const Y=new Float64Array(n), W=new Float64Array(n);
    for(let j=0;j<n;j++){
      Y[j]=(j%2 ? -1 : 1)*nodes[j>>1]; W[j]=halfWeights[j>>1];
    }
    const R=new Float64Array(n),I=new Float64Array(n);
    const rightR=new Float64Array(n),rightI=new Float64Array(n);
    const leftR=new Float64Array(n),leftI=new Float64Array(n);
    const sumR=new Float64Array(n),sumI=new Float64Array(n);
    const difR=new Float64Array(n),difI=new Float64Array(n);
    const capR=new Float64Array(n),capI=new Float64Array(n);
    const kernel=new Float64Array(n*n),weightedDelta=new Float64Array(n*n);

    function caps(x,y) {
      let re=0,im=0;
      for(const sign of [1,-1]) {
        const f=sign>0?L.upper:L.lower, d=sign*H-y;
        const ar=-sign-x, br=sign-x;
        const lr=Math.log(Math.hypot(ar,d)/Math.hypot(br,d));
        const angle=Math.atan2(d,ar)-Math.atan2(d,br);
        re+=(f.re*angle+f.im*lr)/tau;
        im+=(f.im*angle-f.re*lr)/tau;
      }
      return [re,im];
    }
    function replace(j,r,i) {
      R[j]=r; I[j]=i;
      const [er,ei]=stepExp(k,r,i);
      const [lr,li]=divide(Math.log(Math.hypot(r,i)),Math.atan2(i,r),k.re,k.im);
      rightR[j]=er;rightI[j]=ei;leftR[j]=lr;leftI[j]=li;
      sumR[j]=er+lr;sumI[j]=ei+li;difR[j]=lr-er;difI[j]=ei-li;
    }
    function ensureActive() {
      if(options.signal?.aborted) throw Error('Base selection changed.');
    }
    const anchor=AtlasOuterBase.closestFixed(a), seed=Math.min(1,.8/Math.log(a));
    const tangent=(seed-anchor.re)/anchor.im;
    for(let j=0;j<n;j++) {
      const y=Y[j], v=Math.tanh(anchor.im*Math.log(a)*y/2), den=1+(tangent*v)**2;
      const up=(1+v)/2,down=1-up;
      const dr=up*(L.upper.re-anchor.re)+down*(L.lower.re-anchor.re);
      const di=up*(L.upper.im-anchor.im)+down*(L.lower.im+anchor.im);
      replace(j,anchor.re+anchor.im*tangent*(1-v*v)/den+dr,anchor.im*v*(1+tangent*tangent)/den+di);
      [capR[j],capI[j]]=caps(0,y);
      for(let l=0;l<n;l++) {
        const d=Y[l]-y, weight=W[l]/(1+d*d), ix=j*n+l;
        kernel[ix]=weight;weightedDelta[ix]=weight*d;
      }
      if (j%160===159) {yield;ensureActive();}
    }
    let residual;
    // Symmetric node pairs are updated together; no reflection of data.
    for(let iteration=0;iteration<(survey ? 65 : 220);iteration++) {
      residual=0;
      for(let j=0;j<n;j+=2) {
        let r=capR[j],i=capI[j],s=capR[j+1],t=capI[j+1];
        for(let l=0,ix=j*n;l<n;l++,ix++) {
          const w=kernel[ix], d=weightedDelta[ix], u=kernel[ix+n],v=weightedDelta[ix+n];
          r+=w*sumR[l]+d*difI[l]; i+=w*sumI[l]+d*difR[l];
          s+=u*sumR[l]+v*difI[l]; t+=u*sumI[l]+v*difR[l];
        }
        residual=Math.max(residual,Math.hypot(R[j]-r,I[j]-i),Math.hypot(R[j+1]-s,I[j+1]-t));
        replace(j,r,i);replace(j+1,s,t);
      }
      if(!Number.isFinite(residual)) throw Error('The two-sided strip iteration diverged.');
      if(residual<(survey ? 5e-8 : 7e-13)) break;
      if(iteration%3===0) {yield;ensureActive();}
    }
    function direct(x,y) {
      let [r,i]=caps(x,y);
      for(let j=0;j<n;j++) {
        const d=Y[j]-y,pr=1-x,pl=-1-x;
        const wr=W[j]/(pr*pr+d*d), wl=W[j]/(pl*pl+d*d);
        r+=wr*(rightR[j]*pr+rightI[j]*d)-wl*(leftR[j]*pl+leftI[j]*d);
        i+=wr*(rightI[j]*pr-rightR[j]*d)-wl*(leftI[j]*pl-leftR[j]*d);
      }
      return [r,i];
    }
    function raw(x,y) {
      const steps=Math.floor(x+.5);
      let [r,i]=direct(x-steps,y);
      for(let j=0;j<steps;j++) [r,i]=stepExp(k,r,i);
      for(let j=0;j>steps;j--) [r,i]=divide(Math.log(Math.hypot(r,i)),Math.atan2(i,r),k.re,k.im);
      return [r,i];
    }
    // The Cauchy equation has translation freedom. A *complex* translation
    // is required for a nonreal base. First find a real-axis bracket for the
    // seed, then solve the complex normalization equation by Newton's method.
    let lo=0,hi=0;
    while(raw(lo,0)[0]>1 && lo>-24) lo--;
    while(raw(hi,0)[0]<1 && hi<24) hi++;
    for(let j=0;j<25;j++) {
      const mid=(lo+hi)/2;
      if(raw(mid,0)[0]>1) hi=mid; else lo=mid;
    }
    let shiftR=(lo+hi)/2,shiftI=0;
    for(let j=0;j<20;j++) {
      const [r,i]=raw(shiftR,shiftI);
      if(Math.hypot(r-1,i)<3e-14) break;
      const h=2e-5,[p,q]=raw(shiftR+h,shiftI),[s,t]=raw(shiftR-h,shiftI);
      const [dr,di]=divide(r-1,i,(p-s)/(2*h),(q-t)/(2*h));
      shiftR-=dr;shiftI-=di;
      if(!Number.isFinite(shiftR+shiftI) || Math.abs(shiftI)>H-4) break;
    }
    const norm=raw(shiftR,shiftI);
    let seam=0;
    for(const y of [-8,-4,-2.2,-1,-.31,0,.31,1,2.2,4,8]) {
      const u=direct(-.5,y),v=direct(.5,y), exp=stepExp(k,...u);
      seam=Math.max(seam,Math.hypot(exp[0]-v[0],exp[1]-v[1]));
    }
    if(!(seam<(survey ? 1e-4 : 3e-7) && residual<(survey ? 1e-5 : 2e-7) && Math.hypot(norm[0]-1,norm[1])<2e-10))
      throw Error('This two-sided strip did not resolve its boundary and normalization tolerances.');

    // Taylor coefficients of the Cauchy quadrature accelerate all screen
    // samples. Unlike the real-axis shortcut, these charts are signed in y.
    const charts=new Map(),order=48;
    function chart(h) {
      if(charts.has(h)) return charts.get(h);
      const A=new Float64Array(order+1),B=new Float64Array(order+1);
      [A[0],B[0]]=caps(0,h);
      function addPole(r,i,weightR,weightI) {
        const [u,v]=divide(1,0,r,i);
        let pr=weightR*u-weightI*v,pi=weightR*v+weightI*u;
        for(let p=0;p<=order;p++) {
          A[p]+=pr;B[p]+=pi;
          const t=pr*u-pi*v;pi=pr*v+pi*u;pr=t;
        }
      }
      for(const top of [1,-1])for(const side of [-1,1]){
        const f=top>0?L.upper:L.lower,[u,v]=divide(1,0,side,top*H-h);
        const ss=-top*side/tau, fr=-ss*f.im,fi=ss*f.re;
        let pr=u,pi=v;
        for(let p=1;p<=order;p++) {
          A[p]+=(fr*pr-fi*pi)/p;B[p]+=(fr*pi+fi*pr)/p;
          const t=pr*u-pi*v;pi=pr*v+pi*u;pr=t;
        }
      }
      for(let j=0;j<n;j++){
        addPole(1,Y[j]-h,W[j]*rightR[j],W[j]*rightI[j]);
        addPole(-1,Y[j]-h,-W[j]*leftR[j],-W[j]*leftI[j]);
      }
      charts.set(h,[A,B]);return [A,B];
    }
    function central(x,y) {
      const h=Math.round(2*y)/2,v=y-h,[A,B]=chart(h);
      let r=A[order],i=B[order];
      for(let j=order-1;j>=0;j--){
        const t=A[j]+r*x-i*v;i=B[j]+r*v+i*x;r=t;
      }
      return [r,i];
    }
    function solve(x,y,polar=false) {
      if(!Number.isFinite(x+y)||Math.abs(x)>1024||Math.abs(y+shiftI)>H-3) return unavailable();
      if(x<=-2 && y===0) return unavailable('branch-cut');
      const rawX=x+shiftR;
      let steps=Math.floor(rawX+.5), r,i;
      if(y===0 && Number.isInteger(x)) {r=1;i=0;steps=x;}
      else [r,i]=survey ? direct(rawX-steps,y+shiftI) : central(rawX-steps,y+shiftI);
      let finalExponent,unitLogRadius,unitAngle;
      let error=(y===0 && Number.isInteger(x)) ? 0 : Math.max(9e-12,seam*2,residual*4);
      while(steps<0) {
        const ab=Math.hypot(r,i), target=x-steps-1;
        let angle=Math.atan2(i,r);
        if(target<=-1.5 && ab>0) {
          // Transport the logarithm of the simple zero. Factoring out
          // (target+2+iy) fixes its cut in the height plane as c moves.
          const dx=target+2, [hr,hi]=divide(r,i,dx,y);
          angle=Math.atan2(y,dx)+Math.atan2(hi,hr);
        }
        if(ab===0) return unavailable('branch-cut');
        error=error/(kp*ab)+4e-15;
        [r,i]=divide(Math.log(ab),angle,k.re,k.im); steps++;
      }
      if(error>1e-3) return unavailable();
      while(steps>0) {
        const exponentR=k.re*r-k.im*i,exponentI=k.im*r+k.re*i;
        if(kp*error>1e-3) return unavailable();
        // q = k exp(exponent) on the next step. Retain log q before exp can underflow.
        if(steps===2){
          unitLogRadius=logK+exponentR;
          unitAngle=argK+exponentI;
        }
        if(steps===1){
          finalExponent={logAbs:exponentR,phase:Math.atan2(Math.sin(exponentI),Math.cos(exponentI)),rawPhase:exponentI};
          if(unitLogRadius<=-2*Math.LN2)
            Tetration.nearOne(finalExponent,exponentR,exponentI,unitLogRadius,unitAngle);
          if(polar)return {status:'ok',...finalExponent,unwrappedPhase:exponentI};
        }
        const mag=Math.exp(exponentR);
        if(!Number.isFinite(mag)||(mag===0 && steps===1)) return unavailable('overflow');
        error=mag*(kp*error+5*Number.EPSILON);
        r=mag*Math.cos(exponentI);i=mag*Math.sin(exponentI);steps--;
      }
      if(!Number.isFinite(r)||!Number.isFinite(i)) return unavailable();
      if(!polar) return {status:'ok',re:r,im:i,...finalExponent};
      const abs=Math.hypot(r,i),phase=abs===0?NaN:Math.atan2(i,r);
      return {status:'ok',logAbs:Math.log(abs),phase,unwrappedPhase:phase};
    }
    return {fixed:L,stripHeight:H,shift:{re:shiftR,im:shiftI},seam,residual,
      evaluate:(x,y)=>solve(x,y),polar:(x,y)=>solve(x,y,true)};
  }
  async function create(a,b,options={}) {
    const run=construct(a,b,options,false);
    for(let step=run.next();;step=run.next()) {
      if(step.done)return step.value;
      await new Promise(resolve=>setTimeout(resolve,0));
    }
  }
  function createSurvey(a,b) {
    const run=construct(a,b,{},true);
    for(let step=run.next();;step=run.next()) if(step.done)return step.value;
  }
  globalThis.AtlasKneserParameter=Object.freeze({supports,fixedPair,create,createSurvey});
})();
