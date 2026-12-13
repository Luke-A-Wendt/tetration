/* A single Height map render. Capture immediately, before refinement
   changes which cells are active. No extra samples for the mesh overlay. */
(() => {
  'use strict';
  const root = document.getElementById('mesh-demo');
  if (!root) return;
  const canvas = root.querySelector('canvas');
  const {width, height} = canvas;
  const controls = [...root.querySelectorAll('button')];
  const toggle = root.querySelector('input');
  const status = root.querySelector('output');
  const stages = [];
  let selected = 2;

  function display(index) {
    selected = index;
    const frame = stages[index];
    controls.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
    const context = canvas.getContext('2d');
    context.fillStyle = '#000';
    context.fillRect(0, 0, width, height);
    context.drawImage(frame.tile, 0, 0);
    if (toggle.checked) context.drawImage(frame.mesh, 0, 0);
    status.textContent = controls[index].textContent + ' · ' + frame.label;
  }

  const config = {mode:'contours', quality:'standard', spacing:.1, cutoff:65,
    family:'both', angles:12, magRatio:2, phaseLimit:2.2, pixelWidth:width,
    pixelHeight:height, showMask:true, autoLevels:false, targetPx:1};
  const spec = {slice:'height', base:Math.E, baseIm:0, width:65, height:33,
    xmin:.5, xmax:3.5, ymin:-.75, ymax:.75, adaptive:config};

  function capture(field) {
    const {tile, sampled} = TetrationFieldRenderer.renderField(field, spec, config, width, height, 1);
    const mesh = document.createElement('canvas');
    mesh.width = width;
    mesh.height = height;
    const pen = mesh.getContext('2d');
    const cols = field.width - 1, rows = field.height - 1;
    let leaves = 0, finest = width;
    pen.beginPath();
    for (const part of [field, ...(field.refinements || []), ...(field.patches || [])]) {
      const nx = part.width - 1, ny = part.height - 1;
      const dx = width / (part.depth == null ? nx : cols * 2 ** part.depth);
      const dy = height / (part.depth == null ? ny : rows * 2 ** part.depth);
      for (let row = 0; row < ny; ++row) {
        for (let col = 0; col < nx; ++col) {
          if (part.active && !part.active[row * nx + col]) continue;
          ++leaves;
          finest = Math.min(finest, dx);
          pen.rect(((part.gx || 0) + col) * dx, ((part.gy || 0) + row) * dy, dx, dy);
        }
      }
    }
    pen.lineWidth = .65;
    pen.strokeStyle = 'rgba(255,255,255,.34)';
    pen.stroke();
    const percent = Math.round(100 * sampled / (cols * rows));
    const label = leaves.toLocaleString('en-US') + ' cells · smallest ' + finest + ' px · ' + percent + '% resolved';
    stages.push({tile, mesh, label});
  }

  async function run() {
    try {
      const field = await BaseField.raster(spec, {
        onFrame(grid, meta) {
          if (meta.stage === 'preview' || meta.depth === 0) capture(grid);
        }
      });
      capture(field);
      controls.forEach((button, i) => {
        button.disabled = false;
        button.addEventListener('click', () => display(i));
      });
      toggle.disabled = false;
      toggle.addEventListener('change', () => display(selected));
      display(selected);
    } catch (error) {
      status.textContent = 'This browser could not draw the comparison. The steps are described below.';
      canvas.hidden = true;
      console.error(error);
    }
  }
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        observer.disconnect();
        run();
      }
    }, {rootMargin:'320px'});
    observer.observe(root);
  } else run();
})();
