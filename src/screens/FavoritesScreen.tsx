import { useBottomScroll } from '../components/BottomScroll';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../components/Texte';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { parcelLabel, type Parcel } from '../api/cadastre';
import { useFavorites } from '../state/favorites';
import { formatM2, geometryAreaM2 } from '../geo/geometry';
import { type Palette, chiffres } from '../theme';
import { useTheme, useThemedStyles } from '../ThemeProvider';
import { Button, Note, useUI } from '../components/ui';
import { useComparateur } from '../state/comparateur';
import { ParcelShape } from '../components/ParcelShape';
import { IconHeart } from '../components/icons';

export function FavoritesScreen({ onOpen, onComparer }: { onOpen: (p: Parcel) => void; onComparer: () => void }) {
  const bottomScroll = useBottomScroll();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const ui = useUI();
  const insets = useSafeAreaInsets();
  const { favorites, toggle } = useFavorites();
  const comp = useComparateur();
  return (
    <ScrollView {...bottomScroll} style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ padding: 16, paddingTop: insets.top + 16, gap: 12, paddingBottom: 40 }}>
      <Text style={ui.h1}>Mes favoris</Text>
      <Text style={ui.sub}>{favorites.length === 0 ? 'Aucune parcelle enregistrée pour le moment.' : `${favorites.length} parcelle${favorites.length > 1 ? 's' : ''} enregistrée${favorites.length > 1 ? 's' : ''} sur ce téléphone.`}</Text>
      {(favorites.length >= 2 || comp.items.length > 0) && (
        <Button
          variant={comp.items.length ? 'primary' : 'secondary'}
          title={comp.items.length ? `Ouvrir le comparateur (${comp.items.length})` : 'Comparer des parcelles'}
          onPress={onComparer}
        />
      )}
      {favorites.length === 0 && (
        <Note>Touchez un terrain sur la carte, puis le cœur, pour le retrouver ici.</Note>
      )}
      {favorites.map((f) => (
        <Pressable key={f.parcel.idu} style={styles.item} onPress={() => onOpen(f.parcel)}>
          <ParcelShape parcel={f.parcel.geometry} width={76} height={80} padding={8} background="transparent" />
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={styles.title} numberOfLines={2}>
              {f.title}
            </Text>
            <Text style={styles.sub}>
              {parcelLabel(f.parcel)}, {f.parcel.communeName}
            </Text>
            <Text style={styles.area}>{formatM2(f.parcel.contenance ?? geometryAreaM2(f.parcel.geometry))}</Text>
          </View>
          <Pressable onPress={() => toggle(f.parcel, f.title)} hitSlop={10} accessibilityLabel="Retirer des favoris" style={styles.star}>
            <IconHeart filled />
          </Pressable>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    padding: 14,
  },
  title: { fontSize: 18, fontWeight: '700', color: colors.text },
  sub: { fontSize: 15, color: colors.textMuted },
  area: { fontFamily: chiffres, fontSize: 28, lineHeight: 32, fontWeight: '800', color: colors.text },
  star: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});

