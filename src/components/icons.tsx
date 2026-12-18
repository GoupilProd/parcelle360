import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { colors } from '../theme';

type P = { size?: number; color?: string };

export const IconSearch = ({ size = 18, color = colors.primary }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round">
    <Circle cx={11} cy={11} r={7} />
    <Path d="M20 20l-4-4" />
  </Svg>
);

export const IconRuler = ({ size = 22, color = colors.primary }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    <Path d="M3 17L17 3l4 4L7 21z" />
    <Path d="M7 13l2 2M10 10l2 2M13 7l2 2" />
  </Svg>
);

export const IconLocate = ({ size = 22, color = colors.primary }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2}>
    <Circle cx={12} cy={12} r={4} />
    <Path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
  </Svg>
);

export const IconBack = ({ size = 22, color = colors.text }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round">
    <Path d="M15 5l-7 7 7 7" />
  </Svg>
);

export const IconClose = ({ size = 20, color = colors.textMuted }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round">
    <Path d="M6 6l12 12M18 6L6 18" />
  </Svg>
);

export const IconStar = ({ size = 20, color = colors.primary, filled = false }: P & { filled?: boolean }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? color : 'none'} stroke={color} strokeWidth={2}>
    <Path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z" />
  </Svg>
);

export const IconSplit = ({ size = 18, color = '#FFFFFF' }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round">
    <Rect x={3} y={4} width={18} height={16} rx={2} />
    <Path d="M12 4v16" strokeDasharray="3 3" />
  </Svg>
);

export const IconMap = ({ size = 24, color = colors.primary }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round">
    <Path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2z" />
    <Path d="M9 4v14M15 6v14" />
  </Svg>
);

export const IconEuro = ({ size = 24, color = colors.primary }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round">
    <Path d="M17 6.5A7 7 0 1 0 17 17.5" />
    <Path d="M4 10h9M4 14h9" />
  </Svg>
);

export const IconMore = ({ size = 24, color = colors.primary }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
    <Circle cx={5} cy={12} r={2} />
    <Circle cx={12} cy={12} r={2} />
    <Circle cx={19} cy={12} r={2} />
  </Svg>
);

export const IconLayers = ({ size = 20, color = colors.primary }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round">
    <Path d="M12 3l9 5-9 5-9-5 9-5z" />
    <Path d="M3 13l9 5 9-5" />
  </Svg>
);

export const Logo = ({ size = 30 }: { size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 28 28">
    <Rect width={28} height={28} rx={8} fill={colors.primary} />
    <Rect x={6} y={6} width={7} height={7} rx={2} fill={colors.accent} />
    <Rect x={15} y={6} width={7} height={7} rx={2} fill={colors.accentSoft} />
    <Rect x={6} y={15} width={7} height={7} rx={2} fill={colors.accentSoft} />
    <Rect x={15} y={15} width={7} height={7} rx={2} fill="#5FAF97" />
  </Svg>
);
