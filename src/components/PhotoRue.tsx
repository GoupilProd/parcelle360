// Vignette de photo de rue (Panoramax) pour une parcelle. Toucher la photo ouvre la visionneuse Panoramax.
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { photoVers, type PhotoRue as Photo } from '../api/panoramax';
import type { LngLat } from '../geo/geometry';
import { colors } from '../theme';

export function PhotoRue({ point }: { point: LngLat | null }) {
  const [state, setState] = useState<'loading' | 'none' | Photo>('loading');

  useEffect(() => {
    if (!point) {
      setState('none');
      return;
    }
    let alive = true;
    photoVers(point)
      .then((p) => alive && setState(p ?? 'none'))
      .catch(() => alive && setState('none'));
    return () => {
      alive = false;
    };
  }, [point?.[0], point?.[1]]);

  if (state === 'loading')
    return (
      <View style={[styles.box, styles.center]}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  if (state === 'none')
    return (
      <View style={[styles.box, styles.center, { height: 56 }]}>
        <Text style={styles.empty}>Pas de photo de rue libre (Panoramax) à cet endroit</Text>
      </View>
    );
  const annee = state.date?.slice(0, 4);
  return (
    <Pressable onPress={() => Linking.openURL(state.lien).catch(() => {})} accessibilityRole="imagebutton" accessibilityLabel="Ouvrir la photo de rue dans Panoramax">
      <Image source={{ uri: state.thumb }} style={styles.box} resizeMode="cover" />
      <View style={styles.credit}>
        <Text style={styles.creditText} numberOfLines={1}>
          Panoramax{annee ? ` · ${annee}` : ''}
          {state.auteur ? ` · © ${state.auteur}` : ''}
          {state.licence ? ` · ${state.licence}` : ''}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: { width: '100%', height: 170, borderRadius: 12, backgroundColor: '#EEF1F0' },
  center: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  empty: { fontSize: 12, color: colors.textMuted, textAlign: 'center' },
  credit: { position: 'absolute', left: 8, bottom: 8, right: 8, flexDirection: 'row' },
  creditText: { fontSize: 11, color: '#FFFFFF', backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, overflow: 'hidden' },
});
