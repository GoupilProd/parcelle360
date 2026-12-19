import type { ReactNode } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { type Palette, radius, spacing } from '../theme';
import { useTheme, useThemedStyles } from '../ThemeProvider';

export const serif = Platform.OS === 'ios' ? 'Georgia' : 'serif';

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const s = useUI();
  return <View style={[s.card, style]}>{children}</View>;
}

export function Eyebrow({ children, color }: { children: ReactNode; color?: string }) {
  const { colors } = useTheme();
  const s = useUI();
  return <Text style={[s.eyebrow, { color: color ?? colors.eyebrow }]}>{children}</Text>;
}

export function Kpi({ label, value, tone }: { label: string; value: string; tone?: 'green' | 'built' }) {
  const { colors } = useTheme();
  const s = useUI();
  const bg = tone === 'green' ? colors.greenSoft : colors.surfaceAlt;
  const fg = tone === 'green' ? colors.greenDark : colors.text;
  return (
    <View style={[s.kpi, { backgroundColor: bg }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        {tone === 'built' && <View style={[s.dot, { backgroundColor: colors.built }]} />}
        {tone === 'green' && <View style={[s.dot, { backgroundColor: colors.green }]} />}
        <Text style={[s.kpiLabel, tone === 'green' && { color: colors.greenDark }]}>{label}</Text>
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

export function Note({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const s = useUI();
  return (
    <View style={[s.note, style]}>
      <Text style={s.noteText}>{children}</Text>
    </View>
  );
}

export function Row({ k, v }: { k: string; v: ReactNode }) {
  const s = useUI();
  return (
    <View style={s.row}>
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
  return <Text style={{ color: colors.danger, fontSize: 14, lineHeight: 20 }}>{children}</Text>;
}

export function Pill({ label, bg, fg }: { label: string; bg: string; fg: string }) {
  return (
    <View style={{ backgroundColor: bg, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 }}>
      <Text style={{ color: fg, fontSize: 12, fontWeight: '700' }}>{label}</Text>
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
  eyebrow: { fontSize: 11, fontWeight: '700', letterSpacing: 1.1 },
  h1: { fontFamily: serif, fontSize: 32, fontWeight: '700', color: colors.text, letterSpacing: -0.4 },
  h2: { fontFamily: serif, fontSize: 20, fontWeight: '700', color: colors.text },
  sub: { fontSize: 14, lineHeight: 20, color: colors.textMuted },
  kpi: { flex: 1, borderRadius: radius.md, paddingVertical: 10, paddingHorizontal: 12, gap: 3, minWidth: 0 },
  kpiLabel: { fontSize: 12, color: colors.textMuted },
  kpiValue: { fontSize: 18, fontWeight: '700', fontVariant: ['tabular-nums'] },
  dot: { width: 8, height: 8, borderRadius: 2 },
  btn: {
    minHeight: 50,
    paddingVertical: 12,
    borderRadius: radius.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 14,
  },
  btnPrimary: { backgroundColor: colors.primary },
  btnSecondary: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderStrong },
  btnText: { fontFamily: serif, fontSize: 16, fontWeight: '700', textAlign: 'center', flexShrink: 1 },
  note: { backgroundColor: colors.accentSoft, borderRadius: radius.md, paddingVertical: 12, paddingHorizontal: 14 },
  noteText: { fontSize: 14, lineHeight: 21, color: colors.text },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 11,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  rowK: { fontSize: 14, color: colors.textMuted, flexShrink: 1 },
  rowV: { fontSize: 14, fontWeight: '600', color: colors.text, textAlign: 'right', flexShrink: 1 },
  source: { fontSize: 12, lineHeight: 17, color: colors.textMuted },
});


export function useUI() { return useThemedStyles(makeUI); }
