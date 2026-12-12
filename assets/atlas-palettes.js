/* Cyclic color maps for arguments; separate paired and sequential inks for
   Cartesian coordinates and magnitude. All swatches are sRGB on the dark plot. */
(() => {
  "use strict";
  const definitions = {
    mono: {
      label:"White on black", a:"#ffffff", b:"#ffffff",
      phase:["#ffffff","#909090","#303030","#909090"],
      mod:["#000000","#808080","#ffffff"]
    }
  };

  const rgb = hex => [1,3,5].map(offset=>parseInt(hex.slice(offset,offset+2),16));
  // Divisible by every offered ray count, so each contour lands exactly on a
  // sampled color. The final segment explicitly joins the last anchor to the first.
  const length = 1536;
  for (const p of Object.values(definitions)) {
    const stops=p.phase.map(rgb);
    p.mod=p.mod.map(rgb);
    p.phase=Array.from({length},(_,i)=>{
      const location=i*stops.length/length, j=Math.floor(location);
      const start=stops[j], end=stops[(j+1)%stops.length], t=location-j;
      return start.map((v,c)=>Math.round(v+t*(end[c]-v)));
    });
  }

  function phaseColor(palette,turn) {
    const wrapped=turn-Math.floor(turn);
    return palette.phase[Math.round(wrapped*length)%length];
  }

  function phaseGradient(palette,count=0) {
    const color=t=>"rgb("+phaseColor(palette,t).join(",")+")";
    const percent=t=>(100*t).toFixed(4)+"%";
    const stops=[];
    if (count>0) {
      // Each swatch is centered on its ray. Zero and one turn share the same ink.
      for(let i=0;i<=count;i++) {
        const c=color(i/count);
        stops.push(c+" "+percent(Math.max(0,(i-.5)/count)),c+" "+percent(Math.min(1,(i+.5)/count)));
      }
    } else {
      for(let i=0;i<=24;i++)stops.push(color(i/24)+" "+percent(i/24));
    }
    return "linear-gradient(to right,"+stops.join(",")+")";
  }

  globalThis.AtlasPalettes=Object.freeze({styles:Object.freeze(definitions),phaseColor,phaseGradient});
})();
