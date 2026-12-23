import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { IconBack } from './icons';
import { Text } from './Texte';
import { type Palette, chiffres, radius, spacing } from '../theme';
import { useTheme, useThemedStyles } from '../ThemeProvider';

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const s = useUI();
  return <View style={[s.card, style]}>{children}</View>;
}

export function Eyebrow({ children, color }: { children: ReactNode; color?: string }) {
  const { colors } = useTheme();
  const s = useUI();
  return <Text style={[s.eyebrow, { color: color ?? colors.eyebrow }]}>{children}</Text>;
}

export function Kpi({ label, value, tone }: { label: string; value: string; tone?: 'green' | 'built' | 'buildable' }) {
  const { colors } = useTheme();
  const s = useUI();
  const bg = tone === 'buildable' ? colors.buildable : tone === 'green' ? colors.greenSoft : colors.surfaceAlt;
  const fg = tone === 'buildable' ? colors.onBuildable : tone === 'green' ? colors.greenDark : colors.text;
  return (
    <View style={[s.kpi, { backgroundColor: bg }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        {tone === 'built' && <View style={[s.dot, { backgroundColor: colors.built }]} />}
        {tone === 'green' && <View style={[s.dot, { backgroundColor: colors.green }]} />}
        <Text style={[s.kpiLabel, { color: tone ? fg : colors.textMuted }]}>{label}</Text>
      </View>
      <Text style={[s.kpiValue, { color: fg }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </View>
  );
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  icon,
  style,
  disabled,
  accessibilityLabel,
}: {
  title?: string;
  onPress?: () => void;
  variant?: 'primary' | 'secondary';
  icon?: ReactNode;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  const s = useUI();
  const primary = variant === 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: !!disabled }}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        s.btn,
        primary ? s.btnPrimary : s.btnSecondary,
        pressed && { opacity: 0.85 },
        disabled && { opacity: 0.5 },
        style,
      ]}
    >
      {icon}
      {title ? <Text style={[s.btnText, { color: primary ? colors.onPrimary : colors.primary }]}>{title}</Text> : null}
    </Pressable>
  );
}

export function Segment({ options, value, onChange }: { options: [string, string][]; value: string; onChange: (v: string) => void }) {
  const { colors: c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: options.length > 3 ? 6 : 8 }}>
      {options.map(([v, label]) => {
        const on = v === value;
        return (
          <Pressable key={v} onPress={() => onChange(v)} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }}
            style={{ flexGrow: 1, flexShrink: 1, flexBasis: 'auto', minHeight: 46, paddingHorizontal: options.length > 3 ? 4 : 9, borderRadius: radius.md, borderWidth: 2, borderColor: c.borderStrong, backgroundColor: on ? c.primary : c.surface, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontSize: 16, fontWeight: on ? '700' : '600', color: on ? c.onPrimary : c.text }} numberOfLines={1} adjustsFontSizeToFit>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** En-tête d'un écran ouvert par-dessus un autre : un seul retour, toujours au même endroit. */
export function EnTete({ titre, sous, retour, onBack, droite }: { titre: string; sous?: string; retour: string; onBack: () => void; droite?: ReactNode }) {
  const { colors: c } = useTheme();
  const s = useUI();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 2, borderBottomColor: c.borderStrong, backgroundColor: c.surface }}>
      <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel={retour}
        style={{ width: 48, height: 48, borderRadius: radius.md, borderWidth: 2, borderColor: c.borderStrong, alignItems: 'center', justifyContent: 'center' }}><IconBack /></Pressable>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[s.h1, { fontSize: 23, lineHeight: 27 }]} numberOfLines={2} accessibilityRole="header">{titre}</Text>
        {sous ? <Text style={s.sub} numberOfLines={2}>{sous}</Text> : null}
      </View>
      {droite}
    </View>
  );
}

/** Ligne qui ouvre un autre écran ou lance une action. */
export function Lien({ titre, valeur, detail, onPress, premier = false, ouvert }: { titre: string; valeur?: string; detail?: string; onPress: () => void; premier?: boolean; /** Ligne qui se déplie sur place plutôt que d'ouvrir un écran. */ ouvert?: boolean }) {
  const { colors: c } = useTheme();
  const s = useUI();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={[titre, valeur, detail].filter(Boolean).join(', ')} accessibilityState={ouvert === undefined ? undefined : { expanded: ouvert }}
      style={({ pressed }) => ({ minHeight: 58, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: premier ? 0 : 1, borderTopColor: c.border, opacity: pressed ? 0.6 : 1 })}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontSize: 17, lineHeight: 22, fontWeight: valeur ? '400' : '700', color: c.text }}>{titre}</Text>
        {detail ? <Text style={s.sub}>{detail}</Text> : null}
      </View>
      {valeur ? <Text style={{ flexShrink: 1, maxWidth: '58%', textAlign: 'right', fontSize: 17, lineHeight: 22, fontWeight: '700', color: c.text }}>{valeur}</Text> : null}
      <Svg width={12} height={20} viewBox="0 0 12 20" fill="none" stroke={c.primary} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" accessible={false} style={ouvert === undefined ? undefined : { transform: [{ rotate: ouvert ? '-90deg' : '90deg' }] }}><Path d="M2 3l7 7-7 7" /></Svg>
    </Pressable>
  );
}

export function Note({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const s = useUI();
  return (
    <View style={[s.note, style]}>
      <Text style={s.noteText}>{children}</Text>
    </View>
  );
}

export function Row({ k, v, premier = false }: { k: string; v: ReactNode; premier?: boolean }) {
  const s = useUI();
  return (
    <View style={[s.row, premier && { borderTopWidth: 0 }]}>
      <Text style={s.rowK}>{k}</Text>
      {typeof v === 'string' ? <Text style={s.rowV}>{v}</Text> : v}
    </View>
  );
}

export function Source({ children }: { children: ReactNode }) {
  const s = useUI();
  return <Text style={s.source}>{children}</Text>;
}

export function Loading({ label = 'Chargement…' }: { label?: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 }}>
      <ActivityIndicator color={colors.primary} />
      <Text style={{ color: colors.textMuted, fontSize: 14 }}>{label}</Text>
    </View>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return <Text style={{ color: colors.danger, fontSize: 16, lineHeight: 22 }}>{children}</Text>;
}

export function Pill({ label, bg, fg }: { label: string; bg: string; fg: string }) {
  return (
    <View style={{ backgroundColor: bg, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 }}>
      <Text style={{ color: fg, fontSize: 14, fontWeight: '700' }}>{label}</Text>
    </View>
  );
}

const makeUI = (colors: Palette) => StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: 14,
  },
  eyebrow: { fontSize: 15, fontWeight: '600' },
  h1: { fontSize: 30, lineHeight: 34, fontWeight: '700', color: colors.text },
  h2: { fontSize: 20, lineHeight: 25, fontWeight: '700', color: colors.text },
  sub: { fontSize: 16, lineHeight: 22, color: colors.textMuted },
  kpi: { flex: 1, borderRadius: radius.md, paddingVertical: 10, paddingHorizontal: 12, gap: 3, minWidth: 0 },
  kpiLabel: { fontSize: 14, color: colors.textMuted },
  kpiValue: { fontFamily: chiffres, fontSize: 28, lineHeight: 32, fontWeight: '800' },
  dot: { width: 12, height: 12, borderWidth: 1, borderColor: colors.borderStrong },
  btn: {
    minHeight: 52,
    paddingVertical: 12,
    borderRadius: radius.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 14,
  },
  btnPrimary: { backgroundColor: colors.primary },
  btnSecondary: { backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.borderStrong },
  btnText: { fontSize: 17, fontWeight: '700', textAlign: 'center', flexShrink: 1 },
  note: { backgroundColor: colors.accentSoft, borderRadius: radius.md, paddingVertical: 12, paddingHorizontal: 14 },
  noteText: { fontSize: 15, lineHeight: 21, color: colors.text },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 11,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  rowK: { fontSize: 16, color: colors.textMuted, flexShrink: 1 },
  rowV: { fontSize: 16, fontWeight: '700', color: colors.text, textAlign: 'right', flexShrink: 1 },
  source: { fontSize: 15, lineHeight: 21, color: colors.textMuted },
});


export function useUI() { return useThemedStyles(makeUI); }
