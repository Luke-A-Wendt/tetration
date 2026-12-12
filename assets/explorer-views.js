/* Switch between slices of the same tower and the finite orbit of its integer steps. */
(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const choices = byId('slice-switch');
  if (!choices) return;
  const panels = {height:byId('explorer'), base:byId('base-field'), orbit:byId('tower-feature')};
  const descriptions = byId('feature-description');
  const intro = document.querySelector('.explorer-intro');
  const rule = byId('rule'), help = byId('rule-body');
  const modeHelp = byId('mode-description');
  function toggleHelp(open){
    help.hidden=!open;
    rule.setAttribute('aria-expanded',String(open));
  }
  rule.addEventListener('click',()=>toggleHelp(help.hidden));
  const original = descriptions.innerHTML;
  const mode = byId('field-mode'), orbitButton = byId('same-orbit');
  const params = new URLSearchParams(location.search);
  function numberParam(key, fallback) {
    const raw = params.get(key);
    return raw?.trim() && Number.isFinite(Number(raw)) ? Number(raw) : fallback;
  }
  const finitePoint = p => p && Number.isFinite(p.re) && Number.isFinite(p.im);
  let height = {re:numberParam('zre',3), im:numberParam('zim',0)};
  let current = '', chart, picker, defaultSelection;
  function useMode(id) {
    if (Array.from(mode.options).some(o => o.value === id)) mode.value = id;
  }
  useMode(params.get('field'));
  function shareField() {
    if (current !== 'base' || !/^https?:$/.test(location.protocol)) return;
    const url = new URL(location.href);
    const entries = [['zre',height.re,3],['zim',height.im,0],['field',mode.value,'contours']];
    if (chart && defaultSelection) {
      const {base,viewport} = chart.getSelection();
      for (const key of ['cx','cy','span']) entries.push(['f'+key,viewport[key],defaultSelection.viewport[key]]);
      for (const key of ['re','im']) entries.push(['f'+key,base[key],defaultSelection.base[key]]);
    }
    for (const [key,value,initial] of entries) {
      if (value === initial) url.searchParams.delete(key);
      else url.searchParams.set(key,String(value));
    }
    url.hash = 'base-field';
    if (url.href !== location.href) history.replaceState(null,'',url);
  }
  function labelActions() {
    const base=chart?.getSelection().base;
    const zero=base?.re===0 && base.im===0;
    byId('same-base').disabled=zero;
    orbitButton.disabled=zero;
    orbitButton.hidden = height.im !== 0 || !Number.isInteger(height.re) || height.re < 0 || height.re > 128;
  }
  function setHeight(re,im) {
    height = {re,im};
    chart?.setHeight(re,im);
    labelActions();
    shareField();
  }
  function select(view,options={}) {
    if (!Object.hasOwn(panels,view)) return;
    const changed = current !== view;
    if (changed && document.fullscreenElement && panels[current]?.contains(document.fullscreenElement)) {
      document.exitFullscreen?.().catch(()=>{});
    }
    if (changed && chart && current === 'base') chart.setActive(false);
    if (changed && current) {
      const opened=panels[current].querySelector('.picker-toggle');
      if(opened?.getAttribute('aria-expanded')==='true')opened.click();
    }
    current = view;
    for (const [key,panel] of Object.entries(panels)) panel.hidden = key !== view;
    for (const radio of choices.querySelectorAll('input')) radio.checked = radio.value === view;
    if (changed) {
      const slot=panels[view].querySelector('.guide-slot');
      if(slot)slot.append(intro);
      toggleHelp(false);
      byId('plot-guide').href='math.html#'+{height:'base-plane-plate',base:'base-sections',orbit:'tower-dynamics'}[view];
      modeHelp.textContent=view==='height'?byId('tx-mode-reading').textContent:
        view==='base'?(byId('field-description')?.textContent||''):'Play advances the height one step at a time. Select a base to see its orbit.';
      if (view === 'height') descriptions.innerHTML = original;
      else descriptions.innerHTML = view === 'base'
        ? 'Set a height <i>z</i> on the small map. Each point λ on the base plane gives a value <i>w</i> = <i>T</i>(<i>z</i>) at that height.'
        : 'Set an integer height <i>n</i>, then select a base λ to trace the tower from 1 to <i>T</i>(<i>n</i>).';
    }
    if (view === 'base') {
      if (finitePoint(options.height)) height = {...options.height};
      if (options.mode) useMode(options.mode);
      if (!chart) {
        chart = window.BaseFieldView.mount(byId('field-chart'),{
          height:{...height},mode:mode.value,onViewChange:shareField,
          onDescription(text){if(current==='base')modeHelp.textContent=text;},
          onProbe(){ labelActions(); shareField(); }
        });
        // Move live controls after binding so both slices use the same toolbar layout.
        const host=byId('field-chart');
        byId('field-nav').append(...host.querySelectorAll('.bfv-tools button'));
        const optionsPanel=host.querySelector('.bfv-settings');
        byId('base-field-options').append(optionsPanel.querySelector('.bfv-options'));
        optionsPanel.remove();
        byId('base-field-options').append(host.querySelector('.bfv-tools'));
        host.querySelector('.probe-bar').append(document.querySelector('.field-links'));
        defaultSelection = chart.getSelection();
        const v = defaultSelection.viewport;
        const restored = {cx:numberParam('fcx',v.cx),cy:numberParam('fcy',v.cy),span:numberParam('fspan',v.span)};
        if (['fcx','fcy','fspan'].some(k=>params.has(k)) && restored.span>=1e-6 && restored.span<=1000 &&
            Math.max(Math.abs(restored.cx),Math.abs(restored.cy)) * Number.EPSILON < restored.span/1000) {
          chart.setViewport(restored);
        }
        if (params.has('fre') || params.has('fim')) {
          const b = defaultSelection.base;
          chart.setProbe(numberParam('fre',b.re),numberParam('fim',b.im));
        }
        picker = window.HeightPicker.mount(byId('height-picker'),{...height,onChange:setHeight});
      } else {
        if (finitePoint(options.height)) {
          chart.setHeight(height.re,height.im);
          picker.set(height.re,height.im);
        }
        if (options.mode) chart.setMode(mode.value);
      }
      chart.setActive(true);
      if (options.viewport) chart.setViewport(options.viewport);
      if (finitePoint(options.base)) chart.setProbe(options.base.re,options.base.im);
      labelActions();
    } else if (view === 'orbit' && (options.height || options.base || options.viewport)) {
      window.TetrationTowerPlane?.configure(options);
    } else if (view === 'height' && changed) {
      window.TetrationExplorer?.refresh();
    }
    if (changed) document.dispatchEvent(new CustomEvent('tetration:viewchange',{detail:{view}}));
  }
  function jump(view,options) {
    select(view,options);
    const url = new URL(location.href);
    // Keep fixed-height field coordinates out of unrelated chapter links.
    if(view!=='base'){
      for(const name of ['zre','zim','field','fcx','fcy','fspan','fre','fim'])url.searchParams.delete(name);
    }
    if(view!=='orbit'){
      for(const name of ['theight','tmode','tcx','tcy','tspan','tre','tim','tradius'])url.searchParams.delete(name);
    }
    url.hash = {height:'explore',base:'base-field',orbit:'tower-plane'}[view];
    if (/^https?:$/.test(location.protocol)) history.replaceState(null,'',url);
    if (view === 'base') shareField();
    if (view === 'orbit') window.TetrationTowerPlane?.share();
    window.scrollTo(0,0);
  }
  choices.addEventListener('change',event => {
    if (event.target.name === 'slice') jump(event.target.value);
  });
  mode.addEventListener('change',() => { chart.setMode(mode.value); shareField(); });
  orbitButton.addEventListener('click',() => jump('orbit',{...chart.getSelection(),height:{...height}}));
  byId('same-base').addEventListener('click',async () => {
    const {base} = chart.getSelection();
    if (!finitePoint(base) || (base.re===0 && base.im===0)) return;
    const selected = {...height};
    jump('height');
    if (await window.TetrationExplorer.setComplexBase(base.re,base.im)) window.TetrationExplorer.probe(selected.re,selected.im);
  });
  window.TetrationViews = Object.freeze({select(view,options){
    if (options) jump(view,options); else select(view);
  },getView:()=>current});
  function route() {
    if (location.hash === '#base-field') select('base');
    else if (location.hash === '#tower-plane') select('orbit');
    else if (!current || location.hash === '#explore') select('height');
  }
  const fieldSettings=byId('field-settings');
  fieldSettings.addEventListener('click',()=>{
    const panel=byId('base-field-options');
    panel.hidden=!panel.hidden;
    fieldSettings.setAttribute('aria-expanded',String(!panel.hidden));
  });
  for (const button of document.querySelectorAll('.picker-toggle')) {
    button.addEventListener('click',()=>{
      const expanded=button.getAttribute('aria-expanded')==='true';
      button.setAttribute('aria-expanded',String(!expanded));
      byId(button.getAttribute('aria-controls')).parentElement.classList.toggle('picker-open',!expanded);
    });
  }
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape' || document.fullscreenElement)return;
    const open=panels[current].querySelector('.picker-toggle[aria-expanded="true"]');
    const settings=current==='height'?byId('tx-settings-toggle'):current==='base'?fieldSettings:null;
    if(open?.offsetWidth){open.click();open.focus();}
    else if(settings?.getAttribute('aria-expanded')==='true'){settings.click();settings.focus();}
    else if(!help.hidden){toggleHelp(false);rule.focus();}
    else if(current==='orbit' && byId('tower-settings')?.getAttribute('aria-expanded')==='true'){
      byId('tower-settings').click();byId('tower-settings').focus();
    }
  });
  window.addEventListener('hashchange',route);
  route();
})();
