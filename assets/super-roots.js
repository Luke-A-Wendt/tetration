/* Invert the base, not the height. The second-height Lambert solver lives
   in super-functions.js. Every result here represents one local choice. */
(() => {
  'use strict';
  const norm=Math.hypot, tau=2*Math.PI;
  const fail=status=>({status,chart:0,re:NaN,im:NaN,logAbs:NaN,phase:NaN});
  const point=(re,im,residual)=>({re,im,residual,chart:11,status:'ok',phase:Math.atan2(im,re),logAbs:Math.log(norm(re,im))});
  const ok=v=>v?.status==='ok'&&Number.isFinite(v.re)&&Number.isFinite(v.im);
  const divide=(x,y,a,b)=>{
    const m=norm(a,b);
    return [(x*(a/m)+y*(b/m))/m,(y*(a/m)-x*(b/m))/m];
  };
  const square=s=>s.fn==='ssqrt'&&(s.zr??2)===2&&!(s.zi||0);
  const discrete=s=>Number.isInteger(s.zr)&&s.zr>=0&&!s.zi;
  const local=s=>s.fn==='ssqrt'&&!square(s)&&!discrete(s);
  // Each inverse follows the segment in the image from the reference
  // value to the target. Reject large corrections and nearly singular steps.
  function follow(F,a,b,start,x,y,limit,tol,avoidCut=false){
    if(!start)return null;
    const dx=x-start.x,dy=y-start.y;
    let t=0,h=1,p=a,q=b,f=start;
    for(let j=0;j<72 && t<1;j++){
      const speed=norm(f.r,f.i);
      if(!(speed>1e-11))return null;
      h=Math.min(h,1-t,limit(p,q)*speed/norm(dx,dy));
      if(!Number.isFinite(h)||h<1e-10)return null;
      const u=t+h,tx=u===1?x:start.x+u*dx,ty=u===1?y:start.y+u*dy;
      const [dr,di]=divide(h*dx,h*dy,f.r,f.i);
      const step=norm(dr,di);
      let A=p+dr,B=q+di,success=false,g;
      for(let k=0;k<7;k++){
        if(avoidCut && p<0 && A<0 && (q<0)!==(B<0))break;
        if(norm(A-p-dr,B-q-di)>.55*step+1e-12 || !(g=F(A,B)))break;
        const nr=g.x-tx,ni=g.y-ty;
        if(norm(nr,ni)<tol){
          success=norm(g.r-f.r,g.i-f.i)<.93*speed && norm(g.r,g.i)>1e-11;
          break;
        }
        const [r,i]=divide(nr,ni,g.r,g.i);
        A-=r;B-=i;
      }
      if(!success){h*=.4;continue;}
      p=A;q=B;t=u;f=g;h*=1.8;
    }
    return t===1?{p,q,f}:null;
  }
  // Work with the exponent of the last power, retaining its unwrapped
  // imaginary part and its exact chain-rule derivative.
  function integerRoot(s){
    const {zr:n,ar=1,ai=0,lift=0}=s;
    if(n===0)return (x,y)=>fail(x===1&&!y?'all-bases':'height-zero');
    if(n>1024)return ()=>fail('height-limit');
    if(n===1)return (x,y)=>x||y?point(x,y,0):fail('zero-base');
    const F=(a,b)=>{
      if(!b&&a<=0)return null;
      const v=TowerOrbit.samplePixel(a,b,n,{});
      if(v.step!==n||![v.logAbs,v.rawPhase,v.logDerRe,v.logDerIm].every(Number.isFinite))return null;
      return {x:v.logAbs,y:v.rawPhase,r:v.logDerRe,i:v.logDerIm};
    };
    const start=F(ar,ai);
    function checked(a,b,x,y){
      const v=TowerOrbit.sample(a,b,n);
      const residual=norm(v.re-x,v.im-y);
      if(!ok(v)||residual>2e-9*norm(x,y)||!Number.isFinite(residual))return fail('residual');
      return point(a,b,residual);
    }
    return (x,y)=>{
      if(!x&&!y)return fail('zero-target');
      // Monotone positive branch. Logarithmic bisection avoids ever
      // building the huge last power, even at a large integer height.
      if(!ai&&ar===1&&!lift&&!y&&(x>=1||n===3&&x>0)){
        if(x===1)return point(1,0,0);
        const target=Math.log(x);
        let l=Math.min(0,2*target),r=Math.max(0,Math.min(target,8));
        for(let j=0;j<68;j++){
          const t=(l+r)/2;
          let exponent=t;
          for(let k=1;k<n;k++){
            if(exponent>710){exponent=Infinity;break;}
            exponent=t*Math.exp(exponent);
            if(t>0 && exponent>target)break;
          }
          if(exponent<target)l=t;else r=t;
        }
        return checked(Math.exp((l+r)/2),0,x,y);
      }
      if(!start)return fail('root-start');
      const target=AtlasComplexBase.logBase(x,y);
      const p=follow(F,ar,ai,start,target.re,target.im+tau*lift,
        (a,b)=>Math.min(.38,.35*norm(a,b)),3e-12,true);
      return p?checked(p.p,p.q,x,y):fail('root-path');
    };
  }

  // Fractional heights. Fit a local holomorphic model in a scaled base
  // disk by the Cauchy integral on its boundary. Test at independent
  // interior bases. Only the inner disk is used for inversion.
  function chartAt(a,b){
    const branch=AtlasBases.describe(a,b).branch;
    return ({'kneser-e':3,'complex-strip':3,'kneser-strip':3,
      'complex-attracting':4,attracting:4,'complex-repelling-matched':9,
      complex:b<0?6:5})[branch];
  }
  function series(re,im,c){
    let x=0,y=0,r=0,i=0;
    for(let j=c.length-1;j>=0;j--){
      const rx=r*re-i*im+x;
      i=i*re+r*im+y;r=rx;
      const X=x*re-y*im+c[j][0];
      y=y*re+x*im+c[j][1];x=X;
    }
    return {x,y,r,i};
  }
  async function localRoot(s){
    const {ar:a=2,ai:b=0,zr:z,zi:t}=s;
    let code,center;
    try{
      code=chartAt(a,b);
      if(!code||(!b&&a<=0)||z<=-2&&!t&&code===3)return ()=>fail('root-start');
      center=BaseField.sample(a,b,z,t);
    }catch{return ()=>fail('root-start');}
    if(!ok(center)||center.chart!==code)return ()=>fail('root-start');
    let radius=Math.min(.36*norm(a,b),.54,code===3?.34*(a-AtlasBases.upper):code===4?.75*norm(a-1,b):Infinity);
    const N=20;
    for(let pass=0;pass<5&&radius>1e-6;pass++,radius*=.55){
      const at=(r,i)=>{
        const u=a+radius*r,v=b+radius*i;
        if(chartAt(u,v)!==code)return null;
        const p=BaseField.sample(u,v,z,t);
        if(!ok(p)||p.chart!==code||Math.abs(p.lift-center.lift)>Math.PI)return null;
        return p;
      };
      const c=Array.from({length:14},()=>[0,0]);
      let good=true;
      for(let j=0;j<N;j++){
        const angle=tau*(j+.5)/N,v=at(Math.cos(angle),Math.sin(angle));
        if(!v){good=false;break;}
        for(let k=0;k<c.length;k++){
          const R=Math.cos(angle*k)/N,I=Math.sin(angle*k)/N;
          c[k][0]+=R*v.re+I*v.im;c[k][1]+=R*v.im-I*v.re;
        }
        if(j%4===3)await new Promise(resolve=>setTimeout(resolve,0));
      }
      if(!good)continue;
      const F=(r,i)=>norm(r,i)<=.70?series(r,i,c):null;
      const origin=F(0,0),scale=norm(origin.r,origin.i);
      if(!(scale>1e-9*Math.max(1,norm(center.re,center.im))))continue;
      for(let j=0;j<7;j++){
        const r=j?.68*Math.cos(j*tau/6):0,i=j?.68*Math.sin(j*tau/6):0;
        const p=j?at(r,i):center,v=F(r,i);
        if(!p||norm(v.x-p.re,v.y-p.im)>3e-5*scale){good=false;break;}
      }
      if(!good)continue;
      const evaluate=(x,y)=>{
        const v=follow(F,0,0,origin,x,y,()=>.29,scale*1e-11);
        if(!v)return fail('outside-disk');
        const A=a+v.p*radius,B=b+v.q*radius;
        if(chartAt(A,B)!==code)return fail('outside-disk');
        return {...point(A,B,norm(v.f.x-x,v.f.y-y)),code,radius,
          dr:v.f.r/radius,di:v.f.i/radius};
      };
      evaluate.home={cx:origin.x,cy:origin.y,span:1.03*scale};
      return evaluate;
    }
    return ()=>fail('root-start');
  }
  // Recompute at the selected base with the full tower and correct the
  // interpolation error. A screen approximation never verifies itself.
  async function check(s,x,y,guess,current=()=>true){
    if(!ok(guess)||!local(s))return guess;
    let {re:a,im:b,dr,di,code,radius}=guess;
    for(let j=0;j<5;j++){
      if(!current()||chartAt(a,b)!==code||norm(a-s.ar,b-s.ai)>.71*radius)break;
      let v;
      try{v=(await AtlasBases.create(a,b)).evaluate(s.zr,s.zi);}
      catch{break;}
      if(!ok(v))break;
      const residual=norm(v.re-x,v.im-y);
      if(residual<=2e-10*Math.max(1,norm(x,y)))return point(a,b,residual);
      const [r,i]=divide(v.re-x,v.im-y,dr,di);
      if(norm(r,i)>.01*radius)break;
      a-=r;b-=i;
    }
    return fail('residual');
  }
  function prepare(s){
    if(discrete(s))return integerRoot(s);
    return localRoot(s);
  }
  globalThis.SuperRoots=Object.freeze({prepare,check,square,local,discrete});
})();

