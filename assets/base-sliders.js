/* Intersect each coordinate slice with the neutral multiplier curve.
   lambda = exp(mu exp(-mu)), mu = exp(i theta). */
(() => {
  'use strict';
  const pi=Math.PI, lowerBase=Math.exp(-Math.E), upperBase=Math.exp(1/Math.E);
  // The lower half of the boundary is the conjugate of the upper half.
  function argument(t){
    return t < .01 ? t*t*t*(1/6-t*t*(1/120-t*t/5040)) : t-Math.sin(t);
  }
  function boundary(t){
    if(t===0)return [upperBase,0];
    if(t===pi)return [lowerBase,0];
    const r=Math.exp(-Math.cos(t)),v=argument(t);
    const m=Math.exp(r*Math.cos(v)),w=r*Math.sin(v);
    return [m*Math.cos(w),m*Math.sin(w)];
  }
  function slope(t,axis){
    const [x,y]=boundary(t), v=argument(t),r=Math.exp(-Math.cos(t));
    const u=r*(Math.sin(t)*Math.cos(v)-(1-Math.cos(t))*Math.sin(v));
    const w=r*(Math.sin(t)*Math.sin(v)+(1-Math.cos(t))*Math.cos(v));
    return axis===0?x*u-y*w:y*u+x*w;
  }
  function bisect(fn,l,h){
    const sign=fn(l)>0;
    for(let i=0;i<55;i++){
      const m=(l+h)/2,v=fn(m);
      if(v===0)return m;
      if((v>0)===sign)l=m;else h=m;
    }
    return (l+h)/2;
  }
  const spans=[0,1].map(axis=>{
    const ends=[0,pi];
    for(let i=0;i<256;i++){
      const l=i*pi/256,h=(i+1)*pi/256;
      if(slope(l,axis)*slope(h,axis)<0)ends.push(bisect(t=>slope(t,axis),l,h));
    }
    return ends.sort((a,b)=>a-b);
  });
  function crossings(axis,fixed){
    if(axis===0 && fixed===0)return [lowerBase,upperBase];
    const other=1-axis,ends=spans[other],out=new Set();
    const target=axis===0?Math.abs(fixed):fixed;
    const f=t=>boundary(t)[other]-target;
    function add(t){
      const n=boundary(t)[axis];
      out.add(n);
      if(axis===1 && n!==0)out.add(-n);
    }
    ends.forEach((t,i)=>{
      if(f(t)===0)add(t);
      if(i && f(ends[i-1])*f(t)<0)add(bisect(f,ends[i-1],t));
    });
    return [...out].sort((a,b)=>a-b);
  }
  const root = document.querySelector('#explorer');
  const form = root.querySelector('.txbaseform');
  const optionsPanel = form.querySelector('#base-options-panel');
  const toggle = form.querySelector('.base-options');
  const fields = [form.querySelector('[data-base-value]'), form.querySelector('[data-base-im]')];
  const numberLabel = x => String(Number(x.toPrecision(7))).replace('-', '−');
  // Static names always denote the same coordinate, regardless of the other slider.
  const names=new Map([
    [-pi,'−π'],[-1,'−1'],[0,'0'],[.5,'½'],[1,'1'],[Math.SQRT2,'√2'],[2,'2'],[10,'10'],
    [lowerBase,'<i>e</i><sup>−<i>e</i></sup>'],[upperBase,'<i>e</i><sup>1/<i>e</i></sup>'],
    [Math.E,'<i>e</i>'],[pi,'π']
  ]);
  const plainName = html => html.replace(/<sup>/g,'^(').replace(/<\/sup>/g,')').replace(/<[^>]+>/g,'');
  function openOptions(open) {
    optionsPanel.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
  }
  toggle.addEventListener('click', () => openOptions(optionsPanel.hidden));

  const axes = fields.map((field, i) => {
    const name = i ? 'Imaginary' : 'Real';
    const symbol = i ? 'b' : 'a';
    const oldLabel = field.parentElement;
    const box = document.createElement('div');
    box.className = 'coordinate';
    oldLabel.before(box);
    box.innerHTML = '<div class="coordinate-head"><label class="coordinate-name"></label>'+
      '<span class="coordinate-value"><span aria-hidden="true"></span></span></div>'+
      '<div class="coordinate-track"><input type="range" step="any"><div class="coordinate-ticks" aria-hidden="true"></div></div>'+
      '<div class="coordinate-marks"></div>';
    const title = box.querySelector('label');
    title.innerHTML = name + ' <i>' + symbol + '</i>';
    title.htmlFor = 'slider-base-' + symbol;
    const slider = box.querySelector('[type=range]');
    slider.id = title.htmlFor;
    slider.setAttribute('aria-label', name + ' part of λ');
    const value = box.querySelector('.coordinate-value');
    value.append(field);
    oldLabel.remove();
    const bounds = document.createElement('fieldset');
    bounds.className = 'coordinate-bounds';
    bounds.innerHTML = '<legend>' + name + ' range</legend><div><label>Lower<input type="number" step="any"></label>'+
      '<label>Upper<input type="number" step="any"></label></div><p class="slice-boundary"></p>';
    optionsPanel.querySelector('.base-bounds').append(bounds);
    const [lo,hi] = bounds.querySelectorAll('input');
    const summary = bounds.querySelector('.slice-boundary');
    slider.min = lo.value = i ? -pi : 0;
    slider.max = hi.value = pi;
    return {
      field, slider, box, lo, hi, summary,
      ticks:box.querySelector('.coordinate-ticks'), marks:box.querySelector('.coordinate-marks'),
      readout:value.firstElementChild
    };
  });

  function commit() {
    form.requestSubmit();
  }

  function setDraft(axis, x) {
    axis.field.value = String(x);
    axis.field.dispatchEvent(new Event('input', {bubbles:true}));
  }

  function axisLabels(i,lower,upper){
    const ends=i?'b':'a';
    const values=new Map();
    const add=(x,label,priority)=>{
      if(x>=lower && x<=upper)values.set(x,{x,label,priority});
    };
    add(lower,names.get(lower)??('<i>'+ends+'</i><sub>min</sub>'),1);
    add(upper,names.get(upper)??('<i>'+ends+'</i><sub>max</sub>'),1);
    for(const x of (i?[-pi,-1,0,1,pi]:[0,lowerBase,1,upperBase,Math.E,pi])){
      add(x,names.get(x),x===0?3:2);
    }
    return [...values.values()];
  }

  function showMarks(axis,i,fixed){
    const {slider,lo,hi,marks,ticks,summary}=axis;
    const lower=Number(slider.min),upper=Number(slider.max);
    const width=marks.getBoundingClientRect().width;
    const layout=[lower,upper,Math.round(width)].join('/');
    const key=[fixed,layout].join('/');
    if(axis.markKey===key)return;
    axis.markKey=key;
    const refs=axisLabels(i,lower,upper);
    const intersections=crossings(i,fixed).filter(x=>x>=lower && x<=upper);
    summary.innerHTML=intersections.length?'Neutral boundary in range · '+intersections.map(x=>
      names.get(x)??numberLabel(x)).join(', '):'No neutral boundary in range.';
    const position=x=>(x-lower)/(upper-lower);
    ticks.replaceChildren();
    for(const x of new Set([...refs.map(entry=>entry.x),...intersections])){
      const tick=document.createElement('i');
      if(intersections.includes(x))tick.className='at-boundary';
      tick.style.left=position(x)*100+'%';
      ticks.append(tick);
    }
    if(axis.layout===layout)return;
    axis.layout=layout;
    marks.replaceChildren();
    // Greedy placement keeps common neighboring references such as 0 and
    // exp(−e) legible while reserving the actual positions for the tick marks.
    const occupied=[];
    for(const {x,label} of refs.sort((a,b)=>b.priority-a.priority || a.x-b.x)){
      const mark=document.createElement('span');
      mark.innerHTML=label; marks.append(mark);
      const markWidth=mark.getBoundingClientRect().width;
      const maxLeft=width-markWidth;
      if(maxLeft<0){mark.remove();continue;}
      const center=position(x)*width;
      const ideal=Math.min(maxLeft,Math.max(0,center-markWidth/2));
      const starts=[ideal,...occupied.flatMap(([a,b])=>[a-markWidth-5,b+5])];
      const left=starts.filter(v=>v>=0 && v<=maxLeft && Math.abs(v-ideal)<=10
        && occupied.every(([a,b])=>v+markWidth+4<=a || b+4<=v))
        .sort((a,b)=>Math.abs(a-ideal)-Math.abs(b-ideal))[0];
      if(left===undefined){mark.remove();continue;}
      occupied.push([left,left+markWidth]);
      mark.style.left=left+'px';
      mark.title=(i?'b':'a')+' = '+x;
    }
    // Prevent a stale invalid bound from blocking the form after a later edit.
    if(Number(lo.value)===lower && Number(hi.value)===upper){
      lo.setCustomValidity(''); hi.setCustomValidity('');
    }
  }

  function sync() {
    const values = fields.map(field=>field.valueAsNumber);
    if(!values.every(Number.isFinite)) return;
    axes.forEach((axis,i)=>{
      const {slider,lo,hi,readout}=axis, n=values[i];
      if(n < Number(slider.min)) slider.min = lo.value = n;
      if(n > Number(slider.max)) slider.max = hi.value = n;
      slider.value=n;
      const name=names.get(n);
      if(name)readout.innerHTML=name;else readout.textContent=numberLabel(n);
      slider.setAttribute('aria-valuetext',name?plainName(name):String(n));
      readout.parentElement.title='Edit exact value · '+n;
      const progress=(n-Number(slider.min))/(Number(slider.max)-Number(slider.min));
      slider.style.setProperty('--coordinate-progress',100*progress+'%');
      showMarks(axis,i,values[1-i]);
    });
  }

  axes.forEach(axis=>{
    const {field,slider,lo,hi}=axis;
    field.addEventListener('input',sync);
    field.addEventListener('change',()=>{if(field.checkValidity())commit();else field.reportValidity();});
    field.addEventListener('keydown',event=>{
      if(event.key==='Enter'){event.preventDefault();commit();}
    });
    slider.addEventListener('input',()=>{
      const x=slider.valueAsNumber,l=Number(slider.min),h=Number(slider.max);
      // Native range interpolation can return a tiny nonzero at the zero tick.
      // Snap this control only; exact typed, shared and animated values survive.
      const width=Math.max(1,slider.getBoundingClientRect().width-16);
      const nearZero=l<=0 && h>=0 && Math.abs(x)<=(h/2-l/2)/width;
      setDraft(axis,nearZero && x!==l && x!==h ? 0 : x);
    });
    slider.addEventListener('change',commit);
    for(const el of [lo,hi]) {
      el.addEventListener('input',()=>{lo.setCustomValidity('');hi.setCustomValidity('');});
      el.addEventListener('change',()=>{
        const l=lo.valueAsNumber,h=hi.valueAsNumber;
        if(!Number.isFinite(l)||!Number.isFinite(h)||l>=h||!Number.isFinite(h-l)){
          el.setCustomValidity('Enter finite bounds with lower less than upper.');
          el.reportValidity();return;
        }
        slider.min=l;slider.max=h;
        const old=field.valueAsNumber;
        if(old<l||old>h){setDraft(axis,Math.min(h,Math.max(l,old)));commit();} else sync();
      });
      el.addEventListener('invalid',()=>openOptions(true));
    }
  });
  if(typeof ResizeObserver==='function'){
    const observer=new ResizeObserver(sync);
    axes.forEach(axis=>observer.observe(axis.marks));
  } else window.addEventListener('resize',sync);
  root.addEventListener('tetration:base',sync);
  form.addEventListener('submit',sync);
  sync();
})();
