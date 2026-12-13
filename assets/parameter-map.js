/* Contours of the selected real-base height functions over base and height.
   The precomputed scalar fields ship locally so a sweep moves the slice line
   without solving hundreds of complex Cauchy strips on the browser thread. */
(() => {
  'use strict';
  const root = document.getElementById('parameter-contours');
  if (!root) return;
  const source = globalThis.AtlasParameterSamples;
  if (!source) {root.textContent='The base–height samples could not be loaded.';return;}

  const {h0,h1,intervals} = source, dh = (h1-h0)/intervals;
  const views = {
    all:    {name:'Positive bases', x:[.025,3.5], y:[-1,4]},
    negative:{name:'Negative bases', x:[-2,-.05], y:[-1,4]},
    small:  {name:'Small bases', x:[.025,.14], y:[-1,3]},
    alt:    {name:'Alternating towers', x:[.067,1], y:[-1,4]},
    unit:   {name:'Around base one', x:[.85,1.15], y:[-1,1]},
    growth: {name:'Growth above the critical base', x:[1.38,3.5], y:[-1,4]}
  };
  const levels = {
    re:[-1,0,.25,.5,.75,1,1.25,1.5,2,3,5,10,100],
    im:[-1,-.5,-.2,-.1,-.04,0,.04,.1,.2,.5,1]
  };
  const palettes = Object.fromEntries(Object.entries(levels).map(([field, values]) => [field, values.map(() => '#ffffff')]));
  const viewport = {width:0,height:0,left:56,right:14,top:16,bottom:46};
  const cadence = 8;
  const turns = () => new Promise(resolve=>setTimeout(resolve,0));
  const fmt = (x,digits=4) => x === 0 ? '0' : Number(x.toPrecision(digits)).toString().replace('-','−');
  const signed = x => x===0?'0':(x>0?'+':'−')+fmt(Math.abs(x),5);
  const rawTicks = (lo,hi,count) => {
    const approx=(hi-lo)/count, power=10**Math.floor(Math.log10(approx));
    const step=[1,2,2.5,5,10].find(k=>k*power>=approx-1e-12)*power;
    const out=[];
    for(let n=Math.ceil(lo/step-1e-9);n<=Math.floor(hi/step+1e-9);n++)out.push(Number((n*step).toPrecision(12)));
    return out;
  };
  const decode = s => Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  const unpack = text => {
    const bytes=decode(text), view=new DataView(bytes.buffer), data=new Float32Array(bytes.length/4);
    for(let i=0;i<data.length;i++)data[i]=view.getFloat32(4*i,true);
    return data;
  };
  let runs=null, selected=Math.E, comp='re', viewKey='all', probe=null;
  let activeLevel=null, frame=0, currentPaint=null, serial=0, ready=false, activated=false;
  let colorbars={};
  const escapeRange = v=>Math.max(0,Math.min(1,v));
  root.innerHTML=`
    <div class="pm-controls"><label>View<select data-pm="view"></select></label>
      <label>Output<select data-pm="component"><option value="re">Real part</option><option value="im">Imaginary part</option></select></label>
      <span class="pm-slice"><i aria-hidden="true"></i>Selected base <strong data-pm="base"></strong></span></div>
    <figure class="pm-figure"><canvas data-pm="canvas" tabindex="0" role="img" aria-label="Contour plot with real base on the horizontal axis and real height on the vertical axis" aria-describedby="pm-keys"></canvas>
      <figcaption id="pm-keys">Click to select a slice, or focus the plot and move with the arrow keys. Enter applies the selected point to the curve.</figcaption></figure>
    <div class="pm-readout"><span>Probe</span><output data-pm="readout" aria-live="off"></output></div>
    <div class="pm-scale"><span>Contour values</span><div data-pm="levels" role="group" aria-label="Highlight a contour value"></div></div>
    <p class="pm-status" data-pm="status" role="status"></p>
    <p class="pm-foot">Black marks unresolved cells. The imaginary component is zero throughout the real-output branch for <i>a</i> &gt; 1.</p>
    <details class="pm-method"><summary>How these contours are calculated</summary>
      <p>The grid covers −1 ≤ <i>h</i> ≤ 4 in steps of 1/32. The positive range is 0.025 ≤ <i>a</i> ≤ 3.5. Choose Negative bases for −2 ≤ <i>a</i> ≤ −0.05, with the principal base logarithm. Sampling stops on each side of zero and at changes of height branch.</p>
      <p>Each base column uses the complex-height evaluator. For each output component, the samples store its inverse hyperbolic sine. This increasing transform compresses large values and preserves the level sets. Four edge midpoints and the center of each cell check its interpolation. Marching squares draws the retained contours, and the probe interpolates between samples. At nonnegative integer heights the probe uses the tower recurrence directly. <a href="../source/build-parameter-samples.cjs" download>Download the grid generator</a>.</p></details>`;
  const get = key=>root.querySelector('[data-pm="'+key+'"]');
  const canvas=get('canvas'), board=canvas.getContext('2d'), selectView=get('view');
  if(!board){get('status').textContent='Canvas support is required to draw the contours.';return;}
  for(const [id,v] of Object.entries(views)) {
    const option=document.createElement('option');option.value=id;option.textContent=v.name;selectView.append(option);
  }
  function prep() {
    if(runs)return;
    runs=source.runs.map(r=>({x:r.x,values:unpack(r.values),valid:decode(r.valid)}));
    for(const field of ['re','im']) {
      const knots=levels[field].map(Math.asinh), gradient=[];
      for(let i=0;i<256;i++) {
        const normal=i/255, target=knots[0]+(knots.at(-1)-knots[0])*normal;
        let j=0;while(j<knots.length-2 && knots[j+1]<target)j++;
        const t=escapeRange((target-knots[j])/(knots[j+1]-knots[j]));
        const v=palettes[field].slice(j,j+2).map(c=>[1,3,5].map(k=>parseInt(c.slice(k,k+2),16)));
        const ground=[0,0,0], strength=field==='im'? .045+.17*Math.min(1,Math.abs(target)) : .07+.16*normal;
        gradient.push(ground.map((c,k)=>Math.round(c+strength*(v[0][k]+(v[1][k]-v[0][k])*t-c))));
      }
      colorbars[field]=gradient;
    }
  }
  const kfield=()=>comp==='re'?0:1;
  function findCell(run,x) {
    if(run.x.length===1||x<run.x[0]||x>run.x.at(-1))return -1;
    let l=0,r=run.x.length-1;
    while(r-l>1){const m=(r+l)>>1;if(run.x[m]>x)r=m;else l=m;}
    return l;
  }
  function columnAt(a) {
    for(const run of runs) {
      const i=findCell(run,a);
      if(i>=0)return {run,i,t:(a-run.x[i])/(run.x[i+1]-run.x[i])};
    }
    return null;
  }
  function rowAt(h) {
    const at=(h-h0)/dh,j=Math.min(intervals-1,Math.max(0,Math.floor(at)));
    return {j,t:escapeRange(at-j)};
  }
  const offset = (i,j,k)=>2*(i*(intervals+1)+j)+k;
  function interpolation(col,j,ty,k) {
    const {run,i,t}=col;
    if((run.valid[i*intervals+j] & (1<<k))===0)return NaN;
    const p=offset(i,j,k), q=p+2*(intervals+1), v=run.values;
    const l=v[p]+ty*(v[p+2]-v[p]),r=v[q]+ty*(v[q+2]-v[q]);
    return l+t*(r-l);
  }
  function sample(a,h,k) {
    if(!runs||a<views.negative.x[0]||a>views.all.x[1]||(a>views.negative.x[1]&&a<views.all.x[0])||h<h0||h>h1)return NaN;
    if(a===1)return k===0?1:0;
    if(h>=0&&Number.isInteger(h)){
      const orbit=globalThis.AtlasComplexBase.orbit(a,0,h);
      if(orbit.points.length===h+1)return k===0?orbit.points[h].re:orbit.points[h].im;
      return a>0 ? (k===0?Infinity:0) : NaN;
    }
    const {j,t}=rowAt(h);
    const exact=runs.find(r=>r.x.length===1 && r.x[0]===a);
    if(exact){const p=offset(0,j,k), q=exact.values;return Math.sinh(q[p]+t*(q[p+2]-q[p]));}
    const col=columnAt(a);
    return col?Math.sinh(interpolation(col,j,t,k)):NaN;
  }
  function projection() {
    const {x,y}=views[viewKey],v=viewport;
    const w=v.width-v.left-v.right,h=v.height-v.bottom-v.top;
    return {x,y,w,h,px:a=>v.left+w*(a-x[0])/(x[1]-x[0]),py:b=>v.top+h*(1-(b-y[0])/(y[1]-y[0]))};
  }
  function select(base,height) {
    selected=base;probe={a:base,h:height};read();draw();
    window.dispatchEvent(new CustomEvent('atlas:real-slice',{detail:{base,height,component:comp,source:'contours'}}));
  }
  function pointAt(event) {
    const c=canvas.getBoundingClientRect(), {x,y,w,h}=projection();
    if(!w||!h||!c.width)return null;
    const dx=(event.clientX-c.left)*viewport.width/c.width-viewport.left;
    const dy=(event.clientY-c.top)*viewport.height/c.height-viewport.top;
    if(dx<0||dx>w||dy<0||dy>h)return null;
    return {a:x[0]+(x[1]-x[0])*dx/w,h:y[1]-(y[1]-y[0])*dy/h};
  }
  function read() {
    get('base').textContent=fmt(selected,7);
    if(!probe){get('readout').textContent='Move within the plot to read a value.';return;}
    const {a,h}=probe,v=sample(a,h,kfield());
    get('readout').textContent='a = '+fmt(a,6)+'   ·   h = '+fmt(h,6)+'   ·   '+(comp==='re'?'Re':'Im')+' T '+
      (Number.isFinite(v)?'≈ '+(comp==='im'?signed(v):fmt(v,6)):v===Infinity?'exceeds the numeric range':'unresolved here');
  }
  function legend() {
    const list=get('levels');list.replaceChildren();
    levels[comp].forEach((z,i)=>{
      const b=document.createElement('button');b.type='button';b.textContent=fmt(z);b.style.setProperty('--pm-line',palettes[comp][i]);
      b.setAttribute('aria-label','Highlight contour '+z);b.setAttribute('aria-pressed',String(activeLevel===i));
      b.addEventListener('click',()=>{activeLevel=activeLevel===i?null:i;legend();draw();});list.append(b);
    });
  }
  // Joining edge crossings in traversal order alone fails for saddles.
  // For four crossings the determinant of the corner deviations is the
  // bilinear asymptotic decider. In the exact saddle case the two branches cross.
  function pathsFor(charts,p) {
    const k=kfield(), thresholds=levels[comp].map(v=>Math.fround(Math.asinh(v)));
    const paths=thresholds.map(()=>new Path2D()), visibleMin=p.x[0], visibleMax=p.x[1];
    for(const run of charts) for(let i=0;i<run.x.length-1;i++){
      const a=run.x[i], b=run.x[i+1];if(b<visibleMin||a>visibleMax)continue;
      const xs=[p.px(a),p.px(b),p.px(b),p.px(a)],v=run.values;
      for(let j=0;j<intervals;j++){
        if(!(run.valid[i*intervals+j] & (1<<k)))continue;
        const h=h0+j*dh;if(h+dh<p.y[0]||h>p.y[1])continue;
        const ys=[p.py(h),p.py(h),p.py(h+dh),p.py(h+dh)];
        const e=offset(i,j,k),f=e+2*(intervals+1),w=[v[e],v[f],v[f+2],v[e+2]];
        const min=Math.min(...w),max=Math.max(...w);
        if(min===max)continue;
        thresholds.forEach((level,idx)=>{
          if(level<min||level>max)return;
          const pts=[];
          for(let d=0;d<4;d++){
            const t=(d+1)%4;if((w[d]>=level)===(w[t]>=level))continue;
            const q=(level-w[d])/(w[t]-w[d]);
            pts.push([xs[d]+q*(xs[t]-xs[d]),ys[d]+q*(ys[t]-ys[d])]);
          }
          function join(first,last){const u=pts[first],w=pts[last];paths[idx].moveTo(u[0],u[1]);paths[idx].lineTo(w[0],w[1]);}
          if(pts.length===2) join(0,1);
          if(pts.length===4){
            const d=(w[0]-level)*(w[2]-level)-(w[1]-level)*(w[3]-level);
            if(d===0){join(0,2);join(1,3);}
            else if(d>0){join(0,1);join(2,3);}
            else{join(0,3);join(1,2);}
          }
        });
      }
    }
    return paths;
  }
  async function render(request) {
    prep();
    const rect=canvas.getBoundingClientRect();
    const width=Math.max(240,Math.round(rect.width)),height=Math.max(225,Math.round(rect.height));
    viewport.width=width;viewport.height=height;viewport.left=width<430?43:52;
    const ratio=Math.min(window.devicePixelRatio||1,2);
    canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);
    const p=projection(),nx=Math.ceil(p.w),ny=Math.ceil(p.h), k=kfield();
    const layer=document.createElement('canvas');layer.width=nx;layer.height=ny;
    const ctx=layer.getContext('2d');const pixels=ctx.createImageData(nx,ny);
    const cols=Array.from({length:nx},(_,i)=>columnAt(p.x[0]+(i+.5)*(p.x[1]-p.x[0])/nx));
    const zmin=Math.asinh(levels[comp][0]),zmax=Math.asinh(levels[comp].at(-1)),colors=colorbars[comp];
    for(let y=0;y<ny;y++){
      const {j,t}=rowAt(p.y[1]-(y+.5)*(p.y[1]-p.y[0])/ny);
      for(let x=0;x<nx;x++){
        const z=cols[x]?interpolation(cols[x],j,t,k):NaN;
        const b=4*(y*nx+x),idx=Math.round(255*escapeRange((z-zmin)/(zmax-zmin)));
        const color=colors[idx]; // Undefined when NaN; all color channels stay zero.
        if(color){pixels.data[b]=color[0];pixels.data[b+1]=color[1];pixels.data[b+2]=color[2];}
        pixels.data[b+3]=255;
      }
      if((y%40)===39 && performance.now()-render.lastYield>cadence) {
        await turns();if(request!==serial)return;render.lastYield=performance.now();
      }
    }
    ctx.putImageData(pixels,0,0);
    if(request!==serial)return;
    currentPaint={layer,paths:pathsFor(runs,p),p,ratio};ready=true; draw();read();
    get('status').textContent=(comp==='im'?'Imaginary':'Real')+' part · select a contour value to highlight its line.';
  }
  function schedule() {
    const request=++serial;ready=false;currentPaint=null;
    get('status').textContent='Drawing contours…';
    if(!activated)return;
    if(frame)cancelAnimationFrame(frame);
    frame=requestAnimationFrame(()=>{frame=0;render.lastYield=performance.now();render(request);});
  }
  function draw() {
    if(!ready||!currentPaint)return;
    const {layer,paths,p,ratio}=currentPaint, v=viewport;
    board.setTransform(ratio,0,0,ratio,0,0);
    board.fillStyle='#000';board.fillRect(0,0,v.width,v.height);
    board.drawImage(layer,v.left,v.top,p.w,p.h);
    board.save();board.beginPath();board.rect(v.left,v.top,p.w,p.h);board.clip();
    const xs=rawTicks(...p.x,v.width>500?7:4),ys=rawTicks(...p.y,5);
    board.strokeStyle='#ffffff33';board.lineWidth=.65;board.beginPath();
    for(const a of xs){const x=p.px(a);board.moveTo(x,v.top);board.lineTo(x,v.top+p.h);}
    for(const h of ys){const y=p.py(h);board.moveTo(v.left,y);board.lineTo(v.left+p.w,y);}board.stroke();
    paths.forEach((path,i)=>{
      board.strokeStyle=palettes[comp][i];board.lineWidth=activeLevel===i?2.8:1.2;
      board.globalAlpha=(activeLevel===null||activeLevel===i) ? .94 : .17;board.stroke(path);
    });
    board.globalAlpha=1;
    if(selected>=p.x[0]&&selected<=p.x[1]){
      const x=p.px(selected);board.strokeStyle='#fff';board.lineWidth=1.5;board.setLineDash([5,4]);
      board.beginPath();board.moveTo(x,v.top);board.lineTo(x,v.top+p.h);board.stroke();board.setLineDash([]);
    }
    if(probe&&probe.a>=p.x[0]&&probe.a<=p.x[1]&&probe.h>=p.y[0]&&probe.h<=p.y[1]){
      board.beginPath();board.arc(p.px(probe.a),p.py(probe.h),4,0,2*Math.PI);board.fillStyle='#000';board.fill();board.strokeStyle='#fff';board.lineWidth=2;board.stroke();
    }
    board.restore();board.strokeStyle='#aaa';board.lineWidth=1;board.strokeRect(v.left,v.top,p.w,p.h);
    board.font='12px system-ui,sans-serif';board.fillStyle='#fff';board.textAlign='center';
    for(const a of xs)board.fillText(fmt(a),p.px(a),v.top+p.h+15);
    board.textAlign='right';for(const h of ys)board.fillText(fmt(h),v.left-7,p.py(h)+4);
    board.font='500 13px system-ui,sans-serif';board.textAlign='center';
    board.fillText('Real base a',v.left+p.w/2,v.height-6);
    board.save();board.translate(v.width<430?11:14,v.top+p.h/2);board.rotate(-Math.PI/2);board.fillText('Real height h',0,0);board.restore();
  }
  selectView.addEventListener('change',()=>{viewKey=selectView.value;probe=null;schedule();read();});
  get('component').addEventListener('change',()=>{
    comp=get('component').value;activeLevel=null;legend();schedule();read();
    window.dispatchEvent(new CustomEvent('atlas:real-slice',{detail:{base:selected,component:comp,source:'contours'}}));
  });
  window.addEventListener('atlas:real-slice',e=>{
    const d=e.detail||{};if(d.source==='contours')return;
    if(Number.isFinite(d.base)&&d.base!==0) {
      selected=d.base;
      if((selected<0 && viewKey!=='negative') || (selected>0 && viewKey==='negative')){
        viewKey=selected<0?'negative':'all';selectView.value=viewKey;probe=null;schedule();
      }
    }
    if(Number.isFinite(d.height))probe={a:selected,h:d.height};
    if(['re','im'].includes(d.component)&&d.component!==comp){
      comp=d.component;get('component').value=comp;activeLevel=null;legend();schedule();
    }
    read();draw();
  });
  canvas.addEventListener('focus',()=>{get('readout').setAttribute('aria-live','polite');});
  canvas.addEventListener('blur',()=>{get('readout').setAttribute('aria-live','off');});
  canvas.addEventListener('pointermove',e=>{if(e.pointerType==='touch')return;const point=pointAt(e);if(point){probe=point;read();draw();}});
  canvas.addEventListener('click',e=>{const point=pointAt(e);if(point)select(point.a,point.h);});
  canvas.addEventListener('keydown',e=>{
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Enter',' '].includes(e.key))return;
    e.preventDefault();const p=projection(),clamp=(x,r)=>Math.max(r[0],Math.min(r[1],x));
    if(!probe)probe={a:clamp(selected,p.x),h:clamp(1,p.y)};
    if(e.key==='Enter'||e.key===' '){select(probe.a,probe.h);return;}
    const step=e.shiftKey?10:1, dx=step*(p.x[1]-p.x[0])/150,dy=step*(p.y[1]-p.y[0])/100;
    probe.a=clamp(probe.a+(e.key==='ArrowRight'?dx:e.key==='ArrowLeft'?-dx:0),p.x);
    probe.h=clamp(probe.h+(e.key==='ArrowUp'?dy:e.key==='ArrowDown'?-dy:0),p.y);read();draw();
  });
  if(typeof ResizeObserver==='function')new ResizeObserver(()=>{if(activated)schedule();}).observe(canvas);
  else window.addEventListener('resize',()=>{if(activated)schedule();});
  function activate(){if(activated)return;activated=true;schedule();}
  if(typeof IntersectionObserver==='function'){
    const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){observer.disconnect();activate();}},{rootMargin:'350px'});
    observer.observe(root);
  } else activate();
  legend();read();
})();
