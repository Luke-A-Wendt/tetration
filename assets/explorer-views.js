/* The two complex slices share their selected base and height via the probe links. */
(() => {
  'use strict';
  const id=k=>document.getElementById(k);
  const choices=id('slice-switch');
  if(!choices)return;
  const panels={height:id('explorer'),base:id('base-field')};
  const intro=document.querySelector('.explorer-intro'),rule=id('rule'),help=id('rule-body');
  const description=id('feature-description'),original=description.innerHTML,reading=id('mode-description');
  const mode=id('field-mode'),settings=id('field-settings');
  const law=rule.querySelector('.tower-law');
  const variables=[...law.querySelectorAll('mi')].filter(node=>node.textContent==='z');
  const annotation=law.querySelector('annotation');
  const heightLaw=annotation.textContent;
  function updateLaw(view){
    const symbol=view==='base'?'n':'z';
    for(const node of variables)node.textContent=symbol;
    annotation.textContent=heightLaw.replaceAll('z',symbol);
  }
  const params=new URLSearchParams(location.search),legacy=location.hash==='#tower-plane';
  const num=(key,d)=>params.get(key)?.trim()&&Number.isFinite(+params.get(key))?+params.get(key):d;
  const valid=p=>p&&Number.isFinite(p.re)&&Number.isFinite(p.im);
  const fieldKeys=['zre','zim','zcr','zci','rlo','rhi','ilo','ihi','field','fradius','fcx','fcy','fspan','fre','fim','orbit'];
  const oldKeys=['theight','tmode','tcx','tcy','tspan','tre','tim','tradius'];
  const towerHeight=x=>({re:Math.min(100,Math.max(1,Math.round(x))),im:0});
  let height=towerHeight(num(legacy?'theight':'zre',100));
  let current='',picker,chart,initial,preference='contours';
  function toggleHelp(open){
    help.hidden=!open;rule.setAttribute('aria-expanded',String(open));
  }
  rule.addEventListener('click',()=>toggleHelp(help.hidden));
  function chooseMode(next){
    if(Array.from(mode.options).some(o=>o.value===next))preference=next;
    mode.value=preference;
    chart?.setMode(mode.value);
  }
  chooseMode(legacy?(params.get('tmode')==='magnitude'?'modulus':params.get('tmode')||'phase'):params.get('field'));
  const web=()=>/^https?:$/.test(location.protocol);
  function mapPath(url,view){
    url.pathname=new URL('../'+view+'/',url).pathname;
    url.hash='';
  }
  function shareField(){
    if(current!=='base'||!web()||!chart||!initial||!picker)return;
    const url=new URL(location.href);
    const {base,viewport,atHome}=chart.getSelection();
    for(const key of ['orbit','fradius','zim','zcr','zci','rlo','rhi','ilo','ihi'])url.searchParams.delete(key);
    const entries=[
      ['zre',height.re,100],['field',mode.value,'contours']
    ];
    for(const k of ['cx','cy','span'])entries.push(['f'+k,viewport[k],atHome?viewport[k]:null]);
    for(const k of ['re','im'])entries.push(['f'+k,base[k],initial.base[k]]);
    for(const [k,v,d] of entries){
      if(v===d)url.searchParams.delete(k);else url.searchParams.set(k,String(v));
    }
    for(const key of oldKeys)url.searchParams.delete(key);
    mapPath(url,'base');
    if(url.href!==location.href)history.replaceState(null,'',url);
  }
  function updateProbe(){
    if(!chart||current!=='base')return;
    const {base}=chart.getSelection();
    const zero=!base.re&&!base.im;
    id('same-base').disabled=zero;
  }
  function setHeight(re,im){
    height={re,im};
    chart.setHeight(re,im);chooseMode();updateProbe();shareField();
  }
  mode.addEventListener('change',()=>{chooseMode(mode.value);shareField();});
  function mountBase(options){
    const host=id('field-chart');
    chart=BaseFieldView.mount(host,{
      height:{...height},mode:mode.value,
      onViewChange:shareField,
      onDescription(text){if(current==='base')reading.textContent=text;},
      onProbe(){updateProbe();shareField();}
    });
    id('field-nav').append(...host.querySelectorAll('.bfv-tools button'));
    const panel=host.querySelector('.bfv-settings');
    id('base-field-options').append(panel.querySelector('.bfv-options'),host.querySelector('.bfv-tools'));
    panel.remove();
    host.querySelector('.probe-bar').append(document.querySelector('.field-links'));
    initial=chart.getSelection();
    const v=initial.viewport,prefix=legacy?'t':'f';
    const restored={cx:num(prefix+'cx',legacy ? .42:v.cx),cy:num(prefix+'cy',v.cy),span:num(prefix+'span',legacy?5.8:v.span)};
    if((legacy||['fcx','fcy','fspan'].some(k=>params.has(k))) && restored.span>=1e-6 && restored.span<=1000 &&
        Math.max(Math.abs(restored.cx),Math.abs(restored.cy))*Number.EPSILON<restored.span/1000)chart.setViewport(restored);
    if(legacy||params.has('fre')||params.has('fim')){
      chart.setProbe(num(prefix+'re',legacy?-1:initial.base.re),num(prefix+'im',legacy ? .45:initial.base.im));
    }
    picker=HeightPicker.mount(id('height-picker'),{...height,onChange:setHeight});
  }
  function select(view,options={}){
    if(!Object.hasOwn(panels,view))return;
    const changed=view!==current;
    if(changed&&document.fullscreenElement&&panels[current]?.contains(document.fullscreenElement))
      document.exitFullscreen?.().catch(()=>{});
    if(changed&&current==='base'){picker.flush();chart.setActive(false);}
    if(changed&&current==='height'){
      const toggle=panels.height.querySelector('.picker-toggle');
      if(toggle?.getAttribute('aria-expanded')==='true')toggle.click();
    }
    current=view;
    updateLaw(view);
    for(const [key,panel] of Object.entries(panels))panel.hidden=key!==view;
    for(const radio of choices.querySelectorAll('input'))radio.checked=radio.value===view;
    if(changed){
      panels[view].querySelector('.guide-slot').append(intro);
      toggleHelp(false);
      id('plot-guide').href='../math/#'+(view==='height'?'base-plane-plate':'tower-dynamics');
      reading.textContent=view==='height'?id('tx-mode-reading').textContent:(id('field-description')?.textContent||'');
      description.innerHTML=view==='height'?original:
        'Each point is a complex base λ. Choose an integer height <i>n</i> from 1 to 100 to compare towers of that height.';
    }
    if(view==='base'){
      if(valid(options.height))height=towerHeight(options.height.re);
      if(!chart){chooseMode(options.mode);mountBase(options);}
      else if(valid(options.height)){
        picker.set(height.re,height.im);chart.setHeight(height.re,height.im);
      }
      chooseMode(options.mode);
      chart.setActive(true);
      if(options.viewport)chart.setViewport(options.viewport);
      if(valid(options.base))chart.setProbe(options.base.re,options.base.im);
      updateProbe();shareField();
    }else if(changed)TetrationExplorer.refresh();
    if(changed)document.dispatchEvent(new CustomEvent('tetration:viewchange',{detail:{view}}));
  }
  function jump(view,options){
    select(view,options);
    const url=new URL(location.href);
    for(const key of oldKeys)url.searchParams.delete(key);
    if(view!=='base')for(const key of fieldKeys)url.searchParams.delete(key);
    mapPath(url,view);
    if(web()&&url.href!==location.href)history.replaceState(null,'',url);
    window.scrollTo(0,0);
  }
  choices.addEventListener('change',e=>{if(e.target.name==='slice')jump(e.target.value);});
  id('same-base').addEventListener('click',async()=>{
    const {base}=chart.getSelection();
    if(!valid(base)||(!base.re&&!base.im))return;
    picker.flush();
    const z={...height};jump('height');
    if(await TetrationExplorer.setComplexBase(base.re,base.im))TetrationExplorer.probe(z.re,z.im);
  });
  window.TetrationViews=Object.freeze({
    select(view,options){if(options)jump(view,options);else select(view);},
    getView:()=>current
  });
  settings.addEventListener('click',()=>{
    const panel=id('base-field-options');
    panel.hidden=!panel.hidden;settings.setAttribute('aria-expanded',String(!panel.hidden));
  });
  for(const button of document.querySelectorAll('.picker-toggle')){
    button.addEventListener('click',()=>{
      const expanded=button.getAttribute('aria-expanded')==='true';
      button.setAttribute('aria-expanded',String(!expanded));
      id(button.getAttribute('aria-controls')).parentElement.classList.toggle('picker-open',!expanded);
    });
  }
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||document.fullscreenElement)return;
    const open=panels[current]?.querySelector('.picker-toggle[aria-expanded="true"]');
    const button=current==='height'?id('tx-settings-toggle'):settings;
    if(open?.offsetWidth){open.click();open.focus();}
    else if(button?.getAttribute('aria-expanded')==='true'){button.click();button.focus();}
    else if(!help.hidden){toggleHelp(false);rule.focus();}
  });
  function route(){
    const hash=location.hash.slice(1);
    const chapters={super:'inverses',sexp:'iteration',ssqrt:'super-root',srt:'super-roots',slog:'super-logarithm'};
    if(Object.hasOwn(chapters,hash)){location.replace('../math/#'+chapters[hash]);return;}
    if((!hash&&/\/base\/(?:index\.html)?$/.test(location.pathname))||['base','base-field','tower-plane'].includes(hash))select('base');
    else if(!hash||hash==='height'||hash==='explore'){
      select('height');
      if(web()){
        const url=new URL(location.href);
        mapPath(url,'height');
        if(url.href!==location.href)history.replaceState(null,'',url);
      }
    }
    else if(!current)select('height');
  }
  route();window.addEventListener('hashchange',route);
})();
