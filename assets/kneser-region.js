/* One fundamental region in the value plane for base-e tetration. */
(() => {
  const figure = document.getElementById('kneser-region');
  if (!figure) return;

  const slider = figure.querySelector('input');
  const point = figure.querySelector('[data-region-chord]');
  const image = figure.querySelector('[data-region-arc]');
  const pair = figure.querySelector('[data-region-pair]');
  const tValue = figure.querySelector('[data-region-t]');
  const chordValue = figure.querySelector('[data-region-w]');
  const arcValue = figure.querySelector('[data-region-ew]');
  const fixedReal = 0.31813150520476413;
  const fixedImag = 1.3372357014306895;
  const chartX = real => 90 + 85 * real;
  const chartY = imag => 142 - 85 * imag;
  const number = x => Number(x.toFixed(3)).toString().replace('-', '−');
  const complex = (x,y) => y === 0 ? number(x) : number(x) + (y < 0 ? ' − ' : ' + ') + number(Math.abs(y)) + 'i';

  function update() {
    const t = Number(slider.value);
    const wImag = t * fixedImag;
    const imageReal = Math.exp(fixedReal) * Math.cos(wImag);
    const imageImag = Math.exp(fixedReal) * Math.sin(wImag);
    point.setAttribute('cx', chartX(fixedReal));
    point.setAttribute('cy', chartY(wImag));
    image.setAttribute('cx', chartX(imageReal));
    image.setAttribute('cy', chartY(imageImag));
    pair.setAttribute('x1', chartX(fixedReal));
    pair.setAttribute('y1', chartY(wImag));
    pair.setAttribute('x2', chartX(imageReal));
    pair.setAttribute('y2', chartY(imageImag));
    tValue.textContent = number(t);
    chordValue.textContent = complex(fixedReal, wImag);
    arcValue.textContent = complex(imageReal, imageImag);
  }
  slider.addEventListener('input', update);
  update();
})();
