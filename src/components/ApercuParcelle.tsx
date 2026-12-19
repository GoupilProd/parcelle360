import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { PhotoRue } from './PhotoRue';
import { ParcelShape } from './ParcelShape';
import { pointOnSurface, type LngLat } from '../geo/geometry';
import { colors } from '../theme';

export function ApercuParcelle({ geometry, adressePubliee }: { geometry: GeoJSON.Geometry; adressePubliee: LngLat | null }) {
  const [mode, setMode] = useState<'plan' | 'rue'>(adressePubliee ? 'rue' : 'plan');
  // Une vue générale est ouverte sur action explicite, jamais utilisée comme
  // indice de classement. Quand une adresse publiée a été vérifiée, elle prime.
  const point = adressePubliee ?? pointOnSurface(geometry);
  return (
    <View style={styles.root}>
      <View style={styles.tabs}>
        {([['plan','Plan cadastral'], ['rue','Vue de rue']] as const).map(([v, titre]) => (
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
          <ParcelShape parcel={geometry} width={220} height={118} padding={12} background={colors.surfaceAlt} />
          <Text style={styles.caption}>Contour cadastral · IGN</Text>
        </View>}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 8 },
  tabs: { flexDirection: 'row', backgroundColor: colors.surfaceAlt, borderRadius: 12, padding: 4, gap: 4 },
  tab: { flex: 1, minHeight: 42, borderRadius: 9, paddingHorizontal: 8, justifyContent: 'center', alignItems: 'center' },
  selected: { backgroundColor: colors.primary },
  tabText: { color: colors.textSoft, fontSize: 13, fontWeight: '700', textAlign: 'center' },
  selectedText: { color: '#FFF' },
  plan: { backgroundColor: colors.surfaceAlt, alignItems: 'center', padding: 6, borderRadius: 12 },
  caption: { color: colors.textMuted, fontSize: 11, paddingBottom: 4 },
});
