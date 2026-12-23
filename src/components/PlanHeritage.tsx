import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { Text } from './Texte';
import { getJson, qs } from '../api/http';
import { fixAxis } from '../api/calques';
import { type Parcel, parcelLabel, toParcel } from '../api/cadastre';
import { bbox, pointOnSurface, type LngLat } from '../geo/geometry';
import { useTheme } from '../ThemeProvider';
import { ParcelShape } from './ParcelShape';

type Feature = { geometry: GeoJSON.Geometry; properties: Record<string, unknown> };
async function surroundings(parcel: Parcel, layer: string, signal: AbortSignal) {
  const [w,s,e,n] = bbox(parcel.geometry);
  const x = e-w, y = n-s;
  const query = qs({SERVICE:'WFS', VERSION:'2.0.0', REQUEST:'GetFeature', TYPENAMES:layer,
    OUTPUTFORMAT:'application/json', SRSNAME:'CRS:84', COUNT:100,
    BBOX:[w-x,s-y,e+x,n+y,'CRS:84'].join(',')});
  const data = await getJson<{features:Feature[]}>('https://data.geopf.fr/wfs/ows?' + query, 10000, signal);
  return data.features.filter(f=>f.geometry).map(f=>({...f,geometry:fixAxis(f.geometry)}))
    .filter(f=>f.geometry.type==='Polygon'||f.geometry.type==='MultiPolygon');
}

/** Parcelles et bâtiments autour du terrain. Le composant appelant est remonté à chaque parcelle. */
export function useVoisins(parcel: Parcel) {
  const [lots,setLots] = useState<Parcel[]>([]);
  const [buildings,setBuildings] = useState<Feature[]>([]);
  const [missing,setMissing] = useState(false);
  useEffect(()=>{
    let active = true;
    const controller = new AbortController();
    const fail = () => { if(active) setMissing(true); };
    surroundings(parcel,'CADASTRALPARCELS.PARCELLAIRE_EXPRESS:parcelle',controller.signal).then(features=>{
      if(active) setLots(features.map(f=>toParcel(f as Parameters<typeof toParcel>[0])).filter(p=>p.idu!==parcel.idu));
    }).catch(fail);
    surroundings(parcel,'BDTOPO_V3:batiment',controller.signal).then(features=>{if(active)setBuildings(features);}).catch(fail);
    return ()=>{active=false;controller.abort();};
  },[parcel]);
  const bati = useMemo(() => buildings.map((b) => b.geometry), [buildings]);
  return { lots, features: buildings, bati, missing };
}

// Le composant est remonté à chaque changement de parcelle.
export function PlanHeritage({ parcel }: { parcel: Parcel }) {
  const { colors:c } = useTheme();
  const [width, setWidth] = useState(0);
  const { lots, features: buildings, missing } = useVoisins(parcel);
  const labels = lots.slice(0,12).flatMap(p=>{
    const at = pointOnSurface(p.geometry);
    return at ? [{at,text:parcelLabel(p),color:c.textMuted}] : [];
  });
  const center: LngLat | null = pointOnSurface(parcel.geometry);
  return <View style={{gap:4}}>
    <View onLayout={e=>setWidth(Math.floor(e.nativeEvent.layout.width))}
      style={{height:260,overflow:'hidden',borderRadius:7,backgroundColor:c.parcelBackground}}>
      {width > 120 && <ParcelShape parcel={parcel.geometry} width={width} height={260} padding={65} scaleBar
        shapes={[
          ...lots.map(p=>({geometry:p.geometry,fill:'none',stroke:c.borderStrong,strokeWidth:1})),
          ...buildings.map(f=>({geometry:f.geometry,fill:c.textMuted,opacity:.32,stroke:c.textMuted,strokeWidth:.65})),
          {geometry:parcel.geometry,fill:'none',stroke:c.primary,strokeWidth:2.5},
        ]}
        labels={[...labels,...(center ? [{at:center,text:parcelLabel(parcel),bold:true,color:c.text}] : [])]} />}
      <Text style={{position:'absolute',top:8,left:9,padding:4,color:c.text,backgroundColor:c.bg,fontWeight:'700'}}>↑ N</Text>
    </View>
    <Text style={{fontSize:13,color:c.textMuted}}>IGN · Parcellaire Express et BD TOPO{missing ? ' · Plan partiel' : ''}</Text>
  </View>;
}
