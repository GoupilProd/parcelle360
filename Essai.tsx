import { View } from 'react-native';
import { Map, Camera, GeoJSONSource, Layer } from '@maplibre/maplibre-react-native';
import { BASE_STYLE, LABEL_FONT } from './src/map/tiles';
const L: [string, number][] = [['UB1a · 2 450 €/m²', 13], ['Maison · 2025', 12], ['+186 m² œuvre', 18], ['1', 26], ['≈ 12 – 15 m', 18], ['12', 14]];
const data = { type: 'FeatureCollection', features: L.map(([t, s], i) => ({ type: 'Feature', properties: { t, s }, geometry: { type: 'Point', coordinates: [(i % 2 - 0.5) * 8, (1 - Math.floor(i / 2)) * 6] } })) } as GeoJSON.FeatureCollection;
export default function Essai() {
  return <View style={{ flex: 1 }}><Map style={{ flex: 1 }} mapStyle={BASE_STYLE as never}><Camera initialViewState={{ center: [0, 0], zoom: 4 }} />
    <GeoJSONSource id="a" data={data}>
      <Layer id="c" type="circle" paint={{ 'circle-radius': 16, 'circle-color': '#FFD642' }} />
      <Layer id="t" type="symbol" layout={{ 'text-field': ['get', 't'], 'text-font': LABEL_FONT, 'text-size': ['get', 's'], 'text-allow-overlap': true }} paint={{ 'text-color': '#1D2B64', 'text-halo-color': '#fff', 'text-halo-width': 1.5 }} />
    </GeoJSONSource></Map></View>;
}
