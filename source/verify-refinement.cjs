/* Run the MATH mesh comparison with the actual explorer scripts and
   a recording canvas. Check both leaf coverage and interactive controls. */
'use strict';
const assert = require('node:assert/strict');
globalThis.window = globalThis;
class Control {
  addEventListener(name, listener) { this[name] = listener; }
  setAttribute(key, value) { this[key] = value; }
}
const buttons = ['Preview','Initial mesh','Refined'].map(textContent =>
  Object.assign(new Control(), {textContent, disabled:true}));
const toggle = new Control();
const status = {};
const drawn = [];
let finish;
const done = new Promise(resolve => { finish = resolve; });
const surface = () => {
  const ctx = {area:0, paths:0, cells:0,
    setTransform(){}, setLineDash(){}, beginPath(){}, putImageData(){}, drawImage(){},
    createImageData(w,h){return {width:w,height:h,data:new Uint8ClampedArray(w*h*4)};},
    stroke(path){this.paths += path?.lines || 0;},
    rect(x,y,w,h){this.area += w*h; ++this.cells;}
  };
  return {getContext:() => ctx};
};
globalThis.Path2D = class {
  constructor(){this.lines=0;}
  moveTo(){}
  lineTo(){++this.lines;}
};
const canvas = {width:768, height:384, getContext:() => ({
  drawImage(image){drawn.push(image.getContext('2d'));},
  fillRect(){drawn.length = 0;}
})};
const root = {
  querySelectorAll:() => buttons,
  querySelector:selector => ({input:toggle, output:status, canvas})[selector]
};
globalThis.document = {createElement:surface, getElementById:id => id==='mesh-demo'?root:null};
Object.defineProperty(status, 'textContent', {set(value){this.label=value;finish();}});
for(const file of ['tetration','regular-base','neutral-base','outer-base','complex-base',
  'continued-regular','kneser-parameter','variable-base','atlas-palettes','tower-orbit',
  'contour-levels','base-field-engine','base-field-view','explorer','refinement-guide'])
  require('../assets/'+file+'.js');

const timeout = setTimeout(()=>assert.fail('Comparison did not initialize'), 30000);
done.then(() => {
  clearTimeout(timeout);
  assert.match(status.label, /^Refined/);
  assert.equal(drawn.length,1);
  toggle.checked = true;
  toggle.change();
  let previous = 0;
  for (const [i, button] of buttons.entries()) {
    assert.equal(button.disabled, false);
    button.click();
    assert.equal(button['aria-pressed'],'true');
    assert.equal(buttons.filter(b=>b['aria-pressed']==='true').length,1);
    assert.ok(status.label.startsWith(button.textContent));
    const [plot,mesh] = drawn;
    assert.ok(plot.paths>0);
    assert.ok(Math.abs(mesh.area - canvas.width*canvas.height) < 1e-7);
    assert.ok(mesh.cells>previous);
    if(i<2) assert.equal(mesh.cells,[200,2048][i]);
    previous = mesh.cells;
    console.log(status.label);
  }
  toggle.checked = false;
  toggle.change();
  assert.equal(drawn.length,1);
});
