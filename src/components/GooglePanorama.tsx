import { createElement, memo, useEffect, useMemo, useState, type ComponentType } from 'react';
import { ActivityIndicator, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Text } from './Texte';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { WebView as RNWebView, type WebViewProps } from 'react-native-webview';
import { useTheme, useThemedStyles } from '../ThemeProvider';
import type { Palette } from '../theme';

const WebView = RNWebView as unknown as ComponentType<WebViewProps>;
type Props = { url: string; onUnavailable: () => void };

const PanoramaFrame = memo(function PanoramaFrame({ url, onUnavailable, interactive, onReady }: Props & {
  interactive: boolean; onReady?: (ready: boolean) => void;
}) {
  const source = useMemo(() => ({uri:url}), [url]);
  const ready = () => { setLoading(false); onReady?.(true); };
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!loading) return;
    const timer = setTimeout(onUnavailable, 15000);
    return () => clearTimeout(timer);
  }, [loading, onUnavailable]);

  return (
    <View collapsable={false} pointerEvents={interactive ? 'auto' : 'none'}
      accessibilityElementsHidden={!interactive} importantForAccessibility={interactive ? 'auto' : 'no-hide-descendants'}
      style={interactive ? styles.full : styles.preview}>
      {Platform.OS === 'web' ?
        createElement('iframe', {
          src: url, title: 'Panorama Google Street View', tabIndex: interactive ? 0 : -1,
          style: { width: '100%', height: '100%', border: 0, pointerEvents: interactive ? 'auto' : 'none' },
          onLoad: ready, onError: onUnavailable,
        }) :
        <WebView source={source} style={styles.full} focusable={interactive}
          javaScriptEnabled domStorageEnabled setSupportMultipleWindows={false}
          onLoad={ready} onError={onUnavailable} onHttpError={onUnavailable}
          accessibilityLabel="Panorama Google Street View" />}
      {loading && <View pointerEvents="none" style={styles.loading}>
        <ActivityIndicator color={colors.primary} />
        <Text style={styles.text}>Ouverture de Google Street View…</Text>
      </View>}
    </View>
  );
});

export function GooglePanorama(props: Props) {
  const styles = useThemedStyles(makeStyles);
  const [open, setOpen] = useState(false);
  const [previewReady, setPreviewReady] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel="Explorer Google Street View en plein écran"
        onPress={() => setOpen(true)} style={styles.card}>
        {/* Si le plein écran est demandé immédiatement, interrompre l’aperçu en attente.
            Un aperçu déjà prêt est conservé pour le retour sans rechargement. */}
        {open && !previewReady ? <View style={styles.preview}/> :
          <PanoramaFrame {...props} interactive={false} onReady={setPreviewReady} />}
        <Text style={styles.action}>Street View  ·  Plein écran  ↗</Text>
      </Pressable>
      {open && (
        <Modal visible animationType="fade" presentationStyle="fullScreen" onRequestClose={close}>
          <SafeAreaProvider>
            <SafeAreaView style={styles.full}>
              <View style={styles.header}>
                <Text accessibilityRole="header" style={styles.title}>Street View</Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Fermer et revenir aux résultats"
                  onPress={close} style={styles.close}>
                  <Text style={styles.action}>Fermer</Text>
                </Pressable>
              </View>
              <PanoramaFrame {...props} interactive />
            </SafeAreaView>
          </SafeAreaProvider>
        </Modal>
      )}
    </>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  full: { flex: 1, backgroundColor: colors.surface },
  card: { borderRadius: 8, overflow: 'hidden', backgroundColor: colors.accentSoft },
  preview: { height: 236, backgroundColor: colors.surfaceAlt },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 8, gap: 8 },
  close: { backgroundColor: colors.accentSoft, borderRadius: 8, paddingHorizontal: 16 },
  title: { flex: 1, fontSize: 18, fontWeight: '700', color: colors.text },
  action: { textAlign: 'center', paddingVertical: 13, minHeight: 48, color: colors.primary, fontWeight: '700', fontSize: 15 },
  loading: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: colors.surfaceAlt },
  text: { fontSize: 13, color: colors.textMuted },
});
