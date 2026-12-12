/* Compare a height on a horizontal or vertical slice of the base plane. */
(() => {
  'use strict';
  const form = document.getElementById('base-comparison');
  if (!form) return;
  const rows = form.querySelector('tbody');
  const table = form.querySelector('table');
  const status = form.querySelector('[role="status"]');
  const submit = form.querySelector('button[type="submit"]');
  const fields = form.elements;
  const presets = new Map([
    ['unit-offset',[1,-.1]], ['one',[1,0]], ['sqrt2',[Math.SQRT2,0]],
    ['e',[Math.E,0]], ['two',[2,0]], ['half',[.5,0]]
  ]);
  let revision = 0;

  const num = x => x === 0 ? '0' : (Math.abs(x) < 1e-4 ? x.toExponential(3) : Number(x.toPrecision(10)).toString()).replaceAll('-', '−');
  const complex = w => w.im === 0 ? num(w.re) : num(w.re) + (w.im < 0 ? ' − ' : ' + ') + num(Math.abs(w.im)) + 'i';

  function invalidate(){
    revision++;
    submit.disabled = false;
    rows.replaceChildren();
    table.hidden = true;
    status.textContent = '';
  }
  form.addEventListener('input', invalidate);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const id = fields.base.value;
    const [a,b] = presets.get(id) ?? [Number(id),0];
    const eps = Number(fields.epsilon.value);
    const horizontal = fields.direction.value === 'real';
    const x = fields.heightRe.valueAsNumber, y = fields.heightIm.valueAsNumber;
    const ticket = ++revision;
    submit.disabled = true;
    rows.replaceChildren();
    status.textContent = 'Evaluating the three bases…';
    const result = [];
    // Serial construction bounds peak memory for the general Cauchy-strip solvers.
    for (const step of [0, -eps, eps]) {
      const re = horizontal ? a+step : a;
      const im = horizontal ? b : b+step;
      try {
        const model = await AtlasBases.create(re,im);
        const w = model.evaluate(x,y);
        result.push({re,im,fallback:Boolean(model.fallbackReason),w:w.status==='ok' ? w : null, note:w.status==='branch-cut' ? 'On the selected cut' : 'Outside numerical range'});
      } catch (error) {
        result.push({re,im,w:null,note:error?.message || 'Chart unavailable here'});
      }
      if (ticket !== revision) return;
    }
    table.hidden = false;
    const reference = result[0].w;
    for (const item of result) {
      const row = rows.insertRow();
      row.insertCell().textContent = complex(item);
      const valueCell = row.insertCell();
      valueCell.textContent = item.w ? complex(item.w) : item.note;
      if(item.fallback)valueCell.append(' (repelling chart)');
      row.insertCell().textContent = item.w && reference ? num(Math.hypot(item.w.re-reference.re,item.w.im-reference.im)) : '—';
    }
    status.textContent = 'Compared at z = ' + complex({re:x,im:y}) + '.';
    submit.disabled = false;
  });
})();
