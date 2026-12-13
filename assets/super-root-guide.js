/* Real slice of the square super-root in the mathematical guide. */
(() => {
  'use strict';
  const figure=document.getElementById('root-figure');
  if(!figure)return;
  const svg=figure.querySelector('svg'),range=figure.querySelector('input'),
    minimum=Math.exp(-1/Math.E),pair=Math.SQRT1_2;
  const view=x=>42+380*x,level=y=>193-(y-.6)*249;
  const fmt=v=>String(+v.toPrecision(8)).replace(/-/g,'−');
  function node(name,attributes,text){
    const e=document.createElementNS('http://www.w3.org/2000/svg',name);
    for(const [k,v] of Object.entries(attributes))e.setAttribute(k,v);
    if(text!==undefined)e.textContent=text;
    svg.append(e);return e;
  }
  const label=(x,y,str,align='middle')=>node('text',{x,y,fill:'#ddd','font-size':12,'text-anchor':align},str);
  const line=(x1,y1,x2,y2,stroke='#404040')=>node('line',{x1,y1,x2,y2,stroke});
  for(const [v,text] of [[0,'0'],[.25,'¼'],[1/Math.E,'1/e'],[.5,'½'],[.75,'¾'],[1,'1']]){
    line(view(v),15,view(v),193);label(view(v),211,text);
  }
  for(const v of [.7,.8,.9,1,1.1,1.2]){
    line(42,level(v),498,level(v));label(34,level(v)+4,String(v),'end');
  }
  line(42,193,498,193,'#858585');line(42,15,42,193,'#858585');
  label(42,14,'aᵃ','start');label(497,211,'a');
  const points=Array.from({length:601},(_,j)=>{
    const a=j/500;return view(a)+','+level(a===0?1:a**a);
  });
  node('polyline',{points:points.join(' '),fill:'none',stroke:'white','stroke-width':1.8});
  node('circle',{cx:view(0),cy:level(1),r:3.5,fill:'black',stroke:'white'});
  const target=line(42,0,498,0,'#ccc');target.setAttribute('stroke-dasharray','5 4');
  const markers=[0,1].map(()=>node('circle',{r:4.3,fill:'white',stroke:'#000','stroke-width':1.2}));
  function draw(u){
    range.value=String(u);
    const real=u>=minimum,dual=u>minimum&&u<1;
    const a=SuperFunctions.root(u,0),b=SuperFunctions.root(u,0,0,true);
    const y=level(u);
    target.setAttribute('y1',y);target.setAttribute('y2',y);
    for(const [j,r] of [a,b].entries()){
      const marker=markers[j],visible=j?dual:real;
      marker.setAttribute('visibility',visible?'visible':'hidden');
      if(visible){marker.setAttribute('cx',view(r.re));marker.setAttribute('cy',y);}
    }
    const sentence=!real?'No positive real base. The two roots at lift zero are '+fmt(a.re)+' ± '+fmt(a.im)+'i.':
      dual?'Two real bases, '+fmt(b.re)+' and '+fmt(a.re)+'.':
      u===minimum?'The roots meet at 1/e ≈ '+fmt(a.re)+'.':'One positive real base, '+fmt(a.re)+'.';
    figure.querySelector('#root-value').textContent=fmt(u);
    figure.querySelector('#root-solution').textContent=sentence;
    svg.setAttribute('aria-label','a to the power a at target '+fmt(u)+'. '+sentence);
  }
  range.addEventListener('input',()=>draw(Number(range.value)));
  for(const b of figure.querySelectorAll('[data-root]'))
    b.addEventListener('click',()=>draw(({min:minimum,pair,one:1})[b.dataset.root]));
  draw(pair);
})();
