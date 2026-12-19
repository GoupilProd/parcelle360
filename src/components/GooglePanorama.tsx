import { createElement, useEffect, useState, type ComponentType } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';
import { WebView as RNWebView, type WebViewProps } from 'react-native-webview';
import { useTheme, useThemedStyles } from '../ThemeProvider';
import type { Palette } from '../theme';

const WebView = RNWebView as unknown as ComponentType<WebViewProps>;

// Le panorama reste dans l'iframe officielle de Google sur notre page hébergée,
// sans copie des images, masque sur les crédits ou extraction de contenu.
export function GooglePanorama({ url, onUnavailable }: { url: string; onUnavailable: () => void }) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!loading) return;
    const timer = setTimeout(onUnavailable, 9000);
    return () => clearTimeout(timer);
  }, [loading, onUnavailable]);

  return (
    <View style={styles.root}>
      {Platform.OS === 'web' ?
        createElement('iframe', {
          src: url, title: 'Panorama Google Street View', style: { width: '100%', height: 236, border: 0 },
          onLoad: () => setLoading(false), onError: onUnavailable,
        }) :
        <WebView
          source={{ uri: url }}
          style={styles.web}
          javaScriptEnabled
          domStorageEnabled
          setSupportMultipleWindows={false}
          onLoadEnd={() => setLoading(false)}
          onError={onUnavailable}
          onHttpError={onUnavailable}
          accessibilityLabel="Panorama Google Street View"
        />}
      {loading && <View style={styles.loading}>
        <ActivityIndicator color={colors.primary} />
        <Text style={styles.text}>Ouverture de Google Street View…</Text>
      </View>}
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  root: { minHeight: 236, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.surfaceAlt },
  web: { height: 236, minHeight: 236, backgroundColor: colors.surfaceAlt },
  loading: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: colors.surfaceAlt },
  text: { fontSize: 13, color: colors.textMuted },
});
