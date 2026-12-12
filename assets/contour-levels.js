/* One output scale per viewport. Refinement adds samples to that same scale. */
(() => {
  'use strict';
  const tau=2*Math.PI;
  const reference=[...new Set([
    ...Array.from({length:239},(_,i)=>(i-119)/10),
    ...Array.from({length:65},(_,i)=>i-32)
  ])].sort((a,b)=>a-b);

  function sampleRange(field,key,cutoff){
    const samples=[],data=field[key];
    if(!data)return null;
    for(let i=0;i<data.length;i++){
      if(field.chart && !field.chart[i])continue;
      if((key==='re'||key==='im') && field.logAbs?.[i]>=cutoff)continue;
      if(Number.isFinite(data[i]))samples.push(data[i]);
    }
    if(samples.length<6)return null;
    samples.sort((a,b)=>a-b);
    // A few points near a singularity should not determine the whole scale.
    const n=samples.length,trim=Math.floor(.025*n);
    const low=samples[trim],high=samples[n-1-trim];
    let span=high-low;
    if(key==='phase'){
      // Find the shortest arc containing the same fraction of the samples.
      // A cluster crossing ±π then has a small spread on either side of the cut.
      const count=n-2*trim;
      for(let i=0;i<n;i++){
        const j=i+count-1;
        span=Math.min(span,samples[j%n]+(j>=n?tau:0)-samples[i]);
      }
    }
    return {low,high,span};
  }

  function plan(field,config={}){
    const {mode='contours',family='both',cutoff=65}=config;
    const spacing=config.spacing||.5,angles=config.angles||12;
    const ratio=config.magRatio||config.ratio||2,logRatio=Math.log(ratio);
    const cartLevels=config.cartLevels || (spacing===.1 ? reference :
      Array.from({length:17},(_,i)=>(i-8)*spacing));
    const fixed={changed:false,spacing,cartLevels,angles,logRatio,magFirst:-8,magLast:8,label:''};
    if(config.autoLevels===false)return fixed;

    const phase=mode==='phase-contours',mag=mode==='magnitude-contours';
    if(!phase && !mag && mode!=='contours')return fixed;
    let keys;
    if(phase)keys=['phase'];
    else if(mag)keys=['logAbs'];
    else if(family==='real')keys=['re'];
    else if(family==='imag')keys=['im'];
    else keys=['re','im'];
    const ranges=keys.map(k=>sampleRange(field,k,Math.log(cutoff))).filter(Boolean);
    if(!ranges.length)return fixed;
    const span=Math.max(...ranges.map(r=>r.span));
    const size=Math.max(1,...ranges.flatMap(r=>[Math.abs(r.low),Math.abs(r.high)]));
    // Do not magnify roundoff near a constant chart. This bound also keeps
    // the aligned level indices safely within the range of exact integers.
    const floor=4096*Number.EPSILON*size;
    if(!Number.isFinite(span)||span<8*floor)return fixed;

    const original=phase?tau/angles:mag?logRatio:spacing;
    // Keep the original landmarks on successive halvings. A wide viewport
    // already intersecting enough levels retains its reference scale.
    const target=phase?Math.min(10,.75*angles):10;
    const depth=Math.round(Math.log2(target*original/span));
    const step=original/2**depth;
    if(!Number.isFinite(step) || step<floor)return fixed;
    if(phase){
      if(depth<=0)return fixed;
      // A tightly clustered wrapped phase can still come from very large
      // angles. Subtracting neighboring rays must be safe before reduction.
      const raw=sampleRange(field,'rawPhase');
      if(raw && step<64*Number.EPSILON*Math.max(Math.abs(raw.low),Math.abs(raw.high)))return fixed;
      const rays=angles*2**depth;
      return {...fixed,changed:true,angles:rays,label:'Auto · rays every '+format(360/rays)+'°.'};
    }
    if(depth<=0){
      const levels=mag?Array.from({length:17},(_,i)=>(i-8)*logRatio):cartLevels;
      if(ranges.every(r=>r.span<8*floor || levels.filter(v=>v>=r.low&&v<=r.high).length>=5))return fixed;
    }

    // Recenter far from the origin, including when the visible values lie
    // entirely outside the fixed levels. Keep the number of curves bounded.
    const windows=ranges.map(({low,high})=>[Math.floor(low/step)-4,Math.ceil(high/step)+4]);
    if(mag){
      const [magFirst,magLast]=windows[0];
      const base=ratio===10?'₁₀':'₂';
      const delta=step/(ratio===10?Math.LN10:Math.LN2);
      return {...fixed,changed:true,logRatio:step,magFirst,magLast,
        label:'Auto · Δ log'+base+' |w| = '+format(delta)+'.'};
    }
    const values=new Set([0]);
    for(const [first,last] of windows){
      for(let i=first;i<=last;i++)values.add(i*step);
    }
    return {...fixed,changed:true,spacing:step,cartLevels:[...values].sort((a,b)=>a-b),
      label:'Auto · interval '+format(step)+'.'};
  }
  const format=x=>String(Number(x.toPrecision(7))).replace('-','−');
  // At deep zoom, adjacent coordinates can agree to several decimal places.
  // Offset ticks by a nearby grid value and show the change of units on the axis.
  function axis(low,high,step,title){
    const ticks=[];
    const start=Math.ceil(low/step-1e-9),end=Math.floor(high/step+1e-9);
    const digits=Math.max(0,-Math.floor(Math.log10(step)+1e-9));
    const decimal=v=>String(Number(v.toFixed(digits))).replace('-', '−');
    for(let i=0;i<80 && start+i<=end;i++){
      const value=(start+i)*step;
      ticks.push({value,label:decimal(value)});
    }
    if(ticks.some(t=>t.label.length>5)){
      const origin=Math.round((start+end)/2);
      const exponent=String(digits).split('').map(n=>'⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(n)]).join('');
      const offset=origin===0?title:'('+title+(origin<0?' + ':' − ')+decimal(Math.abs(origin*step))+')';
      title=offset+(digits?' × 10'+exponent:'');
      const stride=Math.round(step*10**digits);
      ticks.forEach((t,i)=>{t.label=String((start+i-origin)*stride).replace('-','−');});
    }
    return {ticks,title};
  }
  // A probe needs enough digits to distinguish adjacent plotted levels.
  function digits(scale,step,minimum=6){
    if(!(step>0) || !Number.isFinite(scale))return minimum;
    return Math.min(14,Math.max(minimum,Math.ceil(Math.log10(Math.abs(scale)/step))+2));
  }
  function polarLabel(value,mode,ratio,levels){
    if(mode==='phase-contours'){
      if(!Number.isFinite(value.phase))return 'Phase undefined at zero';
      const angle=((value.phase%tau)+tau)%tau*360/tau;
      const precision=digits(360,360/(levels?.angles||12));
      return 'arg w ≈ '+(Number(angle.toPrecision(precision))%360)+'°';
    }
    if(mode!=='magnitude-contours')return '';
    if(value.logAbs===-Infinity)return '|w| = 0';
    if(!Number.isFinite(value.logAbs))return '';
    const unit=ratio===10?Math.LN10:Math.LN2;
    const precision=digits(value.logAbs,levels?.logRatio);
    const magnitude=Number((value.logAbs/unit).toPrecision(precision));
    return (ratio===10?'log₁₀':'log₂')+' |w| ≈ '+String(magnitude).replace('-','−');
  }
  globalThis.TetrationLevels=Object.freeze({plan,axis,digits,polarLabel});
})();
