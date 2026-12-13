/* Base-aware, offline plot UI. Load the evaluator and base registry first. */
(() => {
  "use strict";
  // The shared tracer can also run without the interactive controls.
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  function crossing(a,b,t){
    const span=b-a;
    if(span===0)return .5;
    if(Number.isFinite(span))return clamp((t-a)/span,0,1);
    const scale=Math.max(Math.abs(a),Math.abs(b));
    return clamp((t/scale-a/scale)/(b/scale-a/scale),0,1);
  }
  // A canvas dash pattern starts over at every moveTo. Join segments on shared
  // mesh edges so a fine mesh still produces a visible, continuous dash pattern.
  class DashedLevel {
    constructor(){this.nodes=new Map();}
    vertex([x,y,edge]){
      let node=this.nodes.get(edge);
      if(!node){node={x,y,first:null,second:null,seen:false};this.nodes.set(edge,node);}
      return node;
    }
    connect(a,b){
      const left=this.vertex(a),right=this.vertex(b);
      if(left.first)left.second=right;else left.first=right;
      if(right.first)right.second=left;else right.first=left;
    }
    appendTo(path){
      function follow(start){
        let previous=null,point=start;
        path.moveTo(point.x,point.y);
        while(point&&!point.seen){
          point.seen=true;
          const next=point.first===previous?point.second:point.first;
          if(next)path.lineTo(next.x,next.y);
          previous=point;point=next;
        }
      }
      for(const node of this.nodes.values())if(!node.seen&&!node.second)follow(node);
      for(const node of this.nodes.values())if(!node.seen)follow(node);
      this.nodes.clear();
    }
  }
  // One bilinear marching-squares cell, corners clockwise from top left.
  // At each mesh vertex 2k is its outgoing horizontal edge, 2k+1 its vertical edge.
  function traceLevel(path,a,b,c,e,t,x0,y0,sx,sy,k,stride){
    const highA=a>=t,highB=b>=t,highC=c>=t,highE=e>=t;
    const edge=2*k,pts=[];
    if(highA!==highB)pts.push([x0+sx*crossing(a,b,t),y0,edge]);
    if(highB!==highC)pts.push([x0+sx,y0+sy*crossing(b,c,t),edge+3]);
    if(highE!==highC)pts.push([x0+sx*crossing(e,c,t),y0+sy,edge+2*stride]);
    if(highA!==highE)pts.push([x0,y0+sy*crossing(a,e,t),edge+1]);
    if(pts.length===4){
      let A=a-t,B=b-t,C=c-t,E=e-t;
      const scale=Math.max(Math.abs(A),Math.abs(B),Math.abs(C),Math.abs(E));
      A/=scale;B/=scale;C/=scale;E/=scale;
      if(A*C<B*E)pts.push(pts.shift());
    }
    for(let j=1;j<pts.length;j+=2){
      const p=pts[j-1],q=pts[j];
      if(path instanceof DashedLevel)path.connect(p,q);
      else{path.moveTo(p[0],p[1]);path.lineTo(q[0],q[1]);}
    }
  }
  window.TetrationContourPaths = Object.freeze({traceLevel, DashedLevel});
  if(typeof document==="undefined")return;
  const root = document.getElementById("explorer");
  if (!root) return;
  const {styles:style,phaseGradient}=window.AtlasPalettes;
  const lowerBase=window.AtlasBases.lower, upperBase=window.AtlasBases.upper;
  const fixedE=window.Tetration.fixedPoint;
  const pointGroups=[
    ["Tower convergence", [
      ["lower","(e⁻ᵉ, 0)",lowerBase,0], ["one","(1, 0)",1,0],
      ["sqrt2","(√2, 0)",Math.SQRT2,0], ["upper","(exp(1/e), 0)",upperBase,0]
    ]],
    ["Real bases", [
      ["e","(e, 0)",Math.E,0], ["pi","(π, 0)",Math.PI,0], ["half","(½, 0)",.5,0],
      ["two","(2, 0)",2,0], ["ten","(10, 0)",10,0], ["minusOne","(−1, 0)",-1,0]
    ]],
    ["Complex bases", [
      ["i","(0, 1)",0,1], ["minusI","(0, −1)",0,-1],
      ["onePlusI","(1, 1)",1,1], ["oneMinusI","(1, −1)",1,-1]
    ]]
  ];
  const namedPoints=new Map();
  for(const [,points] of pointGroups){
    for(const [id,,a,b] of points)namedPoints.set(id,Object.freeze([a,b]));
  }
  function basePointId(a,b){
    for(const [id,point] of namedPoints){
      if(a===point[0] && b===point[1])return id;
    }
    return "";
  }
  const css = document.createElement("style");
  css.textContent = `
#explorer{--tx-ink:#fff;--tx-teal:#fff;--tx-rule:#555;--tx-paper:#000;--tx-plot:#000;color:var(--tx-ink);font-family:inherit}
#explorer *{box-sizing:border-box}#explorer button,#explorer select,#explorer input{font:inherit}
#explorer .txbar{display:flex;gap:.6em .85em;align-items:end;flex-wrap:wrap;margin:0 0 12px}
#explorer .base-head .point-picker{display:flex;align-items:center;gap:6px;font:550 13px/1.3 system-ui,sans-serif;color:#d4d4d4}
#explorer .txbar label,#explorer .txfield{display:grid;gap:4px;font-size:12px;font-weight:600;line-height:1.3;letter-spacing:0}
#explorer select,#explorer input[type=number]{background:#000;border:1px solid #555;color:var(--tx-ink);padding:6px 9px;border-radius:5px;min-height:34px;max-width:100%;font-size:14px;font-weight:500}
#explorer button{color:var(--tx-ink);background:#000;border:1px solid #555;border-radius:5px;padding:6px 10px;min-height:34px;font-size:13px;font-weight:600;line-height:1.1;cursor:pointer}
#explorer button:hover,#explorer summary:hover{background:#000}#explorer :focus-visible{outline:3px solid #fff;outline-offset:2px}
#explorer .txnav{display:flex;align-items:center;gap:4px;margin-left:auto}
#explorer .txnav button[data-act="in"],#explorer .txnav button[data-act="out"]{font-size:19px;width:34px;padding:3px}
#explorer .txsettings{margin:0 0 12px;font-size:13px}#explorer .txsettings summary{cursor:pointer;width:fit-content;color:var(--tx-teal);font-weight:650;padding:3px 5px;border-radius:4px}
#explorer .txopts{display:flex;align-items:end;flex-wrap:wrap;gap:10px 19px;margin:8px 0 0;padding:12px 14px;background:#000;border-radius:5px}
#explorer .txbar label{min-width:0}#explorer .txbar select,#explorer .txbar input{width:100%}#explorer [data-wrap=customCutoff]{max-width:8rem}
#explorer .txcheck{align-self:center;display:flex;gap:6px;align-items:center;font-size:14px}#explorer input[type=checkbox]{accent-color:var(--tx-teal)}
#explorer .txstage{display:grid;grid-template-columns:minmax(0,1fr);border-radius:6px;overflow:hidden;background:var(--tx-plot)}
#explorer .txstage.txpair{grid-template-columns:repeat(2,minmax(0,1fr));gap:1px;background:#000}
#explorer .txpanel{position:relative;min-width:0;height:clamp(350px,56vw,660px);background:var(--tx-plot);overflow:hidden}
#explorer .txpair .txpanel{height:clamp(300px,42vw,520px)}
#explorer .txpanel[hidden],#explorer [hidden]{display:none!important}
#explorer .txbase,#explorer .txoverlay{position:absolute;inset:0;width:100%;height:100%;display:block}
#explorer .txoverlay{touch-action:none;cursor:crosshair}#explorer .txoverlay:active{cursor:grabbing}
#explorer.txmono .txpanel{background:#000}#explorer.txmono .txcap{color:#fff}#explorer .txcap{position:absolute;left:12px;top:9px;font-size:10px;letter-spacing:.1em;font-weight:bold;text-transform:uppercase;color:#fff;pointer-events:none}
#explorer .txlegend{display:flex;align-items:center;flex-wrap:wrap;gap:7px 18px;margin:10px 0;font-size:12px;color:#fff;line-height:1.45}
#explorer .txlegend span{display:inline-flex;gap:6px;align-items:center}
#explorer .txchip{width:19px;height:9px;border-radius:2px;display:inline-block;box-shadow:inset 0 0 0 1px #555}#explorer .txgradient{width:72px}
#explorer .txlegend .txphase-key{gap:8px}
#explorer .txlegend .txphase-scale{width:144px;display:grid;grid-template-columns:1fr 1fr 1fr;line-height:1.1;gap:3px 0}
#explorer .txphase-scale i{grid-column:1/-1;border-radius:3px;height:10px;box-shadow:inset 0 0 0 1px #555}
#explorer .txphase-scale small{font-size:11px}#explorer .txphase-scale small:nth-child(3){text-align:center}#explorer .txphase-scale small:last-child{text-align:right}
#explorer .txread{display:flex;align-items:baseline;flex-wrap:wrap;gap:4px 20px;border-top:1px solid var(--tx-rule);padding-top:10px;font:14px/1.5 ui-monospace,SFMono-Regular,Consolas,monospace}
#explorer .txread strong{font-family:inherit;font-weight:650}#explorer .txhint{color:#fff;font-size:12px;line-height:1.4}
#explorer .txhint{margin:5px 0 0}
#explorer .txbaseform{padding:15px 18px 12px;background:#000;border:1px solid #555;border-radius:6px;margin:0 0 16px}
#explorer .txbasefields{display:flex;gap:10px 14px;align-items:end;flex-wrap:wrap}
#explorer .txbasefields label,#explorer .txorbit label{display:grid;gap:4px;font-size:.89rem;font-weight:620}
#explorer .txbasefields button{background:#000;color:#fff;border-color:#555}
#explorer .txbasenote,#explorer .txbase-complex,#explorer .txbase-range{margin:9px 0 0;line-height:1.45;font-size:.89rem}#explorer .txbase-range a{color:#fff}
#explorer .txbase-error{color:#fff;margin:6px 0 0}
#explorer .txorbit{background:#000;color:#fff;padding:16px 18px;border-radius:6px}
#explorer .txorbit header{display:flex;gap:12px;justify-content:space-between;align-items:start;flex-wrap:wrap}
#explorer .txorbit h3{margin:0;color:#fff;font-size:1.34rem}
#explorer .txorbit p{margin:6px 0;color:#fff;font-size:.88rem;line-height:1.5}
#explorer .txorbit svg{width:100%;height:auto;display:block;max-height:370px}
#explorer .txflat{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);padding:10px 14px;border-radius:4px;background:#000;color:#fff;max-width:80%;pointer-events:none;text-align:center;font-size:14px}
@media(max-width:550px){#explorer .txbasefields{gap:8px}#explorer .txbaseform{padding:12px}#explorer .txorbit{padding:14px 10px}}
#explorer:fullscreen{background:var(--tx-paper);padding:12px;overflow:auto}#explorer:fullscreen .txpanel{height:calc(100vh - 190px)}
@media(max-width:660px){#explorer .txstage.txpair{grid-template-columns:minmax(0,1fr)}#explorer .txpair .txpanel{height:335px}#explorer .txnav{margin-left:0}#explorer .txpanel{height:380px}#explorer .txbar{gap:6px 8px}#explorer.txmono .txpanel{background:#000}#explorer.txmono .txcap{color:#fff}#explorer .txcap{font-size:9px}#explorer .txread{gap:3px 12px}#explorer:fullscreen .txpair .txpanel{height:45vh}}
`;
  css.textContent+=`
@media(max-width:660px){
  #explorer .txbar{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-items:end;gap:7px}
  #explorer .txnav{grid-column:1/-1;justify-content:flex-end;gap:6px}
  #explorer .txnav button{min-height:36px}
  #explorer .txopts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;padding:9px 0}
  #explorer .txopts label{min-width:0}
}`;
  document.head.appendChild(css);
  root.innerHTML = `
<div class="tx-plot-toolbar plot-tools" id="tx-plot-toolbar" tabindex="-1">
  <div class="select-line">
    <button class="picker-toggle" id="change-base" title="Change base" type="button" aria-expanded="false" aria-controls="base-selector"><span class="visually-hidden">Change base</span><output id="fixed-base">λ = e</output></button>
  </div>
  <div class="mode-line">
  <label><select data-ctl="mode" aria-label="Height plane plot mode">
    <option value="contours">Cartesian contours</option><option value="phase-contours">Phase contours</option><option value="magnitude-contours">Magnitude contours</option>
    <option value="domain">Domain coloring</option>
    <option value="grid">Mapped grid</option><option value="phase">Phase shading</option><option value="modulus">Magnitude shading</option>
  </select></label>
  <button type="button" id="tx-settings-toggle" aria-label="Plot settings" title="Plot settings" aria-controls="tx-controls" aria-expanded="false">Settings</button>
    <div class="tx-view-tools"></div>
  </div>
  <div class="guide-slot"></div>
</div>
<div id="tx-controls" role="region" aria-label="Explorer settings" hidden>
<form class="txbaseform" aria-label="Complex base">
  <div class="base-head">
    <h3>Base <span class="base-equation">λ = a + bi</span></h3>
    <div class="base-actions">
      <button type="button" class="base-options" aria-expanded="false" aria-controls="base-options-panel">Bounds &amp; branch</button>
    </div>
  </div>
  <div class="txbasefields">
    <label>Real part<input data-base-value type="number" step="any" required aria-label="Exact real part of λ" value="2.718281828459045"></label>
    <label>Imaginary part<input data-base-im type="number" step="any" required aria-label="Exact imaginary part of λ" value="0"></label>
  </div>
  <div id="base-options-panel" hidden>
    <div class="base-bounds"></div>
    <label data-branch-field>Height branch<select data-height-branch aria-label="Height branch"><option value="default">Default for this base</option><option value="alternate">Repelling alternative</option></select></label>
    <p class="txbasenote" aria-live="polite"></p>
    <p class="txbase-range">Integer towers converge for e⁻ᵉ ≤ a ≤ exp(1/e) on the positive real axis. <a href="math.html#base-convergence" target="_blank" rel="noopener">Real convergence</a></p>
    <p class="txbase-complex" hidden><a href="math.html#base-continuity" target="_blank" rel="noopener">Base continuity</a> · <a href="math.html#complex-base-chart" target="_blank" rel="noopener">Branch choice</a></p>
    <p class="base-boundary-help">Slider labels mark fixed coordinates. Diamonds show where the current slice meets the <a href="math.html#complex-tower-limits" target="_blank" rel="noopener">neutral fixed-point curve</a>. Negative real bases use the principal logarithm with argument +π.</p>
  </div>
  <p class="txbase-error" role="alert" hidden></p>
</form>
<div class="txbar tx-sampling-controls">
  <label data-wrap="gridtype" hidden>Source grid<select data-ctl="gridtype"><option value="rect">Rectangular</option><option value="polar">Polar</option></select></label>
  <label>Resolution<select data-ctl="quality"><option value="fast">Draft</option><option value="standard" selected>Standard</option><option value="fine">Fine</option></select></label>
  <label data-wrap="sampling">Sampling<select data-ctl="sampling"><option value="viewport">Viewport</option><option value="50">50 cells / unit</option><option value="150">150 cells / unit</option><option value="300">300 cells / unit</option></select></label>
  <label data-wrap="tracing" hidden>Tracing<select data-ctl="tracing"><option value="adaptive">Adaptive</option><option value="uniform">Uniform</option></select></label>
  <label data-wrap="cutoff">|T| cutoff<select data-ctl="cutoff"><option value="auto">Auto</option><option value="off">Off</option><option value="16">16</option><option value="65">65</option><option value="256">256</option><option value="1024">1,024</option><option value="custom">Custom…</option></select></label>
  <label data-wrap="customCutoff" hidden>Maximum |T|<input type="number" data-ctl="customCutoff" value="65" min="1e-300" max="1e300" step="any" required></label>
</div>
<div class="bfv-tools" data-contour-tools>
  <label class="bfv-mask-toggle" title="Add closer contour levels when the visible output range is narrow"><input type="checkbox" data-ctl="autoLevels" checked> Fit levels to view</label>
  <label class="bfv-mask-toggle"><input type="checkbox" data-ctl="showMask" checked> Shade unresolved regions</label>
  <a href="math.html#precision" target="_blank" rel="noopener" data-precision-help hidden>Why gray?</a>
</div>
<details class="txsettings"><summary>Levels &amp; overlays</summary><div class="txopts">
  <label class="txfield" data-wrap="spacing">Contour interval<select data-ctl="spacing"><option value=".1" selected>0.1 · reference</option><option value=".25">0.25</option><option value=".5">0.5</option><option value="1">1</option><option value="2">2</option></select></label>
  <label class="txfield" data-wrap="angles" hidden>Angles around one turn<select data-ctl="angles"><option value="4">4 · 90° apart</option><option value="8">8 · 45° apart</option><option value="12" selected>12 · 30° apart</option><option value="24">24 · 15° apart</option></select></label>
  <label class="txfield" data-wrap="ratio" hidden>Magnitude ratio<select data-ctl="ratio"><option value="1.4142135623730951">√2</option><option value="2" selected>2</option><option value="10">10</option></select></label>
  <label class="txfield" data-wrap="family">Contour families<select data-ctl="family"><option value="both">Real and imaginary</option><option value="real">Real only</option><option value="imag">Imaginary only</option></select></label>
  <label class="txfield" data-wrap="density" hidden>Grid density<select data-ctl="density"><option value="8">8 divisions</option><option value="16" selected>16 divisions</option><option value="32">32 divisions</option></select></label>
  <label class="txfield" title="Maximum unwrapped phase variation in cells where the evaluator can test winding.">Phase-change limit<select data-ctl="phaseLimit"><option value="2.2">2.2 rad · standard</option><option value="1.1">1.1 rad · strict</option><option value="0.55">0.55 rad · finer check</option></select></label>
  <label class="txcheck"><input type="checkbox" data-ctl="axes" checked>Axes</label>
  <label class="txcheck"><input type="checkbox" data-ctl="markers" checked>Landmarks</label>
  <label class="txcheck"><input type="checkbox" data-ctl="cut" checked>Branch cut</label>
</div></details>
</div>
<div id="height-map" class="tx-linked-plots"><aside class="base-map-side" aria-label="Select a complex base"><div id="base-selector"><div data-base-map="explorer"></div>
<label class="point-picker"><span>Preset</span><select data-base-preset aria-label="Select a base point">
        <option value="">Custom…</option>
        ${pointGroups.map(([group,points])=>`<optgroup label="${group}">${points.map(([id,label])=>`<option value="${id}" ${id==="e"?"selected":""}>${label}</option>`).join("")}</optgroup>`).join("")}
      </select></label></div></aside><div class="tx-height-view">
<div class="tx-plane-head"><div class="tx-plane-title"><h3>Height plane <i>z</i></h3><span class="tx-chart-name"></span></div><div class="txnav"><button data-act="out" title="Zoom out" aria-label="Zoom out">−</button><button data-act="in" title="Zoom in" aria-label="Zoom in">+</button><button data-act="reset" title="Reset this plot’s view">Reset</button><button data-act="full" title="Expand plot" aria-label="Expand plot"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M2 6V2h4m4 0h4v4m0 4v4h-4m-4 0H2v-4"/></svg></button></div></div>
<p class="tx-mode-reading visually-hidden" id="tx-mode-reading"></p>
<div class="txstage">
  <div class="txpanel" data-panel="z"><canvas class="txbase" aria-hidden="true"></canvas><canvas class="txoverlay" tabindex="0" role="img" aria-describedby="tx-mode-reading tx-plot-key" aria-label="Tetration plot in the height plane. Arrow keys pan, plus and minus zoom."></canvas><div class="txcap" data-grid-label hidden>Source grid · z</div><span class="txflat" hidden></span></div>
  <div class="txpanel" data-panel="w" hidden><canvas class="txbase" aria-hidden="true"></canvas><canvas class="txoverlay" tabindex="0" role="img" aria-label="Mapped grid in the output plane. Arrow keys pan, plus and minus zoom."></canvas><div class="txcap">Output plane · w = T(z)</div></div>
</div>
<div class="probe-bar">
  <div class="txread"><strong data-val="input"></strong><span data-val="output"></span></div>
  <button type="button" data-act="fix-height" class="slice-action" title="Use the nearest integer to the real part, from 1 to 100">Base map at nearest n</button>
</div>
<div class="plot-key">
  <div class="txlegend" id="tx-plot-key" role="group" aria-label="Height plot legend"></div>
  <details class="plot-info"><summary>Details</summary>
    <div class="plot-metrics"><span class="tx-interval"></span>
      <span class="txstatus bfv-status" role="status" aria-atomic="true"></span>
    </div>
  </details>
</div>
<p role="alert" class="plot-error" hidden></p>
</div></div>`;
  const $ = selector => root.querySelector(selector);
  const settingsPanel = $('#tx-controls');
  const settingsToggle = $('#tx-settings-toggle');
  for (const item of document.querySelectorAll('#explore .map-shortcuts, #explore .probe-details, #explore .view-jumps')) {
    settingsPanel.append(item);
  }
  settingsToggle.addEventListener('click', () => {
    settingsPanel.hidden = !settingsPanel.hidden;
    settingsToggle.setAttribute('aria-expanded', String(!settingsPanel.hidden));
  });
  const ctr = Object.fromEntries([...root.querySelectorAll("[data-ctl]")].map(el=>[el.dataset.ctl, el]));
  const presetViews={
    winding:[11.1,1.357,.81985,.81985*6.64/8.45],
    resolved:[11.1,1.4,.04,.04*6.64/8.45],
    subnormal:[11.22,1.25,.0015,.0015*6.64/8.45],
    precision:[4.57596023985,.31617103859,.81985026535,.64423736827],
    detail:[4.6,.3,.03,.03*6.64/8.45],
    pinpoint:[4.9432,.35103,.002,.002*6.64/8.45],
    underflow:[4.8,.15,.0006,.0006*6.64/8.45],
    flat:[.4,7,2.5,5/3], overview:[-.175,0,8.45,6.64], branch:[-2.04,0,1.85,1.3],
    growth:[2.64,0,2.4,1.82], limits:[0,0,4.6,14.8]
  };
  const field = {mode:"contours", autoLevels:true, showMask:true, quality:"standard", sampling:"viewport", tracing:"adaptive", cutoff:"auto", customCutoff:65, phaseLimit:2.2, spacing:.1, family:"both", angles:12, ratio:2, density:16, gridtype:"rect"};
  const options = {axes:true,markers:true,cut:true};
  const initialW=[0,0,2*Math.PI,2*Math.PI];
  const precisionViews=["precision","detail","pinpoint","underflow","winding","resolved","subnormal"];
  const pose = v=>({
    x:v[0],y:v[1],w:v[2],h:v[3],overview:v===presetViews.overview,
    exact:["flat",...precisionViews].some(k=>v===presetViews[k])
  });
  const qConfig={
    fast:{rootCells:40,lineSteps:108,depth:5},
    standard:{rootCells:64,lineSteps:208,depth:5},
    fine:{rootCells:128,lineSteps:355,depth:7}
  };
  const panels = ["z","w"].map((key,i)=>{
    const parent=$('[data-panel="'+key+'"]');
    return {parent, key,base:parent.querySelector(".txbase"),overlay:parent.querySelector(".txoverlay"),camera:pose(i?initialW:presetViews.overview),dims:null};
  });
  const Z=panels[0], W=panels[1];
  let sampleCache=null, fieldJob=null, visibleLevels=null, renderedPaths=[], revision=0, renderTimer=0, pendingFrame=0, savedFieldView=pose(presetViews.overview);
  let probe={x:0,y:0},pinned=false,active=Z, drag=null, gesture=null;
  const allPointers=new Map();
  let base=Math.E, baseIm=0, baseInfo=window.AtlasBases.describe(base), evaluator=window.Tetration, generation=0;
  let pendingBase=false, preparation=null, solverMessage="", alternate=false;
  let framePending=null, dragSelection=false;
  const isComplex=()=>baseIm!==0 || base<0;
  const isConstant=()=>base===1 && baseIm===0;
  const math=()=>evaluator;
  const hasCut=()=>baseInfo.cut===true;
  const alternateAvailable=(a,b,info)=>a>0 && !(a===1&&b===0) && !["repelling","complex","repelling-fallback"].includes(info.branch);
  function referenceCutoff(){
    if (isComplex()) return baseInfo.branch==="complex-strip" || (baseInfo.branch==="complex-repelling-matched" && base<lowerBase);
    return base<lowerBase || base>upperBase;
  }
  function magnitudeCutoff(){
    if(field.cutoff==="auto")return referenceCutoff()?65:Infinity;
    if(field.cutoff==="off")return Infinity;
    return field.cutoff==="custom"?field.customCutoff:Number(field.cutoff);
  }
  const checkRawPhase=(x,start)=>evaluator?.continuousRawPhase===true ||
    ((baseInfo.branch==="kneser-e" || baseInfo.branch==="kneser-strip" || (baseInfo.branch==="near-critical-real" && base>upperBase) || baseInfo.branch==="complex-strip") && x>start);
  const cutIntersects=(a,b,c,d)=>evaluator?.crossesCut?.(a,b,c,d)===true;
  const TAU=2*Math.PI;
  const nextFrame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
  function short(x,n=5) {
    if (Number.isNaN(x)) return "undefined";
    if (!Number.isFinite(x)) return x<0?"−∞":"∞";
    if (x===0) return "0";
    let str=(Math.abs(x)<1e-4||Math.abs(x)>=1e6)?x.toExponential(Math.max(n-2,1)):Number(x.toPrecision(n)).toString();
    return str.replace(/-/g,"−").replace("e+","e");
  }
  function complex(x,y,n=5) {
    return y===0?short(x,n):x===0?short(y,n)+"i":short(x,n)+(y<0?" − ":" + ")+short(Math.abs(y),n)+"i";
  }
  function phaseKey(palette,count=0){
    const image=phaseGradient(palette,count);
    return '<span class="txphase-key" aria-label="Phase scale from zero through π to 2π radians"><span>Phase</span><span class="txphase-scale"><i style="background:'+image+'"></i><small>0</small><small>π</small><small>2π</small></span></span>';
  }
  root.classList.add("txmono");
  const wholePlaneInk="#303030";
  function constantLevel(){
    if(field.mode==="phase-contours")return "arg T = 0";
    if(field.mode==="magnitude-contours")return "|T| = 1";
    const levels=[];
    if(field.family!=="imag" && Number.isInteger(1/field.spacing))levels.push("Re T = 1");
    if(field.family!=="real")levels.push("Im T = 0");
    return levels.join(" and ");
  }
  const modeReading={
    contours:"Solid curves join heights with the same real part of the result. Dashed curves join heights with the same imaginary part.",
    "phase-contours":"Each curve joins heights with the same output angle, modulo 2π.",
    "magnitude-contours":"Each curve joins heights with the same output magnitude |w|.",
    domain:"Each shade combines the angle and magnitude of w.",
    phase:"Shading follows the angle of w. Angles θ and −θ share a shade.",
    modulus:"Brightness increases with the logarithm of |w|.",
    grid:"The height grid maps to the curves in the output plane under w = T(z)."
  };
  function legend(){
    const p=style.mono,limit=magnitudeCutoff();
    const scale=visibleLevels?.changed ? '<span>'+visibleLevels.label+'</span>' : '';
    const maskColor=field.showMask?"#1a1a1a":"#000";
    $("[data-contour-tools]").hidden=field.mode==="grid";
    ctr.autoLevels.parentElement.hidden=!isLineMode();
    $("[data-precision-help]").hidden=!field.showMask || !isLineMode() || isConstant();
    const item=(color,txt,wide=false)=>'<span><i class="txchip '+(wide?'txgradient':'')+'" style="background:'+color+'"></i>'+txt+'</span>';
    const line=(label,kind="solid")=>'<span><i aria-hidden="true" class="txline '+kind+'"></i>'+label+'</span>';
    $(".tx-mode-reading").textContent=field.mode==="contours" && field.family!=="both"
      ? (field.family==="real"?"Solid curves join heights with the same real part of the result.":"Dashed curves join heights with the same imaginary part.")
      : modeReading[field.mode];
    $("[data-grid-label]").hidden=field.mode!=="grid";
    let text="",interval="";
    if(field.mode==="contours"){
      if(field.family!=="imag")text+=line("Re w");
      if(field.family!=="real")text+=line("Im w","dashed");
      if(scale)text+=scale;
      else if(field.spacing===.1)interval='<span>Tenths from −11.9 to 11.9 · integers from −32 to 32</span>';
      else interval='<span>Levels '+short(-8*field.spacing)+' to '+short(8*field.spacing)+' in steps of '+short(field.spacing)+'</span>';

    }else if(field.mode==="phase-contours"){
      text+=line("arg w")+line("Quarter turns","heavy");
      if(scale)text+=scale;else interval='<span>'+field.angles+' angles · '+short(360/field.angles)+'° between curves</span>';
    }else if(field.mode==="magnitude-contours"){
      const base=field.ratio===Math.SQRT2?"√2":field.ratio;
      text+=line("|w| < 1","dashed")+line("|w| = 1","heavy")+line("|w| > 1");
      if(scale)text+=scale;else interval='<span>Levels ('+base+')<sup>k</sup>, k = −8…8</span>';
    }else if(field.mode==="grid")text=field.gridtype==="polar"?
      line("Circles · fixed |z|")+line("Rays · fixed arg z","dashed"):
      line("Constant Re z")+line("Constant Im z","dashed");
    else if(field.mode==="modulus"){
      const colors=p.mod.map(c=>"rgb("+c+")");
      text+=item("linear-gradient(to right,"+colors.join(",")+")","|w|　0.01 → 1 → 100",true);
    }else{
      text+=phaseKey(p);
      if(field.mode==="domain")text+='<span>Brightness generally increases with |w| at fixed phase</span>';
    }
    if(evaluator?.crossesCut)text+='<span>Crossings of chart cuts omitted</span>';
    if(options.cut&&hasCut())text+=item("repeating-linear-gradient(90deg,#fff 0 4px,#000 4px 7px)","Branch cut");
    if(isLineMode()){
      const cutoff=field.mode==="contours" && Number.isFinite(limit)?" or |w| ≥ "+short(limit):"";
      text+=item(maskColor,(field.showMask?"":"Black · ")+"Unresolved"+cutoff);
    }else if(field.mode!=="grid")text+=item(maskColor,(field.showMask?"":"Black · ")+"Unresolved");
    if(isConstant()){
      if(isLineMode()){
        const masked=field.mode==="contours" && limit<=1;
        const level=constantLevel();
        text=masked?item(maskColor,"The cutoff masks |T| = 1 everywhere"):
          level?item(wholePlaneInk,level+" throughout the plane"):"<span>The selected levels have empty preimages.</span>";
      }else if(field.mode==="grid")text+='<span>Entire grid image: {1}</span>';
      else text='<span>T(z) = 1 · |T| = 1 · arg T = 0 everywhere</span>';
    }
    if(evaluator?.fallbackReason)text='<span><strong>Repelling chart</strong> · attracting normalization unresolved</span>'+text;
    $(".txlegend").innerHTML=text;
    $(".tx-interval").innerHTML=isConstant()?"":interval;
    if(window.TetrationViews?.getView()==="height"){
      const description=document.getElementById("mode-description");
      if(description)description.textContent=$(".tx-mode-reading").textContent;
    }
    ctr.cut.parentElement.hidden=!hasCut();
    ctr.cutoff.options[0].textContent=referenceCutoff()?"Auto · 65":"Auto · off";
    const mapped=field.mode==="grid";
    $('[data-wrap="sampling"]').hidden=mapped;
    $('[data-wrap="tracing"]').hidden=!mapped;
    $('[data-wrap="customCutoff"]').hidden=field.mode!=="contours"||field.cutoff!=="custom";
    const qualityLabels={fast:"Draft",standard:"Standard",fine:"Fine"};
    for(const option of ctr.quality.options){
      const config=qConfig[option.value];
      const target=option.value==="fast"?"2 px target":option.value==="fine"?"1 px, larger budget":"1 px target";
      option.textContent=qualityLabels[option.value]+" · "+(mapped?config.lineSteps+" steps":target);
    }
    ctr.quality.title=mapped?"Initial steps per parameter interval on each grid line.":"Target cell size for local refinement, in CSS pixels.";
    ctr.sampling.title="Viewport follows the display. A fixed density limits local refinement in height units.";
    ctr.tracing.title="Adaptive tracing subdivides curved intervals. Uniform tracing uses the initial spacing. Both check segment midpoints and omit unresolved segments.";
    for(const k of ["spacing","family","cutoff"])$('[data-wrap="'+k+'"]').hidden=field.mode!=="contours";
    $('[data-wrap="angles"]').hidden=field.mode!=="phase-contours";
    $('[data-wrap="ratio"]').hidden=field.mode!=="magnitude-contours";
    for(const k of ["density","gridtype"])$('[data-wrap="'+k+'"]').hidden=field.mode!=="grid";
  }
  function angleReadout(phase){
    if(!Number.isFinite(phase))return "arg T undefined at zero";
    const degrees=((phase/TAU)%1+1)%1*360;
    // Round before reducing once more so a tiny negative angle prints 0°, never 360°.
    return "arg T ≈ "+short(Number(degrees.toPrecision(6))%360,6)+"°";
  }
  function trustedLogMagnitude(x,y){
    if(!checkRawPhase(x,2.5))return NaN;
    const previous=math().evaluate(x-1,y);
    if(previous.status!=="ok"||!Number.isFinite(previous.re))return NaN;
    const {re:kr,im:ki}=window.AtlasComplexBase.logBase(base,baseIm);
    const candidate=kr*previous.re-ki*previous.im;
    const uncertainty=.003*Math.hypot(kr,ki)*Math.hypot(previous.re,previous.im)+40;
    return Math.abs(candidate)>uncertainty?candidate:NaN;
  }
  function spacingAtProbe(x,y,r){
    // A pointwise estimate and a resolved curve are separate questions.
    // Estimate the directional derivatives of the continuous angle in CSS px.
    if(!isLineMode() || !Z.dims)return "";
    const cart=field.mode==="contours",later=Number.isFinite(r.offsetPhase);
    const key=later?(cart?"offsetPhase":"offsetExponentPhase"):(cart?"unitPhase":"exponentPhase");
    const anchor=later?r.towerLog:0;
    const real=cart && field.family!=="imag" &&
      (visibleLevels?.cartLevels.some(t=>t>0 && Math.log(t)===anchor)??Number.isInteger(Math.exp(anchor)/field.spacing));
    if(cart && !real && field.family==="real")return "";
    if(field.mode==="magnitude-contours"){
      const step=visibleLevels?.logRatio??Math.log(field.ratio),n=Math.round(anchor/step);
      if(n*step!==anchor || n<(visibleLevels?.magFirst??-8) || n>(visibleLevels?.magLast??8))return "";
    }
    const step=real && field.family==="both"?Math.PI/2:Math.PI;
    const h=.025/Z.dims.scale,at=(a,b)=>{
      const p=math().polar(a,b);
      return later && p.towerLog!==anchor ? NaN : p[key];
    };
    const a=at(x+h,y),b=at(x-h,y),c=at(x,y+h),d=at(x,y-h);
    const speed=Math.hypot(a-b,c-d)/.05;
    if(!Number.isFinite(r[key]) || !Number.isFinite(speed) || speed<1e-5 ||
       Math.max(Math.abs(a+b-2*r[key]),Math.abs(c+d-2*r[key]))>.01*speed)return "";
    const pitch=step/speed;
    return (later || pitch<3)?"  ·  spacing ≈ "+short(pitch,2)+" px":"";
  }
  function probeReadout(){
    const {x,y}=probe;
    const inputDigits=window.TetrationLevels.digits(Math.hypot(x,y),Z.dims?10/Z.dims.scale:1,5);
    $('[data-val="input"]').textContent="z = "+complex(x,y,inputDigits);
    if(!math()){
      let label=pendingBase?"Preparing the complex chart…":"Complex value outside the available chart";
      if(y===0 && Number.isInteger(x) && x>=0 && x<=10000){
        const orbit=window.AtlasBases.orbitData(base,baseIm,x).points;
        label=orbit.length===x+1?"T("+x+") ≈ "+complex(orbit[x].re,orbit[x].im,7):"Integer tower outside numerical range";
      }
      $('[data-val="output"]').textContent=label;return;
    }
    const r=math().evaluate(x,y);
    const nearOne=Number.isFinite(r.unitLogAbs) && r.unitLogAbs< -16 && Number.isFinite(r.unitPhase);
    const later=Number.isFinite(r.offsetPhase) && Number.isFinite(r.offsetLogAbs) && r.offsetLogAbs-r.towerLog< -16;
    if(nearOne || later)$('[data-val="input"]').textContent="z = "+complex(x,y,Math.max(11,inputDigits));
    const phaseLines=field.mode==="phase-contours",magnitudeLines=field.mode==="magnitude-contours";
    let value;
    if(r.status==="branch-cut")value="T(z) undefined on this cut";
    else if(r.status==="ok"){
      const digits=window.TetrationLevels.digits(Math.hypot(r.re,r.im),visibleLevels?.spacing,7);
      value="w = T(z) ≈ "+complex(r.re,r.im,digits);
      if(nearOne || later){
        const label=later?"T("+r.towerHeight+")":"1",angle=later?r.offsetPhase:r.unitPhase;
        const size=later?r.offsetLogAbs:r.unitLogAbs;
        value="w = T(z) ≈ "+label+(later?" ≈ "+short(Math.exp(r.towerLog),7):"")+
              "  ·  ln |T − "+label+"| ≈ "+short(size,7)+
              "  ·  arg(T − "+label+") ≈ "+short(Math.atan2(Math.sin(angle),Math.cos(angle)),6)+" rad"+spacingAtProbe(x,y,r);
      }else if(phaseLines||magnitudeLines){
        const p=math().polar(x,y);
        if(p.status==="ok")value+="  ·  "+window.TetrationLevels.polarLabel(p,field.mode,field.ratio,visibleLevels);
      }
    }else{
      const p=math().polar(x,y);
      if(p.status==="ok")value="ln |T| ≈ "+short(p.logAbs,6)+"  ·  "+angleReadout(p.phase);
      else{
        const logMagnitude=magnitudeLines?trustedLogMagnitude(x,y):NaN;
        value=Number.isFinite(logMagnitude)?"ln |T| ≈ "+short(logMagnitude,6):"T(z) outside numerical range";
      }
    }
    $('[data-val="output"]').textContent=value+(pinned?"  · pinned":"");
  }
  function layout(panel){
    const rect=panel.parent.getBoundingClientRect();
    const bw=Math.max(1,Math.round(rect.width)),bh=Math.max(1,Math.round(rect.height));
    let L=bw<440?53:66,T=field.mode==="grid"?31:17,tw=bw-L-18,th=bh-T-49;
    if(tw<=1||th<=1)return false;
    const dpr=Math.min(window.devicePixelRatio||1,2.5);
    for(const c of [panel.base,panel.overlay]){
      const rw=Math.round(bw*dpr),rh=Math.round(bh*dpr);
      if(c.width!==rw||c.height!==rh){c.width=rw;c.height=rh;}
      c.getContext("2d").setTransform(dpr,0,0,dpr,0,0);
    }
    // Use the available width for the overview while preserving equal
    // axis scales. Fixed examples retain their exact reference rectangles.
    const cam=panel.camera;
    const targetHeight=cam.overview?Math.max(.68*cam.h,Math.min(cam.h,cam.w*th/tw)):cam.h;
    const scale=Math.min(tw/cam.w,th/targetHeight);
    if(cam.exact){
      const fitW=cam.w*scale,fitH=cam.h*scale;
      L+=(tw-fitW)/2;T+=(th-fitH)/2;tw=fitW;th=fitH;
    }
    const dx=tw/(2*scale),dy=th/(2*scale);
    panel.dims={bw,bh,L,T,R:L+tw,B:T+th,tw,th,dpr,scale,
      xmin:cam.x-dx,xmax:cam.x+dx,ymin:cam.y-dy,ymax:cam.y+dy};
    return true;
  }
  const px=(d,x)=>d.L+(x-d.xmin)*d.scale, py=(d,y)=>d.T+(d.ymax-y)*d.scale;
  function coord(panel,point){
    const d=panel.dims;
    return {x:d.xmin+(point.x-d.L)/d.scale,y:d.ymax-(point.y-d.T)/d.scale};
  }
  function inPanel(d,x,y){return x>=d.L&&x<=d.R&&y>=d.T&&y<=d.B;}
  function fillBackground(panel,ctx=panel.base.getContext("2d")){
    const d=panel.dims;
    ctx.fillStyle="#000";ctx.fillRect(0,0,d.bw,d.bh);
  }
  function niceStep(span,n){
    const raw=span/n,power=10**Math.floor(Math.log10(raw)),u=raw/power;
    return power*(u>5?10:u>2?5:u>1?2:1);
  }
  function segment(ctx,x1,y1,x2,y2){
    ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);
  }
  function overlay(panel){
    const d=panel.dims;if(!d)return;
    const ctx=panel.overlay.getContext("2d");ctx.clearRect(0,0,d.bw,d.bh);
    // Small plots still need several ticks on each axis. Keep unit
    // labels for integer heights whenever they fit comfortably.
    const span=d.xmax-d.xmin;
    const pitch=span>=5 && span<=16 && Math.abs(d.xmin)<100?31:(d.tw<440?45:55);
    const step=niceStep(span,Math.max(3,d.tw/pitch));
    ctx.font='12px system-ui, sans-serif';ctx.lineWidth=1;ctx.setLineDash([]);
    ctx.strokeStyle="#555";ctx.strokeRect(d.L+.5,d.T+.5,d.tw,d.th);
    if(options.axes){
      ctx.fillStyle="#fff";
      ctx.textAlign="center";ctx.textBaseline="top";ctx.beginPath();
      const real=window.TetrationLevels.axis(d.xmin,d.xmax,step,"Re "+panel.key);
      const imaginary=window.TetrationLevels.axis(d.ymin,d.ymax,step,"Im "+panel.key);
      for(const {value,label} of real.ticks){
        const a=px(d,value);
        segment(ctx,a,d.B,a,d.B+4);ctx.fillText(label,a,d.B+5);
      }
      ctx.textAlign="right";ctx.textBaseline="middle";
      for(const {value,label} of imaginary.ticks){
        const a=py(d,value);
        segment(ctx,d.L-4,a,d.L,a);ctx.fillText(label,d.L-7,a,Math.min(38,d.L-22));
      }
      ctx.stroke();ctx.beginPath();ctx.strokeStyle="#999";ctx.setLineDash([3,5]);
      if(d.xmin<=0&&d.xmax>=0)segment(ctx,px(d,0),d.T,px(d,0),d.B);
      if(d.ymin<=0&&d.ymax>=0)segment(ctx,d.L,py(d,0),d.R,py(d,0));
      ctx.stroke();ctx.setLineDash([]);ctx.fillStyle="#fff";ctx.textBaseline="middle";ctx.textAlign="center";
      ctx.fillText(real.title,d.L+d.tw/2,d.B+35,d.tw);
      ctx.save();ctx.translate(Math.max(9,d.L-49),d.T+d.th/2);ctx.rotate(-Math.PI/2);
      ctx.fillText(imaginary.title,0,0,d.th);ctx.restore();
    }
    ctx.save();ctx.beginPath();ctx.rect(d.L,d.T,d.tw,d.th);ctx.clip();
    if(hasCut()&&options.cut&&panel===Z&&d.xmin<=-2&&d.ymin<=0&&d.ymax>=0){
      const y=py(d,0);ctx.beginPath();ctx.setLineDash([4,4]);ctx.lineWidth=2.2;ctx.strokeStyle="#fff";
      segment(ctx,d.L,y,px(d,Math.min(-2,d.xmax)),y);ctx.stroke();ctx.setLineDash([]);
    }
    const labelBounds=[];
    function marker(x,y,label,delta=1){
      const a=px(d,x),b=py(d,y);
      if(!inPanel(d,a,b))return;
      ctx.setLineDash([]);ctx.beginPath();ctx.arc(a,b,3,0,TAU);
      ctx.lineWidth=1.5;ctx.fillStyle="#000";ctx.fill();ctx.strokeStyle="#fff";ctx.stroke();
      if(!label)return;
      ctx.font="600 11px system-ui, sans-serif";
      const width=ctx.measureText(label).width;
      const right=a+6+width<d.R;
      const labelX=right?a+6:a-6,labelY=Math.max(d.T+8,Math.min(d.B-8,b+delta*11));
      const left=right?labelX:labelX-width;
      const end=left+width;
      if(labelBounds.some(box=>left<box.end+3 && end>box.left-3 && Math.abs(labelY-box.y)<14))return;
      labelBounds.push({left,end,y:labelY});
      ctx.textAlign=right?"left":"right";ctx.textBaseline="middle";
      ctx.lineWidth=3.5;ctx.strokeStyle="#000";ctx.strokeText(label,labelX,labelY);
      ctx.fillStyle="#fff";ctx.fillText(label,labelX,labelY);
    }
    if(options.markers && evaluator){
      if(panel===Z){
        if(hasCut())marker(-2,0,"−2",-1);
        if(hasCut())marker(-1,0,"−1",1);
        marker(0,0,"0",-1);
        for(const height of [1,2,3])marker(height,0,String(height),-1);
      }else{
        if(hasCut())marker(0,0,"0");
        marker(1,0,"1",1);
        if(Math.hypot(base-1,baseIm)*d.scale>23)marker(base,baseIm,base===Math.E&&baseIm===0?"e":"λ",1);
        if(!isConstant() && Number.isFinite(baseInfo.limit))marker(baseInfo.limit,0,"q",-1);
        if(baseInfo.complexLimit)marker(baseInfo.complexLimit.re,baseInfo.complexLimit.im,"q",-1);
        for(const [point,name] of [[baseInfo.upperFixed,baseIm===0?"L":"L+"],[baseInfo.lowerFixed,baseIm===0?"L*":"L−"]]){
          if(point)marker(point.re,point.im,name,point.im>0?-1:1);
        }
      }
    }
    let at=probe;
    if(panel===W){const w=math()?.evaluate(probe.x,probe.y);at=w?.status==="ok"?{x:w.re,y:w.im}:null;}
    if(at){const a=px(d,at.x),b=py(d,at.y);if(inPanel(d,a,b)){
      ctx.beginPath();ctx.arc(a,b,5.6,0,TAU);ctx.strokeStyle="#000";ctx.lineWidth=4;ctx.stroke();ctx.strokeStyle="#ffffff";ctx.lineWidth=1.7;ctx.stroke();
    }}
    ctx.restore();
  }
  function overlayAll(){overlay(Z);if(field.mode==="grid")overlay(W);}
  function isLineMode(){return ["contours","phase-contours","magnitude-contours"].includes(field.mode);}

  function heightSpec(d){
    const quality=field.quality==="fast"?"draft":field.quality;
    const pitch=quality==="draft"?2:1;
    const targetPx=field.sampling==="viewport"?pitch:Math.max(pitch,d.scale/Number(field.sampling));
    const extent=Math.max(d.tw,d.th);
    const cells=Math.min(qConfig[field.quality].rootCells,extent/targetPx);
    const nodes=size=>Math.max(5,2*Math.round(cells*size/extent/2)+1);
    const {mode,family,spacing,ratio,angles,phaseLimit,autoLevels}=field;
    const {xmin,xmax,ymin,ymax}=d;
    return {
      slice:"height",base,baseIm,alternate,xmin,xmax,ymin,ymax,width:nodes(d.tw),height:nodes(d.th),
      adaptive:{mode,quality,family,spacing,magRatio:ratio,angles,cutoff:magnitudeCutoff(),phaseLimit,
        autoLevels,pixelWidth:d.tw,pixelHeight:d.th,targetPx}
    };
  }

  function paintHeight({data,spec,stage}){
    const {renderField,sampleStatus}=window.TetrationFieldRenderer;
    const d=Z.dims,config={...spec.adaptive,showMask:field.showMask};
    const {tile,sampled,levels}=renderField(data,spec,config,d.tw,d.th,d.dpr);
    const frame=stagingContext(Z);
    fillBackground(Z,frame.ctx);
    frame.ctx.drawImage(tile,d.L,d.T,d.tw,d.th);
    publishPanel(Z,frame);
    if(visibleLevels!==levels){visibleLevels=levels;legend();}
    $(".txstatus").textContent=stage==="preview"?"Coarse view · refining detail…":sampleStatus(data,sampled,stage);
    overlayAll();
  }

  async function renderHeight(serial){
    const spec=heightSpec(Z.dims),key=JSON.stringify(spec);
    if(sampleCache?.key===key && sampleCache.stage==="complete"){
      sampleCache.serial=serial;
      paintHeight(sampleCache);
      return;
    }
    const controller=new AbortController();
    fieldJob=controller;
    function present(data,stage){
      if(serial!==revision || controller.signal.aborted || root.hidden)return;
      // During a drag, keep the previous map visible until the next root
      // mesh is ready. A stationary frame continues to refine on its own.
      if(stage==="preview" && dragSelection)return;
      sampleCache={data,spec,stage,key,serial};
      paintHeight(sampleCache);
      if(framePending && stage==="refining"){
        finishFrame("rendered");
        announceFrame();
      }
    }
    try{
      await window.TetrationFieldRenderer.stream(spec,{signal:controller.signal,present,evaluator});
    }finally{
      if(fieldJob===controller)fieldJob=null;
    }
  }

  function distanceToSegment(p,a,b){
    const vx=b.x-a.x,vy=b.y-a.y,den=vx*vx+vy*vy;
    const t=den?clamp(((p.x-a.x)*vx+(p.y-a.y)*vy)/den,0,1):0;
    return {dist:Math.hypot(a.x+t*vx-p.x,a.y+t*vy-p.y),t};
  }
  function sourceBounds(){
    const c=Z.camera;return {xmin:c.x-c.w/2,xmax:c.x+c.w/2,ymin:c.y-c.h/2,ymax:c.y+c.h/2};
  }
  function gridLines(bounds,n){
    const lines=[];
    if(field.gridtype==="polar"){
      const c=Z.camera, radius=Math.hypot(c.x,c.y)+Math.min(c.w,c.h)/2;
      for(let j=1;j<=n;j++){
        const r=j*radius/n;
        // Going from -π to π follows one bank round to the other. The
        // endpoints on the excluded ray remain distinct in the image.
        const gap=hasCut()&&r>=2?1e-8:0;
        lines.push({family:0,j,ranges:[[-Math.PI+gap,Math.PI-gap]],
          at:t=>({x:r*Math.cos(t),y:r*(Math.abs(Math.sin(t))<1e-15?0:Math.sin(t))})});
      }
      for(let j=0;j<2*n;j++){
        const a=j*Math.PI/n;
        const ux=Math.abs(Math.cos(a))<1e-15?0:Math.cos(a);
        const uy=Math.abs(Math.sin(a))<1e-15?0:Math.sin(a);
        const max=hasCut()&&uy===0&&ux<0?Math.min(radius,2-1e-9):radius;
        lines.push({family:1,j,ranges:[[0,max]],at:t=>({x:t*ux,y:t*uy})});
      }
      return lines;
    }
    for(const vertical of [true,false])for(let j=0;j<=n;j++){
      const fixed=vertical?bounds.xmin+j*(bounds.xmax-bounds.xmin)/n:bounds.ymin+j*(bounds.ymax-bounds.ymin)/n;
      let low=vertical?bounds.ymin:bounds.xmin, high=vertical?bounds.ymax:bounds.xmax;
      const ranges=[];
      if(hasCut()&&vertical&&fixed<=-2&&low<=0&&high>=0){
        const gap=(high-low)*1e-9;if(low<0)ranges.push([low,-gap]);if(high>0)ranges.push([gap,high]);
      }else{
        if(hasCut()&&!vertical&&fixed===0)low=Math.max(low,-2+Math.max((high-low)*1e-9,1e-13));
        if(high>low)ranges.push([low,high]);
      }
      lines.push({family:vertical?0:1,j,ranges,at:t=>vertical?{x:fixed,y:t}:{x:t,y:fixed}});
    }
    return lines;
  }
  async function grid(serial,zCtx,wCtx){
    const z=Z.dims,w=W.dims,p=style.mono;
    const pathList=[];let time=performance.now();
    const insideGrow=(a,b,c,lo,hi)=>!(Math.max(a,b,c)<lo||Math.min(a,b,c)>hi);
    for(const line of gridLines(sourceBounds(),field.density)){
      if(serial!==revision)return;
      const color=line.family===0?p.a:p.b;
      zCtx.lineWidth=line.j%4===0?1.65:.9;zCtx.strokeStyle=color;zCtx.globalAlpha=line.j%4===0?.95:.72;
      wCtx.lineWidth=zCtx.lineWidth;wCtx.strokeStyle=color;wCtx.globalAlpha=zCtx.globalAlpha;
      const zpath=new Path2D(),wpath=new Path2D(),reachable=[];
      const steps=qConfig[field.quality].lineSteps;
      function point(t){
        const {x,y}=line.at(t),out=math().evaluate(x,y);
        if(out.status!=="ok")return null;
        const X=px(w,out.re),Y=py(w,out.im);
        if(!Number.isFinite(X)||!Number.isFinite(Y)||Math.abs(X)+Math.abs(Y)>1e10)return null;
        const raw=checkRawPhase(x,2.4)?math().polar(x,y).unwrappedPhase:0;
        if(!Number.isFinite(raw))return null;
        return {x:X,y:Y,t,raw};
      }
      const maxDepth=field.tracing==="adaptive"?qConfig[field.quality].depth:0;
      function trace(t0,a,t1,b,depth){
        const mid=(t0+t1)/2,m=point(mid);
        if(!a||!m||!b){
          if(depth<maxDepth&&(a||m||b)){
            trace(t0,a,mid,m,depth+1);trace(mid,m,t1,b,depth+1);
          }
          return;
        }
        if(evaluator.crossesCut){
          const u=line.at(t0),v=line.at(mid),q=line.at(t1);
          if(cutIntersects(u.x,u.y,v.x,v.y)||cutIntersects(v.x,v.y,q.x,q.y)){
            if(depth<maxDepth){trace(t0,a,mid,m,depth+1);trace(mid,m,t1,b,depth+1);}
            return;
          }
        }
        const spread=Math.max(a.raw,m.raw,b.raw)-Math.min(a.raw,m.raw,b.raw);
        if(!insideGrow(a.x,m.x,b.x,w.L-5,w.R+5)||!insideGrow(a.y,m.y,b.y,w.T-5,w.B+5))return;
        const error=Math.hypot(m.x-(a.x+b.x)/2,m.y-(a.y+b.y)/2);
        if(error>.65||spread>Math.min(1.4,field.phaseLimit)){
          if(depth<maxDepth){trace(t0,a,mid,m,depth+1);trace(mid,m,t1,b,depth+1);}
          return;
        }
        if(reachable.at(-1)?.[1]!==a)wpath.moveTo(a.x,a.y);
        wpath.lineTo(b.x,b.y);reachable.push([a,b]);
      }
      for(const [t0,t1] of line.ranges){
        const start=line.at(t0);
        zpath.moveTo(px(z,start.x),py(z,start.y));
        let t=t0,a=point(t0);
        for(let k=1;k<=steps;k++){
          const end=t0+(t1-t0)*k/steps,b=point(end),source=line.at(end);
          zpath.lineTo(px(z,source.x),py(z,source.y));trace(t,a,end,b,0);a=b;t=end;
        }
      }
      for(const [ctx,d,path] of [[zCtx,z,zpath],[wCtx,w,wpath]]){
        ctx.save();ctx.beginPath();ctx.rect(d.L,d.T,d.tw,d.th);ctx.clip();ctx.setLineDash(line.family===1?[4,3]:[]);ctx.stroke(path);ctx.restore();
      }
      pathList.push({at:line.at,reachable});
      if(performance.now()-time>13){await nextFrame();time=performance.now();}
    }
    zCtx.globalAlpha=1;wCtx.globalAlpha=1;
    if(serial===revision)renderedPaths=pathList;
  }
  function gridProbe(pos){
    if(isConstant() || !renderedPaths.length)return null;
    let best=16,hit=null;
    for(const line of renderedPaths){
      for(const [a,b] of line.reachable){
        if(pos.x<Math.min(a.x,b.x)-best||pos.x>Math.max(a.x,b.x)+best||pos.y<Math.min(a.y,b.y)-best||pos.y>Math.max(a.y,b.y)+best)continue;
        const dist=distanceToSegment(pos,a,b);
        if(dist.dist<best){
          best=dist.dist;const t=a.t+dist.t*(b.t-a.t);
          hit=line.at(t);
        }
      }
    }
    return hit;
  }
  // Paint complete frames offscreen. A changing base can require many batches
  // of samples; the previous frame stays visible until both planes are ready.
  function stagingContext(panel){
    const canvas=document.createElement("canvas");
    canvas.width=panel.base.width;canvas.height=panel.base.height;
    const ctx=canvas.getContext("2d"),d=panel.dims;
    ctx.setTransform(d.dpr,0,0,d.dpr,0,0);
    return {canvas,ctx};
  }
  function publishPanel(panel,frame){
    const d=panel.dims,view=panel.base.getContext("2d");
    view.save();view.setTransform(1,0,0,1,0,0);view.globalAlpha=1;
    view.drawImage(frame.canvas,0,0);view.restore();
    panel.snapshot={bmp:frame.canvas,d:{...d},mode:field.mode};
  }
  function preview(panel){
    const d=panel.dims,ctx=panel.base.getContext("2d"),snap=panel.snapshot;
    ctx.globalAlpha=1;fillBackground(panel);
    if(snap?.mode!==field.mode)return;
    const o=snap.d;
    ctx.save();ctx.beginPath();ctx.rect(d.L,d.T,d.tw,d.th);ctx.clip();
    ctx.drawImage(snap.bmp,o.L*o.dpr,o.T*o.dpr,o.tw*o.dpr,o.th*o.dpr,
      px(d,o.xmin),py(d,o.ymax),o.tw*d.scale/o.scale,o.th*d.scale/o.scale);
    ctx.restore();
  }
  function announceFrame(){
    probeReadout();
    $(".tx-chart-name").textContent=baseInfo.label;
    root.dispatchEvent(new CustomEvent("tetration:rendered",{detail:{mode:field.mode,base,baseIm,branch:baseInfo.branch}}));
  }
  async function render(serial){
    if(serial!==revision||!root.isConnected||!Z.dims||pendingBase||!evaluator)return;
    $(".plot-error").hidden=true;
    $(".txstatus").textContent="Rendering…";
    try{
      if(!math())throw Error("Numerical evaluator unavailable");
      if(field.mode!=="grid" && !isConstant()){
        await renderHeight(serial);
        if(serial!==revision)return;
        finishFrame("rendered");
        announceFrame();
        return;
      }
      const zFrame=stagingContext(Z), ctx=zFrame.ctx;
      if(field.mode==="grid"){
        const wFrame=stagingContext(W);
        fillBackground(Z,ctx);fillBackground(W,wFrame.ctx);await grid(serial,ctx,wFrame.ctx);
        if(serial!==revision)return;
        if(isConstant()){
          const d=W.dims,x=px(d,1),y=py(d,0);
          if(inPanel(d,x,y)){
            wFrame.ctx.fillStyle="#fff";wFrame.ctx.beginPath();
            wFrame.ctx.arc(x,y,3,0,TAU);wFrame.ctx.fill();
          }
        }
        publishPanel(W,wFrame);
        const geometry=field.gridtype==="polar"?field.density+" rings · "+(2*field.density)+" rays":(field.density+1)+" × "+(field.density+1)+" grid lines";
        const segments=renderedPaths.reduce((n,line)=>n+line.reachable.length,0);
        $(".txstatus").textContent=isConstant()?"Every source grid line maps to w = 1":geometry+" · "+segments.toLocaleString()+" visible segments";
      }else{
        const d=Z.dims;
        fillBackground(Z,ctx);
        if(isLineMode()){
          const masked=field.mode==="contours" && magnitudeCutoff()<=1;
          if(masked || constantLevel()){
            ctx.fillStyle=masked?(field.showMask?"#1a1a1a":"#000"):wholePlaneInk;
            ctx.fillRect(d.L,d.T,d.tw,d.th);
          }
        }else{
          const tone=window.TetrationFieldRenderer.paletteGray(field.mode,0,0);
          ctx.fillStyle="rgb("+tone+","+tone+","+tone+")";
          ctx.fillRect(d.L,d.T,d.tw,d.th);
        }
        $(".txstatus").textContent="Exact unit-base map · T(z) = 1";
      }
      publishPanel(Z,zFrame);overlayAll();
      finishFrame("rendered");
      announceFrame();
    }catch(err){
      if(serial!==revision||err.name==="AbortError")return;
      finishFrame("unsupported",err.message);
      $(".txstatus").textContent="Plot unavailable. "+err.message;
      $(".plot-error").textContent=$(".txstatus").textContent;
      $(".plot-error").hidden=false;
      console.error(err);
    }
  }
  function cancelRender(){
    ++revision;
    clearTimeout(renderTimer);
    cancelAnimationFrame(pendingFrame);
    fieldJob?.abort();
    fieldJob=null;
  }
  function requestRender(delay=0){
    cancelRender();
    if(document.hidden||root.hidden){
      finishFrame("superseded");
      return;
    }
    const serial=revision;
    if(field.mode==="grid")renderedPaths=[];
    if(pendingBase)return;
    if(!evaluator){
      clearPreviousChart(false);
      $(".txstatus").textContent=solverMessage || "Complex-height chart unavailable.";
      finishFrame("unsupported",solverMessage);
      return;
    }
    pendingFrame=requestAnimationFrame(()=>{
      if(serial!==revision)return;
      if(!layout(Z)||(field.mode==="grid"&&!layout(W))){finishFrame("unsupported","The plot has no visible drawing area.");return;}
      if(!dragSelection){preview(Z);if(field.mode==="grid")preview(W);overlayAll();}
      renderTimer=setTimeout(()=>render(serial),delay);
    });
  }
  function probeAt(panel,pos,snap=false){
    if(!inPanel(panel.dims,pos.x,pos.y))return;
    const p=panel===Z?coord(panel,pos):gridProbe(pos);
    if(p){
      if(snap&&panel===Z){
        const s=panel.dims.scale;
        if(hasCut()&&options.cut&&p.x<=-2&&Math.abs(p.y)*s<=3)p.y=0;
        if(options.markers){
          for(const landmark of (hasCut()?[-2,-1,0,1,2,3]:[0,1,2,3]))if(Math.hypot(p.x-landmark,p.y)*s<=5){p.x=landmark;p.y=0;break;}
        }
      }
      probe=p;probeReadout();overlayAll();
    }
  }
  function updatePresentation(){
    const unavailable=!pendingBase && !evaluator;
    if(unavailable || (pendingBase && !dragSelection))$(".tx-chart-name").textContent="";
    $(".txlegend").hidden=unavailable||(pendingBase&&!dragSelection);
    $(".txsettings").hidden=unavailable||(pendingBase&&!dragSelection);
    const flat=$(".txflat");
    flat.hidden=!unavailable && !(pendingBase && !dragSelection);
    if(!flat.hidden)flat.textContent=unavailable?(solverMessage || "Complex-height chart unavailable for this base and branch."):"Preparing the complex-height chart…";
    $(".txbase-range").hidden=isComplex();$(".txbase-complex").hidden=!isComplex();
    $(".txbasenote").textContent=["λ = "+complex(base,baseIm,8),baseInfo.label,baseInfo.convergence,baseInfo.complexLimit?"Limit q ≈ "+complex(baseInfo.complexLimit.re,baseInfo.complexLimit.im,8)+".":Number.isFinite(baseInfo.limit)?"Limit q ≈ "+short(baseInfo.limit,8)+".":""].filter(Boolean).join("  ·  ");
    const other = alternate || alternateAvailable(base,baseIm,baseInfo);
    $("[data-branch-field]").hidden=!other;
    $("[data-height-branch]").value=alternate?"alternate":"default";
  }
  function clearPreviousChart(preserveFrame){
    sampleCache=null;visibleLevels=null;renderedPaths=[];
    cancelRender();
    if(preserveFrame)return;
    for(const panel of panels){
      panel.snapshot=null;
      if(panel.dims){
        const ctx=panel.base.getContext("2d");ctx.globalAlpha=1;fillBackground(panel);
        panel.overlay.getContext("2d").clearRect(0,0,panel.dims.bw,panel.dims.bh);
      }
    }
  }
  function finishFrame(status,reason=""){
    const f=framePending;
    if(!f)return;
    framePending=null;
    dragSelection=false;
    f.signal?.removeEventListener("abort",f.abort);
    f.resolve({status,reason});
  }
  function renderBaseFrame(re,im,{signal,source="base-map"}={}){
    if(source==="base-map")root.dispatchEvent(new CustomEvent("tetration:manualbase",{bubbles:true,detail:{source}}));
    finishFrame("superseded");
    if(signal?.aborted)return Promise.resolve({status:"superseded"});
    if(!Number.isFinite(re)||!Number.isFinite(im)||(re===0&&im===0))
      return Promise.resolve({status:"unsupported",reason:"Choose a finite, nonzero complex base."});
    return new Promise(resolve=>{
      const f={resolve,signal,abort:()=>finishFrame("superseded")};
      framePending=f;
      dragSelection=true;
      signal?.addEventListener("abort",f.abort,{once:true});
      setComplexBase(re,im,alternate,source).then(()=>{
        if(framePending===f)requestRender();
      },error=>{if(framePending===f)finishFrame("unsupported",String(error.message||error));});
    });
  }
  function setBase(a,useAlternate=false){return setComplexBase(a,0,useAlternate);}
  function setComplexBase(realPart,imaginaryPart,useAlternate=false,source="manual"){
    const re=Number(realPart),im=Number(imaginaryPart);
    if(source!=="base-map"){
      finishFrame("superseded");
      root.dispatchEvent(new CustomEvent("tetration:manualbase",{bubbles:true}));
    }
    if(!Number.isFinite(re)||!Number.isFinite(im)||(re===0&&im===0)){
      const msg=$(".txbase-error");
      msg.textContent=(re===0&&im===0)?"Base zero has no complex logarithm. Choose a nonzero real or imaginary part.":"Enter finite real and imaginary parts.";
      msg.hidden=false;
      if(!Number.isFinite(re)||re===0)$("[data-base-value]").setAttribute("aria-invalid","true");
      if(!Number.isFinite(im)||im===0)$("[data-base-im]").setAttribute("aria-invalid","true");
      return Promise.resolve(false);
    }
    const secondary=useAlternate===true && alternateAvailable(re,im,window.AtlasBases.describe(re,im));
    const same=re===base && im===baseIm && secondary===alternate;
    if(same && pendingBase && preparation)return preparation;
    if(same && evaluator){
      $(".txbase-error").hidden=true;
      for(const [selector,v] of [["[data-base-value]",re],["[data-base-im]",im]]){
        $(selector).removeAttribute("aria-invalid");$(selector).value=String(v);
      }
      return Promise.resolve(true);
    }
    preparation=prepareBase(re,im,secondary,source);
    return preparation;
  }
  async function prepareBase(a,b,secondary,source){
    if(pendingBase && !alternate && (a!==base||b!==baseIm||alternate!==secondary))
      window.AtlasBases.cancelPreparation?.(base,baseIm);
    const ticket=++generation;
    dragSelection=(source==="base-map" && framePending!==null);
    clearPreviousChart(dragSelection);
    $(".txbase-error").hidden=true;
    for(const selector of ["[data-base-value]","[data-base-im]"])$(selector).removeAttribute("aria-invalid");
    base=a;baseIm=b;alternate=secondary;
    baseInfo=alternate?window.AtlasBases.describeAlternate(a,b):window.AtlasBases.describe(a,b);
    solverMessage="";pendingBase=true;evaluator=null;
    $("[data-base-value]").value=String(a);$("[data-base-im]").value=String(b);
    $("[data-base-preset]").value=basePointId(a,b);
    updatePresentation();probeReadout();legend();
    $(".plot-error").hidden=true;
    $(".txstatus").textContent="Preparing the selected base…";
    root.dispatchEvent(new CustomEvent("tetration:base",{detail:{base,baseIm,info:baseInfo,source},bubbles:true}));
    try{
      await nextFrame();
      if(ticket!==generation)return false;
      const selected=await (alternate?window.AtlasBases.createAlternate(a,b):window.AtlasBases.create(a,b));
      if(ticket!==generation)return false;
      if(typeof selected?.evaluate!=="function"||typeof selected?.polar!=="function")throw Error("A complex chart is unavailable for this base.");
      evaluator=selected;
      if(selected.fallbackReason)baseInfo={...baseInfo,branch:"repelling-fallback",
        label:"Repelling chart · "+selected.fallbackReason,cut:false,realSymmetry:false};
    }catch(error){
      if(ticket!==generation)return false;
      solverMessage=typeof error?.message==="string"?error.message:"The complex solver did not resolve this base.";
    }
    pendingBase=false;updatePresentation();legend();probeReadout();requestRender();
    return Boolean(evaluator);
  }
  for(const selector of ["[data-base-value]","[data-base-im]"]){
    $(selector).addEventListener("input",()=>{
      root.dispatchEvent(new CustomEvent("tetration:manualbase",{bubbles:true}));
    });
  }
  $(".txbaseform").addEventListener("submit",event=>{
    event.preventDefault();setComplexBase($("[data-base-value]").valueAsNumber,$("[data-base-im]").valueAsNumber,alternate);
  });
  $("[data-base-preset]").addEventListener("change",event=>{
    const choice=event.currentTarget.value;
    const point=namedPoints.get(choice);
    if(point)setComplexBase(...point);
    else {
      if(settingsPanel.hidden)settingsToggle.click();
      $("[data-base-value]").focus();
    }
  });
  $("[data-height-branch]").addEventListener("change",event=>setComplexBase(base,baseIm,event.target.value==="alternate"));
  function zoom(panel,factor,center){
    if(!panel.dims)return;
    const c=panel.camera,origin=center?coord(panel,center):c;
    const scale=clamp(factor,1e-7/Math.min(c.w,c.h),600/Math.max(c.w,c.h));
    const newX=origin.x+(c.x-origin.x)*scale,newY=origin.y+(c.y-origin.y)*scale;
    c.x=newX;c.y=newY;c.w*=scale;c.h*=scale;requestRender(55);
  }
  function reset(){
    if(field.mode==="grid"){
      Z.camera=pose(initialW);W.camera=pose(initialW);
    }else Z.camera=pose(presetViews.overview);
    active=Z;probe={x:0,y:0};pinned=false;requestRender();probeReadout();
  }
  function modeChange(value){
    if(!["contours","phase-contours","magnitude-contours","domain","phase","modulus","grid"].includes(value))return;
    if(value==="grid"&&field.mode!=="grid"){
      savedFieldView={...Z.camera};Z.camera=pose(initialW);W.camera=pose(initialW);
    }else if(value!=="grid"&&field.mode==="grid")Z.camera={...savedFieldView};
    visibleLevels=null;field.mode=value;ctr.mode.value=value;active=Z;
    W.parent.hidden=value!=="grid";$(".txstage").classList.toggle("txpair",value==="grid");
    updatePresentation();legend();requestRender();
  }
  function preset(name){
    if(!(name in presetViews))return;
    if(name==="limits"){
      field.gridtype="rect";ctr.gridtype.value="rect";modeChange("grid");
      W.camera=pose([.55,0,3.85,3.85]);
    }else if(precisionViews.includes(name)){
      field.autoLevels=ctr.autoLevels.checked=true;
      field.showMask=ctr.showMask.checked=true;
      Object.assign(field,{spacing:.1,cutoff:"auto",sampling:"viewport",phaseLimit:2.2,family:"both"});
      for(const k of ["cutoff","sampling","phaseLimit","family"])ctr[k].value=String(field[k]);
      ctr.spacing.value=".1";
      modeChange("contours");
    }else if(name==="flat"){
      field.autoLevels=true;ctr.autoLevels.checked=true;
      field.ratio=2;ctr.ratio.value="2";
      modeChange("magnitude-contours");
    }else if(field.mode==="grid")modeChange("contours");
    Z.camera=pose(presetViews[name]);active=Z;
    const pt={winding:[11.1,1.4],resolved:[11.1,1.4],subnormal:[11.22,1.25],precision:[4.6,.3],pinpoint:[4.9432,.35103],detail:[4.6,.3],underflow:[4.8,.15],flat:[.4,7],overview:[0,0],branch:[-2.2,.15],growth:[2,.15],limits:[0,6]}[name];
    probe={x:pt[0],y:pt[1]};pinned=false;requestRender();probeReadout();
  }
  for(const [name,ctrl] of Object.entries(ctr)){
    ctrl.addEventListener("change",()=>{
      if(name==="mode"){modeChange(ctrl.value);return;}
      if(name==="customCutoff" && !ctrl.checkValidity()){ctrl.reportValidity();return;}
      if(name==="showMask"){
        field.showMask=ctrl.checked;legend();
        if(isConstant())requestRender();
        else if(sampleCache?.serial===revision)paintHeight(sampleCache);
        return;
      }
      if(name in options){options[name]=ctrl.checked;legend();overlayAll();return;}
      visibleLevels=null;
      if(name==="autoLevels"){field.autoLevels=ctrl.checked;legend();requestRender();return;}
      field[name]=["density","spacing","angles","ratio","customCutoff","phaseLimit"].includes(name)?Number(ctrl.value):ctrl.value;legend();requestRender();
    });
  }
  for(const el of root.querySelectorAll("[data-act]"))el.addEventListener("click",()=>{
    const act=el.dataset.act;
    if(act==="in"||act==="out")zoom(active,act==="in"?.7:1/.7);
    if(act==="reset")reset();
    if(act==="fix-height")window.TetrationViews?.select("base",{height:{re:probe.x,im:probe.y},base:{re:base,im:baseIm},mode:field.mode});
    if(act==="full"){
      if(document.fullscreenElement)document.exitFullscreen?.().catch(()=>{});
      else root.requestFullscreen?.().catch(()=>{});
    }
  });
  const expand=$('[data-act="full"]');
  if(!root.requestFullscreen)expand.hidden=true;
  document.addEventListener('fullscreenchange',()=>{
    expand.title=document.fullscreenElement===root?'Exit full screen':'Expand plot';
    expand.setAttribute('aria-label',expand.title);
  });
  function local(panel,event){
    const r=panel.overlay.getBoundingClientRect();
    return {x:event.clientX-r.left,y:event.clientY-r.top};
  }
  function pinchData(){
    const points=[...allPointers.values()];
    if(points.length!==2||points[0].panel!==points[1].panel)return null;
    const [a,b]=points;
    return {panel:a.panel,center:{x:(a.p.x+b.p.x)/2,y:(a.p.y+b.p.y)/2},distance:Math.max(2,Math.hypot(a.p.x-b.p.x,a.p.y-b.p.y))};
  }
  function capturePinch(){
    const p=pinchData();if(!p)return;
    gesture={cam:{...p.panel.camera},start:p,anchor:coord(p.panel,p.center),dims:{...p.panel.dims}};drag=null;
  }
  for(const panel of panels){
    const canvas=panel.overlay;
    canvas.addEventListener("pointerdown",e=>{
      if(e.button!==0||!panel.dims)return;
      const p=local(panel,e);
      if(!inPanel(panel.dims,p.x,p.y))return;
      active=panel;canvas.setPointerCapture(e.pointerId);allPointers.set(e.pointerId,{panel,p});
      if(allPointers.size===1)drag={id:e.pointerId,panel,start:p,cam:{...panel.camera},scale:panel.dims.scale,moved:false};
      else capturePinch();
    });
    canvas.addEventListener("pointermove",e=>{
      if(!panel.dims)return;
      const p=local(panel,e);
      if(allPointers.has(e.pointerId))allPointers.set(e.pointerId,{panel,p});
      if(gesture){
        const touch=pinchData();if(!touch||touch.panel!==panel)return;
        const g=gesture,scale=clamp(g.start.distance/touch.distance,1e-7/Math.min(g.cam.w,g.cam.h),600/Math.max(g.cam.w,g.cam.h));
        const midX=g.dims.L+g.dims.tw/2,midY=g.dims.T+g.dims.th/2,s=g.dims.scale/scale;
        panel.camera={exact:g.cam.exact,overview:g.cam.overview,x:g.anchor.x-(touch.center.x-midX)/s,y:g.anchor.y+(touch.center.y-midY)/s,w:g.cam.w*scale,h:g.cam.h*scale};
        requestRender(70);return;
      }
      if(drag?.id===e.pointerId){
        const dx=p.x-drag.start.x,dy=p.y-drag.start.y;
        if(!drag.moved&&Math.hypot(dx,dy)<3)return;
        drag.moved=true;panel.camera.x=drag.cam.x-dx/drag.scale;panel.camera.y=drag.cam.y+dy/drag.scale;requestRender(70);
      }else if(!pinned&&e.pointerType!=="touch")probeAt(panel,p);
    });
    function release(e){
      if(!allPointers.has(e.pointerId))return;
      const wasGesture=!!gesture;
      if(!wasGesture&&drag?.id===e.pointerId&&!drag.moved&&e.type==="pointerup"){
        const p=local(panel,e),before={...probe},wasPinned=pinned;pinned=true;probeAt(panel,p,true);
        if(wasPinned&&Math.hypot(probe.x-before.x,probe.y-before.y)*Z.dims.scale<=2){pinned=false;probeReadout();}
      }
      allPointers.delete(e.pointerId);
      if(wasGesture||drag?.moved)requestRender();
      drag=null;gesture=null;
      if(canvas.hasPointerCapture?.(e.pointerId))canvas.releasePointerCapture(e.pointerId);
    }
    canvas.addEventListener("pointerup",release);canvas.addEventListener("pointercancel",release);
    canvas.addEventListener("wheel",e=>{
      if(!panel.dims)return;
      const p=local(panel,e);if(!inPanel(panel.dims,p.x,p.y))return;
      e.preventDefault();active=panel;
      const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?panel.dims.th:1);
      zoom(panel,Math.exp(clamp(delta*.0018,-1.4,1.4)),p);
    },{passive:false});
    canvas.addEventListener("dblclick",e=>{if(panel.dims)zoom(panel,.5,local(panel,e));});
    canvas.addEventListener("keydown",e=>{
      active=panel;
      if(e.key==="+"||e.key==="="||e.key==="-"){e.preventDefault();zoom(panel,e.key==="-"?1.4:1/1.4);return;}
      const dirs={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]};
      if(e.key in dirs){e.preventDefault();const c=panel.camera,[x,y]=dirs[e.key];c.x+=x*c.w*.12;c.y+=y*c.h*.12;requestRender();}
      if(e.key==="Home"){e.preventDefault();reset();}
      if(e.key==="Escape"){pinned=false;probeReadout();}
    });
  }
  window.TetrationExplorer=Object.freeze({preset,mode:modeChange,reset,setBase,setComplexBase,renderBaseFrame,
    basePoint:id=>namedPoints.get(id) ?? (id==="L" || id==="Lstar" ? [fixedE.re,id==="L"?fixedE.im:-fixedE.im] : undefined),basePointId,
    probe(x,y){
      if(!Number.isFinite(x)||!Number.isFinite(y))return;
      probe={x,y};pinned=true;probeReadout();overlayAll();
      const d=Z.dims;
      if(d&&Math.abs(x)<=1024&&Math.abs(y)<=1e5&&!inPanel(d,px(d,x),py(d,y))){
        Z.camera.x=x;Z.camera.y=y;requestRender();
      }
    },
    getView(){return {...Z.camera,mode:field.mode,base,baseIm,branch:baseInfo.branch,isAlternate:alternate};}, refresh(){requestRender();}});
  document.addEventListener("visibilitychange",()=>requestRender());
  document.addEventListener("tetration:viewchange",event=>{
    if(event.detail.view!=="height"){cancelRender();finishFrame("superseded");}
  });
  updatePresentation();legend();probeReadout();
  if(typeof ResizeObserver!=="undefined"){const ro=new ResizeObserver(()=>requestRender(40));ro.observe(Z.parent);ro.observe(W.parent);}
  else window.addEventListener("resize",()=>requestRender(40));
  requestRender();
})();
