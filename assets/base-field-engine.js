/* Sample either complex slice of the tower. Both use the same quadtree,
   independent center checks, progressive snapshots and sampling budgets. */
(() => {
  'use strict';
  const maxIntegerHeight=1024;
  const unavailable = status => ({status,chart:0,re:NaN,im:NaN,phase:NaN,logAbs:NaN,rawPhase:NaN});
  const labels = [
    'Unresolved', 'Integer iteration', 'Constant at base one', 'Kneser strip',
    'Attracting chart', 'Upper repelling chart', 'Lower repelling chart',
    'Parabolic chart', 'Attracting chart continued from below one',
    'Matched repelling chart', 'Near-critical real interpolation', 'Fixed base'
  ];
  function value(re,im,chart,lift=NaN) {
    const size=Math.hypot(re,im);
    return {re,im,chart,lift,status:'ok',logAbs:Math.log(size),phase:size===0?NaN:Math.atan2(im,re)};
  }
  // One chart per base. The inverse and translated iterate must use the
  // same model, including the strip discretization and fixed-point lift.
  function survey(a,b,info=AtlasBases.describe(a,b)) {
    let model,chart;
    const regular=4;
    switch(info.branch) {
      case 'kneser-e': chart=3; model=Tetration; break;
      case 'complex-strip':
      case 'kneser-strip':
        chart=3; model=AtlasKneserParameter.createSurvey(a,b); break;
      case 'near-critical-real':
        chart=10;model=AtlasContinuedRegular.nearCriticalImmediate(a);break;
      case 'parabolic': chart=7; model=AtlasNeutralBase.create(a); break;
      case 'complex-parabolic': chart=7; model=AtlasContinuedRegular.endpoint(a,b); break;
      case 'attracting':
        chart=regular; model=AtlasRegularBase.create(a);
        if(!model.normalized)throw new RangeError('The chart is not normalized.');
        break;
      case 'complex-attracting':
        chart=regular;
        try {model=AtlasContinuedRegular.create(a,b);}
        catch(error) {
          if(!(error instanceof RangeError))throw error;
          chart=b<0?6:5;model=AtlasComplexBase.create(a,b);
        }
        break;
      case 'repelling':
        chart=9;model=AtlasNeutralBase.create(a);break;
      case 'complex-repelling-matched':
        chart=9;model=AtlasComplexBase.create(a,b,{upperItinerary:true});break;
      default: chart=b<0?6:5;model=AtlasComplexBase.create(a,b);
    }
    return {model,chart};
  }
  function sample(a,b,x,y,stripModel,mesh=false) {
    if (![a,b,x,y].every(Number.isFinite) || a===0 && b===0) return unavailable('undefined-base');
    if(y===0 && Number.isInteger(x) && x>=0) {
      if(x>maxIntegerHeight)return unavailable('height-limit');
      const t=mesh?TowerOrbit.sampleMesh(a,b,x):TowerOrbit.sample(a,b,x);
      if(t.status!=='ok' && t.status!=='polar-only')return {...unavailable(t.status),step:t.step};
      // A small disk can safely initialize a later iterate, but its rounded
      // Cartesian center is not an exact zero of the final exponential.
      if(t.smallDisk)return {...t,status:'polar-only',re:NaN,im:NaN,chart:1};
      return {...t,chart:1};
    }
    if(a===1 && b===0)return value(1,0,2);
    if(Math.abs(x)>1024 || Math.abs(y)>100000)return unavailable('height-limit');
    try {
      const info=AtlasBases.describe(a,b);
      let chart,model;
      // This exact normalized step can be used without constructing a strip.
      if(x===-1 && y===0 && ['kneser-e','complex-strip','kneser-strip','near-critical-real','parabolic','complex-parabolic'].includes(info.branch))
        return value(0,0,info.branch.includes('parabolic')?7:info.branch==='near-critical-real'?10:3);
      if(stripModel && (info.branch==='complex-strip'||info.branch==='kneser-strip')){
        model=stripModel;chart=3;
      }else ({model,chart}=survey(a,b,info));
      let lift=NaN,logMu=NaN;
      if(chart===4){
        if(b===0){lift=a<1?Math.PI:0;logMu=Math.log(Math.abs(model.multiplier));}
        else {
          const [r,i]=model.multiplier;
          logMu=Math.log(Math.hypot(r,i));
          lift=Math.atan2(i,r);
          if(lift<=-3*Math.PI/4)lift+=2*Math.PI;
        }
      }
      const t=model.evaluate(x,y);
      if(t.status==='ok' && Number.isFinite(t.re) && Number.isFinite(t.im)){
        const s=value(t.re,t.im,chart,lift);
        s.logMu=logMu;s.unitPhase=t.unitPhase;s.unitLogAbs=t.unitLogAbs;s.exponentPhase=t.exponentPhase;
        if(t.re===0 && t.im===0 && Number.isFinite(t.logAbs)){
          return {...s,status:'polar-only',re:NaN,im:NaN,logAbs:t.logAbs,phase:t.phase,rawPhase:t.rawPhase};
        }
        if(Number.isFinite(t.rawPhase)){
          s.rawPhase=t.rawPhase;s.phase=t.phase;s.logAbs=t.logAbs;
        }
        return s;
      }
      const p=model.polar(x,y);
      if(p.status==='ok' && (Number.isFinite(p.phase)||Number.isFinite(p.logAbs)))
        return {...unavailable('polar-only'),chart,lift,logMu,phase:p.phase,logAbs:p.logAbs,rawPhase:p.rawPhase,unitPhase:p.unitPhase,unitLogAbs:p.unitLogAbs,exponentPhase:p.exponentPhase};
      return unavailable(t.status);
    } catch {return unavailable('unresolved-chart');}
  }
  // For a height slice, solve the fixed base just once. In particular this
  // uses the full normalized strip, even at heights that happen to be integers.
  async function heightSlice(spec,evaluator){
    const {base:a,baseIm:b=0,alternate}=spec, cfg=spec.adaptive||spec.levelConfig||{};
    const model=evaluator||await (alternate?AtlasBases.createAlternate(a,b):AtlasBases.create(a,b));
    const info=alternate?AtlasBases.describeAlternate(a,b):AtlasBases.describe(a,b);
    const slit=info.cut && !model.fallbackReason;
    const strip=model===Tetration || !!model.stripHeight ||
      (info.branch==='near-critical-real' && a>AtlasBases.upper);
    const continuous=model.continuousRawPhase===true;
    const magnitude=cfg.mode==='modulus'||cfg.mode==='magnitude-contours';
    const prior=magnitude && (continuous||strip);
    const limit=cfg.phaseLimit||2.2;
    const logBase=AtlasComplexBase.logBase(a,b);

    function at(x,y){
      if(a===1 && b===0)return value(1,0,2);
      // Away from a continuous logarithm use Cartesian coordinates directly.
      // This keeps the simple zero and the real axis exact on the real chart.
      if(!continuous && !(strip && x>=.5)){
        const t=model.evaluate(x,y);
        if(t.status!=='ok')return unavailable(t.status);
        return {...value(t.re,t.im,11),unitLogAbs:t.unitLogAbs,unitPhase:t.unitPhase,exponentPhase:t.exponentPhase};
      }
      const p=model.polar(x,y);
      let w;
      if(p.status==='ok'){
        const r=Math.exp(p.logAbs);
        w={chart:11,re:r*Math.cos(p.phase),im:r*Math.sin(p.phase),phase:p.phase,
          logAbs:p.logAbs,rawPhase:p.unwrappedPhase,towerLog:p.towerLog,
          offsetPhase:p.offsetPhase??p.unitPhase,offsetLogAbs:p.offsetLogAbs??p.unitLogAbs,
          offsetExponentPhase:p.offsetExponentPhase??p.exponentPhase};
      }else{
        if(!magnitude || p.status==='branch-cut' || !(continuous || x>2.5))return unavailable(p.status);
        // If only the final phase is lost, the real exponent can still
        // determine which side of the magnitude range contains the value.
        const t=model.evaluate(x-1,y);
        const logAbs=logBase.re*t.re-logBase.im*t.im;
        const error=.003*Math.hypot(logBase.re,logBase.im)*Math.hypot(t.re,t.im)+40;
        if(t.status!=='ok'||!Number.isFinite(logAbs)||!(Math.abs(logAbs)>error))return unavailable(p.status);
        w={chart:11,logAbs};
      }
      if(prior && (continuous || x>3.4))w.previousPhase=model.polar(x-1,y).unwrappedPhase;
      return w;
    }

    function markCuts(f,cols,rows){
      const w=f.width;
      const gx=f.gx||0,gy=f.gy||0;
      const X=c=>spec.xmin+(spec.xmax-spec.xmin)*(gx+c)/cols;
      const Y=r=>spec.ymax+(spec.ymin-spec.ymax)*(gy+r)/rows;
      const angles=magnitude?f.previousPhase:f.rawPhase;
      // Slopes can use samples just outside a leaf, even across inactive
      // parent cells or tile boundaries. Record cuts on those edges too.
      // At each node bit 1 blocks the edge to the right, bit 2 the one below.
      let blocked;
      if(model.crossesCut || (slit && X(0)<=-2 && Y(0)>=0 && Y(f.height-1)<=0)){
        blocked=f.cutEdges=new Uint8Array(w*f.height);
        const crosses=(x0,y0,x1,y1)=>(slit && x0<=-2 && y0>=0 && y1<=0) ||
          model.crossesCut?.(x0,y0,x1,y1);
        for(let r=0;r<f.height;r++){
          const top=Y(r),bottom=Y(r+1);
          if(!model.crossesCut && (top<0 || bottom>0))continue;
          for(let c=0;c<w;c++){
            const i=r*w+c,left=X(c);
            if(c+1<w && crosses(left,top,X(c+1),top))blocked[i]|=1;
            if(r+1<f.height && crosses(left,top,left,bottom))blocked[i]|=2;
          }
        }
      }
      f.cut=new Uint8Array((w-1)*(f.height-1));
      for(let r=0;r<f.height-1;r++){
        for(let c=0;c<w-1;c++){
          const index=r*(w-1)+c;
          if(f.active && !f.active[index])continue;
          const i=r*w+c,left=X(c);
          if(blocked && (blocked[i] || (blocked[i+1]&2) || (blocked[i+w]&1))){
            f.cut[index]=1;
            continue;
          }
          // log |T(z)| depends on the phase one step earlier. Winding of
          // the final exponential alone cannot invalidate a magnitude plot.
          if(angles && (continuous || (strip && left>(magnitude?3.4:2.5)))){
            const lo=Math.min(angles[i],angles[i+1],angles[i+w],angles[i+w+1]);
            const hi=Math.max(angles[i],angles[i+1],angles[i+w],angles[i+w+1]);
            if(!(hi-lo<=limit)){
              // A small final exponent carries its own continuous angle. The
              // tracer checks winding in those coordinates on each subcell.
              if(magnitude && [i,i+1,i+w,i+w+1].every(j=>Number.isFinite(f.offsetExponentPhase[j])))continue;
              f.cut[index]=2;
            }
          }
        }
      }
    }
    return {at,markCuts,prior};
  }

  // In the attracting chart, a height slit pulls back to
  // (z+j) Log(mu) in [0,infinity) + 2 pi i k. Test each parameter edge
  // in those coordinates; reducing its endpoint angles separately would
  // introduce an artificial discontinuity at the argument wrap.
  function cellCrossesCut(field,ids,x,y) {
    if(field.chart[ids[0]]!==4 || !field.logMu)return false;
    const {lift,logMu}=field,tau=2*Math.PI;
    for(let j=2;j<=3;j++){
      for(let n=0;n<4;n++){
        const l=ids[n],r=ids[(n+1)%4],p=lift[l],q=lift[r];
        if(Math.abs(p-q)>Math.PI)return true;
        if(j===3 && Math.abs(p)<=Math.PI/2 && Math.abs(q)<=Math.PI/2)continue;
        let u=(x+j)*logMu[l]-y*p,U=(x+j)*logMu[r]-y*q;
        if(u<0 && U<0)continue;
        let v=(x+j)*p+y*logMu[l],V=(x+j)*q+y*logMu[r];
        if(u<0)v+=(V-v)*(-u)/(U-u);
        else if(U<0)V+=(v-V)*(-U)/(u-U);
        const low=Math.min(v,V)/tau,high=Math.max(v,V)/tau;
        if(Math.ceil(low)<=Math.floor(high))return true;
      }
    }
    return false;
  }
  const nodeKeys=['re','im','logAbs','phase','rawPhase','lift','logMu'];
  // The displacement center is 1 unless a fixed real base carries an
  // earlier near-zero value forward. A moving base has no fixed tower level.
  const fractionalKeys=[...nodeKeys,'offsetPhase','offsetLogAbs','offsetExponentPhase','towerLog'];
  const checkedChart=id=>id===3||id===4||id===5||id===6||id===8||id===9||id>=11;
  function makeNodes(n,fractional) {
    const nodes={chart:new Uint8Array(n)};
    for(const key of fractional?fractionalKeys:nodeKeys)nodes[key]=new Float64Array(n);
    return nodes;
  }
  function put(nodes,i,s) {
    nodes.chart[i]=s.chart;
    if(nodes.turnRadius)nodes.turnRadius[i]=s.turnRadius??0;
    if(nodes.previousPhase)nodes.previousPhase[i]=s.previousPhase;
    for(const key of nodeKeys)nodes[key][i]=s[key];
    if(nodes.offsetPhase){
      nodes.offsetPhase[i]=s.offsetPhase??s.unitPhase;
      nodes.offsetLogAbs[i]=s.offsetLogAbs??s.unitLogAbs;
      nodes.offsetExponentPhase[i]=s.offsetExponentPhase??s.exponentPhase;
      nodes.towerLog[i]=s.towerLog??0;
    }
  }
  function get(nodes,i) {
    const s={chart:nodes.chart[i]};
    if(nodes.turnRadius)s.turnRadius=nodes.turnRadius[i];
    if(nodes.previousPhase)s.previousPhase=nodes.previousPhase[i];
    for(const key of nodes.offsetPhase?fractionalKeys:nodeKeys)s[key]=nodes[key][i];
    return s;
  }
  function makeField(width,height,centers,prior=false,integerTree=false){
    const f={width,height,...makeNodes(width*height,centers)};
    if(centers)f.center=makeNodes((width-1)*(height-1),true);
    if(integerTree){
      f.turnRadius=new Float64Array(width*height);
      f.center.turnRadius=new Float64Array((width-1)*(height-1));
    }
    if(prior){
      f.previousPhase=new Float64Array(width*height);
      f.center.previousPhase=new Float64Array((width-1)*(height-1));
    }
    return f;
  }
  // At height −1, exponentiating this value must give one. The residual
  // distinguishes a verified logarithmic preimage from an unresolved value.
  function preimageIndex(a,b,re,im){
    if((a===0&&b===0)||(a===1&&b===0)||![a,b,re,im].every(Number.isFinite))return NaN;
    const k=Math.log(Math.hypot(a,b)),arg=b===0&&a<0?Math.PI:Math.atan2(b,a),tau=2*Math.PI;
    const r=k*re-arg*im, t=k*im+arg*re,m=Math.round(t/tau);
    const tol=Math.min(1e-4,1e-8*Math.max(1,Math.abs(m)));
    return Number.isSafeInteger(m)&&Math.abs(r)<tol&&Math.abs(t-m*tau)<tol?m:NaN;
  }

  // A strip solve is expensive. For shading only, reuse a local polynomial
  // in the base for the *initial* height near zero, never for the iterates.
  // Each patch stays inside one strip. Test it at independent bases and
  // compare two orders at every query before propagating its uncertainty.
  function stripSeeds(spec) {
    const n=Math.ceil(spec.zRe-.5),x=spec.zRe-n,y=spec.zIm;
    if(n<3 || Math.abs(y)>1.5 || !globalThis.TowerOrbit)return null;
    const edge=a=>a*Math.tan(Math.min(.30,.45*Math.log(a/AtlasBases.upper)));
    const patches=new Map(),bands=[];
    for(let l=1.75;l<40;){
      const m=l+.30*edge(l),r=m+.30*edge(m);
      bands.push({m,r});l=r;
    }
    // Newton interpolation with interlaced nodes. Take the last two out
    // for a lower-order estimate. Keep the real axis exactly real at real z.
    function build(m,sign){
      const nodes=[];
      function direct(a,b){
        const model=AtlasKneserParameter.createSurvey(a,b);
        const v=model.evaluate(x,y);
        if(v.status!=='ok')throw new RangeError('Unresolved strip seed');
        return v;
      }
      for(const j of [0,6,3,9,1,7,4,10,2,8,5,11]){
        const t=j*Math.PI/6,a=m+.52*edge(m)*Math.cos(t);
        const b=sign*.5*edge(a)*(1-1e-12)*(1+Math.sin(t));
        let {re,im}=direct(a,b);
        for(const v of nodes){
          const u=a-v.a,w=b-v.b,d=u*u+w*w,r=re-v.re,i=im-v.im;
          re=(r*u+i*w)/d;im=(i*u-r*w)/d;
        }
        nodes.push({a,b,re,im});
      }
      function predict(a,b,count){
        let re=0,im=0;
        for(let j=count-1;j>=0;j--){
          const v=nodes[j],u=a-v.a,w=b-v.b,r=v.re+u*re-w*im;
          im=v.im+u*im+w*re;re=r;
        }
        return {re,im};
      }
      let check=0;
      for(const t of [.25,.8]){
        const b=t*sign*edge(m),v=direct(m,b),p=predict(m,b,12);
        check=Math.max(check,Math.hypot(p.re-v.re,p.im-v.im));
      }
      if(!(check<2e-6))return null;
      return (a,b)=>{
        const p=predict(a,b,12),q=predict(a,b,10);
        const delta=Math.hypot(p.re-q.re,p.im-q.im);
        if(!(delta<1e-5))return null;
        if(!b&&!y)p.im=0;
        const error=Math.max(2e-12,4*check,2*delta,Math.min(2e-6,Math.hypot(x,y)*2e-6));
        const k=AtlasComplexBase.logBase(a,b);
        const v=TowerOrbit.translate(a,b,n,p.re,p.im,k,error,true);
        if(v.status!=='ok')return unavailable(v.status);
        if(v.smallDisk||!Number.isFinite(v.re)||!Number.isFinite(v.im)){
          v.re=v.im=NaN;v.status='polar-only';
        }
        v.chart=3;return v;
      };
    }
    return (a,b)=>{
      if(a<1.75||a>40)return null;
      const {m}=bands.find(v=>a<=v.r),sign=b<0?-1:1,key=m*sign;
      if(!patches.has(key)){
        try{patches.set(key,build(m,sign));}catch{patches.set(key,null);}
      }
      return patches.get(key)?.(a,b);
    };
  }
  // Require support out to a corner from the center. Also probe a
  // smaller neighborhood at each corner to catch fast changes missed
  // by the linear estimate at the center of a curved or folded band.
  function unresolvedTurn(f,ids,i,radius){
    return f.center.turnRadius[i]<radius || ids.some(k=>f.turnRadius[k]<radius/4);
  }
  // Refine where an independent sample, a chart boundary, or a cut makes
  // interpolation questionable. Active leaves at every depth form a disjoint
  // partition. New values are evaluated at dyadic coordinates and shared
  // along every edge. Deciding to split never substitutes a different chart.
  async function refine(spec,root,signal,onProgress,onFrame,slice,timeSlice){
    const cfg=spec.adaptive,negOne=!slice && spec.zRe===-1&&spec.zIm===0;
    const integerTree=!slice && spec.zIm===0 && Number.isInteger(spec.zRe) && spec.zRe>=2;
    const baseShade=!slice && !integerTree && !negOne && ['phase','domain','modulus'].includes(cfg.mode);
    const strip=baseShade && cfg.quality!=='draft' ? stripSeeds(spec) : null;
    const needsCheck=id=>checkedChart(id) || (integerTree && id===1);
    const {width:nx,height:ny}=root;
    const quality=['draft','standard','fine'].includes(cfg.quality)?cfg.quality:'standard';
    const pixelX=Math.max(1,cfg.pixelWidth||750)/(nx-1),pixelY=Math.max(1,cfg.pixelHeight||500)/(ny-1);
    const pitch=Math.max(pixelX,pixelY),target=Math.max(1,cfg.targetPx||(quality==='draft'?2:1));
    const maxDepth=Math.max(0,Math.min(12,Math.floor(Math.log2(pitch/target)+1e-10)));
    const scale=2**(maxDepth+1);
    const hiX=(nx-1)*scale,hiY=(ny-1)*scale;
    const X=g=>spec.xmin+(spec.xmax-spec.xmin)*g/hiX;
    const Y=g=>spec.ymax+(spec.ymin-spec.ymax)*g/hiY;
    const key=(x,y)=>y*(hiX+1)+x;
    const cache=new Map();
    // A deep level stores tiles only where a parent splits. These limits
    // bound work for expensive strip solves and memory on a very large canvas.
    const baseLimit=slice?.budget?.[quality] ?? (slice && cfg.mode?.includes('contours')
      ? {draft:42000,standard:185000,fine:260000}[quality]
      : {draft:32000,standard:115000,fine:190000}[quality]);
    // Charge only the steps actually taken on orbits which stop early.
    // Keep the per-quality sample and storage limits as well.
    let stepsLeft=integerTree?4000000:Infinity;
    const maxCalls=baseShade?{draft:42000,standard:172000,fine:250000}[quality]:baseLimit;
    const maxSolves=(slice?.survey?{draft:50,standard:180,fine:400}:{draft:70,standard:300,fine:600})[quality];
    const edgeBudget=(slice?.survey?{draft:60,standard:230,fine:540}:{draft:120,standard:500,fine:850})[quality];
    const maxSlots=(baseShade?{draft:100000,standard:310000,fine:400000}:{draft:100000,standard:235000,fine:310000})[quality];
    const levels=root.levels;
    const paired=cfg.mode==='contours' && cfg.family==='both' && levels
      ?new Set(levels.cartLevels.filter(t=>t>0).map(Math.log)):null;
    const logStep=levels?.logRatio||Math.log(cfg.magRatio||2),sat=2*Math.LN10;
    const allowedLo=(levels?.magFirst??-8)*logStep,allowedHi=(levels?.magLast??8)*logStep;
    const isCartesian=cfg.mode==='contours',spacing=levels?.spacing||Number(cfg.spacing)||.5;
    const phaseTolerance=cfg.mode==='phase-contours'?
      .12*Math.min(1,2*Math.PI/(levels?.angles||cfg.angles||12)):.12;
    const useAngle=cfg.mode!=='modulus'&&cfg.mode!=='magnitude-contours';
    let calls=0,solves=0,edgeSolves=0,slots=nx*ny,limited=0;
    for(let row=0;row<ny;row++)for(let col=0;col<nx;col++){
      const n=row*nx+col;
      cache.set(key(col*scale,row*scale),get(root,n));
      if(col===nx-1||row===ny-1)continue;
      const chart=root.chart[n],i=row*(nx-1)+col;
      if((negOne||needsCheck(chart)) && (negOne||
          chart===root.chart[n+1]&&chart===root.chart[n+nx]&&chart===root.chart[n+nx+1]))
        cache.set(key((col+.5)*scale,(row+.5)*scale),get(root.center,i));
    }
    const rootRadius=Math.hypot((spec.xmax-spec.xmin)/(nx-1),(spec.ymax-spec.ymin)/(ny-1))/2;
    const finestRadius=rootRadius/2**maxDepth;
    function priority(f,col,row,step) {
      const gc=col+(f.gx||0),gr=row+(f.gy||0);
      const w=f.width,n=row*w+col,i=row*(w-1)+col,ids=[n,n+1,n+w+1,n+w];
      const cs=ids.map(k=>f.chart[k]),at=cs[0],mixed=cs.some(c=>c!==at);
      if(integerTree){
        // Avoid exhausting the work budget on cells where every sample
        // is already too sensitive for even the finest permitted mesh.
        const radius=rootRadius*step/scale;
        const best=Math.max(f.center.turnRadius[i],...ids.map(k=>f.turnRadius[k]));
        if(best>0 && best<finestRadius)return 0;
        if(!mixed && at && f.center.chart[i]===at && unresolvedTurn(f,ids,i,radius))return 5;
      }
      if(!cs.some(Boolean)){
        // Just outside the sampled support, an entire coarse cell can miss a
        // narrow tongue of a neighboring chart. Check its interior once.
        if(step===scale){
          for(let j=Math.max(0,row-1);j<=Math.min(f.height-1,row+2);j++)
            for(let k=Math.max(0,col-1);k<=Math.min(w-1,col+2);k++)
              if(f.chart[j*w+k])return 2;
        }
        return 0;
      }
      const mid=f.center.chart[i],allFinite=vs=>vs.every(Number.isFinite);
      if(negOne){
        const corners=[[gc,gr],[gc+1,gr],[gc+1,gr+1],[gc,gr+1]];
        const m=ids.map((k,j)=>preimageIndex(X(corners[j][0]*step),Y(corners[j][1]*step),f.re[k],f.im[k]));
        const centerM=mid?preimageIndex(X((gc+.5)*step),Y((gr+.5)*step),f.center.re[i],f.center.im[i]):NaN;
        if(cs.every(Boolean)&&m.every(Number.isFinite)&&m.every(t=>t===centerM)&&
            !(Y(gr*step)>=0&&Y((gr+1)*step)<0&&X(gc*step)<0&&centerM!==0))return 0;
        return 5;
      }
      // Survey charts for inverse heights carry the same chart number plus 12.
      if(mixed && cs.every(Boolean)){
        const offset=slice?.survey?12:0;
        if(cs.includes(offset+3) && cs.some(c=>c===offset+5||c===offset+6))return 6;
      }
      if(mixed || (needsCheck(at)&&mid!==at))return 5;
      if(spec.constant)return 0;
      if(slice){
        if(f.cut[i]===1)return 5;
      }else{
        if(cellCrossesCut(f,ids,spec.zRe,spec.zIm))return 5;
        if(Y(gr*step)>=0 && Y((gr+1)*step)<0 && X(gc*step)<0)return 4;
      }
      const log=ids.map(k=>f.logAbs[k]),lo=Math.min(...log),hi=Math.max(...log);
      const closePhase=isCartesian?'offsetPhase':'offsetExponentPhase';
      if(cfg.mode?.includes('contours') && f[closePhase]){
        const offset=f.towerLog[n];
        if(ids.some(k=>f.towerLog[k]!==offset) || mid && f.center.towerLog[i]!==offset)return 4;
        const angles=ids.map(k=>f[closePhase][k]);
        const count=angles.filter(Number.isFinite).length;
        if(count && count<4)return 4;
        if(count===4){
          if(!mid||!Number.isFinite(f.center[closePhase][i]))return 4;
          const [a,b,c,d]=angles;
          const span=Math.max(...angles)-Math.min(...angles);
          const bend=Math.abs(a-b+c-d),err=Math.abs((a+b+c+d)/4-f.center[closePhase][i]);
          const pitch=Math.max(pixelX,pixelY)*step/scale;
          // Avoid exhausting the budget in the interior of a dense winding.
          // Only stop early if all four edges and the center agree with a
          // locally smooth phase. A nearby turn or boundary can still split.
          const minSlope=(l,r)=>l*r>0?Math.min(Math.abs(l),Math.abs(r)):0;
          const speed=Math.hypot(minSlope(b-a,c-d),minSlope(d-a,c-b))/pitch;
          const both=paired?.has(offset);
          if(speed>(both?1:1.9) && bend<.22*span && err<.04*span)return 0;
          if(span>Math.max(150,160*pitch) && !baseShade)return 0;
          if(span>Math.min(1.8,cfg.phaseLimit||2.2) || bend>.38 || err>.08)return 3;
        }else if(mid && Number.isFinite(f.center[closePhase][i]))return 4;
      }
      if(f.cut?.[i]===2){
        if(cfg.mode==='magnitude-contours' && f.previousPhase && mid){
          const prior=ids.map(k=>f.previousPhase[k]);
          if(allFinite(prior) && Number.isFinite(f.center.previousPhase[i])){
            const [a,b,c,d]=prior,span=Math.max(...prior)-Math.min(...prior);
            const err=Math.abs((a+b+c+d)/4-f.center.previousPhase[i]);
            // Too many turns even at the finest available mesh.
            if(span>3.5*step && err<.04*span && Math.abs(a-b+c-d)<.22*span)return 0;
          }
        }
        return 4;
      }
      if(slice && log.includes(-Infinity))return 4;
      let score=0;
      const diff=v=>Math.max(...v)-Math.min(...v);
      const error=(vs,center)=>Math.abs(vs.reduce((a,b)=>a+b,0)/4-center);
      if(allFinite(log)){
        const span=hi-lo,magMid=mid?f.center.logAbs[i]:NaN;
        const discrepancy=Number.isFinite(magMid)?error(log,magMid):0;
        if(cfg.mode==='modulus'){
          const clamp=v=>Math.min(sat,Math.max(-sat,v));
          const c=log.map(clamp);
          if((hi>=-sat && lo<=sat && span>.22*sat) ||
             (Number.isFinite(magMid) && error(c,clamp(magMid))>.008*sat))score=3;
        }else if(cfg.mode==='magnitude-contours'){
          const rangeLo=Math.min(lo,Number.isFinite(magMid)?magMid:lo);
          const rangeHi=Math.max(hi,Number.isFinite(magMid)?magMid:hi);
          if(rangeHi>=allowedLo && rangeLo<=allowedHi &&
             (span>.60*logStep || discrepancy>.064*logStep ||
              Math.abs(log[0]-log[1]+log[2]-log[3])>.32*logStep))score=3;
        }else if(discrepancy>.10)score=3;
      }
      if(useAngle){
        const angles=ids.map(k=>f.rawPhase[k]);
        if(allFinite(angles)){
          const span=diff(angles),pitch=Math.max(pixelX,pixelY)*step/scale;
          // More samples cannot resolve arbitrarily many turns per pixel.
          if(span>Math.max(150,160*pitch) && !baseShade)return 0;
          if(span>1.8 || (mid && error(angles,f.center.rawPhase[i])>phaseTolerance))score=3;
        }else{
          const theta=ids.map(k=>f.phase[k]);
          if(allFinite(theta)){
            const local=t=>Math.atan2(Math.sin(t-theta[0]),Math.cos(t-theta[0]));
            const near=theta.map(local);
            if(diff(near)>1.5 || (mid && error(near,local(f.center.phase[i]))>phaseTolerance))score=3;
          }else if(slice)score=3;
        }
      }
      if(isCartesian && mid){
        const component=k=>ids.map(i=>f[k][i]);
        const r=component('re'),j=component('im');
        if(error(r,f.center.re[i])>.12*spacing||error(j,f.center.im[i])>.12*spacing)score=3;
        const bend=v=>v[0]-v[1]+v[2]-v[3];
        if(Math.hypot(bend(r),bend(j))>1.6*spacing)score=3;
      }
      return score;
    }
    function fetch(gx,gy,solveLimit,callLimit,edgeLimit){
      const k=key(gx,gy);
      if(cache.has(k))return cache.get(k);
      if(calls>=callLimit || stepsLeft<spec.zRe)return null;
      const a=X(gx),b=Y(gy),costly=(!slice||slice.survey) && !integerTree && !negOne && AtlasKneserParameter.supports(a,b) && (a!==Math.E || b!==0);
      if(costly && strip){
        const s=strip(a,b);
        if(s){calls++;cache.set(k,s);return s;}
      }
      // Weight the very slow surveys at the parabolic cusp.
      const units=costly?(a<1.49?8:a<1.55?3:1):0;
      if(edgeLimit && edgeSolves+units<=edgeLimit)edgeSolves+=units;
      else if(solves+units<=solveLimit)solves+=units;
      else return null;
      calls++;
      const s=slice?slice.at(a,b):sample(a,b,spec.zRe,spec.zIm,undefined,integerTree);
      if(integerTree)stepsLeft-=s.step??spec.zRe;
      cache.set(k,s);
      return s;
    }
    root.active=new Uint8Array((nx-1)*(ny-1)).fill(1);
    root.refinements=[];root.patches=[];
    let current=[root],deepest=0,lastFrame=performance.now(),lastYield=lastFrame;
    function status(reason){
      root.refinementStats={baseSamples:nx*ny,additionalSamples:calls,levels:deepest,
        remainingCandidates:limited,surveyUnits:solves+edgeSolves,finestCellPx:pitch/2**deepest,
        targetPx:target,stopReason:reason};
    }
    function publish(){
      status('refining');
      onFrame?.(root,{stage:'refining',depth:deepest,sealed:true});
      lastFrame=performance.now();
    }

    // Only the first small grids are materialized across the entire view.
    // At deeper levels, each block owns a disjoint set of leaf cells. One
    // extra ring of nodes restores neighboring slopes at block boundaries.
    function levelStorage(depth){
      const cols=(nx-1)*2**depth,rows=(ny-1)*2**depth;
      const dense=(depth<=2 || (cols+1)*(rows+1)<16000) && (cols+1)*(rows+1)<=35000;
      const tiles=new Map(),fields=[],tileSize=12;
      function fieldAt(c,r){
        const tx=dense?0:Math.floor(c/tileSize),ty=dense?0:Math.floor(r/tileSize);
        const id=ty*(cols+1)+tx;
        let f=tiles.get(id);
        if(f)return f;
        const gx=dense?0:Math.max(0,tx*tileSize-1),gy=dense?0:Math.max(0,ty*tileSize-1);
        const endX=dense?cols:Math.min(cols,(tx+1)*tileSize+1);
        const endY=dense?rows:Math.min(rows,(ty+1)*tileSize+1);
        const w=endX-gx+1,h=endY-gy+1;
        if(slots+w*h>maxSlots)return null;
        slots+=w*h;
        f=makeField(w,h,true,slice?.prior,integerTree);
        f.active=new Uint8Array((w-1)*(h-1));
        if(!dense){f.depth=depth;f.gx=gx;f.gy=gy;}
        tiles.set(id,f);fields.push(f);
        (dense?root.refinements:root.patches).push(f);
        return f;
      }
      function fillHalos(){
        if(dense)return;
        const h=scale/2**depth;
        for(const f of fields){
          for(let y=0;y<f.height;y++)for(let x=0;x<f.width;x++){
            if(x>1&&x<f.width-2&&y>1&&y<f.height-2)continue;
            const s=cache.get(key((f.gx+x)*h,(f.gy+y)*h));
            if(s)put(f,y*f.width+x,s);
          }
        }
      }
      return {fields,fieldAt,fillHalos};
    }
    status('refining');
    for(let depth=1;depth<=maxDepth;depth++){
      const step=scale/2**(depth-1),h=step/2;
      const tasks=[];
      for(const f of current){
        const cols=f.width-1,rows=f.height-1;
        for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
          if(!f.active[r*cols+c])continue;
          const p=priority(f,c,r,step);
          if(p)tasks.push({f,r,c,p,gc:c+(f.gx||0),gr:r+(f.gy||0)});
        }
      }
      if(!tasks.length)break;
      const levelCols=(nx-1)*2**(depth-1);
      const order=t=>Math.imul(t.gr*levelCols+t.gc,0x9e3779b1)>>>0;
      tasks.sort((a,b)=>b.p-a.p||order(a)-order(b));
      const next=levelStorage(depth);
      let accepted=0;
      for(const {f,r,c,gc,gr,p} of tasks){
        if(signal?.aborted)throw aborted();
        const points=[],mids=[];
        let ok=true;
        for(let j=0;j<3&&ok;j++)for(let i=0;i<3;i++){
          const s=fetch(gc*step+i*h,gr*step+j*h,maxSolves,maxCalls,p===6?edgeBudget:0);
          if(!s){ok=false;break;}
          points.push(s);
        }
        if(ok)for(let j=0;j<2&&ok;j++)for(let i=0;i<2;i++){
          const u=3*j+i,cs=[u,u+1,u+3,u+4].map(k=>points[k].chart);
          if(negOne||needsCheck(cs[0])&&cs.every(v=>v===cs[0])||
             baseShade && cs.some(Boolean) && Math.max(pixelX,pixelY)*h/scale<=2){
            const m=fetch(gc*step+(i+.5)*h,gr*step+(j+.5)*h,maxSolves,maxCalls,p===6?edgeBudget:0);
            if(!m){ok=false;break;}
            mids.push(m);
          }else mids.push(null);
        }
        if(ok){
          // Tile size is even, so all four children belong to the same tile.
          const dest=next.fieldAt(2*gc,2*gr);
          if(dest){
            const dc=2*gc-(dest.gx||0),dr=2*gr-(dest.gy||0),w=dest.width;
            for(let j=0;j<3;j++)for(let i=0;i<3;i++)put(dest,(dr+j)*w+dc+i,points[3*j+i]);
            for(let j=0;j<2;j++)for(let i=0;i<2;i++){
              const idx=(dr+j)*(w-1)+dc+i;
              dest.active[idx]=1;
              if(mids[j*2+i])put(dest.center,idx,mids[j*2+i]);
            }
            f.active[r*(f.width-1)+c]=0;
            accepted++;deepest=depth;
          }
        }
        const now=performance.now();
        if(now-lastYield>timeSlice){
          onProgress?.(.4+.54*(depth-1)/Math.max(1,maxDepth));
          await new Promise(resolve=>setTimeout(resolve,0));lastYield=performance.now();
        }
        if(calls>=maxCalls || stepsLeft<spec.zRe)break;
      }
      limited+=tasks.length-accepted;
      if(!accepted)break;
      next.fillHalos();current=next.fields;
      if(slice)for(const f of current)slice.markCuts(f,levelCols*2,(ny-1)*2**depth);
      if(onFrame && depth<maxDepth && performance.now()-lastFrame>180)publish();
    }
    status(limited?'budget':'complete');
  }
  function aborted(){return new DOMException('The plot changed.','AbortError');}
  async function raster(spec,{signal,onProgress,onFrame,evaluator}={}) {
    if(spec.integerShade)return BaseIntegerShade.raster(spec,{signal,onProgress});
    const {width,height,xmin,xmax,ymin,ymax,zRe,zIm}=spec;
    const varyHeight=spec.slice==='height';
    const fixed=spec.operation?[]:varyHeight?[spec.base,spec.baseIm??0]:[zRe,zIm];
    if(!Number.isInteger(width)||!Number.isInteger(height)||width<2||height<2||width*height>2000000 ||
      ![xmin,xmax,ymin,ymax,...fixed].every(Number.isFinite))throw new RangeError('Invalid plot mesh.');
    const slice=spec.operation ? await SuperFunctions.slice(spec) :
      varyHeight ? await heightSlice(spec,evaluator) : null;
    const integerField=!slice && zIm===0 && Number.isInteger(zRe) && zRe>=0;
    const integerTree=integerField&&zRe>=2&&zRe<=128&&spec.adaptive&&!spec.polar;
    const adaptive=spec.adaptive&&!spec.polar&&(!integerField||integerTree)&&width*height<=75000;
    const grid=makeField(width,height,!integerField||!!integerTree,slice?.prior,integerTree);
    const preimage=!slice && adaptive && zRe===-1 && zIm===0;
    function at(a,b) {
      if(slice)return slice.at(a,b);
      return spec.polar?sample(a*Math.cos(b),a*Math.sin(b),zRe,zIm):sample(a,b,zRe,zIm,undefined,integerTree);
    }
    const seed=new Map(),seedStride=2*width-1;
    async function fill(f,initial){
      let start=performance.now();
      const w=f.width,h=f.height,stepX=(width-1)/(w-1),stepY=(height-1)/(h-1);
      function lookup(c,r){
        const gx=2*c*stepX,gy=2*r*stepY,share=Number.isInteger(gx)&&Number.isInteger(gy);
        const key=gy*seedStride+gx;
        if(share && seed.has(key))return seed.get(key);
        const s=at(xmin+(xmax-xmin)*c/(w-1),ymax+(ymin-ymax)*r/(h-1));
        if(initial&&share)seed.set(key,s);
        return s;
      }
      for(let row=0;row<h;row++)for(let col=0;col<w;col++){
        if(signal?.aborted)throw aborted();
        const i=row*w+col,s=lookup(col,row);
        put(f,i,s);
        if(f.center && row>0 && col>0 && (preimage || ((checkedChart(s.chart) || integerTree&&s.chart===1) &&
          f.chart[i-1]===s.chart && f.chart[i-w]===s.chart && f.chart[i-w-1]===s.chart))){
          put(f.center,(row-1)*(w-1)+col-1,lookup(col-.5,row-.5));
        }
        if(performance.now()-start>timeSlice){
          onProgress?.((initial ? .05 : adaptive ? .38 : 1)*(i+1)/(w*h));
          await new Promise(done=>setTimeout(done,0));start=performance.now();
        }
      }
      slice?.markCuts(f,w-1,h-1);
      // Pick one set of levels per viewport and keep it fixed through all
      // refinements. Dense detail must not bias the range of the coarse map.
      const cfg=spec.adaptive||spec.levelConfig;
      if(cfg?.mode?.includes('contours') && globalThis.TetrationLevels)
        f.levels=TetrationLevels.plan(f,cfg);
    }
    const timeSlice=evaluator?12:30;
    if(adaptive && onFrame){
      const shrink=Math.min(1,(slice?.survey?10:slice?20:8)/Math.max(width-1,height-1));
      const w=Math.max(3,Math.round((width-1)*shrink)+1),h=Math.max(3,Math.round((height-1)*shrink)+1);
      if(w<width||h<height){
        const preview=makeField(w,h,true,slice?.prior,integerTree);
        await fill(preview,true);onFrame(preview,{stage:'preview',depth:0,sealed:true});
        await new Promise(done=>setTimeout(done,0));
      }
    }
    await fill(grid,false);
    if(adaptive){
      onFrame?.(grid,{stage:'refining',depth:0,sealed:true});
      await refine(spec,grid,signal,onProgress,onFrame,slice,timeSlice);
    }
    onProgress?.(1);return grid;
  }
  // Resolve relative to this file, including project pages served in a subfolder.
  const script=typeof document!=='undefined' && document.currentScript;
  const workerUrl=script?.src ? new URL('base-field-worker.js',script.src).href : null;
  // Nonadaptive integer images can also reveal the full window immediately.
  // Sample each preview at its own footprint so angle checks remain meaningful.
  async function localGrid(spec,options) {
    const {signal,onFrame}=options;
    if(onFrame && spec.slice!=='height' && !spec.adaptive && spec.zIm===0 && Number.isSafeInteger(spec.zRe) && spec.zRe>=0){
      const image=!!spec.integerShade;
      const size=Math.max(spec.width,spec.height),n=Math.max(1,spec.zRe);
      const first=Math.max(7,Math.min(image?96:29,Math.floor(Math.sqrt(120000/n))));
      const sizes=[first];
      if(image && size>first*5)sizes.push(Math.round(Math.sqrt(first*size)));
      for(let i=0;i<sizes.length;i++){
        const scale=sizes[i]/size;
        if(scale>=.72)continue;
        if(signal?.aborted)throw aborted();
        const side=v=>image?Math.max(1,Math.round(v*scale)):
          Math.max(3,2*Math.round((v-1)*scale/2)+1);
        const small={...spec,width:side(spec.width),height:side(spec.height)};
        const field=await raster(small,{signal});
        if(signal?.aborted)throw aborted();
        onFrame(field,{stage:i===0?'preview':'refining',depth:i,sealed:true});
        await new Promise(done=>setTimeout(done,0));
      }
    }
    if(signal?.aborted)throw aborted();
    return raster(spec,options);
  }

  // Sample buffers for a completed patch are immutable. Only its active leaf
  // mask can change as finer patches supersede it. Preserve that ownership for
  // frames delivered through the offline path as well as the worker.
  function snapshot(item,sealed,key) {
    if(ArrayBuffer.isView(item))return key==='active'||!sealed?item.slice():item;
    if(Array.isArray(item))return item.map(value=>snapshot(value,sealed));
    if(!item || typeof item!=='object')return item;
    const copy={};
    for(const name of Object.keys(item))copy[name]=snapshot(item[name],sealed,name);
    return copy;
  }
  async function grid(spec,options={}) {
    const {onFrame,signal}=options;
    if(signal?.aborted)throw aborted();
    // postMessage in the worker already takes its snapshot synchronously.
    if(typeof document==='undefined' && typeof importScripts==='function')return localGrid(spec,options);
    const locally=()=>localGrid(spec,onFrame?{...options,onFrame:(field,meta)=>onFrame(snapshot(field,meta.sealed),meta)}:options);
    // A prepared Cauchy strip contains functions and cannot be cloned into
    // a worker. Reuse it cooperatively across zooms instead of solving again.
    if(spec.slice==='height' && (options.evaluator?.stripHeight ||
       options.evaluator?.method==='near-critical-real-interpolation'))return locally();
    if(!workerUrl || workerUrl.startsWith('file:') || typeof Worker!=='function')return locally();
    let worker;
    try {worker=new Worker(workerUrl);} catch{return locally();}
    return new Promise((resolve,reject)=>{
      let stopped=false;
      // The worker sends immutable typed arrays once per job, even when later
      // snapshots retain thousands of their values. Reference numbers belong
      // only to this worker. Each delivered object can be painted independently.
      const arrays=[];
      function restore(item) {
        if(!item || typeof item!=='object' || ArrayBuffer.isView(item))return item;
        if(Object.hasOwn(item,'arrayRef'))return arrays[item.arrayRef];
        if(Array.isArray(item))return item.map(restore);
        for(const key of Object.keys(item))item[key]=restore(item[key]);
        return item;
      }
      function stop(){
        stopped=true;
        signal?.removeEventListener('abort',cancel);
        worker.onmessage=worker.onerror=null;
        worker.terminate();
        arrays.length=0;
      }
      function cancel(){if(!stopped){stop();reject(aborted());}}
      signal?.addEventListener('abort',cancel,{once:true});
      worker.onmessage=({data})=>{
        if(stopped)return;
        try {
          if(data.progress!==undefined){options.onProgress?.(data.progress);return;}
          if(data.error){stop();reject(new Error(data.error));return;}
          for(const array of data.arrays||[])arrays.push(array);
          const field=data.arrays?restore(data.grid):data.grid;
          if(data.frame){
            onFrame?.(field,data.frame);
            if(!stopped)worker.postMessage({frameReceived:true});
          }else{stop();resolve(field);}
        }catch(error){if(!stopped)stop();reject(error);}
      };
      // In hosts that block workers, the same progressive sampler yields
      // between batches on the main thread. User cancellation still applies.
      worker.onerror=()=>{if(!stopped){stop();resolve(locally());}};
      try {worker.postMessage({...spec,progressive:!!onFrame});}
      catch {stop();resolve(locally());}
    });
  }
  globalThis.BaseField=Object.freeze({sample,survey,grid,raster,unresolvedTurn,cellCrossesCut,preimageIndex,maxIntegerHeight,chartName:code=>labels[code]||labels[0]});
})();
