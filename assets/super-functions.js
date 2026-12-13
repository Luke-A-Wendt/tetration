/* Complex super-roots, inverse height and exponential iterates.
   Shared by point probes, the adaptive field worker and the file:// fallback. */
(() => {
  'use strict';
  const pi=Math.PI, tau=2*pi, norm=Math.hypot;
  const bad=status=>({status,chart:0,re:NaN,im:NaN,phase:NaN,logAbs:NaN});
  const valid=t=>t?.status==='ok' && Number.isFinite(t.re) && Number.isFinite(t.im);
  const point=(re,im,chart=11)=>({re,im,chart,status:'ok',logAbs:Math.log(norm(re,im)),
    phase:re===0&&im===0?NaN:Math.atan2(im,re)});
  const log= (x,y)=>AtlasComplexBase.logBase(x,y);

  // Invert v exp(v) = s in the principal base strip. For Im s > 0,
  // v = a + it has a = t cot(arg s - t). The logarithm of the modulus
  // on that angular locus has derivative ((1+a)^2 + t^2)/t.
  function root(x,y,m=0,second=false){
    if(!Number.isFinite(x)||!Number.isFinite(y)||!Number.isSafeInteger(m))return bad('range');
    if(x===0&&y===0)return bad('zero-target');
    const s=log(x,y),Y=s.im+tau*m,B=Math.abs(Y),X=!B && x===Math.exp(-1/Math.E)?-1/Math.E:s.re,r=norm(X,B);
    let a,t,edge=false;
    if(!B && X>=-1/Math.E){
      if(second && X>=0)return bad('no-companion');
      if(X===0){a=0;t=0;}
      else if(X===-1/Math.E){a=-1;t=0;}
      else {
        let l=second?Math.min(-4,2*Math.log(-X)):-1,h=second?-1:Math.max(1,Math.log(r)+1);
        if(!second && r<1e-6){l=-2*r;h=2*r;}
        for(let j=0;j<58;j++){
          const c=(l+h)/2;
          if((c*Math.exp(c)<X)!==second)l=c;else h=c;
        }
        a=(l+h)/2;t=0;
      }
    }else{
      if(second && B){
        const q=B/pi,edgeX=-q*Math.log(q);
        if(X>edgeX || X===edgeX && Y>0)return bad('no-companion');
        if(X===edgeX){a=Math.log(q);t=pi;edge=true;}
      }
      if(!edge){
        // Work on the upper half-plane. Measure angular distances from
        // the nearest real ray so the real limits remain stable.
        const theta=Math.atan2(B,X),delta=Math.atan2(B,-X),lr=Math.log(r);
        const comp=second && B!==0;
        let lo=comp?delta:0,hi=comp?pi:theta;
        for(let j=0;j<56;j++){
          const v=(lo+hi)/2;
          if(!v)break;
          let angle=comp?v-delta:theta-v;
          const near=comp?pi-v+delta:delta+v;
          const side=angle>pi/2;
          if(side)angle=near;
          a=(side?-1:1)*v/Math.tan(angle);
          // v is |Im W|. For the companion arg W is below the real axis.
          if(comp)a=-a;
          t=comp?-v:v;
          const residual=a+Math.log(v/Math.sin(angle))-lr;
          if(residual<0)lo=v;else hi=v;
        }
        if(Y<0 || (!B && second))t=-t;
      }
    }
    // Polish in Cartesian coordinates, especially when Im s is tiny.
    for(let j=0;j<3 && !edge;j++){
      const c=Math.cos(t),d=Math.sin(t),e=Math.exp(a);
      const p=e*c,q=e*d,dr=(1+a)*p-t*q,di=(1+a)*q+t*p;
      const u=a*p-t*q-X,v=a*q+t*p-Y,n=dr*dr+di*di;
      if(!(n>1e-28) || norm(u,v)<3e-16*Math.max(r,1e-30))break;
      a-=(u*dr+v*di)/n;t-=(v*dr-u*di)/n;
    }
    if(!(t>-pi && t<=pi) || !Number.isFinite(a))return bad('strip');
    const R=Math.exp(a),u=edge?-R:Math.abs(t)===pi/2?0:R*Math.cos(t),v=edge?0:R*Math.sin(t);
    if(!Number.isFinite(R)||!R)return bad('range');
    const k=log(u,v),residual=norm(k.re*u-k.im*v-X,k.re*v+k.im*u-Y);
    if(residual>2e-10 || !(norm(k.re-a,k.im-t)<1e-9))return bad('residual');
    return {...point(u,v),j:second?(Y<0?1:-1):0,m,residual};
  }

  // Continue T^{-1} along the straight segment from T(h) to x.
  // Each predictor is constrained by a height step and checked against
  // the local derivative. Fail closed if Newton would jump to a new sheet.
  function inverseChart(model,h=0){
    const evalT=(a,b)=>model.evaluate(a,b);
    const origin=evalT(h,0);
    const derivative=(a,b)=>{
      const d=Math.min(2e-5,Math.max(1e-9,norm(a+2,b)*.002));
      const p=evalT(a+d,b),q=evalT(a-d,b);
      if(!valid(p)||!valid(q))return null;
      const u=(p.re-q.re)/(2*d),v=(p.im-q.im)/(2*d),size=norm(u,v);
      return size>1e-10&&Number.isFinite(size)?[u/size/size,-v/size/size,size]:null;
    };
    if(!valid(origin))return ()=>bad('anchor');
    const initial=derivative(h,0);
    if(!initial)return ()=>bad('singular');
    function realE(x){
      if(x===0)return {...point(-1,0),residual:0};
      if(x===1)return {...point(0,0),residual:0};
      let lo=-2,hi=5;
      for(let i=0;i<55;i++){
        const c=(lo+hi)/2,v=evalT(c,0);
        if(v.status==='overflow'||v.re>x)hi=c;else lo=c;
      }
      const a=(lo+hi)/2,check=evalT(a,0),error=Math.abs(check.re-x);
      return valid(check)&&error<3e-10*Math.max(1,Math.abs(x))?{...point(a,0),residual:error}:bad('residual');
    }
    return (x,y)=>{
      if(!Number.isFinite(x+y))return bad('range');
      if(model===Tetration&&y===0)return realE(x);
      const dx=x-origin.re,dy=y-origin.im;
      const size=norm(dx,dy);
      if(!size)return {...point(h,0),residual:0};
      const tolerance=Math.max(2e-12,Math.min(2e-8,model.seam||0));
      let a=h,b=0,d=initial,progress=0,step=1,count=0;
      while(progress<1 && ++count<=96){
        step=Math.min(1-progress,step,.32*d[2]/size);
        if(step<1e-11)return bad('singular');
        const next=progress+step,ux=next>=1?x:origin.re+next*dx,uy=next>=1?y:origin.im+next*dy;
        const pa=step*(dx*d[0]-dy*d[1]),pb=step*(dy*d[0]+dx*d[1]);
        let p=a+pa,q=b+pb,ok=false,err=Infinity;
        const trust=.42*norm(pa,pb)+4e-10;
        for(let j=0;j<7;j++){
          if(norm(p-a-pa,q-b-pb)>trust || model.crossesCut?.(a,b,p,q))break;
          if((model===Tetration||model.stripHeight) && (a<=-2||p<=-2) && b*q<=0)break;
          const test=evalT(p,q);
          if(!valid(test))break;
          const ex=test.re-ux,ey=test.im-uy;
          err=norm(ex,ey);
          if(err<=tolerance*Math.max(1,norm(ux,uy)) && err/d[2]<1e-7){ok=true;break;}
          const g=j===0?d:derivative(p,q);
          if(!g)break;
          p-=ex*g[0]-ey*g[1];q-=ey*g[0]+ex*g[1];
        }
        const g=ok?derivative(p,q):null;
        if(!g || norm(g[0]-d[0],g[1]-d[1])>.8*norm(d[0],d[1])){
          step*=.45;continue;
        }
        a=p;b=q;d=g;progress=next;step*=1.8;
        if(next>=1)return {...point(a,b),residual:err};
      }
      return bad('continuation');
    };
  }

  function direct(a,b,n,x,y){
    if(n>1024)return bad('height-limit');
    const v=TowerOrbit.from(a,b,n,x,y);
    if(v.smallDisk)return {...v,chart:11,status:'polar-only',re:NaN,im:NaN};
    if(v.status!=='ok'&&v.status!=='polar-only')return bad('range');
    return {...v,chart:11,rawPhase:n?v.rawPhase:NaN};
  }
  const integer=(a,b)=>b===0 && Number.isSafeInteger(a) && a>=0;
  function setup(model,h){
    const inv=inverseChart(model,h);
    return {model,inv};
  }
  function translate(model,anchor,zr,zi){
    if(!valid(anchor))return anchor;
    const p=anchor.re+zr,q=anchor.im+zi;
    const v=model.evaluate(p,q);
    if(!valid(v))return bad(v.status);
    if(v.re===0&&v.im===0&&Number.isFinite(v.logAbs))return bad('range');
    return {...point(v.re,v.im),...v,anchor,residual:anchor.residual};
  }
  const normalized=(s)=>s.xr===1 && s.xi===0 && s.anchor===0;
  function needsSurvey(s){
    return s.axis==='b' && (s.fn==='slog'||!integer(s.zr,s.zi));
  }
  async function prepare(s){
    const {fn,axis,br:a,bi:b,anchor:h=0,zr,zi,xr,xi}=s;
    if(fn==='ssqrt')return SuperRoots.square(s)?(x,y)=>root(x,y,s.lift,s.second):SuperRoots.prepare(s);
    const fixed=axis!=='b',whole=fn==='sexp' && axis!=='z' && integer(zr,zi);
    if(fixed && a===0&&b===0)return ()=>bad('zero-base');
    let ctx,origin;
    if(fixed&&!whole){
      if(a===1&&b===0)return axis==='z'?(u,v)=>integer(u,v)?direct(a,b,u,xr,xi):bad('unit-base'):()=>bad('unit-base');
      const model=await AtlasBases.create(a,b);
      ctx=setup(model,h);
      if(axis==='z')origin=ctx.inv(xr,xi);
    }
    const evaluate=(u,v)=>{
      const [p,q]=fixed?[a,b]:[u,v], [x,y]=axis==='x'?[u,v]:[xr,xi];
      if(!p&&!q)return bad('zero-base');
      if(whole)return direct(p,q,zr,x,y);
      if(axis==='z' && integer(u,v))return direct(p,q,u,x,y);
      if(p===1&&q===0)return bad('unit-base');
      try{
        if(!fixed && fn==='sexp' && normalized(s)){
          const result=BaseField.sample(p,q,zr,zi);
          return result.chart?{...result,chart:12+result.chart}:result;
        }
        const survey=fixed?null:BaseField.survey(p,q);
        let chart=ctx;
        if(!fixed){
          const {model}=survey;
          // The number of backward steps per inverse correction grows like
          // 1 / |log |μ|| near the neutral boundary. Limit work per field
          // sample there. Single-base probes always use the full budget.
          if(model.method==='continued-attracting'){
            const decay=-Math.log(norm(...model.multiplier));
            let remaining=Math.max(12,Math.ceil(9000*decay));
            chart=setup({...model,evaluate:(x,y)=>{
              if(--remaining<0)throw RangeError('Survey limit');
              return model.evaluate(x,y);
            }},h);
          }else chart=setup(model,h);
        }
        const A=origin||chart.inv(x,y);
        if(!valid(A))return A;
        const t=fn==='slog'?A:translate(chart.model,A,axis==='z'?u:zr,axis==='z'?v:zi);
        if(!fixed && t.chart)t.chart=12+survey.chart;
        return t;
      }catch{return bad('continuation');}
    };
    if(axis==='z' && valid(origin)){
      const test=ctx.model.crossesCut;
      const slit=AtlasBases.describe(a,b).cut && !ctx.model.fallbackReason;
      evaluate.crosses=(x,y,X,Y)=>{
        x+=origin.re;X+=origin.re;y+=origin.im;Y+=origin.im;
        return slit && Math.min(x,X)<=-2 && Math.min(y,Y)<=0 && Math.max(y,Y)>=0 ||
          !!test?.(x,y,X,Y);
      };
    }
    return evaluate;
  }

  function crosses(s,x,y,X,Y){
    if(s.fn==='ssqrt'){
      if(!SuperRoots.square(s))return SuperRoots.discrete(s)&&s.zr>1&&(y<0)!==(Y<0)&&Math.min(x,X)<=0;
      // Principal Log jumps at the negative ray. For lift zero W has
      // an additional slit up to the real fold.
      return (y<0)!==(Y<0) && Math.min(x,X)<(s.lift===0?Math.exp(-1/Math.E):0);
    }
    if(s.axis==='b')return (y<0)!==(Y<0) && Math.min(x,X)<=0;
    return false;
  }
  // Use the same independent centers, masks and quadtree as the tower.
  async function slice(spec){
    const s=spec.operation, evaluate=await prepare(s);
    const slow=needsSurvey(s),inverse=s.fn==='slog'||(s.fn==='sexp'&&s.axis==='x'&&!integer(s.zr,s.zi));
    const n=integer(s.zr,s.zi)&&s.axis!=='z'&&s.fn==='sexp'?s.zr:0;
    const higher=s.fn==='ssqrt'&&SuperRoots.discrete(s)&&s.zr>2;
    const budget=higher?{draft:Math.min(6000,Math.ceil(180000/s.zr)),standard:Math.min(27000,Math.ceil(520000/s.zr)),fine:Math.min(55000,Math.ceil(1300000/s.zr))}:slow?{draft:2200,standard:9000,fine:19000}:n>=64?
      {draft:Math.ceil(1200000/n),standard:Math.ceil(3600000/n),fine:Math.ceil(7200000/n)}:inverse?
      {draft:5500,standard:18000,fine:40000}:null;
    const crossesEdge=evaluate.crosses||((x,y,X,Y)=>crosses(s,x,y,X,Y));
    const at=spec.polar?(r,t)=>evaluate(r*Math.cos(t),r*Math.sin(t)):evaluate;
    function markCuts(f,cols,rows){
      if(spec.polar)return;
      const w=f.width,h=f.height;
      const cut=f.cut=new Uint8Array((w-1)*(h-1));
      const blocked=f.cutEdges=new Uint8Array(w*h);
      const X=c=>spec.xmin+(spec.xmax-spec.xmin)*((f.gx||0)+c)/cols;
      const Y=r=>spec.ymax+(spec.ymin-spec.ymax)*((f.gy||0)+r)/rows;
      for(let r=0;r<h;r++)for(let c=0;c<w;c++){
        const i=r*w+c,x=X(c),y=Y(r);
        if(c+1<w&&crossesEdge(x,y,X(c+1),y))blocked[i]|=1;
        if(r+1<h&&crossesEdge(x,y,x,Y(r+1)))blocked[i]|=2;
      }
      for(let r=0;r<h-1;r++)for(let c=0;c<w-1;c++){
        const i=r*w+c;
        if(blocked[i]||(blocked[i+w]&1)||(blocked[i+1]&2))cut[r*(w-1)+c]=1;
      }
    }
    return {at,markCuts,budget,survey:slow};
  }
  const constant=s=>s.fn==='slog'&&s.axis==='b'&&normalized(s) || s.fn==='sexp'&&s.zi===0&&(
    s.axis==='b'&&(s.zr===0||s.zr===1&&s.xr===0&&s.xi===0) ||
    s.axis==='x'&&s.br===1&&s.bi===0&&integer(s.zr,s.zi)&&s.zr>0);
  const identity=s=>s.fn==='ssqrt'&&s.zr===1&&s.zi===0 || s.fn==='sexp'&&s.axis==='x'&&s.zr===0&&s.zi===0;
  globalThis.SuperFunctions=Object.freeze({constant,identity,root,inverseChart,prepare,slice,crosses,needsSurvey});
})();
