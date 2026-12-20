// Les parcelles ont une contenance entière en m². Si la plage est trop
// dense, on reprend par tranches disjointes, de la cible vers les bords.
type Page<T> = { lots:T[]; fin:boolean; brut:number };
export async function collecter<T extends {idu:string}>(min:number,max:number,cible:number,
  lire:(lo:number,hi:number,offset:number)=>Promise<Page<T>>,budget=10) {
  const ids=new Map<string,T>();
  const lo=Math.floor(min), hi=Math.ceil(max);
  const pivot=Math.max(lo,Math.min(hi,Math.round(cible)));
  const queue=[[lo,hi,0]];
  let complete=true, appels=0;
  while(queue.length && appels<budget && ids.size<6000) {
    const [a,b,offset]=queue.shift()!;
    let page:Page<T>;
    try { appels++; page=await lire(a,b,offset); }
    catch(error) {
      if (!ids.size) throw error;
      complete=false;
      continue;
    }
    const avant=ids.size;
    for(const p of page.lots) ids.set(p.idu,p);
    if(page.lots.length!==page.brut) complete=false;
    if(page.fin) continue;
    if(!page.brut){complete=false;continue;}
    if(a===b) {
      if(offset && avant===ids.size){complete=false;continue;}
      queue.push([a,b,offset+page.brut]);
    } else if(a<=pivot && pivot<=b) {
      queue.push([pivot,pivot,0]);
      if(a<pivot) queue.push([a,pivot-1,0]);
      if(pivot<b) queue.push([pivot+1,b,0]);
    } else {
      const mid=Math.floor((a+b)/2);
      queue.push([a,mid,0],[mid+1,b,0]);
    }
    const distance=([l,h]:number[])=>Math.max(0,l-pivot,pivot-h);
    queue.sort((x,y)=>distance(x)-distance(y));
  }
  return {parcelles:[...ids.values()],complete:complete && queue.length===0};
}
