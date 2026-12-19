// Dessin vectoriel d'une parcelle (et de ses bâtiments / lots) à l'échelle.
import Svg, { Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { makeFrame, polygonsOf, toLocal, type LngLat } from '../geo/geometry';
import { useTheme } from '../ThemeProvider';

type Shape = { geometry: GeoJSON.Geometry; fill: string; stroke?: string; strokeWidth?: number; opacity?: number };

export function ParcelShape({
  parcel,
  shapes = [],
  lines = [],
  labels = [],
  width,
  height,
  padding = 14,
  background,
}: {
  parcel: GeoJSON.Geometry;
  shapes?: Shape[];
  lines?: LngLat[][];
  labels?: { at: LngLat; text: string; color?: string; bold?: boolean }[];
  width: number;
  height: number;
  padding?: number;
  background?: string;
}) {
  const { colors } = useTheme();
  const polys = polygonsOf(parcel);
  if (!polys.length) return null;
  const f = makeFrame(polys[0][0][0] as LngLat);
  const all = polys.flatMap((p) => p.flatMap((r) => r.map((pt) => toLocal(f, pt as LngLat))));
  const xs = all.map((p) => p[0]);
  const ys = all.map((p) => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const scale = Math.min((width - 2 * padding) / (maxX - minX || 1), (height - 2 * padding) / (maxY - minY || 1));
  const ox = (width - (maxX - minX) * scale) / 2;
  const oy = (height - (maxY - minY) * scale) / 2;
  const px = (pt: LngLat) => {
    const [x, y] = toLocal(f, pt);
    return [ox + (x - minX) * scale, height - (oy + (y - minY) * scale)] as const;
  };
  const pathOf = (g: GeoJSON.Geometry) =>
    polygonsOf(g)
      .flatMap((poly) =>
        poly.map((ring) => ring.map((pt, i) => `${i ? 'L' : 'M'}${px(pt as LngLat).map((v) => v.toFixed(1)).join(' ')}`).join(' ') + ' Z'),
      )
      .join(' ');

  return (
    <Svg width={width} height={height}>
      <Rect x={0} y={0} width={width} height={height} rx={10} fill={background ?? colors.parcelBackground} />
      <Path d={pathOf(parcel)} fill={colors.parcelFill} stroke={colors.selection} strokeWidth={2} fillRule="evenodd" />
      {shapes.map((sh, i) => (
        <Path
          key={i}
          d={pathOf(sh.geometry)}
          fill={sh.fill}
          fillOpacity={sh.opacity ?? 1}
          stroke={sh.stroke ?? 'none'}
          strokeWidth={sh.strokeWidth ?? 0}
          fillRule="evenodd"
        />
      ))}
      {lines.map((l, i) => {
        if (l.length < 2) return null;
        const [x1, y1] = px(l[0]);
        const [x2, y2] = px(l[l.length - 1]);
        return <Line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={colors.blue} strokeWidth={3} strokeDasharray="8 5" />;
      })}
      {labels.map((lb, i) => {
        const [x, y] = px(lb.at);
        return (
          <SvgText
            key={i}
            x={x}
            y={y}
            fontSize={12}
            fontWeight={lb.bold ? '800' : '600'}
            fill={lb.color ?? colors.primary}
            textAnchor="middle"
          >
            {lb.text}
          </SvgText>
        );
      })}
    </Svg>
  );
}

