/* Sheets of the base logarithm in the second and third power towers of i. */
(() => {
  'use strict';

  const lab = document.getElementById('branch-lab');
  if (!lab) return;

  const first = -20, last = 20, tau = 2 * Math.PI;
  const indices = Array.from({length:last-first+1}, (_, j) => first+j);

  // For n < 0, q_n/4 can have 54 digits before the decimal point.
  // Table generated with mpmath at 140 decimal digits, for n = -20,...,-1:
  // x = exp(-(4*n+1)*mp.pi/2)/4; print(mp.nstr(x-mp.nint(x),23))
  const centeredQuarter = [
    -.29744015890770399164552, .45555601644944255810408,
    -.24699520251343291801561, -.43032186907945274945946,
    .38484920671453165202983, -.48395451521878294247376,
    .0046343980654008116459135, -.40554213493140931023442,
    -.0054999765431340423420625, .39832857148307840646153,
    -.0956005138811331606809, -.092095204614887850220675,
    .26730295631574854402384, -.48879049023257747989644,
    -.39191285425162738900212, -.43092130465086678000118,
    .20438467826742677225195, -.21064465706361710588098,
    .43537321803897112534518, -.17055537753594349328975
  ];

  const logQ = n => -(4*n+1)*Math.PI/2;
  function thirdHeight(n,m) {
    const quarter = n<0 ? centeredQuarter[n-first] : Math.exp(logQ(n))/4;
    const turns = (4*m+1)*quarter;
    const angle = tau*(turns-Math.round(turns));
    return [Math.cos(angle),Math.sin(angle)];
  }
  function number(x) {
    if (x===0) return '0';
    const parts=Number(x.toPrecision(7)).toString().split('e');
    return parts[0].replace('-','−')+(parts[1]?' × 10<sup>'+Number(parts[1]).toString().replace('-','−')+'</sup>':'');
  }
  const signed = n => String(n).replace('-','−');
  const point = (x,y,r,cls) =>
    '<circle class="'+cls+'" cx="'+x.toFixed(4)+'" cy="'+y.toFixed(4)+'" r="'+r+'"/>';
  const axisX = n => 128 + (logQ(n)/Math.LN10)*1.79;
  const discX = x => 126 + 62*x, discY = y => 86 - 62*y;

  lab.innerHTML = `
    <style>
      #branch-lab{margin:1.4rem 0 1.8rem;container:branch-demo / inline-size}
      #branch-lab .bl-card{border:1px solid var(--line,#555);border-radius:6px;background:#000;overflow:hidden;color:#fff}
      #branch-lab .bl-head{padding:16px 20px 8px}
      #branch-lab .bl-head h4{margin:0;font:600 1.15rem/1.35 Georgia,serif;color:#fff}
      #branch-lab .bl-head p,#branch-lab .bl-note{font: .87rem/1.5 system-ui,sans-serif;margin:.3rem 0}
      #branch-lab .bl-controls{display:grid;grid-template-columns:1fr 1fr;gap:7px 25px;padding:5px 20px 14px}
      #branch-lab .bl-controls label{font:600 .86rem/1.4 system-ui,sans-serif;color:#fff}
      #branch-lab .bl-controls input[type=range]{display:block;width:100%;margin:7px 0;accent-color:#fff}
      #branch-lab .bl-controls input:focus-visible{outline:2px solid #fff;outline-offset:3px}
      #branch-lab .bl-controls .bl-link{grid-column:1/-1;font-weight:500}
      #branch-lab .bl-link input{accent-color:#fff;margin:0 .36em 0 0;vertical-align:middle}
      #branch-lab .bl-value{font-variant-numeric:tabular-nums;color:#fff}
      #branch-lab .bl-panels{display:grid;grid-template-columns:1fr 1fr;background:#000;border-block:1px solid var(--line,#555)}
      #branch-lab figure{margin:0;padding:14px 16px 12px;min-width:0}
      #branch-lab figure+figure{border-left:1px solid var(--line,#555)}
      #branch-lab figcaption{margin:0;font:600 .85rem/1.4 system-ui,sans-serif;color:#fff}
      #branch-lab .bl-readout{min-height:1.5em;margin:3px 0;color:#fff;font: 1.02rem/1.5 Georgia,serif;overflow-wrap:anywhere}
      #branch-lab svg{display:block;width:100%;max-height:168px;background:transparent;border:0}
      #branch-lab svg .bl-axis{fill:none;stroke:#fff;stroke-width:1}
      #branch-lab svg .bl-rim{fill:none;stroke:#fff;stroke-width:1}
      #branch-lab svg text{font:11px system-ui,sans-serif;fill:#fff}
      #branch-lab svg .bl-other{fill:#fff;opacity:.8}
      #branch-lab svg .bl-marker{fill:#fff;stroke:#fff;stroke-width:1.35}
      #branch-lab svg .bl-ray{stroke:#fff;stroke-width:1.3;opacity:.75}
      #branch-lab .bl-note{padding:8px 20px;color:#fff}
      #branch-lab .bl-note strong{color:#fff}
      #branch-lab .bl-sr{position:absolute;width:1px;height:1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
      @container branch-demo (max-width:490px){
        #branch-lab .bl-head,#branch-lab .bl-controls,#branch-lab .bl-note{padding-inline:12px}
        #branch-lab .bl-panels{grid-template-columns:1fr}
        #branch-lab figure+figure{border-left:0;border-top:1px solid var(--line,#555)}
        #branch-lab figure{padding:10px 12px}
        #branch-lab .bl-axis-plot{max-height:115px}
      }
    </style>
    <section class="bl-card" aria-labelledby="bl-heading">
      <div class="bl-head"><h4 id="bl-heading">Explore two heights of the base <i>i</i></h4>
        <p>Move the inner sheet index. Release the outer index to compare powers evaluated on different sheets.</p></div>
      <div class="bl-controls">
        <label for="bl-inner">Inner sheet <i>n</i> = <span class="bl-value" data-bl="nv">0</span>
          <input type="range" min="-20" max="20" step="1" value="0" id="bl-inner"></label>
        <label for="bl-outer">Outer sheet <i>m</i> = <span class="bl-value" data-bl="mv">0</span>
          <input type="range" min="-20" max="20" step="1" value="0" id="bl-outer" disabled></label>
        <label class="bl-link"><input type="checkbox" id="bl-link" checked>Use the same logarithm at both heights (<i>m</i> = <i>n</i>)</label>
      </div>
      <div class="bl-panels">
        <figure><figcaption>Height 2 · positive real axis</figcaption>
          <p class="bl-readout" data-bl="two"></p>
          <svg class="bl-axis-plot" viewBox="0 0 256 174" role="img" aria-label="Height-two values equally spaced on a logarithmic axis">
            <path class="bl-axis" d="M24 84H232"/><g data-bl="ticks"></g><g data-bl="two-dots"></g><g data-bl="two-marker"></g>
            <text x="128" y="129" text-anchor="middle">log₁₀ of the height-two value</text>
          </svg></figure>
        <figure><figcaption>Height 3 · unit circle</figcaption>
          <p class="bl-readout" data-bl="three"></p>
          <svg viewBox="0 0 256 174" role="img" aria-label="Height-three tower values in the complex plane">
            <path class="bl-axis" d="M51 86H202M126 14V158"/>
            <circle class="bl-rim" cx="126" cy="86" r="62"/>
            <g data-bl="three-dots"></g><g data-bl="three-marker"></g>
            <text x="194" y="81">1</text><text x="131" y="21">i</text><text x="57" y="81" text-anchor="end">−1</text><text x="131" y="159">−i</text>
          </svg></figure>
      </div>
      <p class="bl-note" data-bl="note"></p>
      <output class="bl-sr" data-bl="spoken" for="bl-inner bl-outer bl-link" aria-live="polite" aria-atomic="true"></output>
    </section>`;

  const el = key => lab.querySelector('[data-bl="'+key+'"]');
  const inner=lab.querySelector('#bl-inner'), outer=lab.querySelector('#bl-outer'), link=lab.querySelector('#bl-link');
  el('ticks').innerHTML = [-50,-25,0,25,50].map(t=>{
    const x=128+t*1.79;
    return '<path class="bl-axis" d="M'+x+' 89v6"/><text x="'+x+'" y="109" text-anchor="middle">'+signed(t)+'</text>';
  }).join('');
  el('two-dots').innerHTML=indices.map(n=>point(axisX(n),84,1.9,'bl-other')).join('');

  function update() {
    const n=Number(inner.value);
    outer.disabled=link.checked;
    if(link.checked) outer.value=inner.value;
    const m=Number(outer.value);
    el('nv').textContent=signed(n);
    el('mv').textContent=signed(m);
    inner.setAttribute('aria-valuetext','Sheet '+n);
    outer.setAttribute('aria-valuetext','Sheet '+m);
    const [re,im]=thirdHeight(n,m);
    const x=discX(re), y=discY(im);
    el('two').innerHTML='<i>q</i><sub>'+signed(n)+'</sub> ≈ '+number(Math.exp(logQ(n)));
    el('three').innerHTML='≈ '+number(re)+(im<0?' − ':' + ')+number(Math.abs(im))+'<i>i</i>';
    el('spoken').textContent='Inner sheet '+n+', outer sheet '+m+'. Height two approximately '+
      Math.exp(logQ(n)).toPrecision(7)+'. Height three approximately '+re.toPrecision(7)+
      (im<0?' minus ':' plus ')+Math.abs(im).toPrecision(7)+' i.';
    el('two-marker').innerHTML=point(axisX(n),84,5.6,'bl-marker');
    el('three-dots').innerHTML=indices.map(j=>{
      const [a,b]=thirdHeight(link.checked?j:n,j);
      return point(discX(a),discY(b),2.25,'bl-other');
    }).join('');
    el('three-marker').innerHTML='<path class="bl-ray" d="M126 86L'+x.toFixed(4)+' '+y.toFixed(4)+'"/>'+point(x,y,5.4,'bl-marker');
    el('note').innerHTML='<strong>The larger ring marks the selected value.</strong> '+(link.checked
      ? 'The circle shows 41 fixed-log towers, one for each shared index from −20 to 20.'
      : 'The circle holds the inner sheet fixed and shows outer indices −20 through 20.');
  }
  inner.addEventListener('input',update);
  outer.addEventListener('input',update);
  link.addEventListener('change',update);
  update();
})();
