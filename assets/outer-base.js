/* Normalized two-fixed-point tetration for real bases above exp(1/e).
   Numerical strip construction, following Kouznetsov (2009) and the
   arbitrary-base boundary conditions studied by Paulsen & Cowgill (2017). */
(() => {
  "use strict";
  const critical=Math.exp(1/Math.E), pi=Math.PI;
  const yieldTurn=()=>new Promise(resolve=>setTimeout(resolve,0));
  function closestFixed(logA) {
    // If m=L*ln(a), then m*exp(-m)=ln(a). With Im m=v and m e^-m real,
    // Re m=v cot(v). The principal conjugate pair has 0<v<π.
    let lo=0,hi=pi;
    for(let i=0;i<55;i++){
      const v=(hi+lo)/2;
      const f=v<1e-4 ? -1+v*v/2 : Math.log(v/Math.sin(v))-v/Math.tan(v);
      if(f>Math.log(logA))hi=v;else lo=v;
    }
    const v=(lo+hi)/2;
    return {re:v/Math.tan(v)/logA,im:v/logA,angle:v};
  }
  // Composite Gauss–Legendre quadrature. 16 nodes per panel.
  const gx=[.095012509837637440,.28160355077925891,.45801677765722739,.61787624440264375,
    .75540440835500303,.86563120238783174,.94457502307323258,.98940093499164993];
  const gw=[.18945061045506850,.18260341504492359,.16915651939500254,.14959598881657673,
    .12462897125553387,.095158511682492785,.062253523938647893,.027152459411754095];
  function quadrature(height,panelWidth=1.5){
    const halves=Math.ceil(height/panelWidth),radius=height/(2*halves),nodes=[],weights=[];
    for(let j=0;j<halves;j++){
      const center=(2*j+1)*radius;
      for(let k=7;k>=0;k--){nodes.push(center-radius*gx[k]);weights.push(radius*gw[k]/(2*pi));}
      for(let k=0;k<8;k++){nodes.push(center+radius*gx[k]);weights.push(radius*gw[k]/(2*pi));}
    }
    return {nodes,weights};
  }
  function divide(r,i,x,y){const d=x*x+y*y;return [(r*x+i*y)/d,(i*x-r*y)/d];}
  function caps(x,y,H,L){
    function difference(ar,ai,br,bi){return [Math.log(Math.hypot(ar,ai)/Math.hypot(br,bi)),Math.atan2(ai,ar)-Math.atan2(bi,br)];}
    const a=difference(-1-x,H-y,1-x,H-y),b=difference(1-x,-H-y,-1-x,-H-y);
    return [(L.re*(a[1]+b[1])+L.im*(a[0]-b[0]))/(2*pi),
            -(L.re*(a[0]+b[0])-L.im*(a[1]-b[1]))/(2*pi)];
  }
  const no=status=>({status,re:NaN,im:NaN,phase:NaN,unwrappedPhase:NaN,logAbs:NaN});
  // Beyond a resolved strip, the leading displacement from L is C exp(z Log μ),
  // μ = k L. Calibrate C independently on each side. Two interior estimates
  // must agree before extrapolation. These checks are numerical, not bounds.
  function createStripTail(k,upper,lower,limit,noise,sample){
    const fits=new Map();
    function fit(L){
      const mr=k.re*L.re-k.im*L.im,mi=k.re*L.im+k.im*L.re;
      const rate=Math.log(Math.hypot(mr,mi)),theta=Math.atan2(mi,mr);
      // The next term has coefficient k / (2 (μ−1)) in displacement units.
      const curvature=Math.hypot(k.re,k.im)/Math.hypot(mr-1,mi);
      function probe(level){
        const y=level/theta;
        if(!(Math.abs(y)<limit))return null;
        const p=sample(y),dr=p.re-L.re,di=p.im-L.im,d=Math.hypot(dr,di);
        if(p.status!=='ok'||!(d*curvature<.05 && d>4*noise))return null;
        const scale=Math.exp(level),c=scale*Math.cos(y*rate),s=scale*Math.sin(y*rate);
        return {re:c*dr+s*di,im:c*di-s*dr,error:scale*(noise+d*d*curvature)};
      }
      const p=probe(6),q=probe(7);
      if(!p||!q)return null;
      const gap=Math.hypot(p.re-q.re,p.im-q.im),size=Math.hypot(q.re,q.im);
      if(!(gap<.03*size))return null;
      return {L,rate,theta,mi,curvature,q,size,error:Math.max(q.error,2*gap)};
    }
    return (x,y,polar)=>{
      const side=y>0?upper:lower;
      if(!fits.has(side))fits.set(side,fit(side));
      const f=fits.get(side);
      if(!f)return no('unsupported');
      const {L,rate,theta,mi,curvature,q,size,error}=f;
      // A large real shift can undo the decay, even far up a vertical line.
      const scale=Math.exp(x*rate-y*theta),angle=x*theta+y*rate;
      const uncertainty=scale*(error+scale*size*size*curvature);
      if(!(y*theta>7 && Math.abs(angle)<1e8 && scale*size*curvature<.001 &&
           uncertainty<1e-7*Math.min(1,Math.hypot(L.re,L.im))))return no('unsupported');
      const c=scale*Math.cos(angle),s=scale*Math.sin(angle);
      const re=L.re+c*q.re-s*q.im,im=L.im+c*q.im+s*q.re;
      if(!polar)return {status:'ok',re,im};
      const phase=Math.atan2(im,re),unwrappedPhase=phase+2*pi*Math.round((mi-phase)/(2*pi));
      return {status:'ok',logAbs:Math.log(Math.hypot(re,im)),phase,unwrappedPhase};
    };
  }
  function* construct(a,options){
    const c=Math.log(a);
    if(!(a>critical && Number.isFinite(a)))throw Error("This strip solver needs a finite base above exp(1/e).");
    const L=closestFixed(c), H=Math.min(96,Math.max(17,28/L.angle));
    const {nodes:y,weights}=quadrature(H),n=y.length;
    const blocked=()=>options.signal?.aborted;
    const ensureActive=()=>{if(blocked())throw Error("Base selection changed.");};
    const sumR=new Float64Array(n),sumI=new Float64Array(n),diffR=new Float64Array(n),diffI=new Float64Array(n);
    const Er=new Float64Array(n),Ei=new Float64Array(n),capR=new Float64Array(n),capI=new Float64Array(n);
    const anchor=options.anchor;
    const matrix=anchor ? null : new Float64Array(n*n*4);
    function replace(j,re,im){
      Er[j]=re;Ei[j]=im;
      const m=Math.exp(c*re),rightR=m*Math.cos(c*im),rightI=m*Math.sin(c*im);
      const leftR=Math.log(Math.hypot(re,im))/c,leftI=Math.atan2(im,re)/c;
      sumR[j]=rightR+leftR;sumI[j]=rightI+leftI;
      diffR[j]=leftR-rightR;diffI[j]=leftI-rightI;
    }
    // A conjugate fixed-point normal form is a useful initial profile near
    // the parabolic endpoint. It places height zero close to value one.
    const seed=Math.min(1,.8/c),tangent=(seed-L.re)/L.im;
    for(let i=0;i<n;i++){
      if(anchor){
        if(anchor.line.length!==2*n)throw RangeError('Invalid cached strip mesh.');
        replace(i,anchor.line[2*i],anchor.line[2*i+1]);
        continue;
      }
      const v=Math.tanh(L.angle*y[i]/2),den=1+(tangent*v)**2;
      replace(i,L.re+L.im*tangent*(1-v*v)/den,L.im*v*(1+tangent*tangent)/den);
      [capR[i],capI[i]]=caps(0,y[i],H,L);
      for(let j=0;j<n;j++){
        const d=y[j]-y[i],m=-y[j]-y[i],q=weights[j]/(1+d*d),t=weights[j]/(1+m*m);
        const k=4*(i*n+j);
        matrix[k]=q+t;matrix[k+1]=m*t-d*q;
        matrix[k+2]=q-t;matrix[k+3]=d*q+m*t;
      }
    }
    let residual=anchor ? anchor.residual : Infinity;
    for(let step=0;!anchor && step<220;step++){
      residual=0;
      for(let i=0;i<n;i++){
        let re=capR[i],im=capI[i],k=4*i*n;
        for(let j=0;j<n;j++,k+=4){
          re+=matrix[k]*sumR[j]+matrix[k+1]*diffI[j];
          im+=matrix[k+2]*sumI[j]+matrix[k+3]*diffR[j];
        }
        residual=Math.max(residual,Math.hypot(re-Er[i],im-Ei[i]));replace(i,re,im);
      }
      if(!Number.isFinite(residual))throw Error("The strip solver could not resolve this base.");
      if(residual<3e-11)break;
      if(step%3===0){yield;ensureActive();}
    }
    function direct(x,h){
      let [re,im]=caps(x,h,H,L);
      for(let j=0;j<n;j++)for(const s of [1,-1]){
        const v=s*y[j]-h,pr=1-x,pl=-1-x,qr=weights[j]/(pr*pr+v*v),ql=weights[j]/(pl*pl+v*v);
        const rr=(sumR[j]-diffR[j])*.5,ri=s*(sumI[j]-diffI[j])*.5;
        const lr=(sumR[j]+diffR[j])*.5,li=s*(sumI[j]+diffI[j])*.5;
        re+=qr*(rr*pr+ri*v)-ql*(lr*pl+li*v);
        im+=qr*(ri*pr-rr*v)-ql*(li*pl-lr*v);
      }
      return [re,h===0?0:im];
    }
    function moveReal(w,k){
      for(let j=0;j<k;j++)w=Math.exp(c*w);
      for(let j=0;j>k;j--)w=Math.log(w)/c;
      return w;
    }
    let k=0,w=direct(0,0)[0];
    const step=w<1?1:-1;
    while((w-1)*step<0 && Math.abs(k)<500 && w>0){w=moveReal(w,step);k+=step;}
    if(!Number.isFinite(w)||Math.abs(k)>=500)throw Error("The normalization is unresolved this close to the boundary.");
    let lower=Math.min(k,k-step),upper=Math.max(k,k-step);
    for(let i=0;i<47;i++){
      const q=(lower+upper)/2,s=Math.floor(q+.5);
      if(moveReal(direct(q-s,0)[0],s)>1)upper=q;else lower=q;
    }
    const shift=(lower+upper)/2;
    let seam=0;
    for(const h of [0,.31,1,2.2,4,8]){
      const [u,v]=direct(-.5,h),[rr,ii]=direct(.5,h),m=Math.exp(c*u);
      seam=Math.max(seam,Math.hypot(m*Math.cos(c*v)-rr,m*Math.sin(c*v)-ii));
    }
    if(!(seam<3e-7 && residual<2e-7))
      throw Error("The strip solver did not meet its numerical tolerance for this base.");
    // Cache Taylor charts at vertical spacing 1/2. Coefficients follow
    // directly by expanding 1/(wall-z) and log(corner-z) in Cauchy's formula.
    if(options.recordNodes){
      const line=[];
      for(let j=0;j<n;j++)line.push(Er[j],Ei[j]);
      options.recordNodes({line,residual});
    }
    const charts=new Map(),order=30;
    function chart(h){
      if(charts.has(h))return charts.get(h);
      const R=new Float64Array(order+1),I=new Float64Array(order+1);
      [R[0],I[0]]=caps(0,h,H,L);
      for(const top of [1,-1])for(const side of [-1,1]){
        const [rr,ii]=divide(1,0,side,top*H-h);
        let pr=rr,pii=ii;
        const orientation=-top*side;
        const fr=-orientation*top*L.im/(2*pi),fi=orientation*L.re/(2*pi);
        for(let p=1;p<=order;p++){
          R[p]+=(fr*pr-fi*pii)/p;I[p]+=(fr*pii+fi*pr)/p;
          const nr=pr*rr-pii*ii;pii=pr*ii+pii*rr;pr=nr;
        }
      }
      for(let j=0;j<n;j++)for(const s of [1,-1])for(const side of [-1,1]){
        const [rr,ii]=divide(1,0,side,s*y[j]-h);
        const wr=side*weights[j]*(sumR[j]-side*diffR[j])*.5;
        const wi=side*weights[j]*s*(sumI[j]-side*diffI[j])*.5;
        let pr=wr*rr-wi*ii,vi=wr*ii+wi*rr;
        for(let p=0;p<=order;p++){
          R[p]+=pr;I[p]+=vi;
          const nr=pr*rr-vi*ii;vi=pr*ii+vi*rr;pr=nr;
        }
      }
      charts.set(h,[R,I]);return [R,I];
    }
    function central(x,h){
      const mid=Math.round(h*2)*.5,[r,i]=chart(mid),y=h-mid;
      let re=r[order],im=i[order];
      for(let j=order-1;j>=0;j--){const v=r[j]+re*x-im*y;im=i[j]+re*y+im*x;re=v;}
      return [re,h===0?0:im];
    }
    const logK=Math.log(c);
    const tail=createStripTail({re:c,im:0},L,{re:L.re,im:-L.im},H-3,
      Math.max(4e-10,seam*2,residual*4),h=>solve(0,h,false));
    function solve(x,y,polar){
      if(!Number.isFinite(x)||!Number.isFinite(y)||Math.abs(x)>1024)return no("unsupported");
      if(Math.abs(y)>H-3)return tail(x,y,polar);
      if(x<=-2&&y===0)return no("branch-cut");
      const h=Math.abs(y),s=y<0?-1:1,t=x+shift;
      let steps=Math.floor(t+.5),[re,im]=central(t-steps,h);
      if(y===0 && Number.isInteger(x)){re=1;im=0;steps=x;}
      let err=Math.max(4e-10,seam*2,residual*4);
      // For long forward translations use the same bounded-disk handling
      // as the variable-base strip. Keep short real tower offsets below.
      if(steps>12 && h!==0 && globalThis.TowerOrbit)
        return TowerOrbit.translate(a,0,steps,re,s*im,{re:c,im:0},err,polar);
      let unitLogRadius,unitAngle,residualData,seed;
      while(steps<0){const angle=Math.atan2(im,re);re=Math.log(Math.hypot(re,im))/c;im=angle/c;steps++;}
      while(steps>0){
        const ang=c*im,logR=c*re;
        if(h!==0 && Math.abs(c)*err>1e-3)return no("unsupported");
        if(steps>2 && logK+logR<=-2*Math.LN2)
          seed={logRadius:logR,angle:s*ang,count:steps-1};
        if(steps===2){
          unitLogRadius=logK+logR;
          unitAngle=ang;
        }
        if(steps===1){
          if(unitLogRadius<=-2*Math.LN2)
            residualData=Tetration.nearOne({},logR,ang,unitLogRadius,unitAngle,s);
          else if(seed)residualData=Tetration.towerOffset({},c,seed);
          if(polar)return {status:"ok",phase:s*Math.atan2(Math.sin(ang),Math.cos(ang)),unwrappedPhase:s*ang,logAbs:logR,...residualData};
        }
        const mag=Math.exp(logR);
        if(!Number.isFinite(mag)||(mag===0&&steps===1))return no("overflow");
        err=mag*(Math.abs(c)*err+5*Number.EPSILON);
        re=mag*Math.cos(ang);im=mag*Math.sin(ang);steps--;
      }
      im*=s;
      if(!Number.isFinite(re)||!Number.isFinite(im))return no("unsupported");
      if(!polar)return {status:"ok",re,im,...residualData};
      const r=Math.hypot(re,im),ph=r===0?NaN:Math.atan2(im,re);
      return {status:"ok",logAbs:Math.log(r),phase:ph,unwrappedPhase:ph};
    }
    return {evaluate:(x,y)=>solve(x,y,false),polar:(x,y)=>solve(x,y,true),fixed:L,stripHeight:H,shift,seam,residual};
  }
  async function create(a,options={}) {
    const run=construct(a,options);
    for(let step=run.next();;step=run.next()) {
      if(step.done)return step.value;
      await yieldTurn();
    }
  }
  function createImmediate(a) {
    const run=construct(a,{anchor:globalThis.BaseFieldAnchors?.[a]});
    for(let step=run.next();;step=run.next()) if(step.done)return step.value;
  }
  globalThis.AtlasOuterBase=Object.freeze({create,createImmediate,quadrature,createStripTail,closestFixed:a=>closestFixed(Math.log(a))});
})();
