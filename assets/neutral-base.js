/* Endpoint branches for real-base tetration. No changes to the base-e solver.
   The parabolic construction follows the attracting Fatou-coordinate method
   for exp(1/e), Trappmann & Kouznetsov, Math. Comp. 81 (2012), 2207–2227.
   The optional entire branch is normalized at one via a specified inverse orbit. */
(() => {
  "use strict";
  const upper = Math.exp(1/Math.E), lower = Math.exp(-Math.E), turn = 2*Math.PI;
  const mul = (a,b) => [a[0]*b[0]-a[1]*b[1],a[0]*b[1]+a[1]*b[0]];
  function div(a,b) {
    const norm=b[0]*b[0]+b[1]*b[1];
    return [(a[0]*b[0]+a[1]*b[1])/norm,(a[1]*b[0]-a[0]*b[1])/norm];
  }
  function log1p(x,y) {
    const mod = Math.abs(x)<.5 && Math.abs(y)<.5
      ? .5*Math.log1p(x*(2+x)+y*y) : Math.log(Math.hypot(1+x,y));
    return [mod,Math.atan2(y,1+x)];
  }
  function fail(status="unsupported") {
    return {re:NaN,im:NaN,logAbs:NaN,phase:NaN,unwrappedPhase:NaN,status};
  }
  function value(re,im,polar) {
    if(!Number.isFinite(re)||!Number.isFinite(im))return fail("overflow");
    if(!polar)return {re,im,status:"ok"};
    const phase=re===0&&im===0?NaN:Math.atan2(im,re);
    return {logAbs:Math.log(Math.hypot(re,im)),phase,unwrappedPhase:phase,status:"ok"};
  }
  function api(solve,extras) {
    return Object.freeze({...extras, evaluate:(x,y)=>solve(x,y,false),polar:(x,y)=>solve(x,y,true)});
  }
  function parabolic() {
    // With u=w/e−1 and v=−2/u, one step is F(v)=−2/expm1(−2/v).
    // A(F(v))=A(v)+1. Matching powers gives A(v)≈v−log(v)/3+Σ c_j/v^j.
    const c=[1/18,1/135,-1/972,-71/27216,-8759/5103000,31/328050,
      183311/128595600,23721961/24249456000,-293758693/229157359200,
      -1513018279/564213195000];
    function correction(r,i) {
      const norm=r*r+i*i, br=r/norm,bi=-i/norm;
      let pr=0,pi=0;
      for(let j=c.length-1;j>=0;j--){
        const next=c[j]+pr*br-pi*bi; pi=pr*bi+pi*br;pr=next;
      }
      return [pr*br-pi*bi,pr*bi+pi*br];
    }
    // Real translation enforces T(0)=1 on the petal below the fixed point e.
    let v=2/(1-1/Math.E);
    for(let j=0;j<18;j++)v=-2/Math.expm1(-2/v);
    const origin=v-Math.log(v)/3+correction(v,0)[0]-18;
    function solve(x,y,polar) {
      if(!Number.isFinite(x)||!Number.isFinite(y)||Math.abs(x)>1024||Math.abs(y)>1e6)return fail();
      if(y===0){
        if(x<=-2)return fail("branch-cut");
        if(x===-1)return value(0,0,polar);
        if(x===0)return value(1,0,polar);
      }
      // Move right into the parabolic petal. Invert A by fixed-point iteration,
      // then use principal logarithms to bring the input back to x+iy.
      const steps=Math.max(0,Math.ceil(16-x)), target=x+steps+origin;
      let r=target+Math.log(Math.hypot(target,y))/3, i=y+Math.atan2(y,target)/3;
      for(let j=0;j<9;j++){
        const shift=correction(r,i);
        const nr=target+Math.log(Math.hypot(r,i))/3-shift[0], ni=y+Math.atan2(i,r)/3-shift[1];
        if(r===nr&&i===ni)break;
        r=nr;i=ni;
      }
      const norm=r*r+i*i;
      let ur=-2*r/norm,ui=2*i/norm;
      for(let j=0;j<steps;j++){const z=log1p(ur,ui);ur=z[0];ui=z[1];}
      return value(Math.E*(1+ur),Math.E*ui,polar);
    }
    return api(solve,{method:"parabolic",realSymmetric:true,hasCut:true,limit:Math.E});
  }
  function repelling(a) {
    if(!(a>0)||a===1||!Number.isFinite(a))throw Error("Choose a positive finite base other than 1.");
    // The upper inverse itinerary agrees with this real chart below the
    // lower endpoint. Share its long-translation and uncertainty handling.
    if(a<=lower && globalThis.AtlasComplexBase && globalThis.TowerOrbit){
      const model=AtlasComplexBase.create(a,0,{upperItinerary:true});
      return Object.freeze({...model,method:'repelling'});
    }
    const k=Math.log(a);
    // In the scaled value plane v=k w, F(v)=k exp(v). Choose the inverse
    // G(v)=Log(v/k)+2πi. The inverse orbit of the seed k enters Im v≥π.
    function inverse(r,i) {return [Math.log(Math.hypot(r,i)/Math.abs(k)),Math.atan2(i/k,r/k)+turn];}
    let qr=0,qi=turn;
    for(let j=0;j<52;j++){const next=inverse(qr,qi);qr=next[0];qi=next[1];}
    const q=[qr,qi],lr=Math.log(Math.hypot(qr,qi)),li=Math.atan2(qi,qr);
    // P(0)=q, P'(0)=1, P(q s)=k exp(P(s)). Work with D=P−q to preserve
    // the displacement through every forward step.
    const p=[[0,0],[1,0]], expD=[[1,0],[1,0]];
    let power=[qr,qi];
    for(let n=2;n<=12;n++){
      power=mul(power,q);
      let r=0,i=0;
      for(let j=1;j<n;j++){
        const t=mul(p[j],expD[n-j]);r+=j*t[0]/n;i+=j*t[1]/n;
      }
      const coefficient=div(mul(q,[r,i]),[power[0]-qr,power[1]-qi]);
      p.push(coefficient);expD.push([coefficient[0]+r,coefficient[1]+i]);
    }
    function displacement(r,i) {
      let pr=0,pi=0;
      for(let j=p.length-1;j>=1;j--){
        const nr=pr*r-pi*i+p[j][0];pi=pr*i+pi*r+p[j][1];pr=nr;
      }
      return [pr*r-pi*i,pr*i+pi*r];
    }
    // Normalize P(C)=k by continuing the chosen inverse orbit until small,
    // inverting the twelve-term polynomial, then scaling back by q^n.
    let wr=0,wi=turn,n=1;
    while(Math.hypot(wr-qr,wi-qi)>.07&&n<30){[wr,wi]=inverse(wr,wi);n++;}
    const dr=wr-qr,di=wi-qi;
    let sr=dr,si=di;
    for(let j=0;j<10;j++){const d=displacement(sr,si);sr+=dr-d[0];si+=di-d[1];}
    const logC=Math.log(Math.hypot(sr,si))+n*lr,argC=Math.atan2(si,sr)+n*li;
    function finalExp(r,i,polar) {
      const exponent={logAbs:r,phase:Math.atan2(Math.sin(i),Math.cos(i)),rawPhase:i};
      if(polar)return {...exponent,unwrappedPhase:i,status:"ok"};
      const magnitude=Math.exp(r);
      if(magnitude===0||!Number.isFinite(magnitude))return fail("overflow");
      return {...value(magnitude*Math.cos(i),magnitude*Math.sin(i),false),...exponent};
    }
    function solve(x,y,polar) {
      if(!Number.isFinite(x)||!Number.isFinite(y)||Math.abs(x)>1024||Math.abs(y)>1e6)return fail();
      // On this exact slice the anchor and the functional equation determine
      // all heights without rounding a highly unstable complex trajectory.
      if(y===0&&x===-1){
        if(!polar)return value(0,turn/k,false);
        const phase=Math.sign(k)*Math.PI/2;
        return {status:"ok",logAbs:Math.log(Math.abs(turn/k)),phase,unwrappedPhase:turn+phase};
      }
      if(y===0&&x===0&&polar)return {status:"ok",logAbs:0,phase:0,unwrappedPhase:turn};
      if(y===0&&Number.isInteger(x)&&x>=0){
        let w=1;
        for(let j=0;j<x;j++){
          if(j===x-1&&polar)return {logAbs:k*w,phase:0,unwrappedPhase:0,status:"ok"};
          w=Math.exp(k*w);if(!Number.isFinite(w))return fail("overflow");
        }
        return value(w,0,polar);
      }
      const size=logC+x*lr-y*li;
      const steps=Math.max(0,Math.ceil((size-Math.log(.055))/lr));
      if(steps>180)return fail();
      const amp=Math.exp(size-steps*lr), ang=argC+(x-steps)*li+y*lr;
      const tr=amp*Math.cos(ang),ti=amp*Math.sin(ang);
      if(steps===0&&polar){
        // Even in the local chart, supply the same global logarithm k T(z−1).
        const prev=div([tr,ti],q),d=displacement(prev[0],prev[1]);
        return finalExp(qr+d[0],qi+d[1],true);
      }
      const d=displacement(tr,ti);
      let r=d[0],i=d[1],error=4e-15*Math.hypot(r,i);
      for(let j=0;j<steps;j++){
        if(error>.001||Math.abs(qi+i)>1e13)return fail();
        if(j===steps-1)return finalExp(qr+r,qi+i,polar);
        // D(q s) = q expm1(D(s)). Use the stable small-argument identity.
        if(Math.abs(r)<.4&&Math.abs(i)<.4){
          const em=Math.expm1(r), sn=Math.sin(i/2);
          const re=em*Math.cos(i)-2*sn*sn,im=(em+1)*Math.sin(i);
          r=qr*re-qi*im;i=qr*im+qi*re;
        }else{
          const abs=k*Math.exp(qr+r), raw=qi+i;
          if(!Number.isFinite(abs))return fail("overflow");
          r=abs*Math.cos(raw)-qr;i=abs*Math.sin(raw)-qi;
        }
        error=(error+3e-16*Math.hypot(r,i))*Math.hypot(qr+r,qi+i);
      }
      return value((qr+r)/k,(qi+i)/k,polar);
    }
    return api(solve,{method:"repelling",continuousRawPhase:true,realSymmetric:false,hasCut:false,fixed:[qr/k,qi/k],
      multiplier:[qr,qi]});
  }
  globalThis.AtlasNeutralBase=Object.freeze({
    create(a){
      if(a===upper)return parabolic();
      if(a>0&&a<=lower)return repelling(a);
      throw Error("This branch is defined for the upper endpoint or for 0 < a ≤ exp(−e).");
    },createRepelling:repelling
  });
})();
