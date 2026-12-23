// Aperçu des environs, et accès aux deux visionneuses externes.
// L'image n'est pas une identification du logement annoncé.
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, Linking, Pressable, StyleSheet, View } from 'react-native';
import { Text } from './Texte';
import { photoVers, type PhotoRue as Photo } from '../api/panoramax';
import { googleStreetViewUrl, mapillaryMapUrl, kartaViewMapUrl } from '../geo/streetView';
import type { LngLat } from '../geo/geometry';
import { type Palette } from '../theme';
import { useTheme, useThemedStyles } from '../ThemeProvider';
import { Button } from './ui';
import { GooglePanorama } from './GooglePanorama';
import { panoramaUrl, preferredPreviewProvider } from '../api/googleStreetView';
import type { StreetPreviewProvider } from '../geo/streetView';

type Etat = { key: string; type: 'loading' | 'none' | 'error' } | { key: string; type: 'ready'; photo: Photo };

type Props = { point: LngLat | null; compact?: boolean; adressePubliee?: boolean };

export function PhotoRue(props: Props) {
  // Remonter les composants si le point change : aucun ancien panorama visible.
  return <PhotoRueContent key={props.point?.join(',') ?? 'none'} {...props} />;
}

function PhotoRueContent({ point, compact = false, adressePubliee = false }: Props) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const [provider, setProvider] = useState<StreetPreviewProvider | null>(null);
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [googleFailed, setGoogleFailed] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const google = point ? googleStreetViewUrl(point) : null;
  const embed = point ? panoramaUrl(point) : null;
  const mapillary = adressePubliee && point ? mapillaryMapUrl(point) : null;
  const karta = adressePubliee && point ? kartaViewMapUrl(point) : null;

  useEffect(() => {
    let alive = true;
    if (embed) {
      preferredPreviewProvider().then(p => {
        if (alive) { setGoogleEnabled(p === 'google'); setProvider(p); }
      });
    }
    return () => { alive = false; };
  }, [embed]);

  const googleUnavailable = useCallback(() => {
    setGoogleFailed(true);
    setProvider('panoramax');
  }, []);

  const open = async (url: string) => {
    setLinkError(null);
    try { await Linking.openURL(url); }
    catch { setLinkError('La visionneuse ne s’est pas ouverte. Réessayez.'); }
  };

  return (
    <View style={styles.root}>
      {!point || !embed ? <Text style={styles.caption}>Aucun point à afficher.</Text> :
        provider === null ? (
          <View style={styles.placeholder}>
            <ActivityIndicator color={colors.primary} />
            <Text style={styles.placeholderTitle}>Vérification de la vue Google…</Text>
          </View>
        ) : provider === 'google' && embed ? (
          <>
            {!compact && <Text style={styles.provider}>Google Street View</Text>}
            <GooglePanorama url={embed} onUnavailable={googleUnavailable} />
            {compact && <View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center'}}>
              <Pressable accessibilityRole="link" disabled={!google} onPress={()=>{if(google)open(google);}} style={{paddingVertical:12}}>
                <Text style={{color:colors.primary,fontWeight:'600'}}>Google Maps ↗</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={()=>setProvider('panoramax')} style={{paddingVertical:12}}>
                <Text style={{color:colors.primary,fontWeight:'600'}}>Essayer Panoramax</Text>
              </Pressable>
            </View>}
            {!compact && <><Text style={styles.caption}>Panorama des environs fourni par Google. Le point est transmis à Google. Si aucune image ne s’affiche, essayez Panoramax.</Text>
            <Button title="Afficher Panoramax" variant="secondary" onPress={() => setProvider('panoramax')} /></>}
          </>
        ) : (
          <>
            <Text style={styles.provider}>Panoramax · vue de secours</Text>
            <Text style={styles.caption}>{googleFailed ? "L’aperçu Google n’a pas pu être chargé." :
              googleEnabled ? "Vous consultez la vue alternative." : "Aperçu Google non activé ; le bouton ci-dessous ouvre Google Maps."}</Text>
            <PanoramaxPhoto point={point} open={open} />
            {googleEnabled && <Button title="Afficher Google Street View ici" variant="secondary"
              onPress={() => { setGoogleFailed(false); setProvider('google'); }} />}
          </>
        )}
      {(!compact || provider !== 'google') && <Button title="Ouvrir dans Google Maps ↗" variant="secondary" disabled={!google} onPress={() => { if (google) open(google); }} />}
      {!compact && <Text style={styles.caption}>{adressePubliee ? 'Vue des environs de l’adresse publiée, pas une confirmation du bien.' : 'Vue des alentours de la parcelle, pas une preuve de localisation de l’annonce.'}</Text>}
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

function PanoramaxPhoto({ point, open }: { point: LngLat; open: (url: string) => void }) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const key = point.join(',');
  const [state, setState] = useState<Etat>({ key, type: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const current: Etat = state.key === key ? state : { key, type: 'loading' };

  useEffect(() => {
    let alive = true;
    photoVers(point, attempt > 0)
      .then(p => { if (alive) setState(p ? { key, type: 'ready', photo: p } : { key, type: 'none' }); })
      .catch(() => { if (alive) setState({ key, type: 'error' }); });
    return () => { alive = false; };
  }, [point, key, attempt]);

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
            <Pressable accessibilityRole="button" onPress={() => { setState({ key, type: 'loading' }); setAttempt(n => n + 1); }} style={styles.retry}>
              <Text style={styles.retryText}>Réessayer</Text>
            </Pressable>
          ) : current.type === 'none' ? <Text style={styles.caption}>Vous pouvez essayer Google Street View.</Text> : null}
        </View>
      )}
      {current.type === 'ready' && <Button title="Ouvrir Panoramax ↗" variant="secondary" onPress={() => open(current.photo.lien)} />}

    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  root: { gap: 7 },
  provider: { fontSize: 14, fontWeight: '700', color: colors.text },
  imageWrap: { aspectRatio: 16 / 9, overflow: 'hidden', borderRadius: 8, backgroundColor: colors.surfaceAlt },
  image: { width: '100%', height: '100%' },
  overlay: { position: 'absolute', right: 8, bottom: 8, backgroundColor: 'rgba(11,39,36,0.87)', borderRadius: 8, paddingVertical: 6, paddingHorizontal: 10 },
  overlayText: { color: '#FFF', fontSize: 15, fontWeight: '700' },
  placeholder: { minHeight: 128, padding: 14, gap: 8, borderRadius: 8, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  placeholderTitle: { fontWeight: '700', color: colors.text, textAlign: 'center', fontSize: 14 },
  caption: { fontSize: 15, lineHeight: 21, color: colors.textMuted },
  credit: { fontSize: 13, lineHeight: 21, color: colors.textMuted },
  retry: { padding: 8 },
  retryText: { fontSize: 15, fontWeight: '700', color: colors.primary },
  actions: { gap: 8, flexWrap: 'wrap', flexDirection: 'row' },
  action: { flexGrow: 1, minWidth: 140 },
});
