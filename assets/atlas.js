/* Hash routes work on a local disk, a static host, or a repository subdirectory. */
(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  function route() {
    const hash=location.hash.slice(1);
    if (hash.startsWith('preset-') || ['explorer','height-map','phase-growth','phase-contours','magnitude-contours','animate-phase','base-animation','tx-controls','pin-input'].includes(hash)) {
      window.TetrationViews?.select('height');
    }
    if(hash==='height-map'){
      const button=byId('change-base');
      if(button?.offsetWidth && button.getAttribute('aria-expanded')==='false')button.click();
    }
    if (['animate-phase','base-animation','tx-controls','pin-input'].includes(hash)) {
      if (byId('tx-controls')?.hidden) byId('tx-settings-toggle').click();
      if (hash==='pin-input') byId('pin-input').closest('details').open=true;
      if (hash!=='animate-phase') byId(hash)?.scrollIntoView();
    }
    if(hash==='phase-growth'){
      window.TetrationExplorer?.setBase(Math.E);
      window.TetrationExplorer?.mode('phase-contours');
      window.TetrationExplorer?.preset('growth');
      window.TetrationExplorer?.probe(2.4,.03);
      window.scrollTo(0,0);
    }else if(hash==='animate-phase'){
      window.TetrationExplorer?.mode('phase-contours');
      byId('base-animation')?.scrollIntoView();
    }else if(hash==='phase-contours' || hash==='magnitude-contours'){
      window.TetrationExplorer?.mode(hash);
      window.scrollTo(0,0);
    }else if(hash.startsWith('preset-')){
      window.TetrationExplorer?.setBase(Math.E);
      window.TetrationExplorer?.preset(hash.slice(7));
      window.scrollTo(0,0);
    }
  }
  document.addEventListener('click',event=>{
    const link=event.target.closest('a[href^="#preset-"], a[href="#phase-contours"], a[href="#phase-growth"], a[href="#magnitude-contours"], a[href="#animate-phase"], a[href="#base-animation"], a[href="#pin-input"], a[href="#tx-controls"]');
    if(link && link.hash===location.hash){event.preventDefault();route();}
  });
  byId('pin-input').addEventListener('submit',event=>{
    event.preventDefault();
    const form=event.currentTarget, x=form.elements.re.valueAsNumber, y=form.elements.im.valueAsNumber;
    if(!Number.isFinite(x)||!Number.isFinite(y))return;
    window.TetrationExplorer.probe(x,y);
    byId('probe-answer').textContent=document.querySelector('#explorer [data-val="output"]').textContent;
  });
  // Share the selected base, including from repository subdirectories and local files.
  const explorer=byId('explorer');
  const explorerApi=window.TetrationExplorer;
  function shareBase(a,b,alternate) {
    if (!/^https?:$/.test(location.protocol) || !Number.isFinite(a) || !Number.isFinite(b)) return;
    const url=new URL(location.href);
    const alias=explorerApi.basePointId(a,b);
    if(a===Math.E && b===0)url.searchParams.delete('base');else url.searchParams.set('base',alias||String(a));
    if(!alias && b!==0)url.searchParams.set('im',String(b));else url.searchParams.delete('im');
    if(alternate)url.searchParams.set('chart','alternate');else url.searchParams.delete('chart');
    if((a!==Math.E || b!==0) && (url.hash.startsWith('#preset-') || url.hash==='#phase-growth'))url.hash='explore';
    if(url.href!==location.href)history.replaceState(null,'',url);
  }
  explorer.addEventListener('tetration:base',event=>{
    byId('probe-answer').textContent='';
    if(event.detail.source!=='animation' && event.detail.source!=='base-map')
      shareBase(event.detail.base,event.detail.baseIm??0,event.detail.info.branch==='alternate');
  });
  function shareSelection(event){
    if(Number.isFinite(event.detail?.base))
      shareBase(event.detail.base,event.detail.baseIm??0,!!event.detail.isAlternate);
  }
  explorer.addEventListener('tetration:playbackstop',shareSelection);
  explorer.addEventListener('tetration:base-map-commit',shareSelection);
  const link=explorer.querySelector('a[href="math.html#base-convergence"]');
  function convergenceLink(a,b){
    if(link)link.href='math.html?'+new URLSearchParams({base:a,im:b})+'#base-convergence';
  }
  explorer.addEventListener('tetration:base',e=>convergenceLink(e.detail.base,e.detail.baseIm));
  convergenceLink(Math.E,0);
  const params=new URLSearchParams(location.search);
  if((params.has('base')||params.has('im')) && !(location.hash.startsWith('#preset-')||location.hash==='#phase-growth')){
    const requested=params.get('base')??'e';
    const named=explorerApi.basePoint(requested);
    const a=named?named[0]:Number(requested);
    const b=params.has('im')?Number(params.get('im')):named?.[1]??0;
    if(Number.isFinite(a)&&Number.isFinite(b)&&(a!==0||b!==0))
      window.TetrationExplorer.setComplexBase(a,b,params.get('chart')==='alternate');
  }
  if(location.hash==='#explore' && params.has('zre')){
    const x=Number(params.get('zre')),y=Number(params.get('zim')??0);
    if(Number.isFinite(x)&&Number.isFinite(y))explorerApi.probe(x,y);
  }
  window.addEventListener('hashchange',route);route();
})();
