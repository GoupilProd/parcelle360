import type { LngLat } from './geometry';
export type Grid = { points: LngLat[]; cols: number; rows: number };
export type ContourResult = { lines: GeoJSON.FeatureCollection<GeoJSON.LineString>; intervalM: number; partial: boolean; measured: number };
export function contourGrid(box: [number,number,number,number], cols=17, rows=17): Grid | null {
  const [w,s,e,n]=box;
  if(![w,s,e,n].every(Number.isFinite)||e<=w||n<=s||w< -180||e>180||s< -85||n>85||cols<2||rows<2||cols*rows>1000)return null;
  const points:LngLat[]=[];
  for(let y=0;y<rows;y++)for(let x=0;x<cols;x++)points.push([w+x*(e-w)/(cols-1),s+y*(n-s)/(rows-1)]);
  return {points,cols,rows};
}

// Courbes indicatives : interpolation linéaire par triangle, sans extrapolation
// au-delà de données manquantes. Intervalle adapté au relief et au coût graphique.
export function makeContours(grid:Grid, zs:(number|null)[]):ContourResult {
  if(zs.length!==grid.points.length)throw new Error('Grille altimétrique invalide');
  const valid=zs.filter((z):z is number=>z!=null&&Number.isFinite(z));
  const result:GeoJSON.FeatureCollection<GeoJSON.LineString>={type:'FeatureCollection',features:[]};
  const partial=valid.length!==zs.length;
  if(valid.length<3)return {lines:result,intervalM:5,partial,measured:valid.length};
  const min=Math.min(...valid),max=Math.max(...valid);
  const intervalM=[5,10,20,25,50,100,200,500].find(v=>(max-min)/v<=20)??1000;
  const cross=(a:number,b:number,h:number):LngLat|null=>{
    const za=zs[a]!,zb=zs[b]!;
    if((za<h)===(zb<h)||za===zb)return null;
    const t=(h-za)/(zb-za),p=grid.points[a],q=grid.points[b];
    return [p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1])];
  };
  for(let y=0;y<grid.rows-1;y++)for(let x=0;x<grid.cols-1;x++){
    const a=y*grid.cols+x,b=a+1,c=a+grid.cols,d=c+1;
    // Deux triangles par cellule, un même découpage partout.
    for(const tri of [[a,b,d],[a,d,c]]){
      if(tri.some(i=>zs[i]==null||!Number.isFinite(zs[i])))continue;
      const low=Math.min(...tri.map(i=>zs[i]!)),high=Math.max(...tri.map(i=>zs[i]!));
      for(let h=Math.floor(low/intervalM)*intervalM+intervalM;h<=high;h+=intervalM){
        const pts=[cross(tri[0],tri[1],h),cross(tri[1],tri[2],h),cross(tri[2],tri[0],h)].filter((p):p is LngLat=>p!=null);
        if(pts.length!==2||(pts[0][0]===pts[1][0]&&pts[0][1]===pts[1][1]))continue;
        result.features.push({type:'Feature',properties:{altitude:h,label:`${h} m`},geometry:{type:'LineString',coordinates:pts}});
      }
    }
  }
  return {lines:result,intervalM,partial,measured:valid.length};
}
