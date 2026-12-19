// Fenêtre de navigation intégrée : la personne consulte l'annonce elle-même, puis touche
// « Utiliser cette annonce » pour que l'appli lise la page affichée.
import { useRef, useState, type ComponentType, type Ref } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { WebView as RNWebView, type WebViewMessageEvent, type WebViewNavigation, type WebViewProps } from 'react-native-webview';

// Les types du paquet donnent « never » comme props avec TypeScript strict : on les précise ici.
type WebHandle = { injectJavaScript: (js: string) => void };
const WebView = RNWebView as unknown as ComponentType<WebViewProps & { ref?: Ref<WebHandle> }>;
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { interpreterPage, SCRIPT_LECTURE, type AnnonceLue, type PageLue } from '../api/annoncePage';
import { type Palette } from '../theme';
import { useTheme, useThemedStyles } from '../ThemeProvider';
import { Button } from './ui';
import { IconClose } from './icons';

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

  const onMessage = (e: WebViewMessageEvent) => {
    setReading(false);
    try {
      const page = JSON.parse(e.nativeEvent.data) as PageLue;
      if (page.error) throw new Error(page.error);
      const a = interpreterPage(page);
      if (!a.terrain && !a.habitable && !a.ville) {
        setError("Je n'ai trouvé ni surface ni ville sur cette page. Ouvrez bien la page de l'annonce, ou copiez son texte à la main.");
        return;
      }
      onRead(a);
    } catch {
      setError("La page n'a pas pu être lue. Copiez le texte de l'annonce à la main.");
    }
  };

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
          onLoadStart={() => setLoading(true)}
          onLoadEnd={() => setLoading(false)}
          onNavigationStateChange={(s: WebViewNavigation) => setCurrent(s.url)}
          onMessage={onMessage}
          javaScriptEnabled
          domStorageEnabled
          setSupportMultipleWindows={false}
        />
        <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
          {error && <Text style={styles.error}>{error}</Text>}
          <Button
            title={reading ? 'Lecture de la page…' : 'Utiliser cette annonce'}
            disabled={reading || loading}
            onPress={() => {
              setError(null);
              setReading(true);
              web.current?.injectJavaScript(SCRIPT_LECTURE);
              setTimeout(() => setReading(false), 8000);
            }}
          />
          <Text style={styles.small}>Seule la page affichée est lue, une fois, quand vous touchez ce bouton.</Text>
        </View>
      </View>
    </Modal>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.border },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  host: { fontSize: 15, fontWeight: '700', color: colors.text },
  hint: { fontSize: 12, color: colors.textMuted },
  footer: { paddingHorizontal: 16, paddingTop: 12, gap: 8, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface },
  error: { fontSize: 13, color: colors.danger },
  small: { fontSize: 12, color: colors.textMuted, textAlign: 'center' },
});
