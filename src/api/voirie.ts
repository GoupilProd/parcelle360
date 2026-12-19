// Tronçons routiers cartographiés BD TOPO IGN (WFS), à proximité de la parcelle.
import { bbox } from '../geo/geometry';
import { distanceToRoad } from '../geo/projet';
import { getJson, qs } from './http';

export type Road = { name: string; nature: string; access: string | null; distanceM: number };
export type RoadResult = { roads: Road[]; partial: boolean; radiusM: number };
const RADIUS = 250;

export async function roadsNear(parcel: GeoJSON.Polygon | GeoJSON.MultiPolygon): Promise<RoadResult> {
  const [w,s,e,n]=bbox(parcel);
  const dx=RADIUS/(111320*Math.cos((s+n)/2*Math.PI/180));
  const dy=RADIUS/111320;
  if(![w,s,e,n,dx].every(Number.isFinite)||e-w>0.08||n-s>0.08||dx<=0) throw new Error('Emprise trop étendue');
  const data=await getJson<{features?: {geometry?: GeoJSON.Geometry; properties?:Record<string,unknown>}[]; numberMatched?:number|string; totalFeatures?:number|string}>(
    'https://data.geopf.fr/wfs/ows?'+qs({
      SERVICE:'WFS', VERSION:'2.0.0', REQUEST:'GetFeature', TYPENAMES:'BDTOPO_V3:troncon_de_route',
      OUTPUTFORMAT:'application/json', SRSNAME:'CRS:84', BBOX:`${w-dx},${s-dy},${e+dx},${n+dy},CRS:84`, COUNT:250,
    }),15000);
  if(!Array.isArray(data.features)) throw new Error('Réponse voirie invalide');
  const roads:Road[]=[];
  let skipped=0;
  for(const f of data.features){
    const geom=f.geometry;
    if(!geom||(geom.type!=='LineString'&&geom.type!=='MultiLineString')){skipped++;continue;}
    let d=distanceToRoad(parcel,geom);
    // Certains exports WFS inversent les axes. Ne corriger que si les coordonnées
    // déclarées sont très éloignées et l'autre ordre correspond à la zone interrogée.
    if(d!=null&&d>10000){
      const flip=(line:GeoJSON.Position[])=>line.map(([x,y])=>[y,x]);
      const swapped=geom.type==='LineString'?{type:'LineString' as const,coordinates:flip(geom.coordinates)}:{type:'MultiLineString' as const,coordinates:geom.coordinates.map(flip)};
      const ds=distanceToRoad(parcel,swapped);
      if(ds!=null&&ds<=RADIUS)d=ds;else{skipped++;continue;}
    }
    if(d==null){skipped++;continue;}
    if(d>RADIUS) continue;
    const p=f.properties??{};
    const str=(v:unknown)=>typeof v==='string'&&v.trim()?v.trim():null;
    const nature=str(p.nature)??'Voie cartographiée';
    const name=str(p.nom_1_gauche)??str(p.nom_1_droite)??str(p.numero)??nature;
    roads.push({name,nature,access:str(p.acces_vehicule_leger),distanceM:d});
  }
  roads.sort((a,b)=>a.distanceM-b.distanceM);
  const matched=Number(data.numberMatched??data.totalFeatures);
  const partial=skipped>0||data.features.length>=250||(Number.isFinite(matched)&&matched>data.features.length);
  const distinct=roads.filter((r,i)=>roads.findIndex(x=>x.name===r.name&&x.nature===r.nature)===i);
  return { roads:distinct.slice(0,3),partial,radiusM:RADIUS };
}
