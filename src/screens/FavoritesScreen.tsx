import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { parcelLabel, type Parcel } from '../api/cadastre';
import { useFavorites } from '../state/favorites';
import { formatM2, geometryAreaM2 } from '../geo/geometry';
import { colors } from '../theme';
import { Button, Note, s as ui } from '../components/ui';
import { useComparateur } from '../state/comparateur';
import { ParcelShape } from '../components/ParcelShape';
import { IconStar } from '../components/icons';

export function FavoritesScreen({ onOpen, onComparer }: { onOpen: (p: Parcel) => void; onComparer: () => void }) {
  const insets = useSafeAreaInsets();
  const { favorites, toggle } = useFavorites();
  const comp = useComparateur();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ padding: 16, paddingTop: insets.top + 16, gap: 12 }}>
      <Text style={ui.h1}>Mes favoris</Text>
      <Text style={ui.sub}>Enregistrés sur ce téléphone, sans compte.</Text>
      {(favorites.length >= 2 || comp.items.length > 0) && (
        <Button
          variant={comp.items.length ? 'primary' : 'secondary'}
          title={comp.items.length ? `Ouvrir le comparateur (${comp.items.length})` : 'Comparer des parcelles'}
          onPress={onComparer}
        />
      )}
      {favorites.length === 0 && (
        <Note>Touchez l'étoile sur une parcelle pour la retrouver ici.</Note>
      )}
      {favorites.map((f) => (
        <Pressable key={f.parcel.idu} style={styles.item} onPress={() => onOpen(f.parcel)}>
          <ParcelShape parcel={f.parcel.geometry} width={56} height={56} padding={6} />
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={styles.title} numberOfLines={1}>
              {f.title}
            </Text>
            <Text style={styles.sub}>
              {f.parcel.communeName} · {parcelLabel(f.parcel)}
            </Text>
            <Text style={styles.area}>{formatM2(f.parcel.contenance ?? geometryAreaM2(f.parcel.geometry))}</Text>
          </View>
          <Pressable onPress={() => toggle(f.parcel, f.title)} hitSlop={10} accessibilityLabel="Retirer des favoris" style={styles.star}>
            <IconStar filled />
          </Pressable>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    padding: 12,
  },
  title: { fontSize: 16, fontWeight: '700', color: colors.text },
  sub: { fontSize: 13, color: colors.textMuted },
  area: { fontSize: 13, fontWeight: '600', color: colors.primary },
  star: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
