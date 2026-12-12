/* Real-height and finite-tower notebook. Requires the classic tetration.js script. */
(() => {
  'use strict';

  const minHeight = -1.9, maxHeight = 2, upper = Math.exp(1 / Math.E);
  const lower = Math.exp(-Math.E);
  const ink = '#fff', secondary = '#bcbcbc', grid = '#444';
  const maximumLog = Math.log(Number.MAX_VALUE);
  function number(value, digits = 7) {
    const absolute = Math.abs(value);
    if (absolute >= 1e7 || (absolute > 0 && absolute < 1e-5)) {
      return Number(value.toPrecision(digits)).toExponential().replaceAll('-', '−');
    }
    return new Intl.NumberFormat('en-US', {
      maximumSignificantDigits: digits, useGrouping: false
    }).format(value).replace('-', '−');
  }
  const realT = height => globalThis.Tetration.evaluate(height, 0).re;

  function bisect(target, left, right, valueAt) {
    for (let i = 0; i < 60; i++) {
      const middle = (left + right) / 2;
      if (valueAt(middle) < target) left = middle;
      else right = middle;
    }
    return (left + right) / 2;
  }

  function iterate(base, count) {
    const values = [1], logBase = Math.log(base);
    for (let i = 1; i <= count; i++) {
      const exponent = logBase * values[i - 1];
      if (exponent > maximumLog) {
        values.push(Infinity);
        break;
      }
      values.push(Math.exp(exponent));
    }
    return values;
  }

  function start() {
    const host = document.getElementById('height-lab');
    if (!host || host.querySelector('.hnb')) return;
    if (!globalThis.Tetration) {
      host.textContent = 'The real-height calculator could not load.';
      return;
    }
    host.innerHTML = `
      <style>
        :is(#height-lab, #integer-limit-trace) {scroll-margin-top:5rem;min-width:0;container:height-notebook / inline-size}
        :is(#height-lab, #integer-limit-trace) .hnb {font:15px/1.5 system-ui,sans-serif;color:#fff;background:#000;border:1px solid #555;border-radius:3px;overflow:hidden}
        :is(#height-lab, #integer-limit-trace) [hidden] {display:none !important}
        :is(#height-lab, #integer-limit-trace) .hnb * {box-sizing:border-box}
        :is(#height-lab, #integer-limit-trace) .hnb-modes {display:flex;flex-wrap:wrap;gap:6px;padding:12px 15px;border-bottom:1px solid #555;background:#000}
        :is(#height-lab, #integer-limit-trace) .hnb button {font:inherit;font-size:13px;font-weight:600;line-height:1.35;color:#fff;background:#000;border:1px solid #555;border-radius:4px;padding:6px 10px;cursor:pointer}
        :is(#height-lab, #integer-limit-trace) .hnb button:hover {border-color:#555;background:#000}
        :is(#height-lab, #integer-limit-trace) .hnb button[aria-pressed="true"] {color:#fff;background:#000;border-color:#555}
        :is(#height-lab, #integer-limit-trace) .hnb :focus-visible {outline:3px solid #fff;outline-offset:2px}
        :is(#height-lab, #integer-limit-trace) .hnb-panel {padding:clamp(13px,2vw,22px)}
        :is(#height-lab, #integer-limit-trace) .hnb-layout {display:grid;grid-template-columns:minmax(175px,.9fr) minmax(235px,1.65fr);gap:20px;align-items:start}
        :is(#height-lab, #integer-limit-trace) .hnb-controls {min-width:0;display:grid;gap:14px;align-content:start}
        :is(#height-lab, #integer-limit-trace) .hnb label {display:block;font-weight:650;font-size:13px;margin:0;color:#fff}
        :is(#height-lab, #integer-limit-trace) .hnb input {font:inherit;font-size:14px;color:#fff;max-width:100%;accent-color:#fff}
        :is(#height-lab, #integer-limit-trace) .hnb input[type="number"] {display:block;width:100%;border:1px solid #555;background:#000;border-radius:3px;padding:6px 8px;margin:4px 0;color:#fff}
        :is(#height-lab, #integer-limit-trace) .hnb input[type="range"] {display:block;width:100%;margin:8px 0 0;padding:0}
        :is(#height-lab, #integer-limit-trace) .hnb-hint,:is(#height-lab, #integer-limit-trace) .hnb-note {font-size:12px;color:#fff;line-height:1.45}
        :is(#height-lab, #integer-limit-trace) .hnb-note {margin:6px 0 0}
        :is(#height-lab, #integer-limit-trace) .hnb-form {border-top:1px solid #555;padding-top:11px}
        :is(#height-lab, #integer-limit-trace) .hnb-form button {margin-top:4px}
        :is(#height-lab, #integer-limit-trace) .hnb-metrics {display:flex;flex-wrap:wrap;gap:7px 22px;border-top:1px solid #555;margin:12px 0 0;padding:10px 0 0}
        :is(#height-lab, #integer-limit-trace) .hnb-metrics div {min-width:0}
        :is(#height-lab, #integer-limit-trace) .hnb-metrics dt {font-size:12px;color:#fff}
        :is(#height-lab, #integer-limit-trace) .hnb-metrics dd {margin:1px 0 0;font:600 16px/1.4 ui-monospace,monospace;color:#fff;font-variant-numeric:tabular-nums}
        :is(#height-lab, #integer-limit-trace) .hnb-presets {display:flex;flex-wrap:wrap;gap:4px;margin-top:6px}
        :is(#height-lab, #integer-limit-trace) .hnb-presets button {font-weight:500;font-size:12px;padding:4px 7px}
        :is(#height-lab, #integer-limit-trace) .hnb figure {min-width:0;margin:0}
        :is(#height-lab, #integer-limit-trace) .hnb svg {display:block;width:100%;height:auto;margin:0;background:#000;border:1px solid #555;border-radius:3px}
        :is(#height-lab, #integer-limit-trace) .hnb-msg {font-size:12px;color:#fff;margin:3px 0 0}
        @container height-notebook (max-width:510px) {:is(#height-lab, #integer-limit-trace) .hnb-layout {grid-template-columns:1fr}:is(#height-lab, #integer-limit-trace) .hnb-controls {grid-template-columns:1fr 1fr;gap:12px}:is(#height-lab, #integer-limit-trace) .hnb-form {border:0;padding:0}}
        @container height-notebook (max-width:335px) {:is(#height-lab, #integer-limit-trace) .hnb-controls {grid-template-columns:1fr}:is(#height-lab, #integer-limit-trace) .hnb-form {border-top:1px solid #555;padding-top:9px}}
        #height-lab .hnb-layout {display:block}
        #height-lab .hnb-controls {grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
        #height-lab .hnb-form {border:0;padding:0}
        #integer-limit-trace .hnb h3 {font:500 clamp(1.25rem,2vw,1.65rem)/1.2 Georgia,serif;margin:0 0 12px}
        #integer-limit-trace .hnb button[aria-pressed=true] {background:#eee;color:#111;border-color:#eee}
        @container height-notebook (max-width:365px){#height-lab .hnb-controls{grid-template-columns:1fr}}
      </style>
      <div class="hnb">

        <section id="hnb-real" class="hnb-panel" aria-label="Base-e fractional height">
          <div class="hnb-layout">
            <div class="hnb-controls">
              <div><label for="hnb-height">Real height h</label>
                <input id="hnb-height" type="number" value="0.5" min="-1.9" max="2" step="any" required>
                <input id="hnb-height-slide" aria-label="Adjust real height" type="range" min="-1.9" max="2" step=".01" value=".5">
                <span class="hnb-hint">−1.9 ≤ h ≤ 2</span></div>
              <form class="hnb-form" id="hnb-invert">
                <label for="hnb-target">Find the height for T(h) =</label>
                <input id="hnb-target" type="number" step="any" value="2" required>
                <button type="submit">Solve height</button>
                <p id="hnb-feedback" class="hnb-msg" role="status"></p>
              </form>
            </div>
          </div>
          <dl class="hnb-metrics"><div><dt>Height h</dt><dd id="hnb-at"></dd></div><div><dt>Value T(h)</dt><dd id="hnb-val"></dd></div><div><dt>Local slope T′(h)</dt><dd id="hnb-slope"></dd></div></dl>
        </section>
        <section id="hnb-tower" class="hnb-panel" aria-label="Integer tower at the selected base"><h3>Convergence by iteration</h3>
          <div class="hnb-layout">
            <div class="hnb-controls">
              <div><div class="hnb-components"><label>Real part <i>a</i><input id="hnb-base" type="number" step="any" required></label>
                <label>Imaginary part <i>b</i><input id="hnb-base-im" type="number" step="any" value="0" required></label></div>
                <a class="hnb-hint" id="hnb-open" href="index.html#explore">Explore heights at this base</a>
                <div class="hnb-presets" role="group" aria-label="Example bases">
                  <button type="button" data-base="sqrt" aria-label="Square root of 2">√2</button><button type="button" data-base="e" aria-label="Euler's number e">e</button><button type="button" data-base="edge" aria-label="Upper threshold e to the power 1/e">e<sup>1/e</sup></button><button type="button" data-base="cycle">0.05</button>
                </div></div>
              <div><label for="hnb-count">Iterations n = <output id="hnb-step"></output></label>
                <input id="hnb-count" type="range" min="0" max="150" step="1" value="9">
                <span class="hnb-hint">w₀ = 1, &nbsp;wₙ₊₁ = λ<sup>wₙ</sup></span></div>
            </div>
            <figure><svg id="hnb-tower-chart" viewBox="0 0 450 222" role="img"></svg><figcaption id="hnb-behavior" class="hnb-note"></figcaption></figure>
          </div>
          <dl class="hnb-metrics"><div><dt>Tower value wₙ</dt><dd id="hnb-last"></dd></div><div><dt>Limit as n → ∞</dt><dd id="hnb-limit"></dd></div></dl>
        </section>
      </div>`;
    const towerHost = document.getElementById('integer-limit-trace');
    const towerPanel = host.querySelector('#hnb-tower');
    if (towerHost) {
      towerHost.classList.add('hnb-trace');
      const frame=document.createElement('div');
      frame.className='hnb';
      frame.append(towerPanel);
      towerHost.append(frame);
    }
    const find = id => document.getElementById('hnb-' + id);
    const presetsInTrace = towerPanel.querySelectorAll('[data-base]');
    const set = (id, value) => { find(id).textContent = value; };
    const minValue = realT(minHeight), maxValue = realT(maxHeight);

    // Coordinates inside the SVG are normalized to one viewBox on all devices.
    function chart(svg, xTicks, yTicks, xScale, yScale, axisX, axisY, description) {
      svg.replaceChildren();
      svg.setAttribute('aria-label', description);
      function el(tag, attrs, content) {
        const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
        for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value);
        if (content !== undefined) element.textContent = content;
        svg.appendChild(element);
        return element;
      }
      const x = v => 50 + 379 * xScale(v), y = v => 177 - 148 * yScale(v);
      const text = (a, b, content, anchor = 'start', color = ink) => el('text',
        {x:a, y:b, 'font-size':11, fill:color, 'text-anchor':anchor, 'font-family':'system-ui, sans-serif'}, content);
      const line = (a, b, c, d, stroke, dash) => el('line',
        {x1:a, y1:b, x2:c, y2:d, stroke, 'stroke-width':1, 'stroke-dasharray':dash || 'none'});
      for (const [tick, label] of yTicks) {
        line(50,y(tick),429,y(tick),grid);
        text(44,y(tick)+4,label,'end');
      }
      for (const tick of xTicks) {
        line(x(tick),177,x(tick),181,ink);
        text(x(tick),196,number(tick,3),'middle');
      }
      line(50,29,50,177,ink); line(50,177,429,177,ink);
      text(50,18,axisY); text(429,213,axisX,'end');
      const trace = (points, dash='none') => el('polyline', {
        points:points.map(([a,b]) => x(a).toFixed(2)+','+y(b).toFixed(2)).join(' '),
        fill:'none',stroke:ink,'stroke-width':2,'stroke-linejoin':'round','stroke-dasharray':dash
      });
      const dot = (a,b,active) => el('circle', {cx:x(a),cy:y(b),r:active?4.6:2.7,
        fill:active?ink:'#000',stroke:ink,'stroke-width':active?1.6:0.8});
      return {x,y,text,line,trace,dot};
    }

    function real(height, syncInput) {
      if (!Number.isFinite(height) || height < minHeight || height > maxHeight) return;
      if (syncInput) find('height').value = String(Number(height.toPrecision(14)));
      find('height-slide').value = height;
      const value = realT(height), delta = 1e-5;
      set('at',number(height,9)); set('val',number(value,9));
      set('slope',number((realT(height + delta) - realT(height - delta)) / (2 * delta),7));

    }

    const query = new URLSearchParams(location.search);
    const a = Number(query.get('base') ?? Math.SQRT2), b = Number(query.get('im') ?? 0);
    const valid = Number.isFinite(a) && Number.isFinite(b) && (a !== 0 || b !== 0);
    let base = valid ? a : Math.SQRT2, baseIm = valid ? b : 0;
    const fmtPoint = z => z.im===0 ? number(z.re) : number(z.re)+(z.im<0?' − ':' + ')+number(Math.abs(z.im))+'i';
    const presets = {sqrt:Math.SQRT2,e:Math.E,edge:upper,cycle:0.05};
    function complexTower(n) {
      const {points,status}=AtlasBases.orbitData(base,baseIm,n);
      const info=AtlasBases.describe(base,baseIm);
      const largest=Math.max(1,...points.map(z=>Math.max(Math.abs(z.re),Math.abs(z.im))));
      const compressed=largest>10;
      // asinh retains both signs and is linear near zero.
      const scale=compressed ? Math.asinh : x=>x;
      const extent=scale(largest), last=points.length-1, xEnd=Math.max(4,last);
      const ticks=compressed ? [-largest,0,largest] : [-largest,-largest/2,0,largest/2,largest];
      const xticks=[...new Set([0,Math.round(xEnd/3),Math.round(2*xEnd/3),xEnd])];
      const q=chart(find('tower-chart'),xticks,ticks.map(x=>[x,number(x,3)]),x=>x/xEnd,y=>.5+.43*(scale(y)/extent),
        'height n',compressed?'Re wₙ, Im wₙ · asinh scale':'Re wₙ, Im wₙ','Real and imaginary components of the finite tower for '+fmtPoint({re:base,im:baseIm}));
      q.line(50,q.y(0),429,q.y(0),'#777');
      q.trace(points.map((z,j)=>[j,z.re]));
      q.trace(points.map((z,j)=>[j,z.im]),'5 3');
      if(n===0)q.dot(0,1,true);
      set('last',n===last?fmtPoint(points[last]):'Unresolved at this height');
      set('limit',info.complexLimit?fmtPoint(info.complexLimit):info.converges===true?'Attracting fixed point':'Undetermined by this test');
      set('behavior','The solid curve traces Re wₙ and the dashed curve traces Im wₙ. '+info.convergence+
        (status==='ok'?'':' The last resolved height is '+last+'.'));
    }
    function tower() {
      const n=Number(find('count').value);
      find('open').href='index.html?'+new URLSearchParams({base,im:baseIm})+'#explore';
      find('step').value=n; find('base').value=String(base); find('base-im').value=String(baseIm);
      for(const b of presetsInTrace) b.setAttribute('aria-pressed',baseIm===0&&presets[b.dataset.base]===base);
      if(baseIm!==0 || base<0){complexTower(n);return;}
      const values=iterate(base,n),limit=globalThis.AtlasBases.realLimit(base);
      const overflow = !Number.isFinite(values.at(-1));
      set('last',overflow?'Exceeds numeric range':number(values.at(-1),9));
      set('limit',limit!==null?number(limit,9):base>upper?'+∞':'Does not exist');
      const behavior = limit !== null
        ? (base===upper ? 'At the upper threshold, the sequence approaches e slowly.' :
          base===lower ? 'At the lower threshold, the sequence alternates slowly toward 1/e.' :
          base===1 ? 'Every iteration equals 1.' : base<1 ? 'The sequence alternates around its limit.' : 'The sequence increases toward its limit.')
        : base>upper ? 'Above the upper threshold, iteration grows without bound.' : 'Below the lower threshold, even and odd steps approach different values.';
      const finite = values.filter(Number.isFinite);
      const largest = Math.max(1,limit ?? 0,...finite);
      const logarithmic = largest > 8;
      const ceiling = logarithmic ? Math.min(12,Math.ceil(Math.log10(largest))) : Math.ceil(largest*1.12*2)/2;
      const yScale = logarithmic ? v=>Math.log10(v)/ceiling : v=>v/ceiling;
      const tickGap = logarithmic ? Math.max(1,Math.ceil(ceiling/4)) : ceiling <= 2.5 ? .5 : ceiling <= 5 ? 1 : 2;
      const yTicks = [];
      for(let v=0;v<=ceiling;v+=tickGap) yTicks.push(logarithmic ? [10**v,v===0?'1':'10^'+v] : [v,number(v)]);
      const largestIndex = values.length-1, xEnd = Math.max(4,largestIndex), spacing = Math.ceil(xEnd/5);
      const xTicks = Array.from({length:Math.floor(xEnd/spacing)+1},(_,i)=>i*spacing);
      if(xTicks.at(-1)!==xEnd && xEnd-xTicks.at(-1)>spacing/2) xTicks.push(xEnd);
      const p=chart(find('tower-chart'),xTicks,yTicks,v=>v/xEnd,yScale,'iteration n',logarithmic?'wₙ · logarithmic scale':'wₙ',
        'Finite tower for base '+number(base)+' after '+n+' iterations. '+behavior);
      if(limit!==null) p.line(50,p.y(limit),429,p.y(limit),secondary,'4 4');
      const points=finite.map((v,i)=>[i,v]).filter(([,v])=>yScale(v)<=1);
      p.trace(points);
      for(const [i,v] of points) p.dot(i,v,i===n);
      const clipped=points.length<values.length;
      if(clipped) {
        const i=points.length;
        p.text(p.x(i),37,'↑','middle',secondary);
      }
      const extra=overflow?' Step '+largestIndex+' exceeds numeric range.':clipped?' The arrow marks the first value above the plot.':'';
      set('behavior',behavior+(limit!==null?' The dashed line marks the limit.':'')+extra);
    }

    find('height-slide').addEventListener('input',()=>{
      real(Number(find('height-slide').value),true); set('feedback','');
    });
    find('height').addEventListener('input',()=>{
      const input=find('height');
      if (input.value && input.validity.valid) { real(input.valueAsNumber,false); set('feedback',''); }
    });
    find('height').addEventListener('change',()=>{
      if(!find('height').value || !find('height').validity.valid) find('height').reportValidity();
    });
    find('invert').addEventListener('submit',event=>{
      event.preventDefault();
      const target=find('target').valueAsNumber;
      if (!Number.isFinite(target) || target<minValue || target>maxValue) {
        set('feedback','Choose a value from '+number(minValue,7)+' to '+number(maxValue,7)+'.'); return;
      }
      let height=bisect(target,minHeight,maxHeight,realT);
      // Select the exactly representable integer when its value matches the target.
      const integer=Math.round(height);
      if (integer>=minHeight && integer<=maxHeight && realT(integer)===target) height=integer || 0;
      real(height,true);
      set('feedback','T('+number(height,8)+') ≈ '+number(target,8)+'.');
    });
    function chooseBase(a,b=0) {
      base=a; baseIm=b;
      tower();
    }
    for (const b of presetsInTrace) b.addEventListener('click',()=>chooseBase(presets[b.dataset.base]));
    find('count').addEventListener('input',tower);
    function readBase(event){
      const a=find('base').valueAsNumber, b=find('base-im').valueAsNumber;
      if(Number.isFinite(a)&&Number.isFinite(b)&&(a!==0||b!==0)){chooseBase(a,b);return;}
      const box=event.currentTarget;
      box.setCustomValidity('Enter two finite components, with at least one different from zero.');
      box.reportValidity();box.setCustomValidity('');
    }
    find('base').addEventListener('change',readBase);
    find('base-im').addEventListener('change',readBase);
    real(.5,true);
    find('target').value = String(realT(.5));
    tower();
  }
  if (document.readyState==='loading') document.addEventListener('DOMContentLoaded',start,{once:true});
  else start();
})();
