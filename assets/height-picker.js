(() => {
  'use strict';
  function mount(host,{re,onChange}){
    host.classList.add('height-picker');
    host.innerHTML=`<div class="hp-head">
      <h3><label for="tower-n">Height <i>n</i></label></h3>
      <input id="tower-n" type="number" min="1" max="100" step="1" required>
    </div>
    <input type="range" min="1" max="100" step="1" aria-label="Integer tower height">
    <div class="hp-ends" aria-hidden="true"><span>1</span><span>100</span></div>`;
    const [number,slider]=host.querySelectorAll('input');
    const mobile=document.getElementById('fixed-height');
    let value;
    function set(n){
      value=n;
      number.value=slider.value=n;
      mobile.textContent='n = '+n;
    }
    function update(n){
      const changed=n!==value;
      set(n);
      if(changed)onChange(n,0);
    }
    slider.oninput=()=>update(slider.valueAsNumber);
    number.oninput=()=>{if(number.validity.valid)update(number.valueAsNumber);};
    number.onblur=number.onchange=()=>set(value);
    number.onkeydown=e=>{if(e.key==='Enter')number.blur();};
    set(re);
    return {set,flush:()=>set(value)};
  }
  window.HeightPicker=Object.freeze({mount});
})();
