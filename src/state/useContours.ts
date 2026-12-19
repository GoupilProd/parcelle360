import { useEffect, useRef, useState } from 'react';
import { contains, expand, sizeM, type Bounds } from '../api/calques';
import { fetchAltitudes } from '../api/relief';
import { contourGrid, makeContours, type ContourResult } from '../geo/contours';

export function useContours(enabled: boolean, view: {bounds:Bounds;zoom:number}|null) {
  const [loaded,setLoaded]=useState<{box:Bounds;result:ContourResult}|null>(null);
  const cache=useRef(loaded);
  const [phase,setPhase]=useState<'idle'|'loading'|'error'|'zoom'>('idle');
  useEffect(()=>{
    if(!enabled||!view){setPhase('idle');return;}
    if(view.zoom<15.5){setPhase('zoom');return;}
    const box=expand(view.bounds,1.4);
    const [w,h]=sizeM(box);
    if(w>2500||h>2500||w<=0||h<=0){setPhase('zoom');return;}
    if(contains(cache.current?.box??null,view.bounds)){setPhase('idle');return;}
    const grid=contourGrid(box);
    if(!grid){setPhase('error');return;}
    let current=true;
    const controller=new AbortController();
    setPhase('loading');
    const t=setTimeout(()=>{
      fetchAltitudes(grid.points,controller.signal).then(z=>{
        if(!current)return;
        const next={box,result:makeContours(grid,z)};
        cache.current=next;
        setLoaded(next);
        setPhase('idle');
      }).catch(()=>{if(current)setPhase('error');});
    },700);
    return ()=>{current=false;clearTimeout(t);controller.abort();};
  },[enabled,view]);
  const result=enabled&&view&&view.zoom>=15.5&&loaded&&contains(loaded.box,view.bounds)?loaded.result:null;
  return {result,phase:enabled?phase:'idle' as const};
}
