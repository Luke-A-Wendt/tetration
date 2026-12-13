/* Shared adaptive field renderer and the fixed-height base-plane view. */
(() => {
  'use strict';
  const TAU = 2*Math.PI;
  const clamp = (v,lo,hi) => Math.min(hi, Math.max(lo,v));
  const fmt = (v,digits=6) => Number.isFinite(v) ? String(Number(v.toPrecision(digits))).replace('-','−') : String(v);
  const complex = (x,y,digits) => y===0 ? fmt(x,digits) : x===0 ? fmt(y,digits)+'i' : fmt(x,digits)+(y<0?' − ':' + ')+fmt(Math.abs(y),digits)+'i';
  const wrap = v => Math.atan2(Math.sin(v),Math.cos(v));
  // Bounds of exp(u exp(-u)), |u|=1: x in [-.381,2.048], |y| <= 2.017.
  function overview({pw,ph}){
    return {cx:.8334054,cy:0,span:Math.max(3,5*pw/ph)};
  }
  const descriptions = {
    passage:'Each point records the first height at which the tower reaches the chosen magnitude. A crossing alone does not imply divergence.',
    step:'Each point compares the last two values of its tower. A small final step need not mean convergence.',
    contours:'Curves join bases with the same real or imaginary output at the selected height.',
    'phase-contours':'Each curve joins bases whose outputs have the same argument modulo 2π.',
    'magnitude-contours':'Each curve joins bases whose outputs have the same magnitude.',
    phase:'Shading follows output phase around one turn. Opposite angle signs share a shade.',
    modulus:'Brightness increases with the logarithm of the output magnitude.',
    domain:'Shade combines the argument and the magnitude of the output at each base.',
    grid:'Compare a grid of bases λ with its image w. Pan or zoom either plane.'
  };
  function sizes(canvas){
    const box=canvas.getBoundingClientRect(), width=Math.max(1,box.width), height=Math.max(1,box.height);
    const ratio=Math.min(2,window.devicePixelRatio||1);
    const a=Math.round(width*ratio),b=Math.round(height*ratio);
    if(canvas.width!==a||canvas.height!==b){canvas.width=a;canvas.height=b;}
    return {width,height,x:44,y:12,pw:Math.max(1,width-54),ph:Math.max(1,height-50),ratio};
  }
  function point(s,g,x,y){
    return [g.x+g.pw/2+(x-s.cx)*g.pw/s.span,g.y+g.ph/2-(y-s.cy)*g.pw/s.span];
  }
  const landmarks=[[Math.exp(-Math.E),'−e'],[Math.exp(1/Math.E),'1/e'],[Math.E,'']];
  function drawMarker(ctx,x,y,selected=false){
    if(!Number.isFinite(x+y))return;
    ctx.save();
    ctx.setLineDash([]);
    if(selected){
      ctx.beginPath();ctx.arc(x,y,6,0,TAU);
      ctx.strokeStyle='#050505';ctx.lineWidth=4;ctx.stroke();
      ctx.strokeStyle='#fff';ctx.lineWidth=1.7;ctx.stroke();
    }
    ctx.beginPath();ctx.arc(x,y,2.6,0,TAU);
    ctx.strokeStyle='#050505';ctx.lineWidth=2.4;ctx.stroke();
    ctx.fillStyle='#fff';ctx.fill();
    ctx.restore();
  }
  function drawLandmarks(ctx,g,cam){
    ctx.save();
    ctx.setLineDash([]);
    ctx.lineJoin='round';
    ctx.textAlign='left';
    ctx.textBaseline='alphabetic';
    const boxes=[];
    for(const [base,power] of landmarks){
      const [x,y]=point(cam,g,base,0);
      if(x<g.x||x>g.x+g.pw||y<g.y||y>g.y+g.ph)continue;
      drawMarker(ctx,x,y);
      const face='italic 15px Georgia, serif',sup='italic 11px Georgia, serif';
      ctx.font=face;
      const advance=ctx.measureText('e').width;
      ctx.font=sup;
      const width=advance+ctx.measureText(power).width;
      const left=clamp(power==='−e'?x-width-6:x+6,g.x+3,g.x+g.pw-width-3);
      const below=y<g.y+25||(power==='1/e'&&y<g.y+g.ph-25);
      const top=y+(below?22:-9);
      if(boxes.some(([a,b,t])=>left<b+4&&left+width>a-4&&Math.abs(top-t)<19))continue;
      boxes.push([left,left+width,top]);
      ctx.lineWidth=3;ctx.strokeStyle='#000';ctx.fillStyle='#fff';
      ctx.font=face;ctx.strokeText('e',left,top);ctx.fillText('e',left,top);
      if(power){
        ctx.font=sup;ctx.strokeText(power,left+advance,top-6);ctx.fillText(power,left+advance,top-6);
      }
    }
    ctx.restore();
  }
  function world(s,g,x,y){
    return [s.cx+(x-g.x-g.pw/2)*s.span/g.pw,s.cy-(y-g.y-g.ph/2)*s.span/g.pw];
  }
  function nice(raw){
    const unit=10**Math.floor(Math.log10(raw)), v=raw/unit;
    return unit*(v<1.5?1:v<3?2:v<7?5:10);
  }
  function axes(ctx,g,s,symbol){
    ctx.lineWidth=.7;ctx.strokeStyle='#575757';ctx.strokeRect(g.x,g.y,g.pw,g.ph);
    const [xmin,ymax]=world(s,g,g.x,g.y), [xmax,ymin]=world(s,g,g.x+g.pw,g.y+g.ph);
    const step=nice(s.span*62/g.pw);
    if (!(step>0))return;
    const real=window.TetrationLevels.axis(xmin,xmax,step,'Re '+symbol);
    const imaginary=window.TetrationLevels.axis(ymin,ymax,step,'Im '+symbol);
    ctx.font='11px system-ui, sans-serif';ctx.fillStyle='#ddd';ctx.beginPath();ctx.textAlign='center';
    for(const {value,label} of real.ticks){
      const [x]=point(s,g,value,0);
      ctx.moveTo(x,g.y+g.ph);ctx.lineTo(x,g.y+g.ph+3);
      ctx.fillText(label,Math.min(g.width-16,x),g.y+g.ph+15);
    }
    ctx.textAlign='right';
    for(const {value,label} of imaginary.ticks){
      const y=point(s,g,0,value)[1];
      ctx.moveTo(g.x-3,y);ctx.lineTo(g.x,y);ctx.fillText(label,g.x-5,y+4,29);
    }
    ctx.stroke();ctx.textAlign='center';ctx.fillText(real.title,g.x+g.pw/2,g.height-3,g.pw);
    ctx.save();ctx.translate(10,g.y+g.ph/2);ctx.rotate(-Math.PI/2);
    ctx.fillText(imaginary.title,0,0,g.ph);ctx.restore();
  }
  function paletteGray(mode,logAbs,phase){
    if(mode==='modulus') return clamp(.5+logAbs/(4*Math.LN10),0,1)*255;
    if(!Number.isFinite(phase))return 0;
    const palette=window.AtlasPalettes, v=palette.phaseColor(palette.styles.mono,phase/TAU)[0];
    if(mode==='phase')return v;
    const t=.5+Math.atan(logAbs*.58)/Math.PI;
    return t<.5?v*(.12+1.76*t):v+(255-v)*(t-.5)*1.75;
  }
  // A phase has a continuous local lift only if adjacent values can be
  // unwrapped consistently around the cell. Never interpolate a jump at ±π.
  function lift(values){
    if(!values.every(Number.isFinite))return null;
    const differences=values.map((v,i)=>wrap(values[(i+1)%4]-v));
    if(differences.some(d=>Math.abs(d)>.88*Math.PI)||Math.abs(differences.reduce((a,b)=>a+b,0))>1e-5)return null;
    const [a,b,c]=differences,x=values[0];
    return [x,x+a,x+a+b,x+a+b+c];
  }
  const mix = (a,b,u) => a+(b-a)*u;
  const bilinear = (v,u,t) => mix(mix(v[0],v[1],u),mix(v[3],v[2],u),t);

  // A patch agrees along each shared mesh edge. Estimate edge slopes from
  // neighbors on the same side of each cut. Fall back to the secant along
  // the edge when the next sample is unavailable or on the opposite side.
  function surface(data,ids,field) {
    const {width:nx,chart,cutEdges}=field;
    const isOffset=data===field.offsetPhase || data===field.offsetExponentPhase;
    const vals=ids.map(i=>data[i]);
    if(!vals.every(Number.isFinite))return null;
    function edge(i,j,stride) {
      const d=data[j]-data[i];
      function valid(k,at){
        return k>=0 && k<data.length && (stride!==1||Math.floor(k/nx)===Math.floor(at/nx)) &&
          chart[k]===chart[at] && Number.isFinite(data[k]) &&
          (!isOffset || field.towerLog[k]===field.towerLog[at]) &&
          !(cutEdges && (cutEdges[Math.min(k,at)] & (stride===1?1:2)));
      }
      function offset(start,end,backward){
        const k=start+(backward?-stride:stride);
        if(!valid(k,start)||d===0)return 0;
        // An inverse logarithm can switch sheets within a single chart.
        // Its jump may lie outside this leaf but inside its slope stencil.
        // Compare complex distances so an extremum of one component alone
        // doesn't look like a discontinuity. Use the local secant if suspect.
        if(data===field.re || data===field.im){
          const {re,im}=field;
          const near=Math.hypot(re[end]-re[start],im[end]-im[start]);
          if(Math.hypot(re[k]-re[start],im[k]-im[start])>4*near)return 0;
        }
        const slope=(backward?data[end]-data[k]:data[k]-data[end])/2;
        return d*(clamp(slope/d,0,2)-1);
      }
      return [offset(i,j,true),offset(j,i,false)];
    }
    const top=edge(ids[0],ids[1],1),bottom=edge(ids[3],ids[2],1);
    const left=edge(ids[0],ids[3],nx),right=edge(ids[1],ids[2],nx);
    return (u,v)=>{
      const a=mix(top[0],bottom[0],v),b=mix(top[1],bottom[1],v);
      const c=mix(left[0],right[0],u),d=mix(left[1],right[1],u);
      return bilinear(vals,u,v)+u*(1-u)*((1-u)*a-u*b)+v*(1-v)*((1-v)*c-v*d);
    };
  }
  function renderField(field,spec,config,width,height,ratio){
    if(spec.integerShade && field.rgba){
      const tile=document.createElement('canvas');tile.width=field.width;tile.height=field.height;
      const ctx=tile.getContext('2d'),pixels=ctx.createImageData(field.width,field.height);
      pixels.data.set(field.rgba);
      if(config.showMask!==false && field.unresolved){
        for(let j=0;j<field.unresolved.length;j++){
          const tone=pixels.data[4*j]+26*field.unresolved[j]/4;
          pixels.data[4*j]=pixels.data[4*j+1]=pixels.data[4*j+2]=tone;
        }
      }
      ctx.putImageData(pixels,0,0);
      return {tile,sampled:field.valid};
    }
    const tile=document.createElement('canvas');
    tile.width=Math.max(1,Math.round(width*ratio));tile.height=Math.max(1,Math.round(height*ratio));
    const ink=tile.getContext('2d');ink.setTransform(ratio,0,0,ratio,0,0);
    const mode=config.mode;
    const isPhase=mode==='phase-contours',isMag=mode==='magnitude-contours',isCartesian=mode==='contours';
    const shading=!isCartesian&&!isPhase&&!isMag, logCutoff=Math.log(config.cutoff);
    const {traceLevel,DashedLevel}=window.TetrationContourPaths;
    const heightSlice=spec.slice==='height'||!!spec.operation;
    const levels=field.levels || window.TetrationLevels.plan(field,config);
    const {spacing,angles,logRatio,magFirst,magLast,cartLevels}=levels;
    // At the reference spacing a whole-number family is still legible
    // where neighboring tenths crowd into a single pixel.
    const reference=isCartesian && !levels.changed && spacing===.1;
    const majorStep=reference?1:spacing;
    const minPitch=reference?1.8:2.25;
    const realLevels=new Map();
    if(isCartesian && config.family!=='imag')
      for(const t of cartLevels)if(t>0)realLevels.set(Math.log(t),t);
    const paths=new Map();
    function path(id,dashed){
      let entry=paths.get(id);
      if(!entry){entry=dashed?new DashedLevel():new Path2D();paths.set(id,entry);}
      return entry;
    }
    const constant=spec.operation ? !!spec.constant : heightSlice ? spec.base===1 && spec.baseIm===0 : spec.zIm===0&&spec.zRe===0;
    const identity=spec.identity || spec.zIm===0&&spec.zRe===1;
    const flatPossible=constant||(spec.zIm===0&&spec.zRe===-1);
    const showMask=config.showMask!==false;
    const maskTone=26, flatTone=48;
    const bw=Math.max(1,Math.round(width)),bh=Math.max(1,Math.round(height));
    const coverage=shading?null:new Float32Array(bw*bh);
    let bitmap,gray;
    if(shading||flatPossible||showMask){
      bitmap=document.createElement('canvas');
      bitmap.width=bw;bitmap.height=bh;
      gray=bitmap.getContext('2d').createImageData(bw,bh);
      if(shading&&showMask)gray.data.fill(maskTone);
      for(let j=3;j<gray.data.length;j+=4)gray.data[j]=255;
    }
    // A leaf contributes the area it resolves inside each display pixel.
    // Adjacent leaves add to one, including at changes of quadtree depth.
    function coverRect(x,y,w,h,weight=1){
      if(!coverage)return;
      const l=Math.max(0,x*bw/width),r=Math.min(bw,(x+w)*bw/width);
      const t=Math.max(0,y*bh/height),b=Math.min(bh,(y+h)*bh/height);
      const il=Math.ceil(l),ir=Math.floor(r);
      for(let j=Math.floor(t);j<b;j++){
        const sy=weight*(Math.min(j+1,b)-Math.max(j,t)),offset=j*bw;
        if(il<=ir && sy>=.999999){
          coverage.fill(1,offset+il,offset+ir);
          if(il>l)coverage[offset+il-1]+=(il-l)*sy;
          if(r>ir)coverage[offset+ir]+=(r-ir)*sy;
        }else for(let i=Math.floor(l);i<r;i++)
          coverage[offset+i]+=(Math.min(i+1,r)-Math.max(i,l))*sy;
      }
    }
    let sampled=0,nextEdgeBase=0;
    const rootCols=field.width-1,rootRows=field.height-1,baseCells=rootCols*rootRows;
    const levelEdges=new Map();
    function paintLevel(field) {
      const {width:nx,height:ny,re,im,phase,logAbs,chart,center}=field;
      // Sparse tiles carry a halo for interpolation. Only active (owned)
      // leaves draw. Tile indices and contour edge IDs refer to the full level.
      const gx0=field.gx||0,gy0=field.gy||0;
      const cols=field.depth==null?nx-1:rootCols*2**field.depth;
      const rows=field.depth==null?ny-1:rootRows*2**field.depth;
      const sx=width/cols,sy=height/rows,wx=(spec.xmax-spec.xmin)/cols;
      const cellWeight=baseCells/(cols*rows);
      // Trace in small patches. Shared subcell edge IDs keep each imaginary
      // level dashed continuously, including separate turns of the same ray.
      const regularCuts=Math.max(1,Math.min(6,Math.ceil(Math.max(sx,sy)/3)));
      const boundaryCuts=Math.max(regularCuts,Math.min(40,Math.ceil(Math.max(sx,sy))));
      const regularEdges=(cols*regularCuts+1)*(rows*regularCuts+1);
      if(!levelEdges.has(cols)){
        levelEdges.set(cols,nextEdgeBase);
        nextEdgeBase+=regularEdges+(cols*boundaryCuts+1)*(rows*boundaryCuts+1);
      }
      const edgeBase=levelEdges.get(cols);
      const rightSheet=(x,y)=>window.AtlasKneserParameter.supports(x,y)?0:Math.sign(y);

      for(let row=0;row<ny-1;row++){
        const globalRow=gy0+row,top=globalRow*sy;
        const ytop=spec.ymax-globalRow*(spec.ymax-spec.ymin)/rows;
        const ybottom=spec.ymax-(globalRow+1)*(spec.ymax-spec.ymin)/rows;
        for(let col=0;col<nx-1;col++){
          const ci=row*(nx-1)+col;
          if((field.active&&!field.active[ci]) || field.cut?.[ci])continue;
          const k=row*nx+col,ids=[k,k+1,k+nx+1,k+nx];
          const globalCol=gx0+col,left=globalCol*sx;
          const worldX=spec.xmin+globalCol*wx;
          let sheet,rightBoundary=false;
          if(spec.zRe===-1 && spec.zIm===0 && center && window.BaseField.preimageIndex){
            const index=window.BaseField.preimageIndex, cx=worldX+wx/2,cy=(ytop+ybottom)/2;
            const xs=[worldX,worldX+wx,worldX+wx,worldX],ys=[ytop,ytop,ybottom,ybottom];
            const exceptional=(x,y,id)=>y===0 && (x===0&&id===0 || x===1&&id===2);
            const sheets=ids.map((i,j)=>exceptional(xs[j],ys[j],chart[i])?null:index(xs[j],ys[j],re[i],im[i]));
            if(!exceptional(cx,cy,center.chart[ci]))sheets.push(index(cx,cy,center.re[ci],center.im[ci]));
            const valid=sheets.filter(m=>m!==null);
            if(valid.length>=3 && Number.isInteger(valid[0]) && valid.every(m=>m===valid[0]))sheet=valid[0];
            // To the right of the parabolic base, the library's strip support
            // predicate is the exact switch between sheets 0 and sign(Im λ).
            // Confirm this against the sampled values before using the curve.
            if(sheet===undefined && worldX>Math.exp(1/Math.E) && window.AtlasKneserParameter){
              rightBoundary=ids.every((i,j)=>sheets[j]===rightSheet(xs[j],ys[j])) &&
                index(cx,cy,center.re[ci],center.im[ci])===rightSheet(cx,cy);
            }
          }
          const identified=sheet!==undefined||rightBoundary;
          // A 1–2 px leaf can exceed the angular limit along its diagonal
          // even when the curves have adequate perpendicular separation.
          // Trace its interpolant at pixel scale to avoid a direction bias.
          const pixelTrace=rightBoundary ||
            (!shading && regularCuts===1 && Number.isFinite(field.offsetPhase?.[k]));
          const sub=pixelTrace?boundaryCuts:regularCuts,stride=cols*sub+1;
          const dx=sx/sub,dy=sy/sub;
          const levelOffset=edgeBase+(pixelTrace?regularEdges:0);
          // On the base map, a change of chart forbids joining contour
          // vertices, but it need not blank out the entire shading cell.
          // At pixel scale average the measured shades, retaining each
          // unresolved sample's share of gray. Never average complex values.
          if(shading && !heightSlice && spec.adaptive && !identified &&
             (spec.zIm!==0 || !Number.isInteger(spec.zRe))){
            const fine=Math.max(sx,sy)<=2.01;
            const mixed=ids.some(i=>chart[i]!==chart[k]);
            const stripEdge=mixed && ids.every(i=>[3,5,6].includes(chart[i])) && ids.some(i=>chart[i]===3);
            const cut=mixed||window.BaseField.cellCrossesCut(field,ids,spec.zRe,spec.zIm)||
              ytop>=0 && ybottom<0 && worldX<0;
            if(fine || stripEdge || cut){
              const color=(f,i)=>f.chart[i]?window.BaseIntegerShade.tone(mode,f.logAbs[i],f.phase[i]):NaN;
              const tones=ids.map(i=>color(field,i));
              // Keep the angular sampling guard inside a single sheet.
              if(mode!=='modulus' && !mixed && chart[k] && field.rawPhase){
                const angles=ids.map(i=>field.rawPhase[i]);
                if(angles.every(Number.isFinite)){
                  const [a,b,c,d]=angles;
                  const speed=Math.hypot(Math.max(Math.abs(a-b),Math.abs(c-d))/sx,
                    Math.max(Math.abs(a-d),Math.abs(b-c))/sy);
                  if(speed>Math.PI/2.25 || !Number.isFinite(center?.rawPhase[ci]) ||
                     Math.abs(center.rawPhase[ci]-(a+b+c+d)/4)>.22)continue;
                }else if(!cut && !lift(ids.map(i=>phase[i])))continue;
              }
              const middle=center&&color(center,ci);
              const missing=showMask?maskTone:0;
              // If refinement stopped at a coarser boundary, only render
              // consistent samples or the known strip support curve.
              if(!fine&&!stripEdge && (!tones.every(Number.isFinite)||
                 Math.max(...tones)-Math.min(...tones)>3))continue;
              const known=tones.filter(Number.isFinite).length;
              if(!known && !Number.isFinite(middle))continue;
              const x0=Math.max(0,Math.ceil(left*bw/width-.5)),x1=Math.min(bw,Math.ceil((left+sx)*bw/width-.5));
              const y0=Math.max(0,Math.ceil(top*bh/height-.5)),y1=Math.min(bh,Math.ceil((top+sy)*bh/height-.5));
              let valid=0;
              for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
                let sum=0;
                for(const ox of [.25,.75])for(const oy of [.25,.75]){
                  const u=((x+ox)*width/bw-left)/sx,v=((y+oy)*height/bh-top)/sy;
                  let tone;
                  if(stripEdge){
                    // The support curve is known even when the more costly
                    // strip samples have stopped refining. Clip to each side.
                    const b=ytop+v*(ybottom-ytop),side=rightSheet(worldX+u*wx,b);
                    let best=Infinity;
                    for(let j=0;j<4;j++){
                      const id=chart[ids[j]];
                      if((id===3?0:id===5?1:-1)!==side)continue;
                      const d=(u-(j===1||j===2?1:0))**2+(v-(j>=2?1:0))**2;
                      if(d<best){best=d;tone=tones[j];}
                    }
                  }else if(fine && Math.abs(u-.5)+Math.abs(v-.5)<=.5)tone=middle;
                  else tone=tones[v<.5?(u<.5?0:1):(u<.5?3:2)];
                  if(Number.isFinite(tone)){sum+=tone;valid++;}
                  else sum+=missing;
                }
                const at=4*(y*bw+x);
                gray.data[at]=gray.data[at+1]=gray.data[at+2]=sum/4;
              }
              if(valid)sampled+=cellWeight*valid/(4*(x1-x0)*(y1-y0));
              continue;
            }
          }
          if(!identified && (!chart[k] || ids.some(i=>chart[i]!==chart[k])))continue;
          if(!identified && field.lift && Number.isFinite(field.lift[k])){
            const lifts=ids.map(i=>field.lift[i]);
            if(Math.max(...lifts)-Math.min(...lifts)>Math.PI)continue;
          }
          if(!heightSlice && sheet!==0 && ytop>=0&&ybottom<0&&worldX<0&&
             !(spec.zIm===0&&(spec.zRe===0||spec.zRe===1)))continue;
          if(!heightSlice && !identified && window.BaseField.cellCrossesCut(field,ids,spec.zRe,spec.zIm))continue;
          const checked=!identified && center && (([3,4,5,6,8,9].includes(chart[k]) || chart[k]>=11) ||
            (chart[k]===1 && spec.adaptive && spec.zIm===0 && spec.zRe>=2));
          if(checked && center.chart[ci]!==chart[k])continue;
          const logs=ids.map(i=>logAbs[i]),flat=constant||sheet===0||
            (flatPossible&&ids.every(i=>logAbs[i]===-Infinity&&re[i]===0&&im[i]===0));
          const isZero=logs.includes(-Infinity);
          if(isCartesian && !rightBoundary && logs.some(v=>(!identified&&Number.isNaN(v))||v>=logCutoff))continue;
          let raw=null,angle=null;
          if(!flat && !identified && !(identity&&isCartesian) && mode!=='modulus' && !isMag){
            raw=!identity&&field.rawPhase&&surface(field.rawPhase,ids,field);
            if(raw)angle=raw;
            else {
              const near=lift(ids.map(i=>phase[i]));
              if(near)angle=(u,v)=>bilinear(near,u,v);
              else if(!(isCartesian&&(heightSlice||isZero)))continue;
            }
          }
          let log=surface(logAbs,ids,field);
          let cartReal=isCartesian&&!flat&&!raw?surface(re,ids,field):null;
          let cartImag=isCartesian&&!flat&&!raw?surface(im,ids,field):null;
          if(identified && sheet!==0){
            // A fixed preimage of 1 is exactly 2πim / Log λ. Evaluate this
            // function inside the verified sheet; no chart interpolation is needed.
            const factor=rightBoundary?TAU:TAU*sheet;
            function cart(u,v,imaginary){
              const x=worldX+u*wx,y=ytop+v*(ybottom-ytop);
              const a=Math.log(Math.hypot(x,y)),b=Math.atan2(y,x);
              if(a===-Infinity)return 0;
              const sign=rightBoundary&&y<0?-1:1;
              return sign*factor*(imaginary?a:b)/(a*a+b*b);
            }
            cartReal=(u,v)=>cart(u,v,false);cartImag=(u,v)=>cart(u,v,true);
            log=(u,v)=>{
              const x=worldX+u*wx,y=ytop+v*(ybottom-ytop);
              return Math.log(Math.abs(factor))-Math.log(Math.hypot(Math.log(Math.hypot(x,y)),Math.atan2(y,x)));
            };
            const ref=Math.atan2(cart(.5,.5,true),cart(.5,.5,false));
            angle=(u,v)=>ref+wrap(Math.atan2(cart(u,v,true),cart(u,v,false))-ref);
          }
          if(!flat && ((isCartesian && !raw && (!cartReal||!cartImag)) || (!isCartesian&&!log&&!isZero)))continue;
          let cartError=0;
          if(checked && !flat){
            let saturated=false;
            // The four corners and the independent center can already establish
            // the same display outcome, despite curvature in log magnitude.
            if(isMag||mode==='modulus'){
              const low=Math.min(...logs,center.logAbs[ci]),high=Math.max(...logs,center.logAbs[ci]);
              const upper=isMag?magLast*logRatio:2*Math.LN10;
              const lower=isMag?magFirst*logRatio:-2*Math.LN10;
              if(low>upper || high<lower){
                if(isMag){coverRect(left,top,sx,sy);sampled+=cellWeight;continue;}
                saturated=true;
                log=()=>low>upper?upper:lower;
              }
              if(isMag && log && Math.abs(log(.5,.5)-center.logAbs[ci])>.22*logRatio)continue;
            }
            if(raw && (!Number.isFinite(center.rawPhase[ci])||Math.abs(raw(.5,.5)-center.rawPhase[ci])>.22))continue;
            if(log && !saturated && (mode==='modulus'||raw||mode==='domain') &&
               Math.abs(log(.5,.5)-center.logAbs[ci])>.18)continue;
            if(cartReal){
              cartError=Math.max(Math.abs(cartReal(.5,.5)-center.re[ci]),
                Math.abs(cartImag(.5,.5)-center.im[ci]))/.23;
              // For a holomorphic quadratic the mixed corner difference gives
              // the edge-midpoint curvature exactly. A center sample alone can
              // miss this curvature because real and imaginary parts are harmonic.
              const cross=data=>data[ids[0]]-data[ids[1]]+data[ids[2]]-data[ids[3]];
              const edgeBend=Math.hypot(cross(re),cross(im))*Math.max(sx/sy,sy/sx)/8;
              cartError=Math.max(cartError,edgeBend/.35);
              if(cartError>majorStep)continue;
            }
            if(!raw && angle && !isCartesian){
              const c=Math.atan2(center.im[ci],center.re[ci]);
              if(!Number.isFinite(c)||Math.abs(wrap(c-angle(.5,.5)))>.3)continue;
            }
          }
          const phaseStep=isPhase?TAU/angles:isCartesian&&config.family==='both'?Math.PI/2:Math.PI;
          function gradient(v,px,py){
            const gx=Math.max(Math.abs(v[1]-v[0]),Math.abs(v[2]-v[3]))/px;
            const gy=Math.max(Math.abs(v[2]-v[1]),Math.abs(v[3]-v[0]))/py;
            return Math.hypot(gx,gy);
          }
          function resolved(v,px,py,step){
            return gradient(v,px,py)*2.25<=step;
          }
          let errorReal=cartError,errorImag=cartError;
          if(checked && raw && log && isCartesian){
            const angle0=raw(.5,.5),size0=Math.exp(log(.5,.5));
            errorReal=Math.abs(size0*Math.cos(angle0)-center.re[ci])/.3;
            errorImag=Math.abs(size0*Math.sin(angle0)-center.im[ci])/.3;
          }
          const corners=raw?ids.map(i=>field.rawPhase[i]):null;
          if(raw && (!corners.every(v=>Math.abs(v)<1e13) || !resolved(corners,sx,sy,shading?phaseStep:4*phaseStep)))continue;
          // w = C exp(q), with fixed C > 0. Trace only the selected
          // levels through C from the displacement, never a rounded w.
          // In particular Re w = 1 is not a contour near C = e^e.
          const key=isCartesian?'offsetPhase':'offsetExponentPhase';
          const data=!shading && !flat && !identified && field[key];
          const anchor=data?field.towerLog[k]:0;
          const different=data && (ids.some(i=>field.towerLog[i]!==anchor) ||
            checked && center.towerLog[ci]!==anchor);
          const realLevel=realLevels.get(anchor);
          const hasReal=realLevel!==undefined;
          const hasImag=isCartesian && config.family!=='real';
          const magLevel=Math.round(anchor/logRatio);
          const hasRadius=isMag && magFirst<=magLevel && magLevel<=magLast && magLevel*logRatio===anchor;
          const needAxes=hasReal || hasImag || isPhase || hasRadius;
          const useOffset=needAxes && !different && data && ids.every(i=>Number.isFinite(data[i]));
          const offsetStep=hasReal&&hasImag?Math.PI/2:Math.PI;
          let offsetAngle=null,offsetCoverage=null;
          if(useOffset){
            offsetAngle=surface(data,ids,field);
            const corners=ids.map(i=>data[i]),mid=center?.[key]?.[ci];
            if(!offsetAngle || !Number.isFinite(mid) || Math.abs(offsetAngle(.5,.5)-mid)>.12 ||
               !corners.every(v=>Math.abs(v)<4e12) || !resolved(corners,sx,sy,4*offsetStep))continue;
            // Linearize the phase gradient at the cell center. For a
            // holomorphic logarithm U+iV in screen coordinates (y down),
            // Vxx=Uxy and Vyy=−Uxy. This makes the last pixel of coverage
            // follow a smooth spacing threshold instead of a grid of tiles.
            const [a,b,c,d]=corners;
            const gx=(b-a+c-d)/(2*sx),gy=(d-a+c-b)/(2*sy);
            const speed=Math.hypot(gx,gy),limit=offsetStep/2.25;
            const radius=ids.map(i=>isCartesian?field.offsetLogAbs[i]:
              field.offsetLogAbs[i]-anchor < -32 ? field.offsetLogAbs[i]-anchor :
              Math.log(Math.hypot(field.rawPhase[i],logAbs[i]-anchor)));
            const xx=(radius[0]-radius[1]+radius[2]-radius[3])/(sx*sy);
            const xy=(a-b+c-d)/(sx*sy),bend=Math.hypot(xx,xy);
            const delta=bend*(Math.hypot(sx,sy)/2+1);
            if(speed-delta>limit)continue;
            if(bend>1e-10 && speed+delta>limit){
              offsetCoverage=(u,v)=>{
                const x=sx*(u-.5),y=sy*(v-.5);
                const g=Math.hypot(gx+xx*x+xy*y,gy+xy*x-xx*y);
                return clamp((limit-g)/bend+.5,0,1);
              };
            }
          }else if((needAxes || different) && !flat && !identified && !identity){
            // At the edge of the small-exponent chart, ln|q| has the
            // same local gradient norm as arg q, even on the far side.
            if(checked && data && (ids.some(i=>Number.isFinite(data[i])) || Number.isFinite(center[key]?.[ci]))){
              // Crossing from an offset chart to ordinary coordinates is safe
              // only while the variation is resolved relative to that center.
              let origin=anchor || center.towerLog[ci];
              if(different){
                for(const i of ids)origin=origin || field.towerLog[i];
                if(ids.some(i=>field.towerLog[i]!==origin && Number.isFinite(data[i])) ||
                   center.towerLog[ci]!==origin && Number.isFinite(center[key][ci]))continue;
              }
              const radius=(f,i)=>Math.log(Math.hypot(f.rawPhase[i],f.logAbs[i]-origin));
              const radii=ids.map(i=>radius(field,i));
              const middle=radius(center,ci);
              if(!Number.isFinite(middle) || Math.abs(middle-radii.reduce((a,b)=>a+b,0)/4)>.35)continue;
              if(!radii.every(Number.isFinite) || !resolved(radii,sx,sy,offsetStep) ||
                 Math.max(...radii)-Math.min(...radii)>1.5)continue;
            }
            // A rounded point at 1 alone gives no evidence about the side
            // of a contour. Do not join it to samples on either side. Allow
            // the exact normalization at z=0 and the constant charts.
            const lost=(f,i)=>Math.hypot(f.re[i]-1,f.im[i])<64*Number.EPSILON;
            if((!spec.operation || raw) && (!heightSlice || worldX>0 || worldX+wx<0 || ytop<0 || ybottom>0) &&
               (ids.some(i=>lost(field,i)) || checked&&lost(center,ci)))continue;
          }
          if(shading||flat||rightBoundary){
            const x0=Math.max(0,Math.ceil(left*bw/width-.5)),x1=Math.ceil((left+sx)*bw/width-.5);
            const y0=Math.max(0,Math.ceil(top*bh/height-.5)),y1=Math.ceil((top+sy)*bh/height-.5);
            for(let y=y0;y<Math.min(y1,bh);y++)for(let x=x0;x<Math.min(x1,bw);x++){
              const u=((x+.5)*width/bw-left)/sx,v=((y+.5)*height/bh-top)/sy;
              const a=flat?phase[k]:angle?.(u,v),m=flat?logs[0]:log?.(u,v);
              const inZeroSet=sheet===0 || rightBoundary && rightSheet(worldX+u*wx,ytop+v*(ybottom-ytop))===0;
              let tone=0;
              if(shading)tone=inZeroSet?0:paletteGray(mode,m,a);
              else if(rightBoundary)tone=isCartesian&&inZeroSet?flatTone:0;
              else if(spec.operation && flat){
                const onLevel=n=>cartLevels.some(t=>Math.abs(t-n)<1e-12);
                if(isCartesian&&(config.family!=='imag'&&onLevel(re[k])||config.family!=='real'&&onLevel(im[k])))tone=flatTone;
                if(isMag&&Math.abs(m/logRatio-Math.round(m/logRatio))<1e-10 && m/logRatio>=magFirst && m/logRatio<=magLast)tone=flatTone;
                if(isPhase&&Number.isFinite(a)&&Math.abs(wrap(angles*a))<1e-10)tone=flatTone;
              }
              else if(isCartesian&&(config.family!=='real'||cartLevels.includes(re[k])))tone=flatTone;
              else if(isMag&&Math.abs(m)<1e-14)tone=flatTone;
              else if(isPhase&&Number.isFinite(a)&&Math.abs(wrap(a))<1e-12)tone=flatTone;
              const at=4*(y*bw+x);
              gray.data[at]=gray.data[at+1]=gray.data[at+2]=Number.isFinite(tone)?tone:showMask?maskTone:0;
              if(coverage&&(flat||inZeroSet)&&!(isPhase&&(inZeroSet||!Number.isFinite(a))))coverage[at/4]=1;
            }
            if(shading||flat){sampled+=cellWeight;continue;}
          }
          sampled+=cellWeight;
          const verts=[];
          for(let j=0;j<=sub;j++)for(let i=0;i<=sub;i++){
            const u=i/sub,v=j/sub,a=angle?.(u,v),m=log?.(u,v);
            // The zero levels use the exponent directly. Polar-only samples can
            // participate even when exp(m) would underflow or overflow.
            const size=raw&&isCartesian?Math.exp(m):0;
            verts.push([a,m,raw?size*Math.cos(a):cartReal?.(u,v),raw?size*Math.sin(a):cartImag?.(u,v),offsetAngle?.(u,v)]);
          }
          for(let j=0;j<sub;j++)for(let i=0;i<sub;i++){
            const n=j*(sub+1)+i,vs=[verts[n],verts[n+1],verts[n+sub+2],verts[n+sub+1]];
            const weight=offsetCoverage?offsetCoverage((i+.5)/sub,(j+.5)/sub):1;
            if(!weight)continue;
            const cover=()=>coverRect(left+i*dx,top+j*dy,dx,dy,weight);
            if(rightBoundary){
              const x=worldX+(i+.5)*wx/sub,y=ytop+(j+.5)*(ybottom-ytop)/sub;
              if(rightSheet(x,y)===0 || isCartesian&&vs.some(v=>v[1]>=logCutoff))continue;
            }
            const gx=globalCol*sub+i,gy=globalRow*sub+j,args=[gx*dx,gy*dy,dx,dy,levelOffset+gy*stride+gx,stride];
            // A failed check in the second family must also discard the
            // first family. Commit a subcell only after every test passes.
            const strokes=[];
            function trace(id,dashed,values,level){
              strokes.push({id,dashed,values,level});
            }
            function commit(){
              cover();
              for(const {id,dashed,values,level} of strokes){
                traceLevel(path(id,dashed),...values,level,...args);
              }
            }
            function periodic(values,offset,step,kind,cartLevel=0,origin=0){
              const lo=Math.min(...values),hi=Math.max(...values);
              const first=Math.floor((lo-offset)/step)+1,last=Math.floor((hi-offset)/step);
              if(!Number.isSafeInteger(first)||!Number.isSafeInteger(last)||last-first>64)return;
              for(let n=first;n<=last;n++){
                if(useOffset && kind==='p' && n===0)continue;
                const id=kind==='p0'?'p:0:1':kind==='p'?'p:'+((n%angles+angles)%angles):kind+':'+cartLevel+':'+origin;
                trace(id+':'+n,kind==='i',values,offset+n*step);
              }
            }
            if(useOffset){
              const v=vs.map(p=>p[4]);
              if(!resolved(v,dx,dy,offsetStep*(offsetCoverage?1.04:1)))continue;
              if(Math.max(...v)-Math.min(...v)>(config.phaseLimit||2.2))continue;
              if(hasReal)periodic(v,Math.PI/2,Math.PI,'r',realLevel,1);
              if(hasImag)periodic(v,0,Math.PI,'i',0,1);
              if(hasRadius)periodic(v,Math.PI/2,Math.PI,'m',magLevel,1);
              if(isPhase)periodic(v,0,Math.PI,'p0',0,1);
            }
            if(isPhase||isCartesian&&raw){
              const values=vs.map(v=>v[0]);
              if(!resolved(values,dx,dy,phaseStep))continue;
              if(isPhase){periodic(values,0,phaseStep,'p');commit();continue;}
              if(config.family!=='imag')periodic(values,Math.PI/2,Math.PI,'r');
              if(config.family!=='real'&&!useOffset)periodic(values,0,Math.PI,'i');
            }
            let reliable=true;
            if(isMag){
              const values=vs.map(v=>v[1]),lo=Math.min(...values),hi=Math.max(...values);
              if(!Number.isFinite(lo)||!Number.isFinite(hi))continue;
              const first=Math.max(magFirst,Math.floor(lo/logRatio)+1),last=Math.min(magLast,Math.floor(hi/logRatio));
              if(first<=last&&!resolved(values,dx,dy,logRatio))continue;
              for(let n=first;n<=last;n++)
                if(!useOffset||n!==magLevel)trace('m:'+n,n<0,values,n*logRatio);
            }else for(const [kind,colIndex] of [['r',2],['i',3]]){
              if(config.family===(kind==='r'?'imag':'real'))continue;
              const values=vs.map(v=>v[colIndex]),lo=Math.min(...values),hi=Math.max(...values);
              if(!Number.isFinite(lo)||!Number.isFinite(hi)){reliable=false;continue;}
              if(lo===hi)continue;
              let l=0,r=cartLevels.length;
              while(l<r){const m=(l+r)>>>1;if(cartLevels[m]<=lo)l=m+1;else r=m;}
              if(l===cartLevels.length||cartLevels[l]>hi)continue;
              const error=kind==='r'?errorReal:errorImag;
              const slope=gradient(values,dx,dy);
              if(error>majorStep || slope*minPitch>majorStep){
                reliable=false;
                continue;
              }
              for(let n=l;n<cartLevels.length&&cartLevels[n]<=hi;n++){
                const level=cartLevels[n];
                // Fade crowded tenths locally. A half-unit contour is part
                // of the same family and stays resolvable five times longer.
                let shade='';
                if(reference && !Number.isInteger(level)){
                  const interval=Number.isInteger(2*level) ? .5 : spacing;
                  if(error>interval)continue;
                  const pitch=interval/slope;
                  if(pitch<=minPitch)continue;
                  // Eight opacity steps bound the number of canvas strokes.
                  // Group solid segments by shade. Dashed curves still need
                  // their own level IDs to join adjacent crossings.
                  const tone=Math.ceil((pitch-minPitch)*5);
                  if(tone<8)shade=':fade'+tone;
                }
                if(useOffset && (kind==='r' && level===realLevel || kind==='i' && level===0))continue;
                if(level===0&&raw)continue;
                const id=shade && kind==='r' ? 'r:minor' : kind+':'+level;
                trace(id+shade,kind==='i',values,level);
              }
            }
            if(reliable)commit();
          }
        }
      }
    }
    paintLevel(field);
    for(const finer of field.refinements||[])paintLevel(finer);
    for(const patch of field.patches||[])paintLevel(patch);
    if(coverage){
      let area=0;
      for(let i=0;i<coverage.length;i++){
        const fraction=Math.min(1,coverage[i]);
        area+=fraction;
        if(showMask && gray.data[i*4]!==flatTone){
          const at=i*4,tone=maskTone*(1-fraction);
          gray.data[at]=gray.data[at+1]=gray.data[at+2]=tone;
        }
      }
      sampled=baseCells*area/coverage.length;
    }
    if(gray){
      if(spec.zRe===-1 && spec.zIm===0){
        // The constant base λ=1 contributes one point with w=1 even when
        // nearby bases map to zero. Its exception occupies one screen pixel.
        const x=Math.floor(bw*(1-spec.xmin)/(spec.xmax-spec.xmin));
        const y=Math.floor(bh*spec.ymax/(spec.ymax-spec.ymin));
        const excluded=Math.floor(-bw*spec.xmin/(spec.xmax-spec.xmin));
        if(excluded>=0 && excluded<bw && y>=0 && y<bh){
          const at=4*(y*bw+excluded);gray.data[at]=gray.data[at+1]=gray.data[at+2]=showMask?maskTone:0;
        }
        if(x>=0 && x<bw && y>=0 && y<bh){
          const tone=shading?paletteGray(mode,0,0):0,at=4*(y*bw+x);
          gray.data[at]=gray.data[at+1]=gray.data[at+2]=tone;
        }
      }
      bitmap.getContext('2d').putImageData(gray,0,0);ink.drawImage(bitmap,0,0,width,height);
    }
    ink.lineCap='round';ink.lineJoin='round';
    for(const [key,p] of paths){
      const [kind,n]=key.split(':'),level=Number(n);
      let drawable=p;
      if(p instanceof DashedLevel){drawable=new Path2D();p.appendTo(drawable);ink.setLineDash([4,3]);}else ink.setLineDash([]);
      const fineReference=reference && !Number.isInteger(level);
      ink.strokeStyle=Number.isInteger(level)?'#eee':fineReference?'#666':'#bbb';
      const fade=key.indexOf(':fade');
      if(fade>=0)ink.globalAlpha=Number(key.slice(fade+5))/8;
      const emphasized=kind==='p'?level%(angles/4)===0:level===0;
      ink.lineWidth=emphasized?1.65:(fineReference ? .65 : 1);
      ink.stroke(drawable);
      if(fade>=0)ink.globalAlpha=1;
    }
    return {tile,sampled,levels};
  }
  function sampleStatus(field,sampled,stage){
    const partial=stage!=='complete';
    const coverage=sampled/((field.width-1)*(field.height-1));
    const percent=coverage>=.995 && coverage<1-1e-8?'>99':Math.round(100*coverage);
    const stats=field.refinementStats;
    const measured=stats?.additionalSamples>0?' + '+stats.additionalSamples.toLocaleString()+' local samples':'';
    const finest=stats?.levels>0&&Number.isFinite(stats.finestCellPx)
      ? ' · finest cell '+Number(stats.finestCellPx.toFixed(1))+' CSS px':'';
    const limit=!partial && stats?.stopReason==='budget'?' · sampling budget reached':'';
    return (partial?'Refining · ':'')+field.width+' × '+field.height+' mesh'+measured+finest+' · '+percent+'% resolved'+limit+'.';
  }
  async function stream(spec,{signal,present,evaluator}){
    let queued=null,frameID=null;
    function discardQueued(){
      if(frameID!==null)window.cancelAnimationFrame?.(frameID);
      queued=null;frameID=null;
    }
    function preview(field,meta){
      if(signal.aborted)return;
      const stage=meta?.stage==='refining'?'refining':'preview';
      if(stage==='preview'||!window.requestAnimationFrame){
        present(field,stage);return;
      }
      // Only the newest full snapshot needs a paint when successive
      // refinement passes arrive within a single refresh interval.
      queued=field;
      if(frameID===null)frameID=window.requestAnimationFrame(()=>{
        const latest=queued;queued=null;frameID=null;
        if(latest)present(latest,'refining');
      });
    }
    signal.addEventListener('abort',discardQueued,{once:true});
    try{
      const field=await window.BaseField.grid(spec,{signal,evaluator,onFrame:preview});
      discardQueued();
      if(!signal.aborted)present(field,'complete');
    }finally{
      discardQueued();
      signal.removeEventListener('abort',discardQueued);
    }
  }
  window.TetrationFieldRenderer=Object.freeze({renderField,sampleStatus,stream,paletteGray});
  function mount(host,options={}){
    const home={...(options.home||overview({pw:1,ph:1}))},spanLimit=1000;
    const radii=[2,4,8,16,64], isMetric=mode=>mode==='passage'||mode==='step';
    const eligible=()=>height.im===0&&Number.isInteger(height.re)&&height.re>=1&&height.re<=window.BaseField.maxIntegerHeight;
    const validMode=m=>isMetric(m)&&!eligible()?'phase':m;
    const height={re:2,im:0,...options.height}, camera={...home}, outCamera={cx:0,cy:0,span:6};
    const probe={re:Math.E,im:0,...options.probe};
    const config={mode:validMode(options.mode||'contours'),radius:radii.includes(options.radius)?options.radius:8,
      quality:'standard',spacing:.5,angles:12,magRatio:2,cutoff:65,family:'both',gridtype:'rect',showMask:true,autoLevels:true};
    let active=options.active!==false,disposed=false,timer=0,revision=0,job=null,cached=null,drawn=null;
    let lastSize='',inView=true;
    const visible=()=>active&&!disposed&&inView&&!document.hidden;
    host.classList.add('base-field-view');
    host.innerHTML=`
      <div class="field-head"><h3>Base plane <i>λ</i></h3><div id="field-nav" class="field-nav"></div></div>
      <p class="bfv-description visually-hidden" id="field-description"></p>
      <div class="bfv-stage"><canvas tabindex="0" aria-describedby="field-description" aria-label="Base-plane field at fixed height. Real-axis landmarks at e to the power minus e, e to the power one over e, and e. Click to inspect a base, drag to pan, or use arrow keys and plus or minus."></canvas><canvas tabindex="0" hidden aria-label="Mapped output grid. Drag to pan, or use arrow keys and plus or minus."></canvas></div>
      <div class="probe-bar"><p class="bfv-read" aria-live="polite"></p></div>
      <div class="plot-key"><p class="bfv-legend"></p>
        <details class="plot-info"><summary>Details</summary>
          <div class="plot-metrics"><span class="field-interval"></span>
            <span class="bfv-status" role="status" aria-atomic="true"></span>
            <span class="bfv-branch-note"></span>
          </div>
        </details>
      </div>
      <p class="plot-error" role="alert" hidden></p>
      <div class="bfv-tools"><button type="button" data-act="out" aria-label="Zoom out in base plane">−</button><button type="button" data-act="in" aria-label="Zoom in in base plane">+</button><button type="button" data-act="reset" title="Reset base-plane view">Reset</button>
      <label class="bfv-mask-toggle" title="Add closer contour levels when the visible output range is narrow"><input type="checkbox" data-field="autoLevels" checked> Fit levels to view</label>
      <label class="bfv-mask-toggle"><input type="checkbox" data-field="showMask" checked> Shade unresolved regions</label></div>
      <details class="bfv-settings"><summary>Sampling &amp; levels</summary><div class="bfv-options">
      <label>Resolution<select data-field="quality"><option value="draft">Draft</option><option value="standard" selected>Standard</option><option value="fine">Fine</option></select></label>
      <label>Crossing radius R<select data-field="radius">${radii.map(r=>'<option>'+r+'</option>').join('')}</select></label>
      <label>Contour families<select data-field="family"><option value="both">Real and imaginary</option><option value="real">Real only</option><option value="imag">Imaginary only</option></select></label>
      <label>Contour interval<select data-field="spacing"><option value=".1">0.1 · reference</option><option value=".25">0.25</option><option value=".5" selected>0.5</option><option value="1">1</option><option value="2">2</option></select></label>
      <label>|w| cutoff<select data-field="cutoff"><option>16</option><option selected>65</option><option>256</option><option>1024</option><option value="Infinity">Off</option></select></label>
      <label>Angles per turn<select data-field="angles"><option>4</option><option>8</option><option selected>12</option><option>24</option></select></label>
      <label>Magnitude ratio<select data-field="magRatio"><option value="1.4142135623730951">√2</option><option selected>2</option><option>10</option></select></label>
      <label>Source grid<select data-field="gridtype"><option value="rect">Rectangular</option><option value="polar">Polar</option></select></label>
      </div></details>`;
    const el=s=>host.querySelector(s), stage=el('.bfv-stage');
    const [source,out]=stage.querySelectorAll('canvas');
    const controls=host.querySelectorAll('[data-field]');
    const radiusField=el('[data-field=radius]');
    radiusField.value=String(config.radius);
    function setStatus(text,failed=false){
      el('.bfv-status').textContent=text;
      const error=el('.plot-error');
      error.textContent=failed?text:'';
      error.hidden=!failed;
    }
    function labels(levels){
      const m=config.mode,isGrid=m==='grid';
      stage.classList.toggle('bfv-pair',isGrid);out.hidden=!isGrid;
      el('.bfv-description').textContent=descriptions[m];
      options.onDescription?.(descriptions[m]);
      const selected={quality:true,radius:m==='passage',spacing:m==='contours',family:m==='contours',cutoff:m==='contours',angles:m==='phase-contours',magRatio:m==='magnitude-contours',gridtype:isGrid,showMask:!isGrid,autoLevels:m.includes('contours')};
      const localDetail=adaptiveMode();
      for(const node of controls){
        node.parentElement.hidden=!selected[node.dataset.field];
        if(node.dataset.field==='quality'&&node.options){
          const names=localDetail
            ? ['Draft · 2 px target','Standard · 1 px target','Fine · 1 px, larger budget']
            : ['Draft','Standard','Fine'];
          Array.from(node.options).forEach((opt,i)=>{opt.textContent=names[i];});
        }
      }
      const interval=config.spacing===.1?'Tenths to ±11.9 and integers to ±32.':
        'Levels '+fmt(-8*config.spacing)+' to '+fmt(8*config.spacing)+' by '+fmt(config.spacing)+'.';
      const texts={
        contours:(config.family!=='imag'?'Solid · Re w. ':'')+(config.family!=='real'?'Dashed · Im w.':''),
        'phase-contours':config.angles+' phase rays, spaced '+fmt(360/config.angles)+'° apart. Heavy lines mark quarter turns.',
        'magnitude-contours':'Levels |w| = '+fmt(config.magRatio)+'ᵏ for k = −8,…,8. Dashed below 1. Heavy at 1.',
        passage:'First |w| ≥ '+config.radius+' by height '+height.re+'. Earlier crossings are lighter. Black means no crossing yet.',
        step:'Last relative step · white at 10⁻¹² or less, black at 1 or more.',
        phase:'0 → π → 2π: light → dark → light.',
        modulus:'|w| = 0.01 → 1 → 100: black → gray → white.',
        domain:'Phase follows a cyclic grayscale. Brightness generally increases with magnitude at fixed phase.',
        grid:config.gridtype==='polar'?'Solid · fixed |λ|. Dashed · fixed arg λ.':'Solid · fixed Re λ. Dashed · fixed Im λ.'
      };
      if(levels?.changed){
        const key=m==='contours' ? (config.family!=='imag'?'Solid · Re w. ':'')+(config.family!=='real'?'Dashed · Im w. ':'')
          : m==='magnitude-contours'?'Dashed below 1. Heavy at 1. ':'Heavy lines mark quarter turns. ';
        texts[m]=key+levels.label;
      }
      const special=height.re===0&&height.im===0;
      el('.bfv-branch-note').textContent=height.im!==0||!Number.isInteger(height.re)
        ? 'Different bases can use different extensions. Select a point to see its chart. A sharp edge can mark a change of chart.' : '';
      el('.field-interval').textContent=!special && !levels?.changed && m==='contours'?interval:'';
      if(!isGrid && !special && !config.showMask)texts[m]+=' Black also marks unresolved samples.';
      if(height.re===-1&&height.im===0){
        if(m==='contours')texts[m]+=(config.showMask?' Lighter gray':' Gray')+' fills the sheet where w = 0 throughout.';
        if(m==='phase'||m==='domain')texts[m]+=' Exact zeros have no phase and appear black. Select a base to check its value.';
      }
      const noLevel=special&&m==='contours'&&config.family==='real'&&!Number.isInteger(1/config.spacing);
      const flatMessage=noLevel?'The selected levels have empty preimages.':'Gray marks the selected level over the whole sampled domain.';
      el('.bfv-legend').textContent=special?('Height 0 gives w = 1 at every admissible base. '+(isGrid?'The whole grid maps to a point.':m.includes('contours')?flatMessage:'')):texts[m];
      if(selected.showMask && config.showMask && !special){
        el('.bfv-legend').textContent+=m==='contours'&&Number.isFinite(config.cutoff)?' Dark gray marks unresolved values or |w| ≥ '+fmt(config.cutoff)+'.':' Dark gray marks unresolved values.';
      }
    }
    function geometry(canvas,cam){
      const g=sizes(canvas),ctx=canvas.getContext('2d');ctx.setTransform(g.ratio,0,0,g.ratio,0,0);
      ctx.clearRect(0,0,g.width,g.height);ctx.fillStyle='#000';ctx.fillRect(0,0,g.width,g.height);
      ctx.save();ctx.beginPath();ctx.rect(g.x,g.y,g.pw,g.ph);ctx.clip();
      return {ctx,g,cam};
    }
    function mesh(ctx,g,cam,mapped){
      if(!cached)return;
      const {field:f,spec}=cached, nx=f.width,ny=f.height;
      const divisions=9;
      const sourceBox=sizes(source);
      const [xmin,ymax]=world(camera,sourceBox,sourceBox.x,sourceBox.y);
      const [xmax,ymin]=world(camera,sourceBox,sourceBox.x+sourceBox.pw,sourceBox.y+sourceBox.ph);
      const dx=(spec.xmax-spec.xmin)/(nx-1),dy=(spec.ymax-spec.ymin)/(ny-1);
      const sourceAt=(col,row)=>{
        const x=spec.xmin+col*dx,y=spec.ymax-row*dy;
        return spec.polar?[x*Math.cos(y),x*Math.sin(y)]:[x,y];
      };
      ctx.strokeStyle='#ddd';ctx.lineWidth=.9;
      for(const constantRow of [false,true]){
        const fixed=constantRow?ny:nx,length=constantRow?nx:ny;
        ctx.setLineDash(constantRow?[4,3]:[]);ctx.beginPath();
        for(let line=0;line<=divisions;line++){
          const n=Math.round((fixed-1)*line/divisions);let prev=null;
          for(let j=0;j<length;j++){
            const col=constantRow?j:n,row=constantRow?n:j,k=row*nx+col;
            const [x,y]=sourceAt(col,row), xy=mapped?[f.re[k],f.im[k]]:[x,y];
            if(mapped&&(x<xmin-1e-12||x>xmax+1e-12||y<ymin-1e-12||y>ymax+1e-12||!f.chart[k]||!xy.every(Number.isFinite))){prev=null;continue;}
            const [px,py]=point(cam,g,...xy);
            if(!Number.isFinite(px+py)||Math.max(Math.abs(px),Math.abs(py))>1e6){prev=null;continue;}
            const cut=prev&&(Math.min(x,prev.x)<0&&((y< -1e-14)!==(prev.y < -1e-14))&&!(height.im===0&&(height.re===0||height.re===1)));
            const lift=f.lift?.[k], seam=prev&&Math.abs(lift-prev.lift)>Math.PI;
            const blocked=prev&&f.cutEdges?.[prev.k]&(constantRow?1:2);
            const ok=prev&&(!mapped||(!blocked&&!cut&&!seam&&prev.chart===f.chart[k]&&Math.hypot(px-prev.px,py-prev.py)<Math.hypot(g.pw,g.ph)*.18));
            if(ok)ctx.lineTo(px,py);else ctx.moveTo(px,py);
            prev={x,y,px,py,k,chart:f.chart[k],lift};
          }
        }
        ctx.stroke();
      }
      ctx.setLineDash([]);
      if(mapped&&(spec.constant||height.re===0&&height.im===0)){
        const sample=f.chart.findIndex(Boolean);
        if(sample<0)return;
        const [x,y]=point(cam,g,f.re[sample],f.im[sample]);ctx.beginPath();ctx.arc(x,y,3,0,TAU);ctx.fillStyle='#fff';ctx.fill();
      }
    }
    function paint(){
      if(!active||disposed||!host.getBoundingClientRect().width)return;
      const grid=config.mode==='grid';
      for(const [canvas,cam,mapped] of [[source,camera,false],...(grid?[[out,outCamera,true]]:[])]){
        const {ctx,g}=geometry(canvas,cam);
        if(grid){if(cached&&!cached.spec.integerShade&&cached.spec.polar===(config.gridtype==='polar'))mesh(ctx,g,cam,mapped);}
        else if(drawn){
          const {tile,spec}=drawn,[x,y]=point(cam,g,spec.xmin,spec.ymax);
          ctx.drawImage(tile,x,y,(spec.xmax-spec.xmin)*g.pw/cam.span,(spec.ymax-spec.ymin)*g.pw/cam.span);
        }
        if(!mapped){
          drawLandmarks(ctx,g,cam);
          const [x,y]=point(cam,g,probe.re,probe.im);
          drawMarker(ctx,x,y,true);
        }
        ctx.restore();axes(ctx,g,cam,mapped?'w':options.symbol||'λ');
      }
    }
    function adaptiveMode(){
      if(config.mode==='grid')return false;
      const integer=height.im===0&&Number.isSafeInteger(height.re)&&height.re>=0;
      return !integer||(config.mode.includes('contours')&&height.re>=2&&height.re<=128);
    }
    function getSpec(){
      const g=sizes(source);
      const ints=height.im===0&&Number.isSafeInteger(height.re)&&height.re>=0;
      const adaptive=adaptiveMode();
      const gridSizes=ints?(adaptive?{draft:41,standard:65,fine:97}:{draft:81,standard:151,fine:241})
        :{draft:27,standard:41,fine:65};
      const nominal=gridSizes[config.quality];
      const payload={zRe:height.re,zIm:height.im};
      // A tight window near the parabolic base can consist almost entirely of
      // expensive strip solves. Keep draft, standard and fine distinct there.
      const nearCusp=!ints && camera.span<.7 &&
        Math.abs(camera.cx-Math.exp(1/Math.E))<.16 && Math.abs(camera.cy)<.10;
      const cap=ints ? Math.min(nominal,Math.max(5,Math.floor(Math.sqrt(2500000/Math.max(1,height.re)))))
        : nearCusp ? {draft:11,standard:15,fine:23}[config.quality] : nominal;
      const budgetLimited=cap<nominal;
      const max=Math.max(g.pw,g.ph), nx=Math.max(5,2*Math.round((cap-1)*g.pw/max/2)+1),ny=Math.max(5,2*Math.round((cap-1)*g.ph/max/2)+1);
      const [xmin,ymax]=world(camera,g,g.x,g.y),[xmax,ymin]=world(camera,g,g.x+g.pw,g.y+g.ph);
      const polar=config.mode==='grid'&&config.gridtype==='polar';
      if(polar){
        const radius=Math.hypot(Math.max(Math.abs(xmin),Math.abs(xmax)),Math.max(Math.abs(ymin),Math.abs(ymax)));
        const nearest=Math.hypot(clamp(0,xmin,xmax),clamp(0,ymin,ymax));
        let from=-Math.PI,to=Math.PI;
        if(nearest>0){
          const center=Math.atan2(camera.cy,camera.cx);
          const offsets=[xmin,xmax].flatMap(x=>[ymin,ymax].map(y=>wrap(Math.atan2(y,x)-center)));
          from=center+Math.min(...offsets);to=center+Math.max(...offsets);
        }
        return {width:nx,height:ny,xmin:nearest,xmax:radius,ymin:from,ymax:to,polar,budgetLimited,...payload};
      }
      const spec={width:nx,height:ny,xmin,xmax,ymin,ymax,polar,budgetLimited,...payload};
      if(ints && (isMetric(config.mode)||['phase','domain','modulus'].includes(config.mode))){
        Object.assign(spec,window.BaseIntegerShade.size(g.pw,g.ph,height.re,config.quality),
          {integerShade:config.mode,radius:config.radius});
      }else if(config.mode!=='grid'){
        const {mode,quality,family,spacing,cutoff,angles,magRatio,autoLevels}=config;
        const settings={mode,quality,family,spacing,cutoff,angles,magRatio,autoLevels};
        // Sampling footprints are measured in logical display pixels. The
        // canvas backing-store scale only affects the antialiasing of lines.
        if(adaptive)spec.adaptive={...settings,pixelWidth:g.pw,pixelHeight:g.ph,targetPx:quality==='draft'?2:1};
        else spec.levelConfig=settings;
      }
      return spec;
    }
    function render(){
      if(!visible()||!cached)return;
      const {field,spec,stage}=cached,g=sizes(source);
      const preview=stage==='preview', partial=stage!=='complete';
      const budgetNote=!spec.budgetLimited ? '' : spec.zIm===0&&Number.isInteger(spec.zRe)&&spec.zRe>=0
        ? ' Mesh reduced for this integer height.' : ' Mesh reduced near the parabolic base.';
      if(config.mode!=='grid'){
        const {tile,sampled,levels}=renderField(field,spec,config,g.pw,g.ph,g.ratio);
        labels(levels);
        drawn={tile,spec,levels};
        if(!partial)inspect();
        if(preview){
          setStatus('Coarse view · refining detail…');
        }else if(spec.integerShade){
          const percent=Math.round(100*sampled/(field.width*field.height));
          setStatus((partial?'Refining · ':'')+field.width+' × '+field.height+' pixel samples · '+percent+'% numerically resolved.');
        }else{
          setStatus(sampleStatus(field,sampled,stage)+budgetNote);
        }
      }else setStatus((partial?'Refining · ':'')+field.width+' × '+field.height+' samples · unresolved mapped segments omitted.'+budgetNote);
      paint();
    }
    async function request(id){
      if(id!==revision||!visible()||!host.getBoundingClientRect().width)return;
      options.onViewChange?.();
      if(Math.abs(height.re)>window.BaseField.maxIntegerHeight||Math.abs(height.im)>100000){
        setStatus('Height outside the numerical range. Use |Re z| ≤ 1024 and |Im z| ≤ 100000.',true);return;
      }
      const spec=getSpec(),key=JSON.stringify(spec);
      if(cached?.key===key&&cached.stage==='complete'){render();return;}
      const controller=new AbortController();job=controller;
      const live=()=>id===revision&&!controller.signal.aborted&&visible();
      function present(field,stage){
        if(!live())return;
        cached={field,spec,key,stage};
        render();
      }
      setStatus('Sampling coarse view…');
      try{
        await stream(spec,{signal:controller.signal,present});
      }catch(e){
        if(live()){
          const hasPartial=cached?.key===key&&cached.stage!=='complete';
          setStatus((hasPartial?'Refinement stopped. ':'The field could not be sampled. ')+(e?.message||''),true);
        }
      }finally{
        if(job===controller)job=null;
      }
    }
    function schedule(delay=0){
      const id=++revision;clearTimeout(timer);job?.abort();job=null;
      if(visible())timer=setTimeout(()=>request(id),delay);
    }
    let lastProbe;
    function inspect(notify=false){
      if(!active||disposed)return;
      const key=[probe.re,probe.im,height.re,height.im].join();
      if(lastProbe?.key!==key){
        const {re:a,im:b}=probe,{re:x,im:y}=height;
        const record=lastProbe={key,value:window.BaseField.sample(a,b,x,y)};
        // Recheck a selected strip point with the same full chart as Height
        // map. Do not let an old async result overwrite a newer selection.
        if((y!==0||!Number.isInteger(x)) && AtlasKneserParameter.supports(a,b) &&
           ['complex-strip','kneser-strip'].includes(AtlasBases.describe(a,b).branch)){
          AtlasBases.create(a,b).then(model=>{
            if(!active||disposed||record!==lastProbe)return;
            record.value=window.BaseField.sample(a,b,x,y,model);
            inspect();
          }).catch(()=>{}); // Keep the survey result if preparation failed.
        }
      }
      const {value}=lastProbe,levels=drawn?.levels;
      const nearOne=Number.isFinite(value.unitLogAbs)&&value.unitLogAbs < -16;
      const digits=window.TetrationLevels.digits(Math.hypot(probe.re,probe.im),camera.span/100,nearOne?11:6);
      let text='λ = '+complex(probe.re,probe.im,digits)+'  ·  n = '+complex(height.re,height.im,12)+'  ·  ';
      if(isMetric(config.mode) && (probe.re!==0||probe.im!==0)){
        const d=TowerOrbit.metric(probe.re,probe.im,height.re,config.mode,config.radius);
        if(config.mode==='passage'){
          text+='First crossing of '+config.radius+' · '+(!Number.isFinite(d)?'unresolved':d===0?'none through '+height.re:'height '+d);
        }else text+='Last relative step '+(Number.isFinite(d)?'≈ '+fmt(d):'unresolved');
        el('.bfv-read').textContent=text;
        if(notify)options.onProbe?.({...probe},value);
        return;
      }
      if(Number.isFinite(value.re)&&Number.isFinite(value.im)){
        const decimals=window.TetrationLevels.digits(Math.hypot(value.re,value.im),levels?.spacing);
        text+='w ≈ '+(nearOne?'1':complex(value.re,value.im,decimals));
        const label=window.TetrationLevels.polarLabel(value,config.mode,config.magRatio,levels);
        if(label&&!nearOne)text+='  ·  '+label;
        if(nearOne){
          text+='  ·  ln |w − 1| ≈ '+fmt(value.unitLogAbs);
          if(Number.isFinite(value.unitPhase))text+='  ·  arg(w − 1) ≈ '+fmt(wrap(value.unitPhase))+' rad';
        }
      }
      else if(Number.isFinite(value.logAbs)||Number.isFinite(value.phase)){
        const parts=[];
        if(Number.isFinite(value.logAbs))parts.push('ln |w| = '+fmt(value.logAbs));
        if(Number.isFinite(value.phase))parts.push('arg w = '+fmt(value.phase)+' rad');
        text+=parts.join(', ');
      }
      else {
        const reasons={
          'undefined-base':'undefined at λ = 0 (no base logarithm)',
          'branch-cut':'on a cut of this height chart',
          'unresolved':'numerical precision exhausted during iteration',
          'normalization':'height chart could not be normalized',
          'overflow':'outside numerical range',
          'unsupported':'outside the evaluator’s supported domain or precision',
          'unresolved-chart':'height chart could not be evaluated here'
        };
        text+=reasons[value.status]||String(value.status||'Value unavailable').replaceAll('-',' ');
      }
      if(value.chart)text+='  ·  '+window.BaseField.chartName(value.chart);
      if(height.re===-1 && height.im===0 && Number.isFinite(value.re) && Number.isFinite(value.im)){
        if(probe.re===1 && probe.im===0)text+='  ·  constant base';
        else {
          const sheet=window.BaseField.preimageIndex(probe.re,probe.im,value.re,value.im);
          if(Number.isFinite(sheet))text+='  ·  sheet m = '+sheet;
        }
      }
      el('.bfv-read').textContent=text;
      if(notify)options.onProbe?.({...probe},value);
    }
    function setProbe(re,im){
      if(!Number.isFinite(re)||!Number.isFinite(im))return;
      Object.assign(probe,{re,im});inspect();paint();
    }
    function setViewport(view){
      if(!view||![view.cx,view.cy,view.span].every(Number.isFinite)||view.span<=0)return;
      Object.assign(camera,{cx:view.cx,cy:view.cy,span:clamp(view.span,1e-6,spanLimit)});paint();schedule(60);
    }
    function atHome(){
      return camera.cx===home.cx && camera.cy===home.cy && camera.span===home.span;
    }
    function fitHome(){
      if(options.home)return;
      const follow=atHome();
      Object.assign(home,overview(sizes(source)));
      if(follow)Object.assign(camera,home);
    }
    function reset(){
      fitHome();
      Object.assign(camera,home);Object.assign(outCamera,{cx:0,cy:0,span:6});paint();schedule();
    }
    function zoom(canvas,cam,factor,x,y){
      const g=sizes(canvas),[a,b]=world(cam,g,x??g.x+g.pw/2,y??g.y+g.ph/2);
      const span=clamp(cam.span*factor,1e-6,spanLimit),r=span/cam.span;
      cam.cx=a+(cam.cx-a)*r;cam.cy=b+(cam.cy-b)*r;cam.span=span;
      paint();if(canvas===source)schedule(85);
    }
    for(const [canvas,cam] of [[source,camera],[out,outCamera]]){
      const local=e=>{const box=canvas.getBoundingClientRect();return [e.clientX-box.left,e.clientY-box.top];};
      const touches=new Map();
      let gesture=null;
      const touchPair=()=>{const [[x,y],[u,v]]=[...touches.values()];return {x:(x+u)/2,y:(y+v)/2,dist:Math.max(1,Math.hypot(x-u,y-v))};};
      canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(canvas,cam,Math.exp(clamp(e.deltaY,-600,600)*.0018),...local(e));},{passive:false});
      canvas.addEventListener('pointerdown',e=>{
        if(e.button!==0)return;
        const [x,y]=local(e);canvas.setPointerCapture(e.pointerId);touches.set(e.pointerId,[x,y]);const g=sizes(canvas);
        if(touches.size===1){gesture={x,y,span:cam.span,anchor:world(cam,g,x,y),moved:false};}
        else if(touches.size===2){const p=touchPair();gesture={...p,span:cam.span,anchor:world(cam,g,p.x,p.y),moved:true};}
      });
      canvas.addEventListener('pointermove',e=>{
        if(!touches.has(e.pointerId)||!gesture)return;
        let [x,y]=local(e);touches.set(e.pointerId,[x,y]);if(touches.size>2)return;
        if(touches.size===2&&gesture.dist){
          const p=touchPair();x=p.x;y=p.y;cam.span=clamp(gesture.span*gesture.dist/p.dist,1e-6,spanLimit);
        }
        if(!gesture.moved&&Math.hypot(x-gesture.x,y-gesture.y)<3)return;
        const g=sizes(canvas);gesture.moved=true;
        cam.cx=gesture.anchor[0]-(x-g.x-g.pw/2)*cam.span/g.pw;
        cam.cy=gesture.anchor[1]+(y-g.y-g.ph/2)*cam.span/g.pw;
        paint();if(canvas===source)schedule(140);
      });
      const release=(e,click)=>{
        if(!touches.has(e.pointerId))return;
        if(click&&canvas===source&&gesture&&!gesture.moved){
          const [re,im]=world(cam,sizes(canvas),...local(e));Object.assign(probe,{re,im});inspect(true);paint();
        }
        touches.delete(e.pointerId);gesture=null;
        if(touches.size===1){const [x,y]=[...touches.values()][0];gesture={x,y,span:cam.span,anchor:world(cam,sizes(canvas),x,y),moved:true};}
      };
      canvas.addEventListener('pointerup',e=>release(e,true));
      canvas.addEventListener('pointercancel',e=>release(e,false));
      canvas.addEventListener('keydown',e=>{
        if(e.key==='+'||e.key==='='||e.key==='-'){e.preventDefault();zoom(canvas,cam,e.key==='-'?1.4:1/1.4);return;}
        const dir={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]}[e.key];
        if(!dir)return;
        e.preventDefault();cam.cx+=dir[0]*cam.span*.1;cam.cy+=dir[1]*cam.span*.1;paint();if(canvas===source)schedule(50);
      });
    }
    for(const control of host.querySelectorAll('[data-field]')){
      const name=control.dataset.field;
      control.addEventListener('change',()=>{
        if(name==='radius'){setRadius(Number(control.value));return;}
        if(name==='showMask'){
          config.showMask=control.checked;
          labels();render();return;
        }
        if(name==='autoLevels')config.autoLevels=control.checked;
        else config[name]=['quality','family','gridtype'].includes(name)?control.value:Number(control.value);
        labels();schedule();
      });
    }
    el('[data-act="in"]').addEventListener('click',()=>zoom(source,camera,1/1.45));
    el('[data-act="out"]').addEventListener('click',()=>zoom(source,camera,1.45));
    el('[data-act="reset"]').addEventListener('click',reset);
    const resize=()=>{
      const box=source.getBoundingClientRect(),size=[box.width,box.height,window.devicePixelRatio||1].join();
      if(active&&size!==lastSize&&box.width){lastSize=size;fitHome();paint();schedule(80);}
    };
    const observer=typeof ResizeObserver==='function'?new ResizeObserver(resize):null;
    observer?.observe(source);window.addEventListener('resize',resize);
    const visibility=()=>schedule();
    document.addEventListener?.('visibilitychange',visibility);
    const observerInView=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
      const entry=entries[entries.length-1];
      if(!entry||inView===entry.isIntersecting)return;
      inView=entry.isIntersecting;schedule();
    },{rootMargin:'80px'}):null;
    observerInView?.observe(stage);
    function setRadius(radius){
      if(!radii.includes(radius)||radius===config.radius)return;
      radiusField.value=String(radius);
      config.radius=radius;
      if(config.mode==='passage'){
        drawn=null;cached=null;labels();inspect();paint();schedule();
      }
      options.onRadiusChange?.(radius);
    }
    function setHeight(re,im=0){
      if(!Number.isFinite(re)||!Number.isFinite(im)||(re===height.re&&im===height.im))return;
      Object.assign(height,{re,im});config.mode=validMode(config.mode);drawn=null;cached=null;labels();paint();inspect();schedule(80);
    }
    function setMode(mode){
      mode=validMode(mode);
      if(!Object.prototype.hasOwnProperty.call(descriptions,mode)||mode===config.mode)return;
      config.mode=mode;drawn=null;cached=null;labels();inspect();paint();schedule();
    }
    function setActive(flag){
      if(!!flag===active)return;
      active=!!flag;schedule();if(active){labels();inspect();paint();}
    }
    function destroy(){
      active=false;disposed=true;schedule();observer?.disconnect();observerInView?.disconnect();
      document.removeEventListener?.('visibilitychange',visibility);window.removeEventListener('resize',resize);
      host.replaceChildren();host.classList.remove('base-field-view');cached=null;drawn=null;
    }
    labels();fitHome();if(active){inspect();schedule();}
    return {setMode,setActive,setHeight,setProbe,setViewport,reset,destroy,setRadius,
      getSelection:()=>({base:{...probe},viewport:{...camera},atHome:atHome(),radius:config.radius})};
  }
  window.BaseFieldView=Object.freeze({mount,drawMarker});
})();
