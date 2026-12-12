/* Continue the real attracting Koenigs chart in the base parameter.
   Coordinates: k=Log(base), multiplier μ=k exp(μ), displacement d=k*w−μ.
   One step is d ↦ μ expm1(d). */
(() => {
  'use strict';
  const tau=2*Math.PI;
  const add=(a,b)=>[a[0]+b[0],a[1]+b[1]];
  const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]];
  const scale=(a,r)=>[r*a[0],r*a[1]];
  const mul=(a,b)=>[a[0]*b[0]-a[1]*b[1],a[0]*b[1]+a[1]*b[0]];
  const abs=a=>Math.hypot(a[0],a[1]);
  const angle=a=>Math.atan2(a[1],a[0]);
  const div=(a,b)=>{
    const s=Math.max(Math.abs(b[0]),Math.abs(b[1])),r=b[0]/s,i=b[1]/s;
    return [(a[0]*r+a[1]*i)/(r*r+i*i)/s,(a[1]*r-a[0]*i)/(r*r+i*i)/s];
  };
  const cis=(radius,theta)=>[radius*Math.cos(theta),radius*Math.sin(theta)];
  const exp=z=>cis(Math.exp(z[0]),z[1]);
  function expm1([r,i]) {
    const e=Math.expm1(r);
    return [e*Math.cos(i)-2*Math.sin(i/2)**2,(1+e)*Math.sin(i)];
  }
  function log1p([r,i]){
    return [Math.abs(r)<.4&&Math.abs(i)<.4?.5*Math.log1p(r*(2+r)+i*i):Math.log(Math.hypot(1+r,i)),Math.atan2(i,1+r)];
  }
  function invalid(status='unsupported') {
    return {re:NaN,im:NaN,logAbs:NaN,phase:NaN,unwrappedPhase:NaN,status};
  }
  function pack(w,polar){
    if(!w.every(Number.isFinite))return invalid();
    if(!polar)return {re:w[0],im:w[1],status:'ok'};
    const modulus=abs(w),phase=modulus===0?NaN:angle(w);
    return {logAbs:Math.log(modulus),phase,unwrappedPhase:phase,status:'ok'};
  }

  // At the neutral upper endpoint, parameterize lambda=1-s and invert
  // log(1-s)+s = log(e*k). This retains small s even when e*k rounds to 1.
  function multiplier(k,a,b) {
    if(k[0]>.28 && Math.abs(k[1])<.1) {
      const critical=Math.exp(1/Math.E);
      // e*(k-1/e) depends on the offset from the *represented* endpoint.
      const delta=[Math.E*(Math.log1p((a-critical)/critical)+.5*Math.log1p((b/a)**2)),Math.E*k[1]];
      const logDelta=log1p(delta);
      const initial=scale(logDelta,-2);
      let s=cis(Math.sqrt(abs(initial)),angle(initial)/2);
      for(let j=0;j<12;j++){
        let lhs;
        if(abs(s)<.4) {
          let v=scale(mul(s,s),-1),sum=scale(v,.5);
          for(let n=3;n<60;n++) {
            v=mul(v,s);sum=add(sum,scale(v,1/n));
            if(abs(v)<1e-18*abs(sum))break;
          }
          lhs=sum;
        }else lhs=add(log1p(scale(s,-1)),s);
        const ds=div(mul(sub(lhs,logDelta),[s[0]-1,s[1]]),s);
        s=sub(s,ds);
        if(abs(ds)<2e-16*abs(s))break;
      }
      return [1-s[0],-s[1]];
    }
    let v=[0,0];
    for(let j=1;j<=12;j++){
      const target=scale(k,j/12);
      for(let i=0;i<20;i++){
        const w=mul(target,exp(v)),delta=div(sub(v,w),sub([1,0],w));
        v=sub(v,delta); if(abs(delta)<2e-16*Math.max(1,abs(v)))break;
      }
    }
    return v;
  }
  function polyRatio(coeff,z){
    // P(z)/z extends to 1 at z=0, including arguments that underflow.
    let p=coeff[coeff.length-1];
    for(let n=coeff.length-2;n>=1;n--)p=add(mul(p,z),coeff[n]);
    return p;
  }
  function poly(coeff,z,derivative=false){
    if(!derivative)return mul(polyRatio(coeff,z),z);
    let p=coeff[coeff.length-1],d=[0,0];
    for(let n=coeff.length-2;n>=1;n--){
      d=add(mul(d,z),p);
      p=add(mul(p,z),coeff[n]);
    }
    return [mul(p,z),add(p,mul(d,z))];
  }
  // Nearby neutral multipliers may need many elementary iterations. Within a
  // shrinking disk, square a short Taylor jet to jump a power of two at once.
  function blocks(lambda,inverse) {
    const mag=abs(lambda);
    if(mag<.95)return [];
    const order=20, positive=lambda[0]>0, ratio=positive?.5:Math.SQRT1_2;
    const initialRadius=positive?.32:.42;
    let radius=initialRadius,series=Array.from({length:order+1},()=>[0,0]);
    series[1]=inverse?div([1,0],lambda):lambda;
    for(let j=2;j<=order;j++)
      series[j]=inverse?scale(div(series[j-1],lambda),-radius*(j-1)/j):scale(series[j-1],radius/j);
    const result=[];
    for(let steps=1;steps<2**40 && steps*(-Math.log(mag))<.45;steps*=2){
      if(steps>=8)result.push({steps,radius,series});
      const inner=series.map((z,j)=>scale(z,ratio**j));
      const squared=Array.from({length:order+1},()=>[0,0]);
      let power=inner;
      for(let j=1;j<=order;j++){
        for(let m=j;m<=order;m++)squared[m]=add(squared[m],scale(mul(series[j],power[m]),1/ratio));
        const next=Array.from({length:order+1},()=>[0,0]);
        for(let m=j;m<order;m++)for(let n=1;n<=order-m;n++)
          next[m+n]=add(next[m+n],mul(power[m],inner[n]));
        power=next;
      }
      series=squared; radius*=ratio;
    }
    return result.reverse();
  }
  function create(a,b) {
    const kl=AtlasComplexBase.logBase(a,b),k=[kl.re,kl.im],L=multiplier(k,a,b);
    const mag=abs(L),logMag=Math.log(mag),q=exp(L);
    if(!(mag>0&&mag<1))throw RangeError('The selected fixed point has no resolved attracting multiplier.');
    // One logarithm in the multiplier plane continues both real germs and
    // is regular across both directions of the imaginary parameter axis near 1.
    const principal=angle(L);
    const arg=principal<=-3*Math.PI/4 ? principal+tau : principal;
    const ell=[logMag,arg];
    const sc=L[0]>0?abs(sub([1,0],L)):Math.sqrt(abs(add([1,0],L)));
    const terms=27,coeff=[[0,0],[1,0]],expCoeff=[[1,0],[sc,0]];
    let p=[1,0];
    for(let n=2;n<=terms;n++){
      p=mul(p,L);
      let sum=[0,0];
      for(let j=1;j<n;j++)sum=add(sum,scale(mul(coeff[j],expCoeff[n-j]),j/n));
      const next=div(sum,sub(p,[1,0]));
      coeff[n]=next;expCoeff[n]=scale(mul(next,p),sc);
    }
    const forward=blocks(L,false),backward=blocks(L,true);
    const displacement=scale(expm1(L),-1), seed=mul(k,displacement);
    const tiny=mag<1e-8;
    const logK=Math.log(abs(k)),argK=angle(k);
    let d=seed,n=0,passes=0;
    while(abs(d)>.13*sc && passes++<4096){
      const size=abs(d),block=forward.find(q=>size<.88*q.radius);
      if(block){d=scale(poly(block.series,scale(d,1/block.radius)),block.radius);n+=block.steps;}
      else{d=mul(L,expm1(d));n++;}
    }
    if(!(abs(d)<=.13*sc))throw RangeError('The attracting orbit could not be normalized at this parameter.');
    const target=scale(d,1/sc);
    let t=target;
    for(let j=0;j<8;j++){
      const [p,dp]=poly(coeff,t,true),delta=div(sub(p,target),dp);
      t=sub(t,delta);
      if(abs(delta)<2e-16*abs(t))break;
    }
    // d(0) = k(1−q) is of order k². Its two factors can be stored
    // individually long after their product has underflowed. In this regime
    // replacing P⁻¹(d/sc) by d/sc incurs relative error O(|k|²).
    const C=tiny ? [logK+Math.log(abs(displacement))-Math.log(sc),argK+angle(displacement)]
      : [Math.log(abs(t))-n*logMag,angle(t)-n*arg];
    // n can be large. For a negative multiplier reduce its exact half-turns
    // separately to preserve the small displacement from the real bank.
    if(!tiny && L[0]<0)C[1]=angle(t)-(n%2)*Math.PI-n*(arg-Math.PI);
    function chartD(x,y,derivative=false) {
      const v=mul([x,y],ell), size=C[0]+v[0];
      let shifts=Math.max(0,Math.ceil((Math.log(.18)-size)/logMag));
      if(!Number.isFinite(shifts)||shifts>2**40)return null;
      let theta=C[1]+v[1]+shifts*arg;
      if(L[0]<0)theta=C[1]+v[1]+(shifts%2)*Math.PI+shifts*(arg-Math.PI);
      if(Math.abs(theta)>1e11)return null;
      const u=cis(Math.exp(size+shifts*logMag),theta);
      let w,dp;
      if(derivative){const pair=poly(coeff,u,true);w=scale(pair[0],sc);dp=scale(mul(pair[1],u),sc);}
      else w=scale(poly(coeff,u),sc);
      let count=0;
      while(shifts>0){
        if(++count>3000)return null;
        const size=abs(w),block=backward.find(q=>q.steps<=shifts&&size<.88*q.radius);
        if(block){
          const r=scale(w,1/block.radius);
          if(derivative){const pair=poly(block.series,r,true);dp=mul(dp,pair[1]);w=scale(pair[0],block.radius);}
          else w=scale(poly(block.series,r),block.radius);
          shifts-=block.steps;
        }else{
          const r=div(w,L);
          if(abs(add([1,0],r))<8e-12)return null;
          if(derivative)dp=div(dp,add(L,w));
          w=log1p(r);shifts--;
        }
      }
      return derivative?[w,dp]:w;
    }
    // Shooting the inverse orbit back to the anchor removes drift accumulated
    // when the attracting multiplier is very close to the neutral circle.
    let reliable=tiny;
    for(let j=0;!reliable && j<5;j++){
      const pair=chartD(0,0,true);
      if(!pair)break;
      const error=sub(pair[0],seed);
      if(abs(error)<Math.max(1e-13,2e-12*abs(seed))*abs(k)){reliable=true;break;}
      if(j===4){reliable=abs(error)<2e-7*abs(k);break;}
      const corr=div(error,pair[1]);C[0]-=corr[0];C[1]-=corr[1];
    }
    if(!reliable || !Number.isFinite(C[0]))throw RangeError('The attracting chart misses its normalization tolerance here.');
    // Display slits through the lifted images of the log singularities.
    function crossed(x,y,X,Y) {
      const A=mul([x,y],ell),B=mul([X,Y],ell);
      return [2,3].some(j=>{
        if(j===3 && L[0]>=0)return false;
        const lo=-j*logMag,ang=-j*arg;
        if(Math.max(A[0],B[0])+1e-13<lo)return false;
        let t=A[1],T=B[1];
        if(Math.min(A[0],B[0])<lo&&A[0]!==B[0]){
          const at=t+(T-t)*(lo-A[0])/(B[0]-A[0]);
          if(A[0]<lo)t=at;else T=at;
        }
        const eps=6e-14*Math.max(1,Math.abs(t),Math.abs(T));
        return Math.ceil((Math.min(t,T)-ang-eps)/tau)<=Math.floor((Math.max(t,T)-ang+eps)/tau);
      });
    }
    function solve(x,y,polar) {
      if(!Number.isFinite(x)||!Number.isFinite(y)||Math.abs(x)>1024||Math.abs(y)>1e5)return invalid();
      if(y===0 && x===-1)return pack([0,0],polar);
      if(y===0 && Number.isInteger(x)&&x>=0){
        const o=AtlasComplexBase.orbit(a,b,x),z=o.points[x];
        return z?pack([z.re,z.im],polar):invalid(o.status);
      }
      if(crossed(x,y,x,y))return invalid('branch-cut');
      if(tiny){
        const v=mul([x,y],ell),size=C[0]+v[0],theta=C[1]+v[1];
        if(size<=Math.log(.18)){
          const t=cis(Math.exp(size),theta);
          const normalized=cis(Math.exp(size+Math.log(sc)-logK),theta-argK);
          return pack(add(q,mul(normalized,polyRatio(coeff,t))),polar);
        }
      }
      const w=chartD(x,y);
      return w?pack(add(q,div(w,k)),polar):invalid();
    }
    return {method:'continued-attracting',realSymmetry:false,normalized:true,fixedPoint:q,multiplier:L,
      evaluate:(x,y)=>solve(x,y,false),polar:(x,y)=>solve(x,y,true),crossesCut:crossed};
  }
  // Near the coalescing fixed points the normalized Koenigs coordinate becomes
  // ill-conditioned. Use the real Fatou value in a central height strip and
  // its numerical base derivative from the two conjugate vertical directions.
  // Positive and negative unit shifts then use the actual complex k.
  let endpointData;
  function endpoint(a,b) {
    const radius=.0004;
    if(!endpointData){
      const samples=[radius,-radius,radius/2,-radius/2].map(h=>create(a,h));
      endpointData={real:AtlasNeutralBase.create(a),samples};
    }
    const {real,samples}=endpointData,kl=AtlasComplexBase.logBase(a,b),k=[kl.re,kl.im];
    const k0=Math.log(a);
    return shiftedChart(a,b,k,k0,real,(t,y)=>{
      const anchor=real.evaluate(t,y),v=samples.map(m=>m.evaluate(t,y));
      if(anchor.status!=='ok'||v.some(z=>z.status!=='ok'))return null;
      const z0=[anchor.re,anchor.im],ws=v.map(z=>[z.re,z.im]);
      const d1=scale(sub(ws[0],ws[1]),.5/radius);
      const d2=scale(sub(ws[2],ws[3]),1/radius);
      const correction=scale(add(d2,scale(sub(d2,d1),1/3)),b);
      let w=add(z0,correction);
      const curvature=abs(sub(scale(add(ws[2],ws[3]),.5),z0))*(2*b/radius)**2;
      let err=2e-12*Math.max(1,abs(w))+Math.abs(b)*abs(sub(d2,d1))+2*curvature;
      return {w,err};
    },'parabolic-parameter-jet',1e-6);
  }

  // Approximate only the normalized central height strip in the real base.
  // Five symmetric nodes include the exact parabolic chart. Compare against
  // the nested three-node interpolant before propagating a sample.
  const critical=Math.exp(1/Math.E), step=.012;
  let realNodes;
  const seedSamples=new Map();
  async function nearCritical(a){
    if(!realNodes){
      realNodes=Promise.all([-2,-1,0,1,2].map(i=>i<0
        ? AtlasRegularBase.create(critical+i*step)
        : i===0 ? AtlasNeutralBase.create(critical) : AtlasOuterBase.create(critical+i*step)))
        .catch(error=>{realNodes=null;throw error;});
    }
    return interpolateCritical(a,await realNodes);
  }
  // Base-field probes use the same five real anchors and the same validation.
  // Construct the two full strips once per sweep, only if this narrow real
  // interval is actually sampled.
  let immediateNodes;
  function nearCriticalImmediate(a) {
    if(!immediateNodes)immediateNodes=[-2,-1,0,1,2].map(i=>i<0
      ? AtlasRegularBase.create(critical+i*step)
      : i===0 ? AtlasNeutralBase.create(critical) : AtlasOuterBase.createImmediate(critical+i*step));
    return interpolateCritical(a,immediateNodes);
  }
  function interpolateCritical(a,charts) {
    const u=(a-critical)/step;
    const weights=nodes=>nodes.map(i=>nodes.reduce((w,j)=>i===j?w:w*(u-j)/(i-j),1));
    const fine=weights([-2,-1,0,1,2]), coarse=weights([-1,0,1]);
    return shiftedChart(a,0,[Math.log(a),0],1/Math.E,charts[2],(t,y)=>{
      const key=t+','+y;
      let points=seedSamples.get(key);
      if(!points){
        points=charts.map(chart=>chart.evaluate(t,y));
        if(points.some(p=>p.status!=='ok'))return null;
        if(seedSamples.size>=65536)seedSamples.clear();
        seedSamples.set(key,points);
      }
      const sum=(w,start)=>w.reduce((v,k,i)=>[v[0]+k*points[i+start].re,v[1]+k*points[i+start].im],[0,0]);
      const w=sum(fine,0);
      return {w,err:2e-9*Math.max(1,abs(w))+abs(sub(w,sum(coarse,1)))};
    },'near-critical-real-interpolation',2e-4);
  }

  function shiftedChart(a,b,k,k0,real,seed,method,tolerance){
    const logK=Math.log(abs(k)),argK=angle(k);
    function solve(x,y,polar) {
      if(!Number.isFinite(x)||!Number.isFinite(y)||Math.abs(x)>1024||Math.abs(y)>64)return invalid();
      if(x<=-2&&y===0)return invalid('branch-cut');
      if(y===0&&x===-1)return pack([0,0],polar);
      if(y===0&&Number.isInteger(x)&&x>=0){
        const data=AtlasComplexBase.orbit(a,b,x),w=data.points[x];
        return w?pack([w.re,w.im],polar):invalid(data.status);
      }
      let shifts=Math.floor(x+.5),t=x-shifts;
      const initial=seed(t,y);
      if(!initial)return invalid();
      let {w,err}=initial,finalExponent,unitLogRadius,unitAngle,small;
      if(err>tolerance*Math.max(1,abs(w)))return invalid();
      while(shifts>0){
        const exponent=mul(k,w);
        if(abs(k)*err>1e-3 || Math.abs(exponent[1])>4e12)return invalid();
        if(shifts>2 && b===0 && k[0]>0 && logK+exponent[0]<=-2*Math.LN2)
          small={logRadius:exponent[0],angle:exponent[1],count:shifts-1};
        if(shifts===2){
          unitLogRadius=logK+exponent[0];
          unitAngle=argK+exponent[1];
        }
        if(shifts===1){
          finalExponent={logAbs:exponent[0],phase:Math.atan2(Math.sin(exponent[1]),Math.cos(exponent[1])),rawPhase:exponent[1]};
          if(unitLogRadius<=-2*Math.LN2)
            Tetration.nearOne(finalExponent,exponent[0],exponent[1],unitLogRadius,unitAngle);
          else if(small)Tetration.towerOffset(finalExponent,k[0],small);
          if(polar)return {status:'ok',...finalExponent,unwrappedPhase:exponent[1]};
        }
        w=exp(exponent);if(!w.every(Number.isFinite))return invalid('overflow');
        err=abs(w)*(abs(k)*err+4e-16*Math.max(1,abs(exponent)));shifts--;
      }
      while(shifts<0){
        const m=abs(w);
        if(m<=10*err || m===0)return invalid();
        t--;
        const reference=real.evaluate(t,y);
        if(reference.status!=='ok')return invalid();
        const principal=angle(w),target=k0*reference.im;
        const lifted=principal+tau*Math.round((target-principal)/tau);
        if(Math.abs(lifted-target)>Math.PI*.9)return invalid();
        w=div([Math.log(m),lifted],k);err=err/(abs(k)*m)+4e-16*Math.max(1,abs(w));shifts++;
      }
      return err<10*tolerance*Math.max(1,abs(w))?{...pack(w,polar),...finalExponent}:invalid();
    }
    return {method,realSymmetry:b===0,hasCut:true,
      evaluate:(x,y)=>solve(x,y,false),polar:(x,y)=>solve(x,y,true)};
  }
  function fixedPoint(a,b) {
    const k=AtlasComplexBase.logBase(a,b),q=exp(multiplier([k.re,k.im],a,b));
    return {re:q[0],im:q[1]};
  }
  globalThis.AtlasContinuedRegular=Object.freeze({create,endpoint,nearCritical,nearCriticalImmediate,fixedPoint});
})();
