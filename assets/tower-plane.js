/* Finite integer towers in the base plane. Each rendered pixel has a different
   base and the same seed; the inspector follows one selected pixel's orbit. */
(() => {
  'use strict';
  const host = document.getElementById('tower-plane');
  if (!host || !globalThis.TowerOrbit) return;
  const feature = document.getElementById('tower-feature');
  const workerURL = new URL('tower-worker.js',document.currentScript.src);
  const views = {
    overview:[.42,0,5.8], cusp:[Math.exp(1/Math.E),0,.46],
    lower:[Math.exp(-Math.E),0,.38], imaginary:[0,1,1.6], returns:[-1,.45,1.25]
  };
  const state = {cx:views.overview[0],cy:0,span:views.overview[2],n:10,radius:8,mode:'phase',quality:'standard',a:-1,b:.45};
  host.innerHTML = `
    <div class="plot-tools">
      <div class="mode-line">
        <label><select aria-label="Tower field" data-tp="mode"><option value="passage">First crossing</option><option value="magnitude">Magnitude</option><option value="phase">Phase</option><option value="step">Relative step</option></select></label>
        <label><select aria-label="Region" data-tp="view"><option value="overview">Overview</option><option value="cusp">Upper real endpoint</option><option value="lower">Lower real endpoint</option><option value="imaginary">Around i</option><option value="returns">Near −1 + 0.45i</option><option value="custom" hidden>Custom view</option></select></label>
        <button id="tower-settings" type="button" aria-controls="tower-options" aria-label="Tower settings" title="Tower settings" aria-expanded="false">Settings</button>
      </div>
      <div class="guide-slot"></div>
    </div>
    <div class="tp-options" id="tower-options" hidden>
      <label><span>Radius <i>R</i></span><select data-tp="radius"><option>2</option><option>4</option><option selected>8</option><option>16</option><option>64</option></select></label>
      <label>Resolution<select data-tp="quality"><option value="draft">Draft</option><option value="standard" selected>Standard</option><option value="fine">Fine</option></select></label>
      <label>Playback<select data-tp="speed"><option value="1000">Slow</option><option value="360" selected>Normal</option><option value="100">Fast</option></select></label>
      <label><input data-tp="neutral" type="checkbox"> Neutral boundary</label>
      <p class="tp-status" role="status" data-tp="status"></p>
    </div>
    <div class="tp-stage"><div class="tp-plot">
      <div class="field-head"><h3>Base plane <i>λ</i></h3><div class="tp-tools"><button type="button" data-tp="zoomOut" aria-label="Zoom out">−</button><button type="button" data-tp="zoomIn" aria-label="Zoom in">+</button><button type="button" data-tp="reset" title="Reset base-plane view">Reset</button></div></div>
      <canvas data-tp="map" class="tp-map" tabindex="0" role="img" aria-label="Integer tower field over the complex base plane. Click to inspect an orbit. Drag to pan, use arrow keys to pan, Enter to inspect the center, and plus or minus to zoom."></canvas>

      <div class="tp-height"><label for="tp-height">Height <i>n</i></label><input id="tp-height" type="range" min="0" max="128" value="10"><input aria-label="Exact integer height" data-tp="exact" type="number" min="0" max="128" step="1" value="10"><button type="button" data-tp="play" aria-pressed="false">Play</button></div>
      <div class="tp-key" data-tp="key"><i aria-hidden="true"></i><span></span></div>

    </div><aside class="tp-inspect" aria-label="Selected orbit"><div><h4>Selected orbit</h4><div class="tp-base-value" data-tp="base"></div><canvas class="tp-orbit" data-tp="orbit" role="img" aria-label="Orbit in the value plane, with radial log compression"></canvas><p class="tp-hint">Value plane · radius log(1 + |w|)</p></div>
      <div class="tp-readings"><dl><div><dt>Tower value</dt><dd data-tp="terminal"></dd></div><div><dt>First crossing</dt><dd data-tp="cross"></dd></div><div><dt>Last relative step</dt><dd data-tp="delta"></dd></div></dl>
      <div class="tp-handoffs"><button type="button" data-tp="compare">Plot contours at this height</button><button type="button" data-tp="open">Vary height here</button></div></div></aside></div>`;
  const settings=host.querySelector('#tower-settings');
  const options=host.querySelector('#tower-options');
  settings.addEventListener('click',()=>{
    options.hidden=!options.hidden;
    settings.setAttribute('aria-expanded',String(!options.hidden));
  });
  const get = name => host.querySelector('[data-tp="'+name+'"]');
  const height = host.querySelector('#tp-height'), canvas=get('map'), orbitCanvas=get('orbit');
  const round = (v,n=6)=>v===0?'0':Number(v.toPrecision(n)).toString().replace('-', '−');
  const complex=(a,b)=>b===0?round(a):(a===0?'':round(a)+(b<0?' − ':' + '))+(a===0&&b<0?'−':'')+(Math.abs(b)===1?'':round(Math.abs(b)))+'i';
  const keyText = {
    passage:'Lighter means earlier crossing. Dark gray means no crossing yet. Black marks unresolved values.',
    magnitude:'Brightness follows log magnitude. Mid-gray marks |w| = 1. Black marks unresolved values.',
    phase:'Phase runs from white at 0 to dark gray at π and back to white at 2π. Black marks unresolved values.',
    step:'Smaller relative steps appear lighter. White marks 10⁻¹² or less. Black marks unavailable values.'
  };
  const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
  let active=false, visible=true, worker=null, canUseWorker=typeof Worker!=='undefined' && location.protocol!=='file:';
  let generation=0, timer, playTimer, playing=false, drawn=null, frame=null, geometry=null;
  let pointer=null, pinch=null, suppressClick=false;
  const fingers=new Map();
  const createCanvas=()=>document.createElement('canvas');
  function metrics() {
    const w=Math.max(1,canvas.clientWidth), h=Math.max(1,canvas.clientHeight);
    return {w,h,x:40,y:19,pw:Math.max(1,w-50),ph:Math.max(1,h-48)};
  }
  function configure(c,w,h) {
    const d=Math.min(2,devicePixelRatio||1);
    if(c.width!==Math.round(w*d)||c.height!==Math.round(h*d)) {
      c.width=Math.max(1,Math.round(w*d));c.height=Math.max(1,Math.round(h*d));
    }
    const ctx=c.getContext('2d');ctx.setTransform(d,0,0,d,0,0);return ctx;
  }
  function world(px,py,g=geometry||metrics()) {
    return [state.cx+(px-g.x-g.pw/2)*state.span/g.pw,state.cy-(py-g.y-g.ph/2)*state.span/g.pw];
  }
  function screen(a,b,g) {
    return [g.x+g.pw/2+(a-state.cx)*g.pw/state.span,g.y+g.ph/2-(b-state.cy)*g.pw/state.span];
  }
  function niceStep(rough) {
    const base=10**Math.floor(Math.log10(rough)), x=rough/base;
    return (x<1.5?1:x<3?2:x<7?5:10)*base;
  }
  function draw() {
    if(!active)return;
    const g=geometry=metrics(), c=configure(canvas,g.w,g.h);
    c.fillStyle='#050505';c.fillRect(0,0,g.w,g.h);
    c.fillStyle='#000';c.fillRect(g.x,g.y,g.pw,g.ph);
    c.save();c.beginPath();c.rect(g.x,g.y,g.pw,g.ph);c.clip();
    if(drawn) {
      const s=drawn.spec,[left,top]=screen(s.cx-s.span/2,s.cy+s.span*s.height/s.width/2,g);
      const dw=g.pw*s.span/state.span;
      c.imageSmoothingEnabled=false;c.drawImage(drawn.bitmap,left,top,dw,dw*s.height/s.width);
    }
    if(get('neutral').checked) {
      c.beginPath();TowerOrbit.neutral.forEach(([a,b],i)=>{const [x,y]=screen(a,b,g);if(i)c.lineTo(x,y);else c.moveTo(x,y)});
      c.lineWidth=2.6;c.strokeStyle='#161616';c.stroke();c.lineWidth=1.1;c.strokeStyle='#fff';c.setLineDash([4,3]);c.stroke();c.setLineDash([]);
    }
    const [sx,sy]=screen(state.a,state.b,g);
    c.beginPath();c.arc(sx,sy,5,0,2*Math.PI);c.lineWidth=3.8;c.strokeStyle='#090909';c.stroke();c.lineWidth=1.5;c.strokeStyle='#fff';c.stroke();
    c.restore();c.strokeStyle='#555';c.lineWidth=1;c.strokeRect(g.x+.5,g.y+.5,g.pw-1,g.ph-1);
    c.fillStyle='#e5e5e5';c.font='11px system-ui';c.textAlign='left';c.fillText('Im λ',g.x,12);c.textAlign='right';c.fillText('Re λ',g.w-1,g.h-1);
    const [xmin,ymax]=world(g.x,g.y,g),[xmax,ymin]=world(g.x+g.pw,g.y+g.ph,g),step=niceStep(state.span*65/g.pw);
    for(let start=Math.ceil(xmin/step),j=0;j<=Math.min(100,Math.floor(xmax/step)-start);j++){
      const v=(start+j)*step,[x]=screen(v,0,g);if(x<g.x+8||x>g.x+g.pw-9)continue;
      c.textAlign='center';c.fillText(round(v,4),x,g.y+g.ph+14);
    }
    for(let start=Math.ceil(ymin/step),j=0;j<=Math.min(100,Math.floor(ymax/step)-start);j++){
      const v=(start+j)*step,[,y]=screen(0,v,g);if(y<g.y+4||y>g.y+g.ph-3)continue;
      c.textAlign='right';c.fillText(round(v,4),g.x-5,y+4);
    }
  }
  function orbitDiagram(points) {
    const w=orbitCanvas.clientWidth||140,h=orbitCanvas.clientHeight||122,c=configure(orbitCanvas,w,h);
    c.fillStyle='#000';c.fillRect(0,0,w,h);
    const xy=points.map(p=>{
      if(!Number.isFinite(p.phase)||!Number.isFinite(p.logAbs))return null;
      const r=p.logAbs>35?p.logAbs:Math.log1p(Math.exp(p.logAbs));
      return [r*Math.cos(p.phase),r*Math.sin(p.phase)];
    });
    let extent=.85;
    for(const p of xy)if(p)extent=Math.max(extent,Math.abs(p[0]),Math.abs(p[1]));
    const unit=(Math.min(w,h)/2-8)/extent;
    const at=p=>[w/2+unit*p[0],h/2-unit*p[1]];
    c.strokeStyle='#383838';c.beginPath();c.moveTo(0,h/2);c.lineTo(w,h/2);c.moveTo(w/2,0);c.lineTo(w/2,h);c.stroke();
    c.strokeStyle='#aaa';c.lineWidth=1;c.beginPath();let pen=false;
    for(const p of xy){if(!p){pen=false;continue}const [x,y]=at(p);if(pen)c.lineTo(x,y);else c.moveTo(x,y);pen=true}c.stroke();
    xy.forEach((p,j)=>{if(!p)return;const [x,y]=at(p);c.beginPath();c.arc(x,y,j===xy.length-1?3.3:2,0,Math.PI*2);c.fillStyle=j===xy.length-1?'#fff':'#aaa';c.fill()});
  }
  function probe() {
    const {points,result:r}=TowerOrbit.trace(state.a,state.b,state.n,state.radius);
    get('base').textContent='λ = '+complex(state.a,state.b);
    let val;
    if(r.status==='zero-base')val='λ = 0 has no finite logarithm';
    else if(r.status==='unresolved')val='Unresolved at step '+r.step;
    else if(r.smallDisk)val=Number.isFinite(r.logAbs)?'log |w| ≈ '+round(r.logAbs):'Below amplitude resolution';
    else if(Number.isFinite(r.re)&&Number.isFinite(r.im))val=complex(r.re,r.im);
    else if(Number.isFinite(r.logAbs))val='log |w| ≈ '+round(r.logAbs);
    else val=Number.isFinite(r.phase)?'arg w ≈ '+round(r.phase)+' rad':'Outside numerical range';
    get('terminal').textContent=val;
    get('cross').textContent=r.first!==null?'Height '+r.first+' at R = '+state.radius:r.uncertainCrossing||r.status==='unresolved'?'Undetermined':r.status==='zero-base'?'—':'None through '+state.n;
    get('delta').textContent=Number.isFinite(r.change)?round(r.change):'—';
    get('open').disabled=state.a===0&&state.b===0;
    orbitDiagram(points);
  }
  function paused() {
    if(playing)share();
    playing=false;clearTimeout(playTimer);get('play').textContent='Play';get('play').setAttribute('aria-pressed','false');
  }
  function stepAfterPaint() {
    if(!playing||!visible||document.hidden)return;
    clearTimeout(playTimer);
    playTimer=setTimeout(()=>setHeight(state.n===128?0:state.n+1),+get('speed').value);
  }
  function receive(d) {
    if(d.id!==generation || !frame)return;
    if(d.done){
      drawn=frame;frame=null;canvas.setAttribute('aria-busy','false');draw();
      get('status').textContent=drawn.spec.width+' × '+drawn.spec.height+' samples · height '+drawn.spec.n;
      stepAfterPaint();return;
    }
    frame.ctx.putImageData(new ImageData(d.pixels,d.width,d.rows),0,d.y);
  }
  async function render() {
    if(!active || !visible || feature?.hidden || document.hidden)return;
    const g=metrics(), density={draft:.5,standard:.85,fine:1.5}[state.quality];
    const width=clamp(Math.round(g.pw*density),100,playing?430:850),heightPx=Math.max(2,Math.round(width*g.ph/g.pw));
    const id=generation;
    const spec={cx:state.cx,cy:state.cy,span:state.span,width,height:heightPx,n:state.n,mode:state.mode,radius:state.radius};
    const bitmap=createCanvas();bitmap.width=width;bitmap.height=heightPx;frame={bitmap,spec,ctx:bitmap.getContext('2d')};
    if(!drawn)draw();
    canvas.setAttribute('aria-busy','true');
    get('status').textContent='Calculating '+({passage:'first crossings',magnitude:'magnitude',phase:'phase',step:'relative steps'})[state.mode]+' at height '+state.n+'…';
    if(canUseWorker){
      try{
        if(!worker){
          worker=new Worker(workerURL);
          worker.onmessage=e=>receive(e.data);
          worker.onerror=e=>{e.preventDefault();worker.terminate();worker=null;canUseWorker=false;schedule()};
        }
        worker.postMessage({id,spec});return;
      }catch{canUseWorker=false}
    }
    // Local files and browsers that cannot start a worker draw short strips.
    for(let y=0;y<heightPx;){
      if(id!==generation)return;
      const rows=Math.min(4,heightPx-y),pixels=new Uint8ClampedArray(rows*width*4);
      for(let j=0;j<rows;j++)TowerOrbit.row(spec,y+j,pixels,j*width*4);
      receive({id,y,rows,width,pixels});
      y+=rows;
      await new Promise(resolve=>setTimeout(resolve,0));
    }
    receive({id,done:true});
  }
  // Preserve the orbit when a guide example is adjusted and bookmarked.
  let shareTimer=0;
  function share(){
    if(feature?.hidden || location.hash!=='#tower-plane' || !/^https?:$/.test(location.protocol))return;
    const url=new URL(location.href);
    for(const [key,value,initial] of [
      ['theight',state.n,10],['tmode',state.mode,'phase'],['tradius',state.radius,8],
      ['tcx',state.cx,views.overview[0]],['tcy',state.cy,0],['tspan',state.span,views.overview[2]],
      ['tre',state.a,-1],['tim',state.b,.45]
    ]){
      if(value===initial)url.searchParams.delete(key);
      else url.searchParams.set(key,String(value));
    }
    if(url.href!==location.href)history.replaceState(null,'',url);
  }
  function schedule(delay=20) {
    clearTimeout(shareTimer);
    if(active && !playing)shareTimer=setTimeout(share,160);
    generation++;frame=null;clearTimeout(timer);clearTimeout(playTimer);
    if(worker)worker.postMessage({id:generation});
    if(active&&visible&&!feature?.hidden&&!document.hidden){draw();timer=setTimeout(render,delay)}
  }
  function setHeight(n) {
    state.n=clamp(Math.round(n),0,128);height.value=String(state.n);get('exact').value=String(state.n);
    if(active&&visible&&!feature?.hidden)probe();schedule();
  }
  function alignControls() {
    get('mode').value=state.mode;get('radius').value=String(state.radius);
    const key=get('key');key.classList.toggle('phase',state.mode==='phase');
    key.lastElementChild.textContent=(state.mode==='passage'?'R = '+state.radius+' · ':'')+keyText[state.mode];
  }
  height.addEventListener('input',()=>{paused();setHeight(+height.value)});
  get('exact').addEventListener('change',()=>{paused();const n=get('exact').valueAsNumber;if(Number.isInteger(n)&&n>=0&&n<=128)setHeight(n);else get('exact').value=String(state.n)});
  get('play').addEventListener('click',()=>{
    if(playing){paused();return}
    playing=true;get('play').textContent='Pause';get('play').setAttribute('aria-pressed','true');setHeight(state.n===128?0:state.n+1);
  });
  get('speed').addEventListener('change',()=>{if(playing&&!frame)stepAfterPaint()});
  get('mode').addEventListener('change',()=>{state.mode=get('mode').value;alignControls();schedule()});
  get('quality').addEventListener('change',()=>{state.quality=get('quality').value;schedule()});
  get('radius').addEventListener('change',()=>{state.radius=+get('radius').value;alignControls();probe();schedule()});
  get('neutral').addEventListener('change',draw);
  function view(name) {
    const [cx,cy,span]=views[name]||views.overview;state.cx=cx;state.cy=cy;state.span=span;get('view').value=name;schedule();
  }
  get('view').addEventListener('change',()=>{if(get('view').value in views)view(get('view').value)});
  get('reset').addEventListener('click',()=>view('overview'));
  function zoom(factor,px,py) {
    const g=geometry||metrics(),[a,b]=world(px??g.x+g.pw/2,py??g.y+g.ph/2,g);
    const span=clamp(state.span*factor,.000001,1000),s=span/state.span;
    state.cx=a+(state.cx-a)*s;state.cy=b+(state.cy-b)*s;state.span=span;get('view').value='custom';schedule(45);
  }
  get('zoomIn').addEventListener('click',()=>zoom(.6));
  get('zoomOut').addEventListener('click',()=>zoom(1/.6));
  function local(e){const b=canvas.getBoundingClientRect();return [e.clientX-b.left,e.clientY-b.top]}
  function pick(x,y){
    const g=geometry||metrics();
    if(x<g.x||x>g.x+g.pw||y<g.y||y>g.y+g.ph)return;
    [state.a,state.b]=world(x,y,g);draw();probe();share();
  }
  function touchPair(){
    const [[x,y],[u,v]]=Array.from(fingers.values());
    return {x:(x+u)/2,y:(y+v)/2,d:Math.max(2,Math.hypot(x-u,y-v))};
  }
  canvas.addEventListener('pointerdown',e=>{
    if(e.button!==0)return;
    const [x,y]=local(e);canvas.setPointerCapture(e.pointerId);fingers.set(e.pointerId,[x,y]);
    if(fingers.size===1){pointer={x,y,cx:state.cx,cy:state.cy};suppressClick=false}
    else if(fingers.size===2){pinch={...touchPair(),span:state.span};pinch.anchor=world(pinch.x,pinch.y);suppressClick=true}
  });
  canvas.addEventListener('pointermove',e=>{
    if(!fingers.has(e.pointerId))return;
    const [x,y]=local(e);fingers.set(e.pointerId,[x,y]);
    const g=geometry||metrics();
    if(pinch && fingers.size>=2){
      const p=touchPair();state.span=clamp(pinch.span*pinch.d/p.d,.000001,1000);
      state.cx=pinch.anchor[0]-(p.x-g.x-g.pw/2)*state.span/g.pw;
      state.cy=pinch.anchor[1]+(p.y-g.y-g.ph/2)*state.span/g.pw;
    }else if(pointer){
      if(!suppressClick && Math.hypot(x-pointer.x,y-pointer.y)<4)return;
      suppressClick=true;state.cx=pointer.cx-(x-pointer.x)*state.span/g.pw;state.cy=pointer.cy+(y-pointer.y)*state.span/g.pw;
    }else return;
    get('view').value='custom';schedule(85);
  });
  function release(e) {
    if(!fingers.has(e.pointerId))return;
    if(!suppressClick && e.type==='pointerup')pick(...local(e));
    fingers.delete(e.pointerId);pinch=null;
    if(fingers.size===1){const [x,y]=fingers.values().next().value;pointer={x,y,cx:state.cx,cy:state.cy}}
    else pointer=null;
  }
  canvas.addEventListener('pointerup',release);canvas.addEventListener('pointercancel',release);
  canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(clamp(e.deltaY*(e.deltaMode===1?.02:.002),-1,1)),...local(e))},{passive:false});
  canvas.addEventListener('keydown',e=>{
    const dx={ArrowLeft:-1,ArrowRight:1}[e.key]||0,dy={ArrowDown:-1,ArrowUp:1}[e.key]||0;
    if(dx||dy){e.preventDefault();state.cx+=dx*state.span*.10;state.cy+=dy*state.span*.10;get('view').value='custom';schedule();return}
    if(['+','=','-','Home','Enter'].includes(e.key)){
      e.preventDefault();if(e.key==='Home')view('overview');else if(e.key==='Enter'){state.a=state.cx;state.b=state.cy;draw();probe();share()}else zoom(e.key==='-'?1.5:2/3);
    }
  });
  get('open').addEventListener('click',()=>{
    if(state.a===0&&state.b===0)return;
    paused();
    window.TetrationViews?.select('height',{});
    window.TetrationExplorer?.setComplexBase(state.a,state.b);
  });
  function getSelection() {
    return {height:{re:state.n,im:0},base:{re:state.a,im:state.b},
      viewport:{cx:state.cx,cy:state.cy,span:state.span}};
  }
  function configureSelection({height,base,viewport}={}) {
    paused();
    if(base && Number.isFinite(base.re) && Number.isFinite(base.im)){
      state.a=base.re;state.b=base.im;
    }
    if(viewport && Number.isFinite(viewport.cx) && Number.isFinite(viewport.cy)
        && Number.isFinite(viewport.span) && viewport.span>=.000001 && viewport.span<=1000
        && Math.max(Math.abs(viewport.cx),Math.abs(viewport.cy))*Number.EPSILON < viewport.span/1000){
      Object.assign(state,{cx:viewport.cx,cy:viewport.cy,span:viewport.span});
      get('view').value='custom';
    }
    const valid=height && height.im===0 && Number.isInteger(height.re) && height.re>=0 && height.re<=128;
    setHeight(valid?height.re:state.n);
  }
  window.TetrationTowerPlane=Object.freeze({getSelection,configure:configureSelection,share});
  get('compare').addEventListener('click',()=>{
    paused();
    window.TetrationViews?.select('base',getSelection());
  });
  document.addEventListener('click',e=>{
    if(!e.target.closest('[data-tower-open-base]') || e.ctrlKey || e.shiftKey || e.metaKey || e.altKey)return;
    e.preventDefault();
    const current=window.TetrationExplorer?.getView();
    if(!Number.isFinite(current?.base) || !Number.isFinite(current?.baseIm))return;
    const {base:re,baseIm:im}=current;
    window.TetrationViews?.select('orbit',{base:{re,im},viewport:{cx:re,cy:im,span:state.span}});
  });
  // Resolve examples from the math guide before the first orbit frame.
  if(location.hash==='#tower-plane'){
    const params=new URLSearchParams(location.search);
    const num=name=>{
      const raw=params.get(name);
      return raw?.trim()?Number(raw):NaN;
    };
    const mode=params.get('tmode'),radius=num('tradius');
    if(Object.hasOwn(keyText,mode))state.mode=mode;
    const coordinate=(key,initial)=>params.has(key)?num(key):initial;
    if([2,4,8,16,64].includes(radius))state.radius=radius;
    configureSelection({
      height:{re:num('theight'),im:0},
      base:{re:coordinate('tre',-1),im:coordinate('tim',.45)},
      viewport:['tcx','tcy','tspan'].some(key=>params.has(key))?{
        cx:coordinate('tcx',views.overview[0]),cy:coordinate('tcy',0),span:coordinate('tspan',views.overview[2])
      }:null
    });
  }
  function awaken(){if(feature?.hidden)return;active=true;visible=true;alignControls();probe();schedule(0)}
  if(typeof IntersectionObserver!=='undefined'){
    new IntersectionObserver(([entry])=>{
      visible=entry.isIntersecting&&!feature?.hidden;
      if(visible){if(!active)awaken();else schedule(0)}
      else{paused();clearTimeout(timer);generation++;if(worker)worker.postMessage({id:generation})}
    },{rootMargin:'180px'}).observe(host);
  }else awaken();
  if(typeof ResizeObserver!=='undefined')new ResizeObserver(()=>{if(active && visible){probe();schedule(70)}}).observe(canvas);
  else window.addEventListener('resize',()=>{if(active&&visible){probe();schedule(70)}});
  function suspend(){
    paused();clearTimeout(timer);generation++;frame=null;
    if(worker)worker.postMessage({id:generation});
  }
  document.addEventListener('tetration:viewchange',event=>{
    if(event.detail.view==='orbit')awaken();
    else{visible=false;suspend();}
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend();else if(active&&visible)schedule(0)});
  window.addEventListener('pagehide',()=>{suspend();if(worker)worker.terminate();worker=null});
  window.addEventListener('pageshow',e=>{if(e.persisted&&active&&visible)schedule(0)});
  alignControls();
})();
