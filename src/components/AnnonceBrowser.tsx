// Fenêtre de navigation intégrée : la personne consulte l'annonce elle-même, puis touche
// « Relever les chiffres ». L'appli ne garde que les chiffres utiles et la ville.
import { useEffect, useRef, useState, type ComponentType, type Ref } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from './Texte';
import { WebView as RNWebView, type WebViewMessageEvent, type WebViewNavigation, type WebViewProps } from 'react-native-webview';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { interpreterPage, scriptLecture, type AnnonceLue, type PageLue } from '../api/annoncePage';
import { type Palette } from '../theme';
import { useTheme, useThemedStyles } from '../ThemeProvider';
import { Button } from './ui';
import { IconClose } from './icons';

// Les types du paquet donnent « never » comme props avec TypeScript strict : on les précise ici.
type WebHandle = { injectJavaScript: (js: string) => void };
const WebView = RNWebView as unknown as ComponentType<WebViewProps & { ref?: Ref<WebHandle> }>;

type Props = { url: string; onClose: () => void; onRead: (a: AnnonceLue) => void };

export function AnnonceBrowser({ url, onClose, onRead }: Props) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const web = useRef<WebHandle>(null);
  const [loading, setLoading] = useState(true);
  const [reading, setReading] = useState(false);
  const [current, setCurrent] = useState(url);
  const [error, setError] = useState<string | null>(null);

  const host = (() => {
    try {
      return new URL(current).hostname.replace(/^www\./, '');
    } catch {
      return current;
    }
  })();

  const [preview, setPreview] = useState<AnnonceLue | null>(null);
  const currentRef = useRef(url);
  const pending = useRef<{ id: string; url: string } | null>(null);
  const timeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const counter = useRef(0);

  const clearPending = () => {
    if (timeout.current) clearTimeout(timeout.current);
    timeout.current = null;
    pending.current = null;
    setReading(false);
  };
  useEffect(() => () => { if (timeout.current) clearTimeout(timeout.current); }, []);

  const keyURL = (value: string) => {
    try { const u = new URL(value); u.hash = ''; return u.href; }
    catch { return ''; }
  };

  const startRead = () => {
    clearPending();
    setError(null);
    setPreview(null);
    const id = Date.now() + ':' + (++counter.current);
    pending.current = { id, url: keyURL(currentRef.current) };
    setReading(true);
    web.current?.injectJavaScript(scriptLecture(id));
    timeout.current = setTimeout(() => {
      clearPending();
      setError("La lecture n’a pas abouti. Réessayez, ou remplissez les chiffres à la main.");
    }, 8000);
  };

  const onMessage = (e: WebViewMessageEvent) => {
    if (!pending.current || e.nativeEvent.data.length > 24000) return;
    let page: PageLue;
    try { page = JSON.parse(e.nativeEvent.data) as PageLue; }
    catch { return; }
    if (!page || page.requestId !== pending.current.id) return;
    try {
      if (!page.pageUrl || keyURL(page.pageUrl) !== pending.current.url || keyURL(currentRef.current) !== pending.current.url) {
        clearPending();
        setError("La page a changé pendant la lecture. Relevez les chiffres de la nouvelle annonce.");
        return;
      }
      clearPending();
      if (page.error) throw new Error('Lecture impossible');
      const a = interpreterPage(page);
      if (!a.terrain && !a.habitable && !a.ville && !a.prix && !a.pieces && !a.surfacesTerrain?.length && !a.surfacesHabitables?.length && !a.habitablePossible) {
        setError("Aucun chiffre utile trouvé. Ouvrez la fiche du bien, ou remplissez à la main.");
        return;
      }
      setPreview(a);
    } catch {
      clearPending();
      setError("Impossible d’isoler la fiche du bien. Remplissez les chiffres à la main.");
    }
  };

  const surface = (n: number | null, values?: number[]) =>
    (values?.length ?? 0) > 1 ? 'À vérifier (' + values?.join(' / ') + ' m²)' : n ? n.toLocaleString('fr-FR') + ' m²' : 'Non trouvée';

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.surface, paddingTop: insets.top }}>
        <View style={styles.bar}>
          <Pressable onPress={onClose} style={styles.close} accessibilityLabel="Fermer">
            <IconClose size={22} color={colors.text} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={styles.host} numberOfLines={1}>
              {host}
            </Text>
            <Text style={styles.hint} numberOfLines={1}>
              {loading ? 'Chargement…' : "Vous naviguez normalement sur l'annonce"}
            </Text>
          </View>
          {loading && <ActivityIndicator color={colors.primary} />}
        </View>
        <WebView
          ref={web}
          source={{ uri: url }}
          style={{ flex: 1 }}
          onLoadStart={() => { setLoading(true); clearPending(); setPreview(null); setError(null); }}
          onLoadEnd={() => setLoading(false)}
          onNavigationStateChange={(s: WebViewNavigation) => {
            if (keyURL(s.url) !== keyURL(currentRef.current)) {
              clearPending(); setPreview(null); setError(null);
            }
            currentRef.current = s.url;
            setCurrent(s.url);
          }}
          onMessage={onMessage}
          javaScriptEnabled
          domStorageEnabled
          setSupportMultipleWindows={false}
        />
        <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
          {error && <Text style={styles.error}>{error}</Text>}
          {preview ? (
            <>
              <ScrollView style={{ maxHeight: 220 }} keyboardShouldPersistTaps="handled">
                <Text style={styles.host}>Vérifiez les chiffres relevés</Text>
                {preview.suggestionsIgnorees && <Text style={styles.small}>Les annonces suggérées ont été écartées.</Text>}
                {preview.replie && <Text style={styles.astuce}>Des détails sont encore repliés. Ouvrez « Voir plus » dans l’annonce, puis relevez à nouveau.</Text>}
                {preview.partial && <Text style={styles.error}>Lecture partielle : complétez les informations manquantes.</Text>}
                {[
                  ['Terrain', surface(preview.terrain, preview.surfacesTerrain)],
                  ['Habitable', preview.habitablePossible ? preview.habitablePossible.toLocaleString('fr-FR') + ' m² à confirmer' : surface(preview.habitable, preview.surfacesHabitables)],
                  ['Commune', [preview.ville, preview.codePostal].filter(Boolean).join(' ') || 'Non trouvée'],
                  ['Prix', preview.prix ? preview.prix.toLocaleString('fr-FR') + ' €' : 'Non trouvé'],
                  ['Pièces', preview.pieces?.toString() || 'Non trouvé'],
                  ['Énergie / climat', (preview.dpe || '—') + ' / ' + (preview.ges || '—')],
                  ['Consommation', preview.kwh == null ? '—' : preview.kwh + ' kWh/m²/an'],
                  ['Émissions', preview.co2 == null ? '—' : preview.co2 + ' kg CO₂/m²/an'],
                  ['Date du DPE', preview.dateDpe?.split('-').reverse().join('/') || '—'],
                ].map(([label, value]) => (
                  <View key={label} style={styles.field}>
                    <Text style={styles.hint}>{label}</Text>
                    <Text style={styles.value}>{value}</Text>
                  </View>
                ))}
              </ScrollView>
              <Button title="Utiliser ces informations" onPress={() => onRead(preview)} />
              <Button title="Relever à nouveau" variant="secondary" disabled={loading} onPress={startRead} />
            </>
          ) : (
            <>
              <Button title={reading ? 'Relevé en cours…' : 'Relever les chiffres'} disabled={reading || loading} onPress={startRead} />
              <Text style={styles.small}>Ouvrez d’abord les « Voir plus » utiles. L’appli garde seulement les chiffres et la ville, ni le texte ni les photos.</Text>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.border },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  host: { fontSize: 15, fontWeight: '700', color: colors.text },
  hint: { fontSize: 15, color: colors.textMuted },
  footer: { paddingHorizontal: 16, paddingTop: 12, gap: 8, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface },
  field: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, paddingVertical: 5, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  value: { flexShrink: 1, fontSize: 15, fontWeight: '600', color: colors.text, textAlign: 'right' },
  error: { fontSize: 15, color: colors.danger },
  astuce: { fontSize: 15, lineHeight: 21, color: colors.text, paddingVertical: 6 },
  small: { fontSize: 15, color: colors.textMuted, textAlign: 'center' },
});
