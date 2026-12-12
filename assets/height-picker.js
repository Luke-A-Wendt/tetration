/* Select the complex height that is held fixed across the base-plane field. */
(() => {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const fmt = x => String(Number(x.toPrecision(7))).replace(/-/g, '−');
  const clean = x => Object.is(x,-0) ? 0 : x;
  function tickStep(minimum) {
    const power = 10 ** Math.floor(Math.log10(minimum));
    return [1,2,5,10].find(n => n * power >= minimum) * power;
  }

  function mount(host,{re=3, im=0, onChange=()=>{}}={}) {
    host.classList.add('height-picker');
    host.innerHTML = `
      <div class="hp-head"><h3>Height plane <i>z</i></h3>
        <div class="hp-tools"><button type="button" data-hp="out" aria-label="Zoom out of height selector">−</button><button type="button" data-hp="in" aria-label="Zoom in on selected height">+</button><button type="button" data-hp="home" aria-label="Reset height selector">Reset</button></div></div>
      <svg data-hp="map" role="img" tabindex="0" aria-label="Complex height selector. Use arrow keys to move, Shift and an arrow for one unit, plus or minus to zoom."></svg>
      <p class="hp-reading">Drag to set z. Circles mark integers.</p>
      <form class="hp-values"><label>Re <i>z</i><input type="number" data-hp="re" step="any" required aria-label="Exact real part of fixed height"></label>
      <label>Im <i>z</i><input type="number" data-hp="im" step="any" required aria-label="Exact imaginary part of fixed height"></label>
      <button type="submit" aria-label="Set height">Set</button></form>`;
    const item = name => host.querySelector('[data-hp="'+name+'"]');
    const svg=item('map'), form=host.querySelector('form'), real=item('re'), imag=item('im');
    let x=Number.isFinite(re)?clean(re):3, y=Number.isFinite(im)?clean(im):0;
    let cx=1, cy=0, radius=4.5, geometry, drag=null, timer=0, lastX=x,lastY=y;

    function node(tag,attrs,value) {
      const n=document.createElementNS(NS,tag);
      for(const [key,v] of Object.entries(attrs)) n.setAttribute(key,v);
      if(value!==undefined)n.textContent=value;
      return n;
    }
    function draw() {
      const {width:boxWidth,height:boxHeight}=svg.getBoundingClientRect();
      const width=Math.max(185,boxWidth||280), height=Math.max(160,boxHeight||214);
      const l=30,r=width-13,t=19,b=height-31;
      const scale=(r-l)/(2*radius);
      geometry={l,r,t,b,scale,width,height};
      const px=v=>(l+r)/2+(v-cx)*scale, py=v=>(t+b)/2-(v-cy)*scale;
      const xmin=cx-radius,xmax=cx+radius,ymin=cy-(b-t)/(2*scale),ymax=cy+(b-t)/(2*scale);
      svg.setAttribute('viewBox',`0 0 ${width} ${height}`);
      svg.setAttribute('aria-label',`Selected height: real part ${fmt(x)}, imaginary part ${fmt(y)}. Arrow keys move, Shift and an arrow moves one unit, plus and minus zoom.`);
      const group=node('g',{}), line=(x1,y1,x2,y2,color,dashed=false)=>group.append(node('line',{x1,y1,x2,y2,stroke:color,...(dashed?{'stroke-dasharray':'3 3'}:{})}));
      const label=(a,b,str,anchor='middle')=>group.append(node('text',{x:a,y:b,'text-anchor':anchor,fill:'#d5d5d5'},str));
      function ticks(lo,hi,step,cb) {
        const first=Math.ceil(lo/step),last=Math.floor(hi/step);
        if(!Number.isSafeInteger(first)||!Number.isSafeInteger(last)) return;
        for(let i=first;i<=last;i++)cb(clean(i*step));
      }
      const step=tickStep(35/scale);
      ticks(xmin,xmax,step,v=>{line(px(v),t,px(v),b,'#282828');label(px(v),b+14,fmt(v));});
      ticks(ymin,ymax,step,v=>{line(l,py(v),r,py(v),'#282828');label(l-4,py(v)+4,fmt(v),'end');});
      group.append(node('rect',{x:l,y:t,width:r-l,height:b-t,fill:'none',stroke:'#545454'}));
      if(xmin<=0&&0<=xmax)line(px(0),t,px(0),b,'#888');
      if(ymin<=0&&0<=ymax){
        line(l,py(0),r,py(0),'#999');
        const stride=Math.max(1,tickStep(10/scale));
        ticks(xmin,xmax,stride,n=>group.append(node('circle',{cx:px(n),cy:py(0),r:2.8,stroke:'#eee',fill:'#050505'})));
      }
      const a=px(x),c=py(y);
      if(a>=l&&a<=r&&c>=t&&c<=b){
        group.append(node('circle',{cx:a,cy:c,r:5.5,stroke:'#fff','stroke-width':1.7,fill:'#000'}));
        group.append(node('circle',{cx:a,cy:c,r:2,fill:'#fff'}));
      }
      label(l,t-5,'Im z','start');label(r,b+28,'Re z','end');
      svg.replaceChildren(group);
    }
    function ensureVisible() {
      const ry=geometry ? (geometry.b-geometry.t)*radius/(geometry.r-geometry.l) : radius*.72;
      if(Math.abs(cx-x)>radius*.97)cx=x;
      if(Math.abs(cy-y)>ry*.97)cy=y;
      // At very large coordinates a narrower span can fall below one floating-point unit.
      radius=Math.max(radius,64*Number.EPSILON*Math.max(Math.abs(cx),Math.abs(cy)));
    }
    function sync() {
      real.value=String(x);imag.value=String(y);
      const fixed=document.getElementById('fixed-height');
      if(fixed)fixed.textContent='z = '+fmt(x)+(y===0?'':(y<0?' − ':' + ')+fmt(Math.abs(y))+'i');
      draw();
    }
    function emit(){
      window.clearTimeout(timer);timer=0;
      if(x===lastX && y===lastY)return;
      lastX=x;lastY=y;onChange(x,y);
    }
    function choose(a,b,dragging=false,keepView=false) {
      if(!Number.isFinite(a)||!Number.isFinite(b))return;
      x=clean(a);y=clean(b);if(!keepView)ensureVisible();sync();
      if(dragging){if(!timer)timer=window.setTimeout(emit,100);}else emit();
    }
    function zoom(factor){cx=x;cy=y;radius=Math.min(1e6,Math.max(.00002,radius*factor));ensureVisible();draw();}
    function pick(ev,dragging){
      const rect=svg.getBoundingClientRect(),g=geometry;
      const u=(ev.clientX-rect.left)*g.width/rect.width,v=(ev.clientY-rect.top)*g.height/rect.height;
      if(!dragging && drag===null && (u<g.l||u>g.r||v<g.t||v>g.b))return false;
      let a=cx+(Math.max(g.l,Math.min(g.r,u))-(g.l+g.r)/2)/g.scale;
      let b=cy-(Math.max(g.t,Math.min(g.b,v))-(g.t+g.b)/2)/g.scale;
      if(Math.abs(b)*g.scale<6){
        b=0;
        const stride=Math.max(1,tickStep(10/g.scale)),n=Math.round(a/stride)*stride;
        if(Math.abs(a-n)*g.scale<7)a=n;
      }
      choose(Number(a.toPrecision(13)),Number(b.toPrecision(13)),dragging,true);
      return true;
    }
    svg.addEventListener('pointerdown',ev=>{
      if(drag!==null||ev.button!==0)return;
      if(!pick(ev,false))return;
      drag=ev.pointerId;svg.setPointerCapture(drag);
    });
    svg.addEventListener('pointermove',ev=>{if(ev.pointerId===drag)pick(ev,true);});
    svg.addEventListener('pointerup',ev=>{if(ev.pointerId===drag){pick(ev,false);drag=null;}});
    svg.addEventListener('lostpointercapture',()=>{drag=null;emit();});
    svg.addEventListener('keydown',ev=>{
      const unit=ev.shiftKey?1:tickStep(radius/40);
      const dirs={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowDown:[0,-1],ArrowUp:[0,1]};
      if(dirs[ev.key]){
        ev.preventDefault();const [dx,dy]=dirs[ev.key];
        choose(dx?Number((x+dx*unit).toPrecision(14)):x,dy?Number((y+dy*unit).toPrecision(14)):y);
      }else if(['+','=','-'].includes(ev.key)){
        ev.preventDefault();zoom(ev.key==='-'?1.6:1/1.6);
      }
    });
    item('out').addEventListener('click',()=>zoom(1.6));
    item('in').addEventListener('click',()=>zoom(1/1.6));
    item('home').addEventListener('click',()=>{cx=1;cy=0;radius=4.5;draw();});
    form.addEventListener('submit',ev=>{ev.preventDefault();choose(real.valueAsNumber,imag.valueAsNumber);});
    const observer=typeof ResizeObserver==='function'?new ResizeObserver(draw):null;
    observer?.observe(svg);ensureVisible();sync();
    return {set(a,b){
      if(!Number.isFinite(a)||!Number.isFinite(b))return;
      window.clearTimeout(timer);timer=0;
      lastX=x=clean(a);lastY=y=clean(b);ensureVisible();sync();
    },destroy(){window.clearTimeout(timer);observer?.disconnect();host.replaceChildren();}};
  }
  window.HeightPicker=Object.freeze({mount});
})();
