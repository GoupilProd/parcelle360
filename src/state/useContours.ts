import { useEffect, useMemo, useState } from 'react';
import { contains, expand, sizeM, type Bounds } from '../api/calques';
import { fetchAltitudes } from '../api/relief';
import { contourGrid, makeContours, type ContourResult } from '../geo/contours';

export function useContours(enabled: boolean, view: {bounds:Bounds;zoom:number}|null) {
  const [loaded,setLoaded]=useState<{box:Bounds;result:ContourResult}|null>(null);
  const [failed,setFailed]=useState<typeof view>(null);
  const request = useMemo(() => {
    if (!enabled || !view) return {phase:'idle'} as const;
    if (view.zoom < 15.5) return {phase:'zoom'} as const;
    if (loaded && contains(loaded.box, view.bounds)) return {phase:'idle', result:loaded.result} as const;
    const box=expand(view.bounds,1.4);
    const [w,h]=sizeM(box);
    if(w>2500||h>2500||w<=0||h<=0) return {phase:'zoom'} as const;
    const grid=contourGrid(box);
    return grid ? {phase:'loading',grid,box,view} as const : {phase:'error'} as const;
  }, [enabled,view,loaded]);
  useEffect(()=>{
    if (request.phase !== 'loading') return;
    const {grid,box}=request;
    let current=true;
    const controller=new AbortController();
    const t=setTimeout(()=>{
      fetchAltitudes(grid.points,controller.signal).then(z=>{
        if(!current)return;
        const next={box,result:makeContours(grid,z)};
        setLoaded(next);
        setFailed(null);
      }).catch(()=>{if(current)setFailed(request.view);});
    },700);
    return ()=>{current=false;clearTimeout(t);controller.abort();};
  },[request]);
  const phase = request.phase === 'loading' && failed === view ? 'error' : request.phase;
  return {result:request.result ?? null,phase};
}
