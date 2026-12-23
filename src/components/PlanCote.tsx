// La parcelle cotée au milieu de ses voisines, nord en haut.
import { useMemo } from 'react';
import Svg, { Circle, G, Path, Rect, Text as SvgText } from 'react-native-svg';
import type { Parcel } from '../api/cadastre';
import type { Building } from '../api/batiments';
import { cotesParcelle } from '../geo/cotes';
import { formatM, makeFrame, polygonsOf, toLocal, type LngLat } from '../geo/geometry';
import { chiffres } from '../theme';
import { useTheme } from '../ThemeProvider';
import { useVoisins } from './PlanHeritage';

export function PlanCote({ parcel, buildings, width, height }: { parcel: Parcel; buildings: Building[]; width: number; height: number }) {
  const { colors: c } = useTheme();
  const { lots, bati } = useVoisins(parcel);
  const cotes = useMemo(() => cotesParcelle(parcel.geometry), [parcel.geometry]);
  const polys = polygonsOf(parcel.geometry);
  if (!polys.length || width < 80) return null;
  const f = makeFrame(polys[0][0][0] as LngLat);
  const pts = polys.flatMap((p) => p[0].map((q) => toLocal(f, q as LngLat)));
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const marge = 46;
  const k = Math.min((width - 2 * marge) / (x1 - x0 || 1), (height - 2 * marge) / (y1 - y0 || 1));
  const px = (q: LngLat) => {
    const [x, y] = toLocal(f, q);
    return [width / 2 + (x - (x0 + x1) / 2) * k, height / 2 - (y - (y0 + y1) / 2) * k] as const;
  };
  const trace = (g: GeoJSON.Geometry) => polygonsOf(g)
    .flatMap((p) => p.map((r) => r.map((q, i) => (i ? 'L' : 'M') + px(q as LngLat).map((v) => v.toFixed(1)).join(' ')).join('') + 'z')).join('');
  // Les plus longs côtés d'abord, seulement s'ils laissent la place d'écrire.
  const lisibles = [...cotes].sort((a, b) => b.longueurM - a.longueurM).filter((s) => s.longueurM * k >= 46).slice(0, 8);
  const texte = lisibles.map((s) => formatM(s.longueurM)).join(', ');
  return (
    <Svg width={width} height={height} accessible accessibilityLabel={'Plan de la parcelle, nord en haut. Côtés principaux : ' + (texte || 'non déterminés')}>
      <Rect width={width} height={height} fill={c.surface} />
      {lots.map((l) => <Path key={l.idu} d={trace(l.geometry)} fill={c.parcelFill} stroke={c.textMuted} strokeWidth={0.9} fillRule="evenodd" />)}
      {bati.map((b, i) => <Path key={i} d={trace(b)} fill={c.built} stroke={c.builtLine} strokeWidth={0.9} fillRule="evenodd" />)}
      <Path d={trace(parcel.geometry)} fill={c.surface} stroke={c.selection} strokeWidth={4} strokeLinejoin="round" fillRule="evenodd" />
      {buildings.map((b) => <Path key={b.id} d={trace(b.geometry)} fill={c.built} stroke={c.builtLine} strokeWidth={1.5} fillRule="evenodd" />)}
      {cotes.length <= 12 && cotes.map((s, i) => { const [x, y] = px(s.a); return <Circle key={i} cx={x} cy={y} r={4.5} fill={c.surface} stroke={c.selection} strokeWidth={2.2} />; })}
      {lisibles.map((s, i) => {
        const [ax, ay] = px(s.a), [bx, by] = px(s.b);
        const l = Math.hypot(bx - ax, by - ay);
        // À l'écran l'axe vertical est inversé : l'extérieur se trouve du côté (−dy, dx).
        const nx = -(by - ay) / l, ny = (bx - ax) / l;
        let angle = (Math.atan2(by - ay, bx - ax) * 180) / Math.PI;
        if (angle > 90) angle -= 180;
        if (angle <= -90) angle += 180;
        const props = { fontFamily: chiffres, fontWeight: '800', fontSize: 23, textAnchor: 'middle' as const, y: 8 };
        return <G key={i} transform={`translate(${(ax + bx) / 2 + nx * 19} ${(ay + by) / 2 + ny * 19}) rotate(${angle})`}>
          <SvgText {...props} stroke={c.parcelFill} strokeWidth={5} strokeLinejoin="round" fill={c.parcelFill}>{formatM(s.longueurM)}</SvgText>
          <SvgText {...props} fill={c.text}>{formatM(s.longueurM)}</SvgText>
        </G>;
      })}
    </Svg>
  );
}
