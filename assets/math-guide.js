/* Reading, references, and the interactive figure gallery live on math.html. */
(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const fold = document.querySelector('.guide-fold');
  const compact = window.matchMedia('(max-width: 750px)');
  function sizeGuide(){fold.open=!compact.matches;}
  sizeGuide();
  compact.addEventListener('change',sizeGuide);
  fold.addEventListener('click',e=>{
    if(compact.matches && e.target.closest('a'))fold.open=false;
  });
  function openSection(){
    const target=byId(location.hash.slice(1));
    if(!target)return;
    for(let node=target;node;node=node.parentElement){
      if(node.tagName==='DETAILS')node.open=true;
    }
    target.scrollIntoView({block:'start'});
  }
  window.addEventListener('hashchange',openSection);
  if(location.hash)window.addEventListener('load',openSection,{once:true});
  const plates = [
    {name:'The reference contours',file:'overview-axes',kind:'Height plane',preset:'overview',caption:'The curves trace constant real and imaginary parts of T(z) in the height plane. The isolated point marks z = 3. The view extends slightly left of −4 to show the end of the narrow loop.'},
    {name:'A logarithmic branch point',file:'branch',kind:'Height plane',preset:'branch',caption:'A detail centered near z = −2. Taking one logarithm backward from the simple zero at −1 creates the branch point. The upper and lower sides of the cut are sampled separately.'},
    {name:'The onset of rapid growth',file:'growth',kind:'Height plane',preset:'growth',caption:'The contour spacing contracts as positive real heights grow. This historical figure shades magnitudes above 65. The interactive map has no fixed magnitude limit.'},
    {name:'The conjugate fixed points',file:'limits',kind:'Output plane',preset:'limits',caption:'Start at T(0) = 1 and increase or decrease the imaginary height. Arrows point toward L and L*, where exp(w) = w. The inset enlarges the upper trajectory near L.'},
    {name:'The log-magnitude surface',file:'surface',kind:'Surface over the height plane',preset:null,caption:'An oblique view of log(1 + |T(x + iy)|) above the input rectangle −1.85 ≤ x ≤ 2.85 and |y| ≤ 2.25. The mesh runs along lines of constant x and y. The bright crest lies near the positive real axis. The vertical scale is compressed logarithmically.'}
  ];
  function el(tag,text,cls) {
    const node=document.createElement(tag);
    if(text!==undefined) node.textContent=text;
    if(cls) node.className=cls;
    return node;
  }
  const plateList=byId('plate-list');
  const picker=el('label','View ','plate-picker');
  const choices=el('select');
  for (const plate of plates) choices.append(el('option',plate.name));
  picker.append(choices);
  const fig=el('figure',undefined,'plate');
  const img=el('img');
  img.loading='lazy';
  const cap=el('figcaption');
  const type=el('span',undefined,'plate-type');
  const caption=el('p');
  const actions=el('div',undefined,'plate-actions');
  const enlarge=el('button','Full size');
  enlarge.type='button';
  const explore=el('a','Explore this region');
  actions.append(enlarge,explore);
  cap.append(type,caption,actions);
  fig.append(img,cap);
  plateList.append(picker,fig);
  function selectPlate() {
    const plate=plates[choices.selectedIndex];
    img.src='../assets/figures/'+plate.file+'.webp';
    img.alt=plate.name;
    type.textContent=plate.kind;
    caption.textContent=plate.caption;
    explore.hidden=!plate.preset;
    if(plate.preset)explore.href='../height/#preset-'+plate.preset;
    else explore.removeAttribute('href');
  }
  choices.selectedIndex=0;
  choices.addEventListener('change',selectPlate);
  enlarge.addEventListener('click',()=>showPlate(choices.selectedIndex));
  selectPlate();
  function showPlate(i) {
    const p=plates[i];
    byId('plate-title').textContent=p.name;byId('plate-caption').textContent=p.caption;
    byId('plate-large').src='../assets/figures/'+p.file+'.webp';byId('plate-large').alt=p.name;
    byId('plate-dialog').showModal();
  }
  const plateDialog=byId('plate-dialog');
  plateDialog.querySelector('.close').addEventListener('click',()=>plateDialog.close());
  plateDialog.addEventListener('click',event=>{
    if(event.target!==plateDialog)return;
    const {left,right,top,bottom}=plateDialog.getBoundingClientRect();
    if(event.clientX<left || event.clientX>right || event.clientY<top || event.clientY>bottom)plateDialog.close();
  });
  const contents=document.querySelector('.book-nav nav');
  if(contents && 'IntersectionObserver' in window){
    const entries=Array.from(contents.querySelectorAll('a[href^="#"]'),link=>({
      link, heading:byId(link.hash.slice(1))
    })).filter(item=>item.heading);
    // Select the last linked heading crossed by the top quarter of the viewport.
    // Observe its first heading when an anchor names an entire section.
    const reader=new IntersectionObserver(()=>{
      let active=null;
      const line=window.innerHeight*.25;
      for(const entry of entries){
        if(entry.heading.getBoundingClientRect().top<=line)active=entry.link;
      }
      for(const {link} of entries){
        if(link===active)link.setAttribute('aria-current','location');
        else link.removeAttribute('aria-current');
      }
    },{rootMargin:'0px 0px -75% 0px'});
    for(const {heading} of entries)reader.observe(heading.querySelector('h2')??heading);
  }
})();
