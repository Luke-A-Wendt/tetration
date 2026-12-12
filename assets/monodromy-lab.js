/* Height-plane monodromy for the normalized base-e Kneser map. Classic script. */
(() => {
  'use strict';
  const tau = 2 * Math.PI;
  const steps = 64; // one revolution in the control
  function sample(center, r, turns) {
    const theta = Math.PI / 2 + tau * turns;
    const clean = s => Math.abs(s) < 1e-13 ? 0 : s;
    const dx = r * clean(Math.cos(theta)), dy = r * clean(Math.sin(theta));
    const g = Tetration.evaluate(-1 + dx, dy);
    if (g.status !== 'ok') return null;
    // h = T(-1 + zeta) / zeta; its argument is single-valued in this disk.
    const hr = (g.re * dx + g.im * dy) / (r * r);
    const hi = (g.im * dx - g.re * dy) / (r * r);
    const ur = Math.log(Math.hypot(g.re, g.im)), ui = theta + Math.atan2(hi, hr);
    if (!(hr > 0 && ur < 0)) return null;
    const z = {re: center + dx, im: dy};
    const lifted = center === -2 ? {re: ur, im: ui} :
      {re: Math.log(Math.hypot(ur, ui)), im: Math.PI + Math.atan2(-ui, -ur)};
    // Don't draw or extrapolate a reference value on its excluded cut.
    const slit = dy === 0 && z.re <= -2 ? null : Tetration.evaluate(z.re, z.im);
    return {z, lifted, slit: slit && slit.status === 'ok' ? slit : null};
  }
  const root = document.getElementById('monodromy-lab');
  if (!root || !globalThis.Tetration) return;
  root.innerHTML = `
  <style>
  #monodromy-lab{margin:1.4rem 0 2rem;border:1px solid #555;border-radius:.75rem;background:#000;padding:clamp(14px,2.7vw,26px);color:#fff}
  #monodromy-lab h4{font-size:1.18rem;line-height:1.3;margin:0 0 .5rem}
  #monodromy-lab p{margin:.55rem 0}
  #monodromy-lab .mono-controls{display:flex;flex-wrap:wrap;align-items:end;gap:.65rem 1rem;margin:1rem 0}
  #monodromy-lab label{display:grid;gap:.25rem;font:600 .84rem/1.35 system-ui,sans-serif}
  #monodromy-lab :is(button,select){font:500 .88rem/1.4 system-ui,sans-serif;background:#000;color:#fff;border:1px solid #555;border-radius:.35rem;padding:.35rem .6rem;min-height:2.3rem}
  #monodromy-lab button{cursor:pointer}#monodromy-lab input{accent-color:#fff;min-height:1.6rem;width:min(220px,55vw)}
  #monodromy-lab .mono-nav{display:flex;flex-wrap:wrap;gap:.35rem}
  #monodromy-lab .mono-charts{display:grid;grid-template-columns:minmax(140px,.7fr) minmax(240px,1.4fr);gap:10px}
  #monodromy-lab figure{margin:0;background:#000;border:1px solid #555;border-radius:6px;padding:9px}
  #monodromy-lab figcaption{font:600 .82rem/1.35 system-ui,sans-serif;color:#fff}
  #monodromy-lab svg{display:block;width:100%;height:175px;overflow:visible}
  #monodromy-lab svg text{font:10px system-ui,sans-serif;fill:#fff}
  #monodromy-lab .mono-values{display:grid;grid-template-columns:repeat(auto-fit,minmax(155px,1fr));gap:.5rem;margin:.8rem 0}
  #monodromy-lab .mono-values div{border-left:2px solid #555;padding-left:.55rem}
  #monodromy-lab .mono-values dt{font:600 .78rem/1.35 system-ui,sans-serif;color:#fff}
  #monodromy-lab .mono-values dd{font:500 .85rem/1.55 ui-monospace,monospace;margin:0}
  #monodromy-lab .mono-legend{font:500 .82rem/1.6 system-ui,sans-serif}
  #monodromy-lab .mono-key{display:inline-block;width:1.55rem;margin:0 .3rem 0 .65rem;border-top:3px solid #555;vertical-align:middle}
  #monodromy-lab .mono-key:first-child{margin-left:0}
  #monodromy-lab .mono-key.slt{border-top:2px dashed #555}
  @media(max-width:620px){#monodromy-lab .mono-charts{grid-template-columns:minmax(0,1fr)}#monodromy-lab svg{height:155px}}
  </style>
  <h4>Trace a circuit around a branch point</h4>
  <p>Start just above the selected height and follow the circle. At a whole turn, compare the two values at the same input. Positive turns run counterclockwise.</p>
  <div class="mono-controls">
   <label>Center <select data-field="center"><option value="-2">−2 · first logarithm</option><option value="-3">−3 · second logarithm</option></select></label>
   <label>Radius <select data-field="radius"><option>0.02</option><option selected>0.05</option><option>0.10</option></select></label>
   <label><span>Signed turns · <output data-field="read-turns">1</output></span><input data-field="turns" aria-label="Signed turns" type="range" min="-128" max="128" value="64" step="1"></label>
   <div class="mono-nav"><button type="button" data-delta="-1">−1 turn</button><button type="button" data-reset>Start</button><button type="button" data-delta="1">+1 turn</button></div>
  </div>
  <div class="mono-charts">
   <figure><figcaption>Path in the height plane</figcaption><svg data-field="circle" viewBox="0 0 190 162" role="img" aria-label="Input circle around the chosen branch point, with the slit dashed and the starting point marked."></svg></figure>
   <figure><figcaption>Imaginary part of the value</figcaption><svg data-field="graph" viewBox="0 0 350 162" role="img" aria-label="Imaginary part along the continuous lift and on the atlas slit plane versus signed turns."></svg></figure>
  </div>
  <p class="mono-legend"><i class="mono-key"></i>Continued along the path <i class="mono-key slt"></i>Atlas slit-plane value</p>
  <dl class="mono-values" aria-live="polite">
   <div><dt>Input height</dt><dd data-field="height"></dd></div>
   <div><dt>Continued value</dt><dd data-field="continued"></dd></div>
   <div><dt>Slit-plane value</dt><dd data-field="slit"></dd></div>
   <div><dt>Change from start</dt><dd data-field="difference"></dd></div>
  </dl>
  <p data-field="meaning"></p>
  <details><summary>How the path is evaluated</summary>
  <p>Write ζ = r exp(iθ) with θ = π/2 + 2π × turns. The atlas evaluates the regular function G = T(−1 + ζ) and divides by ζ to obtain H. The lifted first logarithm is U = ln|G| + i(θ + arg H). On the three small circles, H stays in the right half-plane and |G| &lt; 1. Its principal argument is continuous, and Re U &lt; 0.</p>
  <p>For the center −3, use V = ln|U| + i(π + arg(−U)). This is the logarithm on the left half-plane that matches the atlas at the starting point. Both lifts are evaluated directly at each angle. The dashed reference evaluates T independently on its usual slit plane. A gap marks a crossing of its cut.</p>
  <p>The small radii have a numerical justification. In the shipped central approximation let S = T(ζ) − 1 and α = T′(0) ≈ 1.09177. From degree two onward, the absolute coefficients of S in powers of ζ/2 are at most 2.5. Summing their geometric bound gives |S − αζ| ≤ 0.066|ζ| for |ζ| ≤ 0.1. Since G = log(1 + S), the bound |G − S| ≤ |S|²/[2(1 − |S|)] gives |H − α| &lt; 0.144. Thus the numerical approximation stays inside the half-planes used above over the whole disk. The simple zero of the analytic Kneser function explains the exact change of sheet.</p></details>`;
  const field = name => root.querySelector('[data-field="' + name + '"]');
  const centerControl = field('center'), radiusControl = field('radius'), turnControl = field('turns');
  const fmt = v => (Math.abs(v) < 0.000005 ? '0' : String(Number(v.toFixed(5)))).replace('-','−');
  const complex = ({re,im}) => fmt(re) + (im < -0.000005 ? ' − ' : ' + ') + fmt(Math.abs(im)) + 'i';
  const xy = (x,y) => x.toFixed(2) + ',' + y.toFixed(2);
  let samples = [], background = '', py;
  const px = t => 32 + (t + 2) * 75;
  const text = (x,y,s,anchor='middle') => '<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'">'+s+'</text>';
  function refresh() {
    const c = Number(centerControl.value), r = Number(radiusControl.value);
    samples = Array.from({length:4*steps+1}, (_,i) => sample(c,r,i/steps-2));
    if (samples.some(s => !s)) {
      field('meaning').textContent = 'The selected path failed its numerical domain check.';
      return;
    }
    const ymin = c === -2 ? -4.05 * Math.PI : -1.3 * Math.PI;
    const ymax = c === -2 ? 4.75 * Math.PI : 1.6 * Math.PI;
    py = y => 133 - (y - ymin) * 124 / (ymax - ymin);
    const xTicks = [-2,-1,0,1,2], yTicks = c === -2 ? [-4,-2,0,2,4] : [-1,0,1];
    background = xTicks.map(t => '<path stroke="#e1e8e3" d="M'+xy(px(t),9)+'V133"/>'+text(px(t),148,fmt(t))).join('');
    background += yTicks.map(v => '<path stroke="#e1e8e3" d="M32,'+py(v*Math.PI)+'H332"/>'+text(27,py(v*Math.PI)+3,v===0?'0':(v===-1?'−':v===1?'':fmt(v))+'π','end')).join('');
    background += text(182,161,'signed turns');
    function path(key) {
      let pen = 'M', d = '';
      samples.forEach((s,i) => {
        const value = s[key];
        if (!value) { pen = 'M'; return; }
        d += pen + xy(px(i/steps-2),py(value.im)); pen = 'L';
      });
      return d;
    }
    background += '<path fill="none" stroke="#14685b" stroke-width="2.5" d="'+path('lifted')+'"/><path fill="none" stroke="#a24826" stroke-width="1.6" stroke-dasharray="4 4" d="'+path('slit')+'"/>';
    field('meaning').textContent = c === -2 ? 'One positive turn adds exactly 2πi. Exponentiating the continued value returns to the same point after every complete circuit.' : 'One positive turn adds 2πi to the inner logarithm U. Taking its outer logarithm changes both components of the displayed value.';
    update();
  }
  function update() {
    const index = Number(turnControl.value), t = index / steps;
    const s = samples[index + 2*steps], first = samples[2*steps];
    if (!s || !first) return;
    const center = Number(centerControl.value), r = Number(radiusControl.value);
    field('read-turns').textContent = fmt(t);
    turnControl.setAttribute('aria-valuetext', fmt(t) + ' turns');
    field('height').textContent = complex(s.z);
    field('continued').textContent = complex(s.lifted);
    field('slit').textContent = s.slit ? complex(s.slit) : 'on the cut';
    field('difference').textContent = complex({re:s.lifted.re-first.lifted.re,im:s.lifted.im-first.lifted.im});
    const cx = 95, cy = 81, radius = 50;
    field('circle').innerHTML = '<path stroke="#dfe7e1" d="M10,81H180M95,8V151"/><path stroke="#a24826" stroke-width="1.7" stroke-dasharray="4 4" d="M10,81H'+(center===-2?'95':'180')+'"/><circle cx="95" cy="81" r="50" fill="none" stroke="#14685b" stroke-width="1.8"/><circle cx="95" cy="81" r="2.6" fill="#304d43"/>'+text(103,96,fmt(center),'start')+text(107,26,'start','start')+'<circle cx="95" cy="31" r="5" fill="white" stroke="#243f35" stroke-width="1.6"/><circle cx="'+(cx+radius*(s.z.re-center)/r)+'" cy="'+(cy-radius*s.z.im/r)+'" r="3.2" fill="#14685b"/>';
    let markers = '<path d="M'+xy(px(t),9)+'V133" stroke="#51615a" stroke-dasharray="2 3" opacity=".55"/>';
    if (s.slit) markers += '<circle cx="'+px(t)+'" cy="'+py(s.slit.im)+'" r="4.8" fill="white" stroke="#a24826" stroke-width="1.6"/>';
    markers += '<circle cx="'+px(t)+'" cy="'+py(s.lifted.im)+'" r="3" fill="#14685b"/>';
    field('graph').innerHTML = background + markers;
    root.querySelector('[data-delta="-1"]').disabled = index < -steps;
    root.querySelector('[data-delta="1"]').disabled = index > steps;
  }
  turnControl.addEventListener('input',update);
  centerControl.addEventListener('change',refresh);
  radiusControl.addEventListener('change',refresh);
  root.querySelectorAll('[data-delta]').forEach(btn => btn.addEventListener('click',() => {
    turnControl.value = Number(turnControl.value) + Number(btn.dataset.delta)*steps;
    update();
  }));
  root.querySelector('[data-reset]').addEventListener('click',() => {turnControl.value = 0; update();});
  refresh();
})();
