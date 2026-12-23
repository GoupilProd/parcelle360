import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useTheme } from '../ThemeProvider';

type P = { size?: number; color?: string };

export function IconSearch({ size = 18, color }: P) {
  const { colors } = useTheme();
  const ink = color ?? colors.primary;
  return (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={ink} strokeWidth={2.2} strokeLinecap="round">
    <Circle cx={11} cy={11} r={7} />
    <Path d="M20 20l-4-4" />
  </Svg>
  );
}

export function IconRuler({ size = 22, color }: P) {
  const { colors } = useTheme();
  const ink = color ?? colors.primary;
  return (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={ink} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    <Path d="M3 17L17 3l4 4L7 21z" />
    <Path d="M7 13l2 2M10 10l2 2M13 7l2 2" />
  </Svg>
  );
}

export function IconLocate({ size = 22, color }: P) {
  const { colors } = useTheme();
  const ink = color ?? colors.primary;
  return (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={ink} strokeWidth={2}>
    <Circle cx={12} cy={12} r={4} />
    <Path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
  </Svg>
  );
}

export function IconBack({ size = 22, color }: P) {
  const { colors } = useTheme();
  const ink = color ?? colors.text;
  return (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={ink} strokeWidth={2} strokeLinecap="round">
    <Path d="M15 5l-7 7 7 7" />
  </Svg>
  );
}

export function IconClose({ size = 20, color }: P) {
  const { colors } = useTheme();
  const ink = color ?? colors.textMuted;
  return (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={ink} strokeWidth={2} strokeLinecap="round">
    <Path d="M6 6l12 12M18 6L6 18" />
  </Svg>
  );
}

export function IconStar({ size = 20, color, filled = false }: P & { filled?: boolean }) {
  const { colors } = useTheme();
  const ink = color ?? colors.primary;
  return (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? ink : 'none'} stroke={ink} strokeWidth={2}>
    <Path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z" />
  </Svg>
  );
}

export function IconSplit({ size = 18, color }: P) {
  const { colors } = useTheme();
  const ink = color ?? colors.onPrimary;
  return (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={ink} strokeWidth={2} strokeLinecap="round">
    <Rect x={3} y={4} width={18} height={16} rx={2} />
    <Path d="M12 4v16" strokeDasharray="3 3" />
  </Svg>
  );
}

export function IconMap({ size = 24, color }: P) {
  const { colors } = useTheme();
  const ink = color ?? colors.primary;
  return (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={ink} strokeWidth={2} strokeLinejoin="round">
    <Path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2z" />
    <Path d="M9 4v14M15 6v14" />
  </Svg>
  );
}

export function IconEuro({ size = 24, color }: P) {
  const { colors } = useTheme();
  const ink = color ?? colors.primary;
  return (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={ink} strokeWidth={2} strokeLinecap="round">
    <Path d="M17 6.5A7 7 0 1 0 17 17.5" />
    <Path d="M4 10h9M4 14h9" />
  </Svg>
  );
}

export function IconMore({ size = 24, color }: P) {
  const { colors } = useTheme();
  const ink = color ?? colors.primary;
  return (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill={ink}>
    <Circle cx={5} cy={12} r={2} />
    <Circle cx={12} cy={12} r={2} />
    <Circle cx={19} cy={12} r={2} />
  </Svg>
  );
}

export function IconLayers({ size = 20, color }: P) {
  const { colors } = useTheme();
  const ink = color ?? colors.primary;
  return (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={ink} strokeWidth={2} strokeLinejoin="round">
    <Path d="M12 3l9 5-9 5-9-5 9-5z" />
    <Path d="M3 13l9 5 9-5" />
  </Svg>
  );
}

export function Logo({ size = 34 }: { size?: number }) {
  const { colors } = useTheme();
  return <Svg width={size} height={size} viewBox="0 0 36 36">
    <Path d="M2 30L7 15L17 13L22 4L34 9L29 23L24 22L21 30Z" fill="none" stroke={colors.primary} strokeWidth={2.2} strokeLinejoin="round"/>
  </Svg>;
}



export function IconSun({ size = 22, color }: P) {
  const { colors } = useTheme();
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color ?? colors.primary} strokeWidth={1.8} strokeLinecap="round">
    <Circle cx={12} cy={12} r={4}/>
    <Path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>
  </Svg>;
}
export function IconMoon({ size = 22, color }: P) {
  const { colors } = useTheme();
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color ?? colors.primary} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
    <Path d="M20 15a9 9 0 0 1-11-11 9 9 0 1 0 11 11z"/>
  </Svg>;
}
export function IconHeart({size=24,color,filled=false}: P & {filled?:boolean}) {
  const { colors }=useTheme();
  return <Svg width={size} height={size} viewBox="0 0 24 24" stroke={color ?? colors.primary} fill={filled ? (color ?? colors.primary) : 'none'} strokeWidth={1.9} strokeLinejoin="round">
    <Path d="M12 20l-8-8C-1 6 7 1 12 7c5-6 13-1 8 5z"/>
  </Svg>;
}

/** Repère « ? » : le terrain encore inconnu d'une annonce. */
export function IconAnnonce({ size = 32, contour }: { size?: number; contour: string }) {
  const { colors } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 26 26" accessible={false}>
      <Path d="M13 25S3.500 16.500 3.500 10.500a9.500 9.500 0 0 1 19 0C22.500 16.500 13 25 13 25z" fill={colors.pin} stroke={contour} strokeWidth={1.700} strokeLinejoin="round" />
      <Path d="M10 8.600a3 3 0 1 1 4.300 2.700c-.9.500-1.300 1-1.300 2M13 16v.1" fill="none" stroke={colors.onPin} strokeWidth={1.800} strokeLinecap="round" />
    </Svg>
  );
}
