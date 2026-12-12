/* A real-height slice of the same normalized functions used in the atlas. */
(() => {
  'use strict';
  const root = document.getElementById('real-height-curve');
  if (!root || !globalThis.AtlasBases) return;
  root.innerHTML = `
    <div class="rc-shell">
      <div class="rc-head"><h3>Real-height curve</h3><div class="rc-fields">
        <label><span>Real base <i>a</i></span><input data-r="base" type="number" step="any" value="2.718281828459045" required></label>
        <label>Output component<select data-r="component"><option value="re">Real part</option><option value="im">Imaginary part</option></select></label>
      </div></div>
      <div class="rc-stage"><div class="rc-band" aria-label="Figure legend">
        <span><i data-r="line-key"></i><span data-r="curve-label"></span></span>
        <span><i class="rc-point"></i>Integer height</span>
        <span data-r="limit-key" hidden><i></i>Integer-tower limit</span>
      </div>
      <svg data-r="svg" viewBox="0 0 740 290" role="img" aria-labelledby="rc-title rc-desc">
        <title id="rc-title">Tetration as a function of real height</title>
        <desc id="rc-desc"></desc><g data-r="axes"></g><g data-r="data"></g><g data-r="marker"></g>
      </svg></div>
      <div class="rc-foot"><label class="rc-probe">Probe height <i>h</i>
        <input data-r="probe" aria-label="Probe a real height" type="number" step="any" value="1"></label>
        <output data-r="readout" aria-live="polite"></output></div>
      <p data-r="info" class="rc-info"></p>
      <div class="rc-tools">
        <details><summary>Animate the base</summary><div class="rc-fields">
          <label><span>From <i>a</i></span><input type="number" step="any" data-r="lo" value="1.05"></label>
          <label><span>To <i>a</i></span><input type="number" step="any" data-r="hi" value="1.4"></label>
          <label>Speed<select data-r="speed"><option value=".25">¼×</option><option value=".5">½×</option><option value="1" selected>1×</option><option value="2">2×</option><option value="4">4×</option></select></label>
          <button data-r="play" type="button">Play sweep</button>
        </div><p>The sweep runs back and forth between two positive or two negative bases. Each frame uses the selected height function.</p></details>
        <details><summary>Plot settings</summary><div class="rc-fields">
          <label>First height<input type="number" step="any" data-r="start" value="-2"></label>
          <label>Last height<input type="number" step="any" data-r="end" value="3"></label>
          <label>Vertical window<select data-r="window">
            <option value="standard">Linear · −2 to 5</option><option value="unit">Linear · −½ to 2</option>
            <option value="small">Linear · −¼ to ¼</option><option value="growth">Signed log · −10 to 10⁷</option>
            <option value="wide">Signed log · ±10⁵⁰</option>
          </select></label>
          <label>Sampling<select data-r="samples"><option value="96">Quick</option><option value="224" selected>Standard</option><option value="512">Fine</option></select></label>
        </div><p>Signed log uses sign(<i>v</i>) log₁₀(1 + |<i>v</i>|). Labels give the original output values. Select a position in the chart to probe it.</p></details>
      </div><p class="rc-info rc-status" data-r="status" role="status"></p>
    </div>`;

  const field = name => root.querySelector('[data-r="' + name + '"]');
  const controls = Object.fromEntries(['base','component','line-key','curve-label','limit-key','svg','axes','data','marker','probe','readout','info','lo','hi','speed','play','start','end','window','samples','status'].map(name=>[name,field(name)]));
  const svg = controls.svg;
  const description = root.querySelector('#rc-desc');
  const windows = {
    standard: {ticks:[-2,-1,0,1,2,3,4,5]},
    unit: {ticks:[-.5,0,.5,1,1.5,2]},
    small: {ticks:[-.25,-.125,0,.125,.25]},
    growth: {log:true,ticks:[-10,0,10,1e3,1e5,1e7]},
    wide: {log:true,ticks:[-1e50,-1e25,0,1e25,1e50]}
  };
  const state = {base: Math.E, component:'re', start:-2, end:3, height:1, width:740, model:null, modelBase:null};
  let revision=0, drawing=false, pending=false, timer=0, playing=false, direction=1, position=0;
  let coordinates=null;
  const nextTurn = () => new Promise(resolve=>setTimeout(resolve,0));
  const finiteBase = value => Number.isFinite(value) && value !== 0;
  const clamp = (v,lo,hi) => Math.max(lo,Math.min(hi,v));
  const format = (v,digits=7) => {
    if (v===0) return '0';
    if (Math.abs(v)<.00001 || Math.abs(v)>=1e7) return v.toExponential(digits-1).replace(/\.?0+e/,'e').replace('e+','e').replace(/-/g,'−');
    return String(Number(v.toPrecision(digits))).replace('-','−');
  };
  const xy = (x,y) => x.toFixed(2)+','+y.toFixed(2);
  const signedLog = v => Math.sign(v)*Math.log1p(Math.abs(v))/Math.LN10;
  const column = () => state.component==='re'?'Re':'Im';
  const curveInk = '#ffffff';
  function announce(includeHeight=false) {
    const detail={source:'curve',base:state.base,component:state.component};
    if(includeHeight) detail.height=state.height;
    window.dispatchEvent(new CustomEvent('atlas:real-slice',{detail}));
  }
  function makeCoordinates() {
    const width=state.width, height=width<485?236:286, left=width<485?46:60, right=width-16, top=15, bottom=height-45;
    const frame=windows[controls.window.value], trans=frame.log?signedLog:v=>v;
    const min=trans(frame.ticks[0]),max=trans(frame.ticks[frame.ticks.length-1]);
    return {width,height,left,right,top,bottom,ticks:frame.ticks,trans,
      X:h=>left+(h-state.start)/(state.end-state.start)*(right-left),
      Y:v=>bottom-clamp((trans(v)-min)/(max-min),-3,4)*(bottom-top)};
  }
  function heightTicks() {
    const delta=(state.end-state.start)/(state.width<485?5:8);
    const mag=10**Math.floor(Math.log10(delta)), scale=delta/mag;
    const step=(scale<=1?1:scale<=2?2:scale<=2.5?2.5:scale<=5?5:10)*mag;
    const ticks=[];
    for(let j=Math.ceil(state.start/step); j<=Math.floor(state.end/step); j++) ticks.push(j*step);
    return ticks;
  }
  function axes() {
    const f=coordinates=makeCoordinates();
    svg.setAttribute('viewBox','0 0 '+f.width+' '+f.height);
    let out='';
    for(const tick of f.ticks) {
      const y=f.Y(tick);
      out+='<path class="'+(tick===0?'rc-zero':'rc-grid')+'" d="M'+xy(f.left,y)+'H'+f.right+'"/><text x="'+(f.left-8)+'" y="'+(y+4)+'" text-anchor="end">'+format(tick,4)+'</text>';
    }
    for(const tick of heightTicks()) {
      const x=f.X(tick);
      out+='<path class="'+(tick===0?'rc-zero':'rc-grid')+'" d="M'+xy(x,f.top)+'V'+f.bottom+'"/><text x="'+x+'" y="'+(f.bottom+18)+'" text-anchor="middle">'+format(tick,4)+'</text>';
    }
    out+='<text class="rc-tick-title" x="'+((f.left+f.right)/2)+'" y="'+(f.height-4)+'" text-anchor="middle">Real height h</text>';
    controls.axes.innerHTML=out;
    controls['line-key'].style.borderColor=curveInk;
    controls['curve-label'].textContent=column()+' T(h)';
    description.textContent=column()+' T(h) for real base '+format(state.base)+', from height '+format(state.start)+' to '+format(state.end)+'. Dots mark the resolved integer values inside the window.';
  }
  function valueAt(h) {
    if (!state.model || state.modelBase!==state.base) return null;
    const w=state.model.evaluate(h,0);
    return w.status==='ok' && Number.isFinite(w.re) && Number.isFinite(w.im) ? w : null;
  }
  function probe() {
    const f=coordinates;
    if (!f) return;
    const h=state.height,w=valueAt(h);
    let out='';
    if(w) {
      const v=w[state.component], x=f.X(h), y=f.Y(v);
      if(x>=f.left && x<=f.right) {
        out='<path stroke="#aaaaaa" stroke-dasharray="2 5" d="M'+xy(x,f.top)+'V'+f.bottom+'"/>';
        if(y>=f.top && y<=f.bottom)out+='<circle cx="'+x+'" cy="'+y+'" r="5" fill="#000000" stroke="'+curveInk+'" stroke-width="2"/>';
      }
      controls.readout.textContent='T('+format(h)+') ≈ '+format(w.re)+(w.im===0?'':(w.im<0?' − ':' + ')+format(Math.abs(w.im))+'i');
    } else controls.readout.textContent=state.modelBase===state.base?'Unavailable at h = '+format(h):'';
    controls.marker.innerHTML=out;
  }
  function setProbe(h,notify=false) {
    if(!Number.isFinite(h))return;
    state.height=h;
    controls.probe.value=String(Number(h.toPrecision(13)));
    probe();
    if(notify)announce(true);
  }
  function levelDisplay(info) {
    const v=Number.isFinite(info.limit) ? (state.component==='re'?info.limit:0) : info.complexLimit?.[state.component];
    if(!Number.isFinite(v))return '';
    const f=coordinates, y=f.Y(v);
    if(y<f.top || y>f.bottom)return '';
    return '<path d="M'+xy(f.left,y)+'H'+f.right+'" fill="none" stroke="#cccccc" stroke-width="1.4" stroke-dasharray="7 5"/>';
  }

  async function curve(ticket) {
    const f=coordinates, key=state.component, model=state.model;
    const evalY=h=>{
      const w=model.evaluate(h,0);
      return w.status==='ok' && Number.isFinite(w[key]) ? f.Y(w[key]) : NaN;
    };
    const count=Number(controls.samples.value);
    const start=state.start, end=state.end;
    const heights=new Set([start,end]);
    for(let i=1;i<count;i++)heights.add(start+(end-start)*i/count);
    for(let h=Math.ceil(start);h<=Math.floor(end);h++)heights.add(h);
    const grid=Array.from(heights).sort((a,b)=>a-b);
    let d='',last='',unresolved=0;
    function emit(x1,y1,x2,y2) {
      if((y1<f.top && y2<f.top)||(y1>f.bottom && y2>f.bottom)) { last='';return; }
      const deltaX=x2-x1,deltaY=y2-y1;
      const clipped1=clamp(y1,f.top,f.bottom),clipped2=clamp(y2,f.top,f.bottom);
      const p1=xy(x1+(clipped1===y1?0:(clipped1-y1)*deltaX/deltaY),clipped1);
      const p2=xy(x2+(clipped2===y2?0:(clipped2-y2)*deltaX/deltaY),clipped2);
      if(last!==p1)d+='M'+p1;
      d+='L'+p2;last=p2;
    }
    function interval(a,ya,b,yb,depth) {
      const mid=(a+b)/2,ym=evalY(mid);
      if (![ya,ym,yb].every(Number.isFinite)) {
        if(depth<3 && [ya,ym,yb].some(Number.isFinite)) {
          interval(a,ya,mid,ym,depth+1);
          interval(mid,ym,b,yb,depth+1);
        } else { last='';unresolved++; }
        return;
      }
      if((ya<f.top && ym<f.top && yb<f.top)||(ya>f.bottom && ym>f.bottom && yb>f.bottom)){last='';return;}
      const bend=Math.abs(ym-(ya+yb)/2);
      if(bend>1.5) {
        if(depth<4){interval(a,ya,mid,ym,depth+1);interval(mid,ym,b,yb,depth+1);return;}
        if(bend>6){last='';unresolved++;return;}
      }
      emit(f.X(a),ya,f.X(mid),ym);emit(f.X(mid),ym,f.X(b),yb);
    }
    let prev=evalY(grid[0]), time=performance.now();
    for(let i=1;i<grid.length;i++) {
      const y=evalY(grid[i]); interval(grid[i-1],prev,grid[i],y,0);prev=y;
      if(performance.now()-time>14){await nextTurn();if(ticket!==revision)return;time=performance.now();}
    }
    let dots='';
    for(let h=Math.ceil(start);h<=Math.floor(end);h++){
      const y=evalY(h);
      if(y>=f.top && y<=f.bottom)dots+='<circle cx="'+f.X(h)+'" cy="'+y+'" r="3.2" fill="'+curveInk+'" stroke="#ffffff" stroke-width="1.3"/>';
    }
    const meta=AtlasBases.describe(state.base);
    const limit=levelDisplay(meta);
    controls['limit-key'].hidden=!limit;
    controls.data.innerHTML=limit+'<path d="'+d+'" fill="none" stroke="'+curveInk+'" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>'+dots;
    const branch=state.base<0?'Repelling chart with principal base logarithm ln|a| + iπ':meta.label;
    controls.info.textContent=branch+'. '+(state.base<1?'Fractional heights can have a nonzero imaginary part. ':'')+
      (!d?'No resolved curve lies inside this vertical window.':unresolved?'Gaps mark excluded or numerically unresolved samples.':'');
    probe();
  }
  async function draw() {
    pending=true;
    if(drawing)return;
    drawing=true;
    try {
      while(pending){
        pending=false;
        const ticket=revision,base=state.base;
        axes();
        try {
          if(state.modelBase!==base || !state.model){
            state.model=null;
            controls.data.innerHTML=controls.marker.innerHTML='';
            controls['limit-key'].hidden=true;
            controls.info.textContent='Computing the height function at a = '+format(base)+'…';
            controls.readout.textContent='';
            const model=await AtlasBases.create(base,0);
            if(ticket!==revision)continue;
            state.model=model;state.modelBase=base;
          }
          await curve(ticket);
        } catch(error) {
          if(ticket!==revision)continue;
          state.model=null;state.modelBase=null;
          controls.data.innerHTML=controls.marker.innerHTML='';
          controls['limit-key'].hidden=true;controls.readout.textContent='';
          controls.info.textContent='Unavailable at a = '+format(base)+'. '+(error.message||'The evaluator could not resolve this height function.');
        }
      }
    } finally {drawing=false;}
    if(playing)scheduleFrame();
  }
  function redraw(){revision++;draw();}
  function selectBase(a,report=true) {
    if(!finiteBase(a))return;
    state.base=a;controls.base.value=String(a);
    controls.status.textContent='';
    redraw();if(report)announce();
  }
  function pause() {
    playing=false;clearTimeout(timer);
    controls.readout.setAttribute('aria-live','polite');
    controls.play.textContent='Play sweep';
    controls.play.setAttribute('aria-pressed','false');
  }
  function path() {
    const a=controls.lo.valueAsNumber,b=controls.hi.valueAsNumber;
    return finiteBase(a) && finiteBase(b) && a<b && Math.sign(a)===Math.sign(b) ? [a,b]:null;
  }
  function scheduleFrame(){
    clearTimeout(timer);
    timer=setTimeout(()=>{
      if(!playing)return;
      const limits=path();
      if(!limits){pause();return;}
      if(position===1)direction=-1;
      if(position===0)direction=1;
      position=clamp(Math.round((position+direction*Number(controls.speed.value)/100)*1e9)/1e9,0,1);
      selectBase(position===1?limits[1]:position===0?limits[0]:limits[0]+(limits[1]-limits[0])*position);
    },70);
  }
  controls.play.addEventListener('click',()=>{
    if(playing){pause();return;}
    const limits=path();
    if(!limits){controls.status.textContent='Choose increasing finite bounds on the same side of zero. A zero base has no logarithm.';return;}
    playing=true;controls.readout.setAttribute('aria-live','off');controls.play.textContent='Pause';controls.play.setAttribute('aria-pressed','true');
    position=state.base>=limits[0] && state.base<=limits[1]?(state.base-limits[0])/(limits[1]-limits[0]):0;
    selectBase(position===0?limits[0]:state.base);
  });
  controls.play.setAttribute('aria-pressed','false');
  for(const bound of [controls.lo,controls.hi])bound.addEventListener('input',pause);
  controls.base.addEventListener('change',()=>{
    const a=controls.base.valueAsNumber;pause();
    if(!finiteBase(a)){controls.status.textContent='Choose a finite, nonzero real base.';controls.base.value=String(state.base);return;}
    selectBase(a);
  });
  controls.component.addEventListener('change',()=>{state.component=controls.component.value;redraw();announce();});
  for(const control of [controls.start,controls.end]){
    control.addEventListener('change',()=>{
      const lo=controls.start.valueAsNumber,hi=controls.end.valueAsNumber;
      if(!Number.isFinite(lo)||!Number.isFinite(hi)||!(hi>lo)||lo< -128||hi>128||hi-lo<1e-5){
        controls.status.textContent='Choose a height interval inside [−128, 128] at least 0.00001 wide.';
        controls.start.value=String(state.start);controls.end.value=String(state.end);return;
      }
      controls.status.textContent='';state.start=lo;state.end=hi;redraw();
    });
  }
  for(const control of [controls.window,controls.samples])control.addEventListener('change',redraw);
  controls.probe.addEventListener('change',()=>{
    const h=controls.probe.valueAsNumber;
    if(Number.isFinite(h)){controls.status.textContent='';setProbe(h,true);}
    else controls.probe.value=String(state.height);
  });
  svg.addEventListener('pointerdown',event=>{
    if(!coordinates)return;
    const f=coordinates,rect=svg.getBoundingClientRect(),x=(event.clientX-rect.left)*f.width/rect.width,y=(event.clientY-rect.top)*f.height/rect.height;
    if(x<f.left||x>f.right||y<f.top||y>f.bottom)return;
    setProbe(state.start+(x-f.left)/(f.right-f.left)*(state.end-state.start),true);
  });
  window.addEventListener('atlas:real-slice',event=>{
    const detail=event.detail;
    if(!detail||detail.source==='curve')return;
    pause();
    if(finiteBase(detail.base)){state.base=detail.base;controls.base.value=String(detail.base);}
    if(['re','im'].includes(detail.component))state.component=controls.component.value=detail.component;
    if(Number.isFinite(detail.height)){
      if(detail.height<state.start && detail.height>=-128)controls.start.value=state.start=detail.height;
      if(detail.height>state.end && detail.height<=128)controls.end.value=state.end=detail.height;
      setProbe(detail.height);
    }
    controls.status.textContent='';redraw();
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
  window.addEventListener('pagehide',pause);
  function resize(){
    const width=Math.round(svg.getBoundingClientRect().width);
    if(width>0 && state.width!==width){state.width=Math.max(220,width);redraw();}
  }
  if(typeof ResizeObserver==='function')new ResizeObserver(resize).observe(svg.parentElement);
  else window.addEventListener('resize',resize);
  const initialWidth=Math.round(svg.getBoundingClientRect().width);
  if(initialWidth>0)state.width=Math.max(220,initialWidth);
  redraw();
})();
