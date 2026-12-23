// Dessin vectoriel d'une parcelle (et de ses bâtiments / lots) à l'échelle.
import Svg, { Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { makeFrame, polygonsOf, toLocal, type LngLat } from '../geo/geometry';
import { police } from '../theme';
import { useTheme } from '../ThemeProvider';

type Shape = { geometry: GeoJSON.Geometry; fill: string; stroke?: string; strokeWidth?: number; opacity?: number };

/** Échelle (pixels par mètre) qui fait tenir la parcelle dans le cadre. */
export function echelleParcelle(parcel: GeoJSON.Geometry, width: number, height: number, padding: number) {
  const polys = polygonsOf(parcel);
  if (!polys.length) return Infinity;
  const f = makeFrame(polys[0][0][0] as LngLat);
  const pts = polys.flatMap((p) => p[0].map((pt) => toLocal(f, pt as LngLat)));
  const etendue = (k: 0 | 1) => Math.max(...pts.map((p) => p[k])) - Math.min(...pts.map((p) => p[k])) || 1;
  return Math.min((width - 2 * padding) / etendue(0), (height - 2 * padding) / etendue(1));
}

export function ParcelShape({
  parcel,
  shapes = [],
  lines = [],
  labels = [],
  width,
  height,
  padding = 14,
  background,
  scaleBar = false,
  echelle,
}: {
  parcel: GeoJSON.Geometry;
  shapes?: Shape[];
  lines?: LngLat[][];
  labels?: { at: LngLat; text: string; color?: string; bold?: boolean }[];
  width: number;
  height: number;
  padding?: number;
  background?: string;
  scaleBar?: boolean;
  echelle?: number; // pixels par mètre, pour comparer deux terrains à la même échelle
}) {
  const { colors } = useTheme();
  const polys = polygonsOf(parcel);
  if (!polys.length) return null;
  const f = makeFrame(polys[0][0][0] as LngLat);
  const all = polys.flatMap((p) => p.flatMap((r) => r.map((pt) => toLocal(f, pt as LngLat))));
  const xs = all.map((p) => p[0]);
  const ys = all.map((p) => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const scale = echelle ?? Math.min((width - 2 * padding) / (maxX - minX || 1), (height - 2 * padding) / (maxY - minY || 1));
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

  const metres = [1,2,5,10,20,50,100,200,500,1000,2000].filter(m=>m*scale<=width*.26).pop();
  const occupied: number[][] = [];
  const visible = scaleBar ? [...labels].sort((a,b)=>Number(!!b.bold)-Number(!!a.bold)).filter(lb=>{
    const [x,y]=px(lb.at);
    if(!lb.bold && (x<35 || x>width-35 || y<35 || y>height-34 ||
      occupied.some(([a,b])=>Math.abs(a-x)<65 && Math.abs(b-y)<24))) return false;
    occupied.push([x,y]);
    return true;
  }) : labels;
  return (
    <Svg width={width} height={height}>
      <Rect x={0} y={0} width={width} height={height} fill={background ?? colors.parcelBackground} />
      <Path d={pathOf(parcel)} fill={colors.parcelFill} stroke={colors.selection} strokeWidth={3} strokeLinejoin="round" fillRule="evenodd" />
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
      {visible.map((lb, i) => {
        const [x, y] = px(lb.at);
        return (
          <SvgText
            key={i}
            x={x}
            y={y}
            fontSize={lb.bold ? 17 : 12}
            fontFamily={police}
            fontWeight={lb.bold ? '800' : '600'}
            fill={lb.color ?? colors.primary}
            textAnchor="middle"
          >
            {lb.text}
          </SvgText>
        );
      })}
      {scaleBar && metres && <>
        <Rect x={7} y={height-32} width={Math.max(58,metres*scale+14)} height={28} fill={colors.bg}/>
        <SvgText x={14} y={height-17} fontSize={13} fontFamily={police} fill={colors.text}>{metres + ' m'}</SvgText>
        <Line x1={14} y1={height-10} x2={14+metres*scale} y2={height-10} stroke={colors.text} strokeWidth={2}/>
      </>}
    </Svg>
  );
}

