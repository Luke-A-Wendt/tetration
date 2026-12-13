/* Normalized Poincaré interpolation for a chosen logarithm of the base.
   The upper and lower nonreal half-planes use conjugate choices. */
(() => {
  'use strict';
  const tau = 2 * Math.PI;
  const signedPhase = t => Math.atan2(Math.sin(t), Math.cos(t));

  function logHypot(x,y) {
    const large = Math.max(Math.abs(x), Math.abs(y));
    if (!large) return -Infinity;
    const ratio = Math.min(Math.abs(x), Math.abs(y)) / large;
    return Math.log(large) + 0.5 * Math.log1p(ratio * ratio);
  }

  function logBase(re,im=0) {
    if (!Number.isFinite(re) || !Number.isFinite(im) || (re===0 && im===0))
      throw new RangeError('Choose a finite nonzero complex base.');
    // Around the unit circle, evaluate log |B| without subtracting nearly equal logarithms.
    const m=Math.max(Math.abs(re),Math.abs(im)), n=Math.min(Math.abs(re),Math.abs(im));
    const radial = m>=0.7 && m<=1.25 ? 0.5*Math.log1p((m-1)*(m+1)+n*n) : logHypot(re,im);
    return {re:radial, im:im===0 ? (re<0 ? Math.PI : 0) : Math.atan2(im,re)};
  }

  function bad(status='unsupported') {
    return {status,re:NaN,im:NaN,phase:NaN,logAbs:NaN,unwrappedPhase:NaN};
  }

  function fromExponent(x,y,polar,phaseOverride) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return bad('overflow');
    const phase = phaseOverride ?? signedPhase(y);
    // Keep the imaginary part of the final exponent even when exp(x)
    // underflows. Its level sets resolve the true Cartesian zero contours.
    if (polar) return {status:'ok',logAbs:x,phase,unwrappedPhase:y,rawPhase:y};
    const mag=Math.exp(x), co=phaseOverride===undefined ? Math.cos(y) : Math.cos(phaseOverride);
    const si=phaseOverride===undefined ? Math.sin(y) : 0;
    if (!mag) return bad('overflow');
    const component=t => t===0 ? 0 : Math.sign(t)*Math.exp(x+Math.log(Math.abs(t)));
    const re=Number.isFinite(mag) ? mag*co : component(co);
    const im=Number.isFinite(mag) ? mag*si : component(si);
    if(!Number.isFinite(re)||!Number.isFinite(im))return bad('overflow');
    return {status:'ok',re,im,logAbs:x,phase,rawPhase:y};
  }

  function step(re,im,L,realBase,error,polar,penultimate=false) {
    const x=L.re*re-L.im*im, y=L.re*im+L.im*re;
    if(!Number.isFinite(x)||!Number.isFinite(y))return bad('overflow');
    const exactAxis=realBase && im===0 && (L.im===0 || Number.isInteger(re));
    if(!exactAxis && (error>1e-3 || Math.abs(y)>4e12))return bad();
    // Only the final step can also use this number's logarithm. Never
    // substitute a rounded zero for a value requested by the caller.
    if(penultimate && x < -744 && Math.exp(x)===0 && error<=1e-3 && Math.abs(y)<=4e12)
      return {status:'ok',re:0,im:0,logAbs:x,rawPhase:y};
    return fromExponent(x,y,polar,exactAxis ? (L.im===0 || re%2===0 ? 0 : Math.PI) : undefined);
  }

  function orbit(re,im=0,count=16) {
    const L=logBase(re,im);
    if(!Number.isInteger(count) || count<0 || count>100000)throw new RangeError('Choose an integer orbit length from 0 to 100000.');
    const points=[{re:1,im:0}];
    if(!count)return {points,status:'ok'};
    points.push({re,im});
    const kAbs=Math.hypot(L.re,L.im);
    let r=re,i=im,error=0;
    for(let j=2;j<=count;j++){
      const v=step(r,i,L,im===0,error,false);
      if(v.status!=='ok')return {points,status:v.status};
      r=v.re;i=v.im;
      points.push({re:r,im:i});
      // Absolute uncertainty of the exponent at the next level.
      error=kAbs*Math.hypot(r,i)*(error+8*Number.EPSILON*Math.max(1,kAbs*Math.hypot(points[j-1].re,points[j-1].im)));
    }
    return {points,status:'ok'};
  }

  const mul=(u,v)=>[u[0]*v[0]-u[1]*v[1],u[0]*v[1]+u[1]*v[0]];
  function div(u,v) {
    const scale=Math.max(Math.abs(v[0]),Math.abs(v[1]));
    const r=v[0]/scale,i=v[1]/scale,norm=r*r+i*i;
    return [((u[0]*r+u[1]*i)/norm)/scale,((u[1]*r-u[0]*i)/norm)/scale];
  }

  function create(baseRe,baseIm=0,options={}) {
    const L=logBase(baseRe,baseIm), k=[L.re,L.im];
    if(k[0]===0&&k[1]===0)throw new RangeError('Use the constant extension at base 1.');
    const winding=options.upperItinerary || baseIm>=0 ? 1 : -1, offset=winding*tau;
    const logK=logHypot(k[0],k[1]);
    let argK=Math.atan2(k[1],k[0]);
    // For the real repelling germ at k<0 the upper inverse itinerary uses
    // arg(k)=+π. Continue that determination through the negative k axis.
    if(options.upperItinerary && k[0]<0 && argK<0)argK+=tau;
    const kAbs=Math.hypot(k[0],k[1]);
    // Difference of continued logarithms stays analytic on the chosen half-plane.
    // The inverse steps contract by at most 1/π once the seed leaves the base point.
    const inverse=(r,i)=>[logHypot(r,i)-logK, Math.atan2(i,r)-argK+offset];
    let p=[0,offset];
    for(let j=0;j<60;j++){
      const next=inverse(p[0],p[1]);
      if(next[0]===p[0] && next[1]===p[1])break;
      p=next;
    }
    const qr=p[0], qi=p[1], logQ=logHypot(qr,qi), argQ=Math.atan2(qi,qr);
    const fixedResidual=inverse(qr,qi);
    if(Math.hypot(fixedResidual[0]-qr,fixedResidual[1]-qi)>2e-12 || logQ<Math.log(Math.PI))
      throw new RangeError('The selected fixed-point chart could not be resolved.');

    // D(t)=P(t)-p and D(p t)=p expm1(D(t)). Match powers to degree twelve.
    const coeff=[[0,0],[1,0]], expD=[[1,0],[1,0]];
    let power=p;
    for(let n=2;n<=12;n++){
      power=mul(power,p);
      let r=0,i=0;
      for(let j=1;j<n;j++){
        const c=mul(coeff[j],expD[n-j]);
        r+=(j/n)*c[0]; i+=(j/n)*c[1];
      }
      const c=div(mul(p,[r,i]),[power[0]-qr,power[1]-qi]);
      coeff.push(c);expD.push([c[0]+r,c[1]+i]);
    }
    function displacement(r,i) {
      let pr=0, pi=0;
      for(let j=coeff.length-1;j>=1;j--){
        const next=pr*r-pi*i+coeff[j][0];
        pi=pr*i+pi*r+coeff[j][1]; pr=next;
      }
      return [pr*r-pi*i,pr*i+pi*r];
    }

    // Determine C using inverse images of k and a small local inverse of D.
    let w=[0,offset], iter=1;
    const anchors=[w];
    while(Math.hypot(w[0]-qr,w[1]-qi)>.07 && iter<40){
      w=inverse(w[0],w[1]);anchors.push(w);iter++;
    }
    const dr=w[0]-qr,di=w[1]-qi;
    let sr=dr,si=di;
    for(let j=0;j<10;j++){
      const d=displacement(sr,si);
      sr+=dr-d[0];si+=di-d[1];
    }
    const logC=logHypot(sr,si)+iter*logQ, argC=Math.atan2(si,sr)+iter*argQ;
    if(!Number.isFinite(logC))throw new RangeError('The tower normalization could not be resolved.');

    function expm1([r,i]){
      const e=Math.expm1(r),s=Math.sin(i/2);
      return [e*Math.cos(i)-2*s*s,(1+e)*Math.sin(i)];
    }
    // Measure the displacement from the exact normalization, even when
    // z is so small that adding it to an inverse-iteration index loses it.
    // Horner's divided difference gives D(s+ds)−D(s) without cancellation.
    function nearZero(x,y,polar,n){
      const s=[sr,si],ds=mul(s,expm1(mul([x,y],[logQ,argQ])));
      const t=[sr+ds[0],si+ds[1]];
      let v=[0,0],d=[0,0];
      for(let j=coeff.length-1;j>=0;j--){
        const a=mul(t,d),b=mul(s,v);
        d=[a[0]+v[0],a[1]+v[1]];
        v=[b[0]+coeff[j][0],b[1]+coeff[j][1]];
      }
      d=mul(ds,d);
      for(let j=anchors.length-2;j>=0;j--)d=mul(anchors[j],expm1(d));
      const seed=fromExponent(d[0],d[1],false);
      if(seed.status!=='ok')return seed;
      seed.rawPhase=seed.unwrappedPhase=offset+d[1];
      if(!n)return seed;
      const err=Math.hypot(seed.re,seed.im)*(4*Number.EPSILON+1e-12*Math.hypot(...d));
      return TowerOrbit.translate(baseRe,baseIm,n,seed.re,seed.im,L,err,polar,seed.logAbs,seed.rawPhase);
    }

    function solve(x,y,polar) {
      if(!Number.isFinite(x)||!Number.isFinite(y)||Math.abs(x)>1024||Math.abs(y)>1e5)return bad();
      if(y===0 && x===-1) {
        const phase=winding*Math.PI/2-argK;
        if(polar)return {status:'ok',logAbs:Math.log(tau)-logK,phase:signedPhase(phase),unwrappedPhase:phase+offset};
        const v=div([0,offset],k);
        return Number.isFinite(v[0]) && Number.isFinite(v[1]) ? {status:'ok',re:v[0],im:v[1]} : bad('overflow');
      }
      if(y===0 && Number.isInteger(x) && x>=0) {
        if(x===0)return polar ? {status:'ok',phase:0,unwrappedPhase:offset,logAbs:0} : {status:'ok',re:1,im:0};
        if(x===1){
          const v=polar ? {status:'ok',phase:L.im,unwrappedPhase:L.im,logAbs:L.re} : {status:'ok',re:baseRe,im:baseIm};
          return Tetration.nearOne(v,L.re,L.im,logK,argK+offset);
        }
        let r=baseRe,i=baseIm,error=0,priorLog=L.re,priorAngle=L.im;
        for(let j=2;j<=x;j++){
          const v=step(r,i,L,baseIm===0,error,j===x && polar,j===x-1);
          if(v.status!=='ok')return v;
          if(j===x)return Tetration.nearOne(v,v.logAbs,v.rawPhase,logK+priorLog,argK+priorAngle);
          priorLog=v.logAbs;
          priorAngle=error<=1e-3 && Math.abs(v.rawPhase)<=4e12 ? v.rawPhase : NaN;
          error=kAbs*Math.hypot(v.re,v.im)*(error+8*Number.EPSILON*Math.max(1,kAbs*Math.hypot(r,i)));
          r=v.re;i=v.im;
        }
      }

      const n=Math.round(x);
      if(n>=0 && Math.hypot(x-n,y)<.01 && globalThis.TowerOrbit)
        return nearZero(x-n,y,polar,n);

      // Evaluate the global logarithm k T(z-1)=P(C exp((z-1)Log p)).
      const size=logC+(x-1)*logQ-y*argQ;
      const steps=Math.max(0,Math.ceil((size-Math.log(.05))/logQ));
      // Subtract the integer translation before scaling. This preserves the
      // fractional part even when hundreds of exponentials follow it.
      if(steps>180+Math.max(0,Math.round(x)))return bad();
      const local=x-steps-1;
      const radius=Math.exp(logC+local*logQ-y*argQ), theta=argC+local*argQ+y*logQ;
      const initial=displacement(radius*Math.cos(theta),radius*Math.sin(theta));
      let r=initial[0],i=initial[1],error=6e-15*Math.hypot(r,i);
      for(let j=0;j<steps;j++){
        const remaining=steps-j;
        // Near the repelling fixed point, rounding P to a single complex
        // number destroys its displacement. Keep D until it is well separated.
        // Then use T(z+1)=exp(k T(z)) directly. Subtracting p after each
        // step used to lose small values and reject stable periodic orbits.
        if(globalThis.TowerOrbit && remaining>=2 && (Math.abs(r)>=.4||Math.abs(i)>=.4)){
          const logAbs=qr+r,rawPhase=qi+i;
          const uncertainty=error+2e-13*Math.max(1,Math.abs(logAbs),Math.abs(rawPhase));
          if(uncertainty>1e-3 || Math.abs(rawPhase)>4e12)return bad();
          const mag=Math.exp(logAbs);
          if(!Number.isFinite(mag))return bad('overflow');
          const absolute=Math.max(Number.MIN_VALUE,mag*Math.expm1(uncertainty));
          return TowerOrbit.translate(baseRe,baseIm,remaining,mag*Math.cos(rawPhase),
            mag*Math.sin(rawPhase),L,absolute,polar,logAbs,rawPhase);
        }
        if(error>1e-3 || Math.abs(qi+i)>4e12)return bad();
        if(Math.abs(r)<.4&&Math.abs(i)<.4){
          const em=Math.expm1(r), sn=Math.sin(i/2);
          const real=em*Math.cos(i)-2*sn*sn, imag=(em+1)*Math.sin(i);
          r=qr*real-qi*imag; i=qr*imag+qi*real;
        }else{
          // Form k exp(p+D) in polar coordinates to avoid overflow of exp alone.
          const angle=argK+qi+i, logRadius=logK+(qr+r), mag=Math.exp(logRadius);
          if(!Number.isFinite(mag))return bad('overflow');
          const nextRe=mag*Math.cos(angle), nextIm=mag*Math.sin(angle);
          if(j===steps-1) {
            // Retain a small final exponent before subtraction from the fixed point.
            const uncertainty=(error+4*Number.EPSILON*Math.max(1,Math.abs(angle),Math.abs(qr+r)))*mag;
            if(uncertainty>1e-3 || Math.abs(nextIm)>4e12)return bad();
            return Tetration.nearOne(fromExponent(nextRe,nextIm,polar),nextRe,nextIm,logRadius,angle);
          }
          r=nextRe-qr; i=nextIm-qi;
        }
        error=(error+4*Number.EPSILON*Math.max(1,Math.hypot(r,i)))*Math.hypot(qr+r,qi+i);
      }
      if(error>1e-3 || Math.abs(qi+i)>4e12)return bad();
      return fromExponent(qr+r,qi+i,polar);
    }
    return Object.freeze({method:'complex-repelling',realSymmetric:false,hasCut:false,continuousRawPhase:true,
      multiplier:p.slice(),fixed:div(p,k),baseLog:L,winding,
      evaluate:(x,y)=>solve(x,y,false),polar:(x,y)=>solve(x,y,true)});
  }
  globalThis.AtlasComplexBase=Object.freeze({create,logBase,orbit});
})();
