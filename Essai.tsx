import './src/state/cacheVentes';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';
import { Map, Camera, GeoJSONSource, Layer, LogManager } from '@maplibre/maplibre-react-native';
import { BASE_STYLE, LABEL_FONT } from './src/map/tiles';
import { ventesAutour } from './src/api/ventes';
LogManager.setLogLevel('debug');
const L: [string, number][] = [['UB1a · 2 450 €/m²', 13], ['+186 m² œuvre', 18], ['1', 26], ['12', 14]];
const data = { type: 'FeatureCollection', features: L.map(([t, s], i) => ({ type: 'Feature', properties: { t, s }, geometry: { type: 'Point', coordinates: [(i % 2 - 0.5) * 8, (0.5 - Math.floor(i / 2)) * 5] } })) } as GeoJSON.FeatureCollection;
function Carte({ nom, glyphs, font, taille }: { nom: string; glyphs: string; font: string[]; taille?: number }) {
  return <View style={{ height: 125, borderBottomWidth: 1 }}><Map style={{ flex: 1 }} androidView="texture" mapStyle={{ ...BASE_STYLE, glyphs } as never} onDidFailLoadingMap={() => console.log('ECHEC', nom)}><Camera initialViewState={{ center: [0, 0], zoom: 4 }} />
    <GeoJSONSource id="a" data={data}>
      <Layer id="c" type="circle" paint={{ 'circle-radius': 14, 'circle-color': '#FFD642' }} />
      <Layer id="t" type="symbol" layout={{ 'text-field': ['get', 't'], 'text-font': font, 'text-size': taille ?? ['get', 's'], 'text-allow-overlap': true }} paint={{ 'text-color': '#1D2B64' }} />
    </GeoJSONSource></Map><Text style={{ position: 'absolute', fontSize: 11 }}>{nom}</Text></View>;
}
export default function Essai() {
  const [m, setM] = useState('…'), [f, setF] = useState('');
  useEffect(() => { (async () => {
    try {
      const d = new Directory(Paths.cache, 'glyphs', 'SofiaSans-600'); if (!d.exists) d.create({ intermediates: true });
      for (const r of ['0-255', '256-511', '8192-8447']) {
        const s = new File(Paths.bundle, 'glyphs', 'SofiaSans-600', r + '.pbf'); const b = await s.bytes(); const o = new File(d, r + '.pbf'); if (!o.exists) o.create(); await o.write(b); console.log('COPIE', r, b.length);
      }
      setF(new Directory(Paths.cache, 'glyphs').uri.replace(/\/$/, ''));
    } catch (e) { console.log('COPIE ERREUR', String(e)); }
    let s = '';
    for (const [n, p, tout] of [['Rennes', [-1.68, 48.11], false], ['Rennes r1500', [-1.68, 48.11], false], ['Toulouse', [1.444, 43.604], false], ['Toulouse tout', [1.444, 43.604], true], ['Paris', [2.295, 48.841], false]] as const) {
      const t = Date.now();
      try { const r = await ventesAutour(p as never, n.includes('1500') ? 1500 : 500, undefined, tout); s += `${n}: ${r.nombre} ventes depuis ${r.depuis} ${Date.now() - t} ms\n`; } catch (e) { s += n + ' ' + String(e) + '\n'; }
      setM(s);
    }
    await new Promise((r) => setTimeout(r, 3000));
    s += 'cache ' + new Directory(Paths.cache, 'ventes').list().map((x) => x.name + '=' + (x instanceof File ? x.size : 0)).join(' ');
    console.log('VENTES', s.replace(/\n/g, ' | ')); setM(s);
  })(); }, []);
  return <View style={{ flex: 1, paddingTop: 25 }}>
    <Carte nom="A demo" glyphs="https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf" font={['Open Sans Semibold']} />
    <Carte nom="B asset" glyphs={BASE_STYLE.glyphs} font={LABEL_FONT} />
    <Carte nom="C asset fixe" glyphs={BASE_STYLE.glyphs} font={LABEL_FONT} taille={16} />
    {f ? <Carte nom="D fichier" glyphs={f + '/{fontstack}/{range}.pbf'} font={LABEL_FONT} /> : null}
    <Text style={{ fontSize: 9 }}>{m}</Text></View>;
}
