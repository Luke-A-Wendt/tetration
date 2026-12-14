/* Direct integer-height shading on the principal logarithm sheet. */
(() => {
  'use strict';
  const tau=2*Math.PI;
  const saturation=2*Math.LN10;
  // Bound the number of tower steps per frame, even at the largest height.
  const budgets={draft:1800000,standard:6500000,fine:15000000};
  const scales={draft:.6,standard:1,fine:1.5};

  function size(width,height,n,quality='standard'){
    const maxPixels=Math.min(1400000,(budgets[quality]||budgets.standard)/Math.max(1,n));
    const factor=Math.min(scales[quality]||1,Math.sqrt(maxPixels/(width*height)));
    return {width:Math.max(1,Math.round(width*factor)),height:Math.max(1,Math.round(height*factor))};
  }
  function tone(mode,logAbs,phase){
    if(mode==='modulus')return 255*Math.min(1,Math.max(0,.5+logAbs/(2*saturation)));
    if(!Number.isFinite(phase))return NaN;
    const v=AtlasPalettes.phaseColor(AtlasPalettes.styles.mono,phase/tau)[0];
    if(mode==='phase')return v;
    const t=.5+Math.atan(logAbs*.58)/Math.PI;
    return t<.5?v*(.12+1.76*t):v+(255-v)*(t-.5)*1.75;
  }

  async function raster(spec,{signal,onProgress}={}){
    const {width,height,xmin,xmax,ymin,ymax,zRe:n,zIm,integerShade:mode,radius=8}=spec;
    const metric=mode==='passage'||mode==='step';
    if(zIm!==0||!Number.isInteger(n)||n<0||n>1024||
      !Number.isInteger(width)||width<1||!Number.isInteger(height)||height<1||width*height>1600000||
      ![xmin,xmax,ymin,ymax].every(Number.isFinite)||!(xmin<xmax && ymin<ymax)||
      (metric ? n===0 || !(Number.isFinite(radius)&&radius>1)
              : !['modulus','phase','domain'].includes(mode)))throw new RangeError('Invalid integer-height image.');
    const rgba=new Uint8ClampedArray(4*width*height);
    // Count unresolved quarter-pixels separately so a valid black remains
    // black when the mask is toggled, with no need to evaluate the orbit again.
    const unresolved=new Uint8Array(width*height).fill(4);
    const dx=(xmax-xmin)/width,dy=(ymax-ymin)/height;
    const pixelRadius=Math.hypot(dx,dy)/2;
    const pixel={},resolved=new Uint8Array(width*height);
    // A quadrant covers half the diagonal for the contraction test.
    // The final phase is still checked at the display pixel scale.
    function sample(a,b,footprint=pixelRadius){
      if(a===0&&b===0)return NaN;
      if(metric){
        const d=TowerOrbit.metric(a,b,n,mode,radius,pixel);
        if(!Number.isFinite(d))return NaN;
        if(mode==='passage')return d===0?0:239-153*Math.log(d)/Math.log(Math.max(2,n));
        return 255*Math.min(1,Math.max(0,-Math.log10(Math.max(1e-12,d))/12));
      }
      TowerOrbit.samplePixel(a,b,n,pixel);
      if(pixel.turnRadius<footprint)return NaN;
      if(mode==='modulus' && pixel.logUpper<=-saturation)return 0;
      if(mode==='modulus' && pixel.logLower>=saturation)return 255;
      if(pixel.status!=='ok' && pixel.status!=='polar-only')return NaN;
      if(mode!=='modulus'){
        // Cauchy–Riemann gives ∂θ/∂a = Im(g), ∂θ/∂b = Re(g),
        // where g = d Log(w)/dλ. Screen out subpixel phase aliasing.
        if(!(Math.hypot(dx*pixel.logDerIm,dy*pixel.logDerRe)<=Math.PI))return NaN;
      }
      return tone(mode,pixel.logAbs,pixel.phase);
    }
    let valid=0,lastYield=performance.now();
    async function yieldToInput(progress){
      onProgress?.(progress);
      await new Promise(done=>setTimeout(done,0));
      lastYield=performance.now();
    }
    for(let row=0;row<height;row++){
      if(signal?.aborted)throw new DOMException('The plot changed.','AbortError');
      const b=ymax-(row+.5)*dy;
      for(let col=0;col<width;col++){
        const k=row*width+col,at=4*k,val=sample(xmin+(col+.5)*dx,b);
        rgba[at+3]=255;
        if(Number.isFinite(val)){
          rgba[at]=rgba[at+1]=rgba[at+2]=val;
          resolved[k]=1;unresolved[k]=0;valid++;
        }
      }
      if(performance.now()-lastYield>25)await yieldToInput(.8*(row+1)/height);
    }
    // Antialias narrow bands and mask edges using new orbit evaluations.
    // Mark candidates before writing so the result is independent of scan order.
    const edges=[];
    function differs(k,j){return resolved[k]!==resolved[j] || Math.abs(rgba[4*k]-rgba[4*j])>70;}
    for(let row=0;row<height;row++)for(let col=0;col<width;col++){
      const k=row*width+col;
      if(col>0&&differs(k,k-1) || col+1<width&&differs(k,k+1) ||
         row>0&&differs(k,k-width) || row+1<height&&differs(k,k+width))edges.push(k);
    }
    for(let j=0;j<edges.length;j++){
      if(signal?.aborted)throw new DOMException('The plot changed.','AbortError');
      const k=edges[j],col=k%width,row=Math.floor(k/width);
      const a=xmin+(col+.5)*dx,b=ymax-(row+.5)*dy;
      let sum=0,count=0;
      for(const ax of [-.25,.25])for(const by of [-.25,.25]){
        const val=sample(a+ax*dx,b+by*dy,pixelRadius/2);
        if(Number.isFinite(val)){sum+=val;count++;}
      }
      rgba[4*k]=rgba[4*k+1]=rgba[4*k+2]=sum/4;
      unresolved[k]=4-count;
      valid+=count/4-resolved[k];
      if((j&63)===0&&performance.now()-lastYield>25)await yieldToInput(.8+.2*(j+1)/edges.length);
    }
    onProgress?.(1);return {width,height,rgba,valid,unresolved};
  }
  globalThis.BaseIntegerShade=Object.freeze({size,tone,raster});
})();
