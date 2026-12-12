/* Select the parameter λ for the complex-height chart. */
(() => {
  'use strict';
  const explorer=document.getElementById('explorer'), api=window.TetrationExplorer;
  if(!explorer || !api)return;
  const mounts=[...document.querySelectorAll('[data-base-map]')];
  if(!mounts.length)return;
  const turn=2*Math.PI;
  const neutral=[];
  for(let i=0;i<=720;i++){
    const t=turn*i/720, u=Math.cos(t), v=Math.sin(t);
    const r=Math.exp(-u), phase=t-v;
    const magnitude=Math.exp(r*Math.cos(phase)), angle=r*Math.sin(phase);
    neutral.push([magnitude*Math.cos(angle),magnitude*Math.sin(angle)]);
  }
  const landmarks=[
    ['lower','e⁻ᵉ',-4,-10,'right'], ['upper','exp(1/e)',4,15,'left'],
    ['e','e',4,-8,'left']
  ].map(([key,label,dx,dy,align])=>({key,label,dx,dy,align,point:api.basePoint(key)}));
  const initial=api.getView();
  let selected=[initial.base,initial.baseIm];
  let path=window.TetrationAnimation?.getPath() || null;
  let activeRequest=null, queued=null, pointerTarget=null;
  const views=[];
  const fmt=n=>String(Number(n.toPrecision(6))).replace(/-/g,'−');
  const complex=([a,b])=>b===0?fmt(a):a===0?fmt(b)+'i':fmt(a)+(b<0?' − ':' + ')+fmt(Math.abs(b))+'i';
  const same=(p,q)=>p && q && p[0]===q[0] && p[1]===q[1];
  const pointName=point=>api.basePointId(...point);
  const pointLabel=p=>({e:'e',one:'1',i:'i',lower:'e⁻ᵉ',upper:'exp(1/e)'}[pointName(p)] || complex(p));

  function extent(){
    let xmin=Math.min(-.72,selected[0]), xmax=Math.max(3.20,selected[0]);
    let ymin=Math.min(-2.18,selected[1]), ymax=Math.max(2.18,selected[1]);
    if(path?.mode==='circle'){
      xmin=Math.min(xmin,path.center-path.radius);xmax=Math.max(xmax,path.center+path.radius);
      ymin=Math.min(ymin,-path.radius);ymax=Math.max(ymax,path.radius);
    }else if(path){
      const horizontal=path.mode==='real';
      xmin=Math.min(xmin,horizontal?path.lo:path.fixed);xmax=Math.max(xmax,horizontal?path.hi:path.fixed);
      ymin=Math.min(ymin,horizontal?path.fixed:path.lo);ymax=Math.max(ymax,horizontal?path.fixed:path.hi);
    }
    return {x:xmin/2+xmax/2,y:ymin/2+ymax/2,
      rx:Math.min(Number.MAX_VALUE,(xmax/2-xmin/2)*1.05),ry:Math.min(Number.MAX_VALUE,(ymax/2-ymin/2)*1.05)};
  }
  const redraw=()=>{
    const fixed=document.getElementById('fixed-base');
    if(fixed) fixed.textContent='λ = '+pointLabel(selected);
    for(const view of views)view.schedule();
  };
  function publishSelection(){
    explorer.dispatchEvent(new CustomEvent('tetration:base-map-commit',{bubbles:true,detail:api.getView()}));
  }
  function cancelInput(){
    queued=null;pointerTarget=null;
    if(activeRequest){const old=activeRequest;activeRequest=null;old.controller.abort();}
  }
  function applyPoint(p,final){
    if(!p.every(Number.isFinite))return;
    if(p[0]===0 && p[1]===0){
      if(final)cancelInput();
      for(const v of views)v.notice.textContent='Zero has no base logarithm. Select a nonzero point.';
      redraw();return;
    }
    for(const v of views)v.notice.textContent='';
    pointerTarget=p;redraw();
    if(activeRequest){
      if(same(p,activeRequest.point)){queued=null;return;}
      if(!final){queued=p;return;}
      cancelInput();pointerTarget=p;
    }
    if(same(p,selected)){pointerTarget=null;redraw();return;}
    const request={point:p,controller:new AbortController()};
    activeRequest=request;
    api.renderBaseFrame(...p,{signal:request.controller.signal,source:'base-map'})
      .catch(error=>({status:'unsupported',reason:error.message || 'The selected chart is unavailable.'})).then(result=>{
      if(activeRequest!==request)return;
      activeRequest=null;
      const next=queued;queued=null;pointerTarget=null;
      if(result?.status==='unsupported'){
        for(const v of views)v.notice.textContent=result.reason || 'The height chart could not be resolved at this base.';
      }
      if(next)applyPoint(next,false);else redraw();
    });
  }

  for(const mount of mounts){
    const kind=mount.dataset.baseMap;
    mount.innerHTML=`<div class="bm-head"><span class="bm-title">Base plane <i>λ</i></span><div class="bm-tools">
      <button type="button" data-bm-action="out" aria-label="Zoom out on the base plane">−</button>
      <button type="button" data-bm-action="in" aria-label="Zoom in on the base plane">+</button>
      <button type="button" data-bm-action="fit" aria-label="Fit the base plane" title="Fit the landmarks and selected base">Fit</button></div></div>

      <canvas class="bm-canvas" data-bm-canvas tabindex="0" role="group" aria-label="Complex base selector. Click, drag or use the arrow keys to move λ." aria-describedby="bm-value-${kind} bm-help-${kind}"></canvas>
      <div class="bm-foot"><output class="bm-value" aria-live="off" id="bm-value-${kind}"></output>
      <a class="bm-attraction" href="math.html#complex-tower-limits" target="_blank" rel="noopener">Attracting region</a></div>
      <p class="bm-help" id="bm-help-${kind}"><span>Drag to set λ</span><a data-tower-open-base href="#tower-plane">Trace orbit</a></p><p class="bm-notice" role="status"></p>`;
    const canvas=mount.querySelector('canvas'),ctx=canvas.getContext('2d');
    const value=mount.querySelector('.bm-value');
    const notice=mount.querySelector('.bm-notice');
    let camera=extent(),fit=true,frame=0,d=null,dragId=null,last=null;
    function schedule(){
      if(!frame)frame=requestAnimationFrame(()=>{frame=0;draw();});
    }
    function fitView(){fit=true;camera=extent();schedule();}
    function zoom(factor){
      fit=false;
      const next=Math.max(1e-12,Math.min(1e306,camera.rx*factor));
      const ratio=next/camera.rx;
      camera={x:selected[0],y:selected[1],rx:next,ry:Math.max(1e-12,Math.min(1e306,camera.ry*ratio))};schedule();
    }
    function draw(){
      const box=canvas.getBoundingClientRect(),width=box.width,height=box.height;
      if(width<5 || height<5)return;
      const pixelRatio=Math.min(window.devicePixelRatio || 1,2.5);
      const w=Math.round(width*pixelRatio),h=Math.round(height*pixelRatio);
      if(canvas.width!==w || canvas.height!==h){canvas.width=w;canvas.height=h;}
      ctx.setTransform(pixelRatio,0,0,pixelRatio,0,0);
      ctx.fillStyle='#020202';ctx.fillRect(0,0,width,height);
      const l=29,r=width-9,t=19,b=height-32;
      if(fit && dragId===null)camera=extent();
      if(!fit && dragId===null && d && !same(last,selected)){
        const x=d.X(selected[0]),y=d.Y(selected[1]);
        if(x<d.l+5 || x>d.r-5 || y<d.t+5 || y>d.b-5){
          camera.x=selected[0];camera.y=selected[1];
        }
      }
      last=selected;
      const scale=Math.min((r-l)/2/camera.rx,(b-t)/2/camera.ry);
      if(!(scale>0))return;
      const mx=(l+r)/2,my=(t+b)/2;
      const X=x=>mx+(x*scale-camera.x*scale),Y=y=>my-(y*scale-camera.y*scale);
      d={l,r,t,b,scale,X,Y,a:x=>(x-mx)/scale+camera.x,im:y=>(my-y)/scale+camera.y};
      const line=(x0,y0,x1,y1)=>{ctx.beginPath();ctx.moveTo(x0,y0);ctx.lineTo(x1,y1);ctx.stroke();};
      const ring=(x,y,radius,fill,stroke)=>{
        if(!Number.isFinite(x+y+radius) || radius<=0)return;
        ctx.beginPath();ctx.arc(x,y,radius,0,turn);
        if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.stroke();}
      };
      ctx.save();ctx.beginPath();ctx.rect(l,t,r-l,b-t);ctx.clip();
      ctx.beginPath();neutral.forEach(([a,im],i)=>{if(i)ctx.lineTo(X(a),Y(im));else ctx.moveTo(X(a),Y(im));});
      ctx.closePath();ctx.fillStyle='#202020';ctx.fill();ctx.strokeStyle='#c9c9c9';ctx.lineWidth=1.2;ctx.stroke();
      ctx.lineWidth=.8;ctx.strokeStyle='#777';line(l,Y(0),r,Y(0));line(X(0),t,X(0),b);
      ctx.setLineDash([2,4]);ctx.strokeStyle='#7a7a7a';line(X(1),t,X(1),b);ctx.setLineDash([]);

      ctx.font='italic 13px Georgia, serif';ctx.lineWidth=1;
      const occupied=[];
      for(const m of landmarks){
        const x=X(m.point[0]),y=Y(m.point[1]);
        if(x<l-4||x>r+4||y<t-4||y>b+4)continue;
        if(m.key==='lower'||m.key==='upper'){
          ctx.beginPath();ctx.moveTo(x,y-3);ctx.lineTo(x+3,y);ctx.lineTo(x,y+3);ctx.lineTo(x-3,y);ctx.closePath();
          ctx.fillStyle='#111';ctx.fill();ctx.strokeStyle='#eee';ctx.stroke();
        }else ring(x,y,2.1,'#eee',null);
        const sup=m.key==='lower'?'−e':m.key==='upper'?'1/e':'';
        const text=sup?'e':m.label;
        const face='italic 13px Georgia, serif', exponent='italic 10px Georgia, serif';
        ctx.font=face;const textWidth=ctx.measureText(text).width;
        ctx.font=exponent;const tw=textWidth+ctx.measureText(sup).width;ctx.font=face;
        const tx=Math.max(l+1,Math.min(r-tw-1,x+m.dx-(m.align==='right'?tw:0)));
        const ty=Math.min(b-1,Math.max(t+12,y+m.dy));
        if(occupied.some(v=>tx<v[1]+3 && tx+tw>v[0]-3 && ty<v[3]+12 && ty>v[2]-2))continue;
        occupied.push([tx,tx+tw,ty-10,ty]);
        ctx.textAlign='left';ctx.lineWidth=3;ctx.strokeStyle='#090909';ctx.strokeText(text,tx,ty);
        ctx.fillStyle='#e6e6e6';ctx.fillText(text,tx,ty);
        if(sup){
          ctx.font=exponent;ctx.strokeText(sup,tx+textWidth,ty-5);ctx.fillText(sup,tx+textWidth,ty-5);ctx.font=face;
        }
        ctx.lineWidth=1;
      }
      const sx=X(selected[0]),sy=Y(selected[1]);
      ctx.lineWidth=4.4;ring(sx,sy,6,null,'#050505');ctx.lineWidth=2;ring(sx,sy,6,null,'#fff');
      ring(sx,sy,2.2,'#fff',null);
      if(pointerTarget && !same(pointerTarget,selected)){
        const x=X(pointerTarget[0]),y=Y(pointerTarget[1]);
        ctx.strokeStyle='#bbb';ctx.lineWidth=1;line(x-4,y,x+4,y);line(x,y-4,x,y+4);
      }
      ctx.restore();ctx.strokeStyle='#424242';ctx.lineWidth=.8;ctx.strokeRect(l,t,r-l,b-t);
      ctx.font='11px system-ui,sans-serif';ctx.fillStyle='#aaa';
      const span=47/scale;
      const order=10**Math.floor(Math.log10(span));
      const step=[1,2,5,10].map(v=>v*order).find(v=>v>=span) || order*10;
      const ticks=(low,high,cb)=>{
        if(!Number.isFinite(step) || !(step>0))return;
        const first=Math.ceil(low/step-1e-12);
        for(let j=0;j<80;j++){const n=(first+j)*step;if(!Number.isFinite(n)||n>high+step*1e-8)break;cb(n);}
      };
      ctx.textAlign='center';
      ticks(d.a(l),d.a(r),n=>{const x=X(n);if(x>=l && x<=r)ctx.fillText(fmt(n),x,b+15);});
      ctx.textAlign='right';
      ticks(d.im(b),d.im(t),n=>{const y=Y(n);if(y>=t && y<=b)ctx.fillText(fmt(n),l-4,y+4);});
      ctx.font='13px Georgia,serif';ctx.fillStyle='#ccc';ctx.textAlign='left';ctx.fillText('Im λ',l,14);
      ctx.textAlign='right';ctx.fillText('Re λ',r,height-1);
      value.textContent='λ = '+pointLabel(selected);
    }
    function pick(event,final){
      if(!d)return;
      const box=canvas.getBoundingClientRect();
      const x=Math.max(d.l,Math.min(d.r,event.clientX-box.left));
      const y=Math.max(d.t,Math.min(d.b,event.clientY-box.top));
      let a=d.a(x),b=d.im(y);
      const originDistance=Math.hypot(x-d.X(0),y-d.Y(0));
      let best=Math.min(5,originDistance);
      if(originDistance<=5){a=0;b=0;}
      for(const mark of landmarks){
        const distance=Math.hypot(x-d.X(mark.point[0]),y-d.Y(mark.point[1]));
        if(distance<best){best=distance;[a,b]=mark.point;}
      }
      if(best===5){
        if(Math.abs(x-d.X(0))<=2.5)a=0;
        if(Math.abs(y-d.Y(0))<=2.5)b=0;
      }
      applyPoint([a,b],final);
    }
    canvas.addEventListener('pointerdown',event=>{
      if(dragId!==null || event.button!==0 || !d)return;
      const box=canvas.getBoundingClientRect(),x=event.clientX-box.left,y=event.clientY-box.top;
      if(x<d.l||x>d.r||y<d.t||y>d.b)return;
      event.preventDefault();canvas.focus({preventScroll:true});dragId=event.pointerId;
      canvas.setPointerCapture(event.pointerId);pick(event,false);
    });
    canvas.addEventListener('pointermove',event=>{if(event.pointerId===dragId)pick(event,false);});
    canvas.addEventListener('pointerup',event=>{
      if(event.pointerId!==dragId)return;
      pick(event,true);publishSelection();dragId=null;schedule();
    });
    canvas.addEventListener('pointercancel',event=>{
      if(event.pointerId!==dragId)return;
      if(pointerTarget)applyPoint(pointerTarget,true);
      publishSelection();dragId=null;schedule();
    });
    canvas.addEventListener('lostpointercapture',()=>{dragId=null;schedule();});
    canvas.addEventListener('keydown',event=>{
      if(!d)return;
      const dirs={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowDown:[0,-1],ArrowUp:[0,1]};
      if(event.key==='Home'){event.preventDefault();fitView();return;}
      if('+-='.includes(event.key)&&event.key.length===1){event.preventDefault();zoom(event.key==='-'?1.5:2/3);return;}
      const dir=dirs[event.key];if(!dir)return;
      event.preventDefault();
      const size=(event.shiftKey?10:1)/d.scale;
      applyPoint([selected[0]+dir[0]*size,selected[1]+dir[1]*size],true);publishSelection();
    });
    for(const button of mount.querySelectorAll('[data-bm-action]'))button.addEventListener('click',()=>{
      const action=button.dataset.bmAction;
      if(action==='fit')fitView();else zoom(action==='in'?2/3:1.5);
    });
    views.push({schedule,notice});
    if(typeof ResizeObserver==='function')new ResizeObserver(schedule).observe(canvas);
    else window.addEventListener('resize',schedule);
    schedule();
  }
  explorer.addEventListener('tetration:path',event=>{path=event.detail;redraw();});
  explorer.addEventListener('tetration:manualbase',event=>{if(event.detail?.source!=='base-map')cancelInput();});
  explorer.addEventListener('tetration:base',event=>{
    if(event.detail.source==='animation')return;
    selected=[event.detail.base,event.detail.baseIm];redraw();
  });
  function showFrame(event){selected=[event.detail.base,event.detail.baseIm];redraw();}
  explorer.addEventListener('tetration:rendered',showFrame);
  explorer.addEventListener('tetration:playbackstop',showFrame);
})();
