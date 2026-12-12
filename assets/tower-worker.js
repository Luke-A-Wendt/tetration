'use strict';
importScripts('tower-orbit.js');
let generation = 0;
self.onmessage = ({data:{id,spec}}) => {
  generation = id;
  if (!spec) return;
  let y = 0;
  function paintTile() {
    if (generation !== id) return;
    const rows = Math.min(8,spec.height-y);
    const pixels = new Uint8ClampedArray(rows*spec.width*4);
    for (let j=0;j<rows;j++) TowerOrbit.row(spec,y+j,pixels,j*spec.width*4);
    self.postMessage({id,y,rows,width:spec.width,pixels},[pixels.buffer]);
    y+=rows;
    if (y<spec.height) setTimeout(paintTile,0);
    else self.postMessage({id,done:true});
  }
  paintTile();
};
