/* A unit translation in height and its image on the base-e Kneser chart. */
(() => {
  'use strict';
  const figure = document.getElementById('recurrence-step');
  if (!figure) return;
  const part = key => figure.querySelector('[data-step="' + key + '"]');
  const start = part('start');
  const slider = document.getElementById('recurrence-t');
  const readout = part('reading');
  const svgNS = 'http://www.w3.org/2000/svg';
  const evaluate = globalThis.Tetration?.evaluate;
  let startRe, startIm, moveHeight, moveValue;

  function number(x) {
    return Number(x.toFixed(5)).toString().replace('-', '−');
  }

  function complex({re, im}) {
    const real = number(re);
    const imaginary = number(Math.abs(im));
    if (imaginary === '0') return real;
    const term = (imaginary === '1' ? '' : imaginary) + 'i';
    if (real === '0') return (im < 0 ? '−' : '') + term;
    return real + (im < 0 ? ' − ' : ' + ') + term;
  }

  function svgElement(parent, name, attributes, text) {
    const el = document.createElementNS(svgNS, name);
    for (const [key, value] of Object.entries(attributes)) el.setAttribute(key, value);
    if (text !== undefined) el.textContent = text;
    parent.append(el);
    return el;
  }

  // Equal units within each plane keep angles and curvature meaningful.
  function drawPlane(svg, samples) {
    svg.replaceChildren();
    const left = 34, top = 16, width = 238, height = 114;
    const xs = samples.map(p => p.re), ys = samples.map(p => p.im);
    const xmin = Math.min(...xs), xmax = Math.max(...xs);
    const ymin = Math.min(...ys), ymax = Math.max(...ys);
    const scale = Math.min(width / Math.max(xmax - xmin, 0.001), height / Math.max(ymax - ymin, 0.001)) * 0.80;
    const cx = (xmin + xmax) / 2, cy = (ymin + ymax) / 2;
    const px = x => left + width / 2 + (x - cx) * scale;
    const py = y => top + height / 2 - (y - cy) * scale;
    const tickTarget = 45 / scale;
    const power = 10 ** Math.floor(Math.log10(tickTarget));
    const tick = [1, 2, 2.5, 5, 10].find(n => n * power >= tickTarget) * power;

    function grid(center, extent, horizontal) {
      const span = extent / (2 * scale);
      const first = Math.ceil((center - span) / tick), last = Math.floor((center + span) / tick);
      for (let n = first; n <= last; n++) {
        const value = n * tick;
        const x = px(value), y = py(value);
        const coords = horizontal ? {x1:left, x2:left+width, y1:y, y2:y} : {x1:x, x2:x, y1:top, y2:top+height};
        svgElement(svg, 'line', {...coords, class:n === 0 ? 'step-axis' : 'step-grid'});
        svgElement(svg, 'text', horizontal
          ? {x:left-5, y:y+3, 'text-anchor':'end', class:'step-tick'}
          : {x, y:top+height+14, 'text-anchor':'middle', class:'step-tick'}, number(value));
      }
    }
    grid(cx, width, false);
    grid(cy, height, true);
    svgElement(svg, 'text', {x:5, y:12, class:'step-coordinate'}, 'Im');
    svgElement(svg, 'text', {x:277, y:153, class:'step-coordinate', 'text-anchor':'end'}, 'Re');
    const points = samples.map(p => px(p.re).toFixed(2) + ',' + py(p.im).toFixed(2)).join(' ');
    svgElement(svg, 'polyline', {points, class:'step-path'});
    for (const p of [samples[0], samples[samples.length - 1]])
      svgElement(svg, 'circle', {cx:px(p.re), cy:py(p.im), r:3.5, class:'step-end'});
    const dot = svgElement(svg, 'circle', {r:5, class:'step-dot'});
    return p => { dot.setAttribute('cx', px(p.re)); dot.setAttribute('cy', py(p.im)); };
  }

  function refreshPoint() {
    const t = slider.valueAsNumber;
    const height = {re:startRe + t, im:startIm};
    const value = evaluate(height.re, height.im);
    part('t').textContent = t.toFixed(2);
    const query = new URLSearchParams({zre: Number(height.re.toFixed(2)), zim: height.im});
    part('inspect').href = 'index.html?' + query + '#explore';
    if (value.status !== 'ok') { readout.textContent = 'This height lies outside the numerical chart.'; return; }
    moveHeight(height); moveValue(value);
    const reading = 'T(' + complex(height) + ') ≈ ' + complex(value);
    readout.textContent = reading;
    slider.setAttribute('aria-valuetext', t.toFixed(2) + '. ' + reading);
  }

  function drawStep() {
    [startRe, startIm] = start.value.split(',').map(Number);
    const heights = Array.from({length:65}, (_, i) => ({re:startRe + i / 64, im:startIm}));
    const values = heights.map(p => evaluate(p.re, p.im));
    if (values.some(v => v.status !== 'ok' || !Number.isFinite(v.re) || !Number.isFinite(v.im))) {
      for (const key of ['height','value']) part(key).replaceChildren();
      for (const key of ['height-ends','value-ends']) part(key).textContent = '';
      readout.textContent = 'The chart could not resolve this step.';
      slider.disabled = true;
      part('inspect').hidden = true;
      return;
    }
    slider.disabled = false;
    part('inspect').hidden = false;
    moveHeight = drawPlane(part('height'), heights);
    moveValue = drawPlane(part('value'), values);
    part('height-ends').textContent = complex(heights[0]) + ' → ' + complex(heights[64]);
    part('value-ends').textContent = complex(values[0]) + ' → ' + complex(values[64]);
    refreshPoint();
  }

  if (!evaluate) { readout.textContent = 'The base-e evaluator is unavailable.'; return; }
  start.addEventListener('change', drawStep);
  slider.addEventListener('input', refreshPoint);
  drawStep();
})();
