import { View } from 'react-native';
import Svg, { Defs, Line, Path, Pattern, Rect } from 'react-native-svg';
import { useState } from 'react';
import { formatM2 } from '../geo/geometry';
import { chiffres } from '../theme';
import { useTheme } from '../ThemeProvider';
import { Text } from './Texte';

/** Répartition du terrain. `restante` nulle : l'emprise encore possible n'est pas connue. */
export function BarreTerrain({ terrain, bati, restante }: { terrain: number; bati: number; restante: number | null }) {
  const { colors: c } = useTheme();
  const [w, setW] = useState(0);
  if (!(terrain > 0)) return null;
  const libre = Math.max(0, terrain - bati - (restante ?? 0));
  const parts = [
    { nom: 'bâti', v: bati, fond: c.built },
    ...(restante ? [{ nom: 'à bâtir, simulé', v: restante, fond: 'url(#hachures)' }] : []),
    { nom: restante == null ? 'non bâti' : 'à laisser libre', v: libre, fond: c.parcelFill },
  ];
  const debut = (i: number) => (parts.slice(0, i).reduce((s, p) => s + p.v, 0) / terrain) * w;
  const hachures = <Defs><Pattern id="hachures" width={8} height={8} patternUnits="userSpaceOnUse">
    <Rect width={8} height={8} fill={c.buildable} /><Path d="M-2 2L2 -2M0 8L8 0M6 10L10 6" stroke={c.onBuildable} strokeWidth={1.3} />
  </Pattern></Defs>;
  return (
    <View style={{ gap: 12 }} accessible accessibilityLabel={`Terrain de ${formatM2(terrain)} : ` + parts.map((p) => `${formatM2(p.v)} ${p.nom}`).join(', ')}>
      <View onLayout={(e) => setW(Math.floor(e.nativeEvent.layout.width))} style={{ height: 40 }}>
        {w > 0 && <Svg width={w} height={40}>
          {hachures}
          {parts.map((p, i) => <Rect key={p.nom} x={debut(i)} width={Math.max(0, (p.v / terrain) * w)} height={40} fill={p.fond} />)}
          {parts.slice(1).map((p, i) => <Line key={p.nom} x1={debut(i + 1)} x2={debut(i + 1)} y1={0} y2={40} stroke={c.borderStrong} strokeWidth={2} />)}
          <Rect x={1} y={1} width={w - 2} height={38} fill="none" stroke={c.borderStrong} strokeWidth={2} />
        </Svg>}
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {parts.map((p) => <View key={p.nom} style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontFamily: chiffres, fontSize: 28, lineHeight: 32, fontWeight: '800', color: c.text }} numberOfLines={1} adjustsFontSizeToFit>{formatM2(p.v)}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Svg width={14} height={14} style={{ flexShrink: 0 }}>{hachures}<Rect x={0.75} y={0.75} width={12.5} height={12.5} fill={p.fond} stroke={c.borderStrong} strokeWidth={1.5} /></Svg>
            <Text style={{ flexShrink: 1, fontSize: 15, lineHeight: 19, color: c.text }}>{p.nom}</Text>
          </View>
        </View>)}
      </View>
    </View>
  );
}
