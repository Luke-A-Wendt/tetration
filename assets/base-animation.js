/* Advance one base only after the explorer has finished the preceding frame. */
(() => {
  'use strict';
  const explorer = document.getElementById('explorer');
  const api = window.TetrationExplorer;
  if (!explorer || !api || explorer.querySelector('#base-animation')) return;

  const panel = document.createElement('section');
  panel.id = 'base-animation';
  panel.className = 'txanimation';
  panel.setAttribute('aria-label','Base animation');
  panel.innerHTML = `
    <div class="txanim-row">
      <h3>Animation</h3>
      <select data-anim="path" aria-label="Animation path">
        <option value="real">Real sweep</option><option value="imag">Imaginary sweep</option><option value="circle">Circle</option>
      </select>
      <button type="button" data-anim="play" aria-pressed="false">Play</button>
      <input data-anim="position" type="range" min="0" max="1000" step="1" value="0" aria-label="Animation position">
      <select data-anim="speed" aria-label="Playback speed">
        <option value="0.25">¼×</option><option value="0.5">½×</option><option value="1" selected>1×</option><option value="2">2×</option><option value="4">4×</option>
      </select>
      <button type="button" data-anim="settings" aria-expanded="false" aria-controls="tx-path-settings">Path settings</button>
    </div>
    <div class="txanim-config" id="tx-path-settings" hidden>
      <label data-param="lower"><span>Lower a</span><input data-anim="lo" type="number" step="any" value="1.05"></label>
      <label data-param="upper"><span>Upper a</span><input data-anim="hi" type="number" step="any" value="1.42"></label>
      <label data-param="center" hidden>Real center<input data-anim="center" type="number" step="any" value="2.718281828459045"></label>
      <label data-param="radius" hidden>Radius<input data-anim="radius" type="number" min="0" step="any" value="0.15"></label>
      <label class="txanim-loop"><input data-anim="loop" type="checkbox" checked> Repeat</label>
      <span data-anim="geometry"></span>
    </div>
    <p data-anim="status" class="txanim-status" role="status"></p>`;
  explorer.querySelector('.txbaseform').after(panel);
  const quick = document.createElement('button');
  quick.type = 'button';
  quick.className = 'txanim-quick';
  quick.setAttribute('aria-controls','base-animation');
  const quickMessage = document.createElement('span');
  quickMessage.id = 'txanim-quick-message';
  quickMessage.hidden = true;
  quick.setAttribute('aria-describedby',quickMessage.id);
  explorer.querySelector('.tx-view-tools').append(quick);
  explorer.querySelector('#tx-plot-toolbar').append(quickMessage);
  quick.setAttribute('title','Animate λ · Choose a path in Settings');
  const css = document.createElement('style');
  css.textContent = `
#explorer .txanim-quick {min-height:34px;white-space:nowrap}
#explorer #txanim-quick-message {flex-basis:100%;color:#ddd;font:13px/1.45 system-ui,sans-serif}
#explorer .txanimation{border:1px solid #424242;background:#000;border-radius:8px;margin:0 0 12px;padding:10px 15px;min-width:0;container-type:inline-size}
#explorer .txanim-row{display:grid;grid-template-columns:auto minmax(7.6em,auto) auto minmax(70px,1fr) auto auto;align-items:center;gap:9px}
#explorer .txanim-row h3{font:650 14px/1.3 system-ui,sans-serif;letter-spacing:0;color:#fff;margin:0 4px 0 0}
#explorer .txanim-row select,#explorer .txanim-row button{min-width:0;min-height:34px}
#explorer [data-anim=play]{min-width:5.4em;border-color:#eee;background:#eee;color:#111;font-weight:650}
#explorer [data-anim=play]::before{content:'▶';display:inline-block;margin-right:.45em;font-size:.78em}
#explorer [data-anim=play][aria-pressed=true]::before{content:'Ⅱ'}
#explorer [data-anim=position]{width:100%;min-width:0;margin:0;accent-color:white;cursor:pointer;height:30px}
#explorer .txanim-config{display:flex;align-items:center;flex-wrap:wrap;gap:.6em 1em;margin-top:10px;padding-top:10px;border-top:1px solid #383838}
#explorer .txanim-config label{display:grid;gap:2px;color:#dcdcdc;font:550 12px/1.4 system-ui,sans-serif}
#explorer .txanim-config input[type=number]{width:10.5em;max-width:100%}
#explorer label.txanim-loop{display:flex;align-items:center;gap:6px;color:#eee;align-self:end;min-height:32px}
#explorer [data-anim=geometry]{font:13px/1.4 system-ui,sans-serif;color:#ccc}
#explorer .txanim-status{margin:5px 0 0;font:13px/1.45 system-ui,sans-serif;color:#ddd}
#explorer .txanim-status:empty{display:none}
@container(max-width:620px){#explorer .txanim-row{grid-template-columns:auto minmax(0,1fr) auto;gap:6px 8px}#explorer .txanim-row h3{grid-area:1/1}#explorer [data-anim=play]{grid-area:1/2;justify-self:start}#explorer [data-anim=settings]{grid-area:1/3;justify-self:end}#explorer [data-anim=path]{grid-area:2/1}#explorer [data-anim=position]{grid-area:2/2;width:100%}#explorer [data-anim=speed]{grid-area:2/3;justify-self:end}}
@container(max-width:370px){#explorer .txanim-config{gap:8px}#explorer .txanim-config label{max-width:47%}#explorer [data-anim=settings]{padding:5px 6px}}
`;
  document.head.append(css);
  const control = key => panel.querySelector('[data-anim="'+key+'"]');
  const lower=control('lo'), upper=control('hi'), position=control('position');
  const pathMode=control('path'), center=control('center'), radius=control('radius');
  const speed=control('speed'), loop=control('loop'), play=control('play'), status=control('status');
  const settings=control('settings'), config=panel.querySelector('#tx-path-settings');
  const frames=80, minInterval=100;
  const bounds={real:['1.05','1.42'],imag:['-0.25','0.25']};
  let mode='real', playing=false, fraction=0, direction=1, completed=false;
  let generation=0, timer=null, active=null;
  let publishedPath;

  function format(x) {
    return String(Number(x.toPrecision(7))).replace('-', '−');
  }
  function readPath() {
    if(mode==='circle'){
      const c=center.valueAsNumber, r=radius.valueAsNumber;
      if(!Number.isFinite(c)||!(r>0)||!Number.isFinite(Math.abs(c)+r))
        throw Error('Choose a finite real center and a positive radius with finite endpoints.');
      if(Math.abs(c)===r)throw Error('The circle passes through λ = 0. Change its center or radius.');
      return {mode,center:c,radius:r};
    }
    const lo=lower.valueAsNumber, hi=upper.valueAsNumber;
    const view=api.getView(), fixed=mode==='real' ? view.baseIm : view.base;
    if(!Number.isFinite(lo)||!Number.isFinite(hi)||lo>=hi)
      throw Error('Enter finite path bounds with the lower value below the upper.');
    if(fixed===0 && lo<=0 && hi>=0)
      throw Error('The path crosses λ = 0. Adjust the bounds or the fixed component.');
    return {mode,lo,hi,fixed};
  }
  function currentPath() {
    try { return Object.freeze(readPath()); }
    catch { return null; }
  }
  window.TetrationAnimation=Object.freeze({getPath:currentPath});

  // Both base-plane maps draw the same validated geometry as the frame solver.
  // A base moving along a sweep changes its position but leaves its path fixed.
  function publishPath(path) {
    if(path===publishedPath || (path && publishedPath &&
        path.mode===publishedPath.mode && Object.keys(path).every(key=>path[key]===publishedPath[key])))return;
    publishedPath=path;
    explorer.dispatchEvent(new CustomEvent('tetration:path',{bubbles:true,detail:path}));
  }
  function pointAt(path,p){
    if(path.mode==='circle'){
      // Exact cardinal values keep the principal-log choice at the real-axis crossings.
      if(p===0||p===1)return [path.center+path.radius,0];
      if(p===.5)return [path.center-path.radius,0];
      if(p===.25||p===.75)return [path.center,p===.25?path.radius:-path.radius];
      const angle=2*Math.PI*p;
      return [path.center+path.radius*Math.cos(angle),path.radius*Math.sin(angle)];
    }
    const left=(1-p)*path.lo, right=p*path.hi;
    let value=p===0?path.lo:p===1?path.hi:left+right;
    // A crossing reached by interpolation can retain one rounding unit.
    if(p>0 && p<1 && left<0 && right>0 &&
       Math.abs(value)<=2*Number.EPSILON*Math.max(-left,right))value=0;
    return path.mode==='real'?[value,path.fixed]:[path.fixed,value];
  }
  function showPosition() {
    position.value=String(Math.round(fraction*1000));
    const view=api.getView();
    const reachesNegativeAxis=center.valueAsNumber-radius.valueAsNumber<0;
    const circularNote=reachesNegativeAxis?'Counterclockwise. The principal logarithm of λ jumps at negative-real-axis crossings.':'One counterclockwise turn.';
    control('geometry').textContent=mode==='circle'?circularNote:
      mode==='imag'?'Fixed a = '+format(view.base):'Fixed b = '+format(view.baseIm);
    const path=currentPath();
    if(path){
      const [a,b]=pointAt(path,fraction);
      position.setAttribute('aria-valuetext','Real part '+format(a)+', imaginary part '+format(b));
    }else position.removeAttribute('aria-valuetext');
    publishPath(path);
  }
  function publishPosition() {
    const view=api.getView();
    explorer.dispatchEvent(new CustomEvent('tetration:playbackstop',{bubbles:true,
      detail:{base:view.base,baseIm:view.baseIm||0,isAlternate:!!view.isAlternate}}));
  }
  function updatePlaybackControls(error = '') {
    for (const button of [play,quick]) button.setAttribute('aria-pressed',String(playing));
    play.textContent = playing ? 'Pause' : 'Play';
    quick.textContent = playing ? 'Pause λ' : 'Animate λ';
    quick.setAttribute('aria-label',playing?'Pause base animation':'Animate base λ');
    quickMessage.textContent = error;
    quickMessage.hidden = !error;
  }
  function stop(message = '', showAtPlot = false) {
    const hadFrame = playing || active !== null;
    generation++;
    playing = false;
    clearTimeout(timer);
    timer = null;
    if (active) {
      active.abort();
      active = null;
    }
    updatePlaybackControls(showAtPlot ? message : '');
    status.textContent = message;
    if (hadFrame) publishPosition();
  }
  async function frame(path,p,ticket) {
    if (ticket !== generation) return;
    fraction = p;
    showPosition();
    const controller = new AbortController();
    active = controller;
    const start = performance.now();
    const [a,b]=pointAt(path,p);
    let result;
    try {
      result = await api.renderBaseFrame(a,b,{signal:controller.signal});
    } catch (e) {
      if (ticket === generation) stop('Paused. '+(e.message || 'The frame could not be drawn.'), true);
      return;
    }
    if (ticket !== generation) return;
    active = null;
    if (result?.status !== 'rendered') {
      const interrupted = result?.status === 'superseded';
      stop(interrupted ? 'Paused.' : 'Paused at λ = '+format(a)+(b<0?' − ':' + ')+format(Math.abs(b))+'i. '+(result?.reason || 'This frame could not be resolved.'), !interrupted);
      return;
    }
    if (!playing) { publishPosition(); return; }
    if ((p === 1 && direction === 1) || (p === 0 && direction === -1)) {
      if (!loop.checked) {
        completed = true;
        stop('End of sweep.');
        return;
      }
      if(path.mode==='circle')p=0;
      else direction *= -1;
    }
    // Every displayed frame gets a paint opportunity, even after a slow solve.
    // A faster speed advances further in base space at each completed frame.
    timer = setTimeout(() => {
      if (ticket !== generation) return;
      timer = null;
      const step = direction*Number(speed.value)/frames;
      const next = Math.min(1,Math.max(0,Math.round((p+step)*1e12)/1e12));
      frame(path,next,ticket);
    },Math.max(24,minInterval-(performance.now()-start)));
  }
  function startAnimation() {
    if (playing) { stop('Paused.'); return; }
    let path;
    try { path=readPath(); } catch (e) { stop(e.message, true); return; }
    stop();
    if (completed || (fraction === 1 && direction === 1)) { fraction=0; direction=1; }
    if (fraction===0) direction=1;
    completed=false;
    playing=true;
    updatePlaybackControls();
    frame(path,fraction,generation);
  }
  updatePlaybackControls();
  play.addEventListener('click',startAnimation);
  quick.addEventListener('click',startAnimation);
  function scrub(delay) {
    stop();
    completed=false; direction=1;
    fraction=Number(position.value)/1000;
    showPosition();
    let path;
    try { path=readPath(); } catch(e) { stop(e.message); return; }
    const ticket=generation;
    timer=setTimeout(()=>{ timer=null; frame(path,fraction,ticket); },delay);
  }
  position.addEventListener('input',()=>scrub(90));
  position.addEventListener('change',()=>scrub(0));
  function resetPosition() {
    stop();
    completed=false; direction=1; fraction=0;
    showPosition();
  }
  function choosePath(){
    if(mode!=='circle')bounds[mode]=[lower.value,upper.value];
    mode=pathMode.value;
    const circle=mode==='circle';
    for(const name of ['center','radius'])panel.querySelector('[data-param="'+name+'"]').hidden=!circle;
    for(const name of ['lower','upper'])panel.querySelector('[data-param="'+name+'"]').hidden=circle;
    if(!circle){
      [lower.value,upper.value]=bounds[mode];
      const axis=mode==='real'?'a':'b';
      panel.querySelector('[data-param=lower] span').textContent='Lower '+axis;
      panel.querySelector('[data-param=upper] span').textContent='Upper '+axis;
    }
    resetPosition();
  }
  function sharePath(){
    if(!/^https?:$/.test(location.protocol))return;
    const url=new URL(location.href);
    if(mode==='real')url.searchParams.delete('path');else url.searchParams.set('path',mode);
    const parameters=mode==='circle'?{center,radius}:{lo:lower,hi:upper};
    for(const name of ['lo','hi','center','radius']){
      const input=parameters[name];
      if(input && Number.isFinite(input.valueAsNumber))url.searchParams.set(name,input.value);
      else url.searchParams.delete(name);
    }
    if(url.href!==location.href)history.replaceState(null,'',url);
  }
  pathMode.addEventListener('change',()=>{choosePath();sharePath();});
  settings.addEventListener('click',()=>{
    config.hidden=!config.hidden;
    settings.setAttribute('aria-expanded',String(!config.hidden));
  });
  for(const bound of [lower,upper,center,radius]){
    bound.addEventListener('input',resetPosition);
    bound.addEventListener('change',sharePath);
  }
  const query=new URLSearchParams(location.search);
  const requested=query.get('path');
  if(requested==='imag'||requested==='circle'){
    pathMode.value=requested;
    choosePath();
  }
  function sharedNumber(name, input) {
    if (!query.has(name)) return input.valueAsNumber;
    const raw=query.get(name).trim();
    return raw === '' ? NaN : Number(raw);
  }
  if (mode === 'circle') {
    const c=sharedNumber('center',center), r=sharedNumber('radius',radius);
    if (Number.isFinite(Math.abs(c)+r) && r>0 && Math.abs(c)!==r) {
      center.value=String(c); radius.value=String(r);
    }
  } else {
    const lo=sharedNumber('lo',lower), hi=sharedNumber('hi',upper);
    // The shared base, including its held coordinate, is restored by atlas.js.
    // readPath validates crossings of zero against that coordinate before use.
    if (Number.isFinite(lo) && Number.isFinite(hi) && lo<hi) {
      lower.value=String(lo); upper.value=String(hi);
      bounds[mode]=[lower.value,upper.value];
    }
  }
  explorer.querySelector('[data-base-preset]').addEventListener('focusin',()=>{if(playing || active)stop('Paused.');});
  explorer.querySelector('.txbaseform').addEventListener('focusin',()=>{
    if(playing || active)stop('Paused.');
  });
  explorer.addEventListener('tetration:manualbase',resetPosition);
  explorer.addEventListener('tetration:base',event=>{
    if(event.detail?.source!=='animation' && !event.detail?.animated)resetPosition();
    else showPosition();
  });
  document.addEventListener('tetration:viewchange',event=>{
    if(event.detail.view!=='height' && (playing || active || timer!==null))stop('Paused.');
  });
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden && (playing || active || timer!==null))stop('Paused while this page is hidden.');
  });
  window.addEventListener('pagehide',()=>stop());
  showPosition();
})();
