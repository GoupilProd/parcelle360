// Aperçu des environs, et accès aux deux visionneuses externes.
// L'image n'est pas une identification du logement annoncé.
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { photoVers, type PhotoRue as Photo } from '../api/panoramax';
import { googleStreetViewUrl, mapillaryMapUrl, kartaViewMapUrl } from '../geo/streetView';
import type { LngLat } from '../geo/geometry';
import { type Palette } from '../theme';
import { useTheme, useThemedStyles } from '../ThemeProvider';
import { Button } from './ui';

type Etat = { key: string; type: 'loading' | 'none' | 'error' } | { key: string; type: 'ready'; photo: Photo };

export function PhotoRue({ point, adressePubliee = false }: { point: LngLat | null; adressePubliee?: boolean }) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const key = point ? point.join(',') : '';
  const [state, setState] = useState<Etat>({ key: '', type: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [linkError, setLinkError] = useState<string | null>(null);
  const current: Etat = state.key === key ? state : { key, type: 'loading' };
  const google = point ? googleStreetViewUrl(point) : null;
  const mapillary = adressePubliee && point ? mapillaryMapUrl(point) : null;
  const karta = adressePubliee && point ? kartaViewMapUrl(point) : null;

  useEffect(() => {
    setLinkError(null);
    if (!point) { setState({ key, type: 'none' }); return; }
    let alive = true;
    setState({ key, type: 'loading' });
    photoVers(point, attempt > 0)
      .then(p => { if (alive) setState(p ? { key, type: 'ready', photo: p } : { key, type: 'none' }); })
      .catch(() => { if (alive) setState({ key, type: 'error' }); });
    return () => { alive = false; };
  }, [key, attempt]);

  const open = async (url: string) => {
    setLinkError(null);
    try { await Linking.openURL(url); }
    catch { setLinkError('La visionneuse ne s’est pas ouverte. Réessayez.'); }
  };

  return (
    <View style={styles.root}>
      {current.type === 'ready' ? (
        <>
          <Pressable accessibilityRole="button" accessibilityLabel="Agrandir la photo dans Panoramax"
            onPress={() => open(current.photo.lien)} style={styles.imageWrap}>
            <Image key={key + current.photo.id} source={{ uri: current.photo.thumb }} style={styles.image} resizeMode="cover"
              onError={() => setState({ key, type: 'error' })} />
            <View style={styles.overlay}>
              <Text style={styles.overlayText}>Panoramax · ouvrir la vue ↗</Text>
            </View>
          </Pressable>
          <Text style={styles.caption}>
            Image publique à environ {current.photo.distance} m{current.photo.date ? ' · ' + current.photo.date.split('-').reverse().join('/') : ' · date non indiquée'}
          </Text>
          <Text style={styles.credit}>
            © {current.photo.auteur ?? 'contributeurs Panoramax'}{current.photo.licence ? ' · ' + current.photo.licence : ' · crédits et licence dans la visionneuse'}
          </Text>
        </>
      ) : (
        <View style={styles.placeholder}>
          {current.type === 'loading' ? <ActivityIndicator color={colors.primary} /> : null}
          <Text style={styles.placeholderTitle}>{current.type === 'loading' ? 'Recherche de photos publiques…' :
            current.type === 'error' ? 'Panoramax indisponible' : 'Pas de vue Panoramax à proximité'}</Text>
          {current.type === 'error' ? (
            <Pressable accessibilityRole="button" onPress={() => setAttempt(n => n + 1)} style={styles.retry}>
              <Text style={styles.retryText}>Réessayer</Text>
            </Pressable>
          ) : current.type === 'none' ? <Text style={styles.caption}>Vous pouvez essayer Google Street View.</Text> : null}
        </View>
      )}
      <Text style={styles.caption}>{adressePubliee ? 'Vue des environs de l’adresse publiée, pas une confirmation du bien.' : 'Vue des alentours de la parcelle, pas une preuve de localisation de l’annonce.'}</Text>
      <View style={styles.actions}>
        {current.type === 'ready' && (
          <Button title="Panoramax ↗" variant="secondary" style={styles.action} onPress={() => open(current.photo.lien)} />
        )}
        <Button title="Google Street View ↗" variant="secondary" style={styles.action} disabled={!google} onPress={() => { if (google) open(google); }} />
      </View>
      {adressePubliee && (
        <>
          <Text style={styles.caption}>Autres cartes de photos publiques (selon la couverture)</Text>
          <View style={styles.actions}>
            <Button title="Mapillary ↗" variant="secondary" style={styles.action} disabled={!mapillary} onPress={() => { if (mapillary) open(mapillary); }} />
            <Button title="KartaView ↗" variant="secondary" style={styles.action} disabled={!karta} onPress={() => { if (karta) open(karta); }} />
          </View>
        </>
      )}
      {linkError ? <Text style={styles.credit}>{linkError}</Text> : null}
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  root: { gap: 7 },
  imageWrap: { aspectRatio: 16 / 9, overflow: 'hidden', borderRadius: 12, backgroundColor: colors.surfaceAlt },
  image: { width: '100%', height: '100%' },
  overlay: { position: 'absolute', right: 8, bottom: 8, backgroundColor: 'rgba(11,39,36,0.87)', borderRadius: 8, paddingVertical: 6, paddingHorizontal: 10 },
  overlayText: { color: '#FFF', fontSize: 12, fontWeight: '700' },
  placeholder: { minHeight: 128, padding: 14, gap: 8, borderRadius: 12, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  placeholderTitle: { fontWeight: '700', color: colors.text, textAlign: 'center', fontSize: 14 },
  caption: { fontSize: 12, lineHeight: 17, color: colors.textMuted },
  credit: { fontSize: 11, lineHeight: 16, color: colors.textMuted },
  retry: { padding: 8 },
  retryText: { fontSize: 13, fontWeight: '700', color: colors.primary },
  actions: { gap: 8, flexWrap: 'wrap', flexDirection: 'row' },
  action: { flexGrow: 1, minWidth: 140 },
});
