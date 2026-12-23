import { useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text } from './Texte';
import { PhotoRue } from './PhotoRue';
import { ParcelShape } from './ParcelShape';
import { pointOnSurface, type LngLat } from '../geo/geometry';
import { type Palette } from '../theme';
import { useTheme, useThemedStyles } from '../ThemeProvider';

export function ApercuParcelle({ geometry, adressePubliee }: { geometry: GeoJSON.Geometry; adressePubliee: LngLat | null }) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const {width} = useWindowDimensions();
  const [mode, setMode] = useState<'plan' | 'rue'>(adressePubliee ? 'rue' : 'plan');
  // Une vue générale est ouverte sur action explicite, jamais utilisée comme
  // indice de classement. Quand une adresse publiée a été vérifiée, elle prime.
  const point = adressePubliee ?? pointOnSurface(geometry);
  return (
    <View style={styles.root}>
      <View style={styles.tabs}>
        {([['rue','Google / Vue de rue'], ['plan','Plan cadastral']] as const).map(([v, titre]) => (
          <Pressable key={v} disabled={v === 'rue' && !point} accessibilityRole="tab"
            accessibilityState={{ selected: mode === v, disabled: v === 'rue' && !point }}
            onPress={() => setMode(v)} style={[styles.tab, mode === v && styles.selected]}>
            <Text style={[styles.tabText, mode === v && styles.selectedText]}>{titre}</Text>
          </Pressable>
        ))}
      </View>
      {mode === 'rue' && point ?
        <PhotoRue point={point} adressePubliee={!!adressePubliee} /> :
        <View style={styles.plan}>
          <ParcelShape parcel={geometry} width={Math.max(120,Math.min(360,width-84))} height={154} padding={12} background={colors.surfaceAlt} />
          <Text style={styles.caption}>Contour cadastral · IGN</Text>
        </View>}
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  root: { gap: 8 },
  tabs: { flexDirection: 'row', backgroundColor: colors.surfaceAlt, borderRadius: 8, padding: 4, gap: 4 },
  tab: { flex: 1, minHeight: 44, borderRadius: 8, paddingHorizontal: 8, justifyContent: 'center', alignItems: 'center' },
  selected: { backgroundColor: colors.primary },
  tabText: { color: colors.textSoft, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  selectedText: { color: colors.onPrimary },
  plan: { backgroundColor: colors.surfaceAlt, alignItems: 'center', padding: 6, borderRadius: 8 },
  caption: { color: colors.textMuted, fontSize: 13, paddingBottom: 4 },
});
