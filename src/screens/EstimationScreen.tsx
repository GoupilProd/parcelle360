import { useBottomScroll } from '../components/BottomScroll';
// Estimation d'un bien à partir des ventes DVF autour de lui.
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../components/Texte';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSuggestions } from '../state/useSuggestions';
import { parcelLabel, type Parcel } from '../api/cadastre';
import { ventesAutour, formatEuros, type VentesResult } from '../api/ventes';
import type { ParcelData } from '../state/useParcelData';
import type { LngLat } from '../geo/geometry';
import { type Palette } from '../theme';
import { useTheme, useThemedStyles } from '../ThemeProvider';
import { Card, ErrorText, Eyebrow, Loading, Note, Source, useUI } from '../components/ui';
import { Evolution } from '../components/Ventes';

type TypeEstim = 'maison' | 'appartement' | 'terrain';

type Props = { parcel: Parcel | null; data: ParcelData | null };

export function EstimationScreen({ parcel, data }: Props) {
  const bottomScroll = useBottomScroll();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const ui = useUI();
  const insets = useSafeAreaInsets();
  const parcelAddress = data?.address.status === 'ok' && data.address.data ? data.address.data.label : null;
  const [chosen, setPlace] = useState<{ label: string; center: LngLat } | null>();
  const place = chosen === undefined && parcel && data
    ? { label: parcelAddress ?? `Parcelle ${parcelLabel(parcel)}, ${parcel.communeName}`, center: data.center }
    : chosen;
  const center = place?.center;
  const [query, setQuery] = useState('');
  const suggestions = useSuggestions(query);
  const [type, setType] = useState<TypeEstim>('maison');
  const [surfaces, setSurfaces] = useState<Partial<Record<TypeEstim, string>>>({});
  const surfaceText = surfaces[type] ?? (type === 'terrain' && parcel && center === data?.center
    ? String(Math.round(parcel.contenance ?? 0) || '') : '');
  const [response, setResponse] = useState<{
    center: LngLat; type: TypeEstim; result: {r: VentesResult; rayon: number} | null; error: string | null;
  } | null>(null);
  const current = response && response.center === center && response.type === type ? response : null;
  const busy = !!center && !current;
  const result = current?.result;
  const error = current?.error;

  // Ventes autour du lieu : 500 m, élargi à 1 km puis 1,5 km s'il y a trop peu de ventes du type choisi.
  useEffect(() => {
    if (!center) return;
    let alive = true;
    (async () => {
      try {
        let last: { r: VentesResult; rayon: number } | null = null;
        for (const rayon of [500, 1000, 1500]) {
          if (!alive) return;
          const r = await ventesAutour(center, rayon);
          last = { r, rayon };
          if ((r.stats[type]?.nombre ?? 0) >= 8) break;
        }
        if (alive) setResponse({ center, type, result: last, error: null });
      } catch {
        if (alive) setResponse({ center, type, result: null, error: 'Les ventes ne sont pas disponibles pour le moment. Réessayez plus tard.' });
      }
    })();
    return () => {
      alive = false;
    };
  }, [center, type]);

  const surface = Number(surfaceText.replace(',', '.'));
  const stat = result?.r.stats[type];
  const estimate = useMemo(() => {
    if (busy || error || !stat || stat.nombre < 5 || result?.r.couverture?.complete === false || !Number.isFinite(surface) || surface <= 0) return null;
    return { mid: stat.medianeM2 * surface, low: stat.bas * surface, high: stat.haut * surface };
  }, [stat, surface, busy, error, result]);

  return (
    <ScrollView {...bottomScroll}
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{ padding: 16, paddingTop: insets.top + 16, gap: 14, paddingBottom: 40 }}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={ui.h1}>Estimation</Text>
      <Text style={ui.sub}>Une fourchette de prix à partir des ventes réelles autour du bien (DVF).</Text>

      <Card style={{ gap: 10 }}>
        <Eyebrow>Le bien</Eyebrow>
        {place ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={{ flex: 1, fontSize: 15, fontWeight: '600', color: colors.text }}>{place.label}</Text>
            <Pressable onPress={() => { setPlace(null); setResponse(null); setSurfaces({}); }} hitSlop={10}>
              <Text style={{ color: colors.primary, fontWeight: '700' }}>Changer</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Adresse du bien"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
              accessibilityLabel="Adresse du bien"
            />
            {suggestions.map((s) => (
              <Pressable
                key={s.id}
                style={styles.suggestion}
                onPress={() => {
                  setPlace({ label: s.label, center: s.center });
                  setQuery('');

                }}
              >
                <Text style={{ fontSize: 15, color: colors.text }}>{s.label}</Text>
                <Text style={{ fontSize: 15, color: colors.textMuted }}>{s.detail}</Text>
              </Pressable>
            ))}
            {parcel && data && (
              <Pressable
                onPress={() => setPlace({ label: parcelAddress ?? `Parcelle ${parcelLabel(parcel)}`, center: data.center })}
                style={styles.suggestion}
              >
                <Text style={{ fontSize: 15, color: colors.primary, fontWeight: '600' }}>Utiliser la parcelle sélectionnée</Text>
              </Pressable>
            )}
          </>
        )}
        <View style={styles.segment}>
          {(['maison', 'appartement', 'terrain'] as const).map((t) => (
            <Pressable key={t} onPress={() => setType(t)} style={[styles.segBtn, type === t && styles.segOn]} accessibilityState={{ selected: type === t }}>
              <Text style={[styles.segText, type === t && { color: colors.primary }]}>
                {t === 'maison' ? 'Maison' : t === 'appartement' ? 'Appartement' : 'Terrain'}
              </Text>
            </Pressable>
          ))}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Text style={{ flex: 1, fontSize: 14, color: colors.textSoft }}>
            {type === 'terrain' ? 'Surface du terrain' : 'Surface habitable'}
          </Text>
          <TextInput
            value={surfaceText}
            onChangeText={value => setSurfaces(prev => ({ ...prev, [type]: value }))}
            keyboardType="numeric"
            placeholder="m²"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, { width: 110, textAlign: 'right' }]}
            accessibilityLabel="Surface en mètres carrés"
          />
          <Text style={{ color: colors.textSoft }}>m²</Text>
        </View>
      </Card>

      {!place && <Note>Choisissez une adresse, ou touchez un terrain sur la carte puis revenez ici.</Note>}
      {busy && <Loading label="Analyse des ventes autour…" />}
      {error && <ErrorText>{error}</ErrorText>}

      {place && result && !busy && (
        <>
          {stat ? (
            <Card style={{ backgroundColor: colors.hero, borderWidth: 0 }}>
              <Eyebrow color={colors.heroMuted}>Estimation indicative</Eyebrow>
              {estimate ? (
                <>
                  <Text style={{ color: colors.onHero, fontSize: 34, fontWeight: '800' }}>≈ {formatEuros(roundPrice(estimate.mid))}</Text>
                  <Text style={{ color: colors.heroMuted, fontSize: 14 }}>
                    Fourchette : {formatEuros(roundPrice(estimate.low))} à {formatEuros(roundPrice(estimate.high))}
                  </Text>
                </>
              ) : (
                <Text style={{ color: colors.onHero, fontSize: 16 }}>{result.r.couverture?.complete === false ? 'Données partielles : estimation non disponible.' : stat.nombre < 5 ? 'Moins de 5 ventes comparables : estimation insuffisamment fiable.' : 'Indiquez une surface valide pour obtenir un prix.'}</Text>
              )}
              <Text style={{ color: colors.heroMuted, fontSize: 15, lineHeight: 21 }}>
                Prix médian {stat.medianeM2.toLocaleString('fr-FR')} €/m² (de {stat.bas.toLocaleString('fr-FR')} à{' '}
                {stat.haut.toLocaleString('fr-FR')} €/m² pour la moitié des ventes), calculé sur {stat.nombre} ventes à moins de{' '}
                {result.rayon >= 1000 ? `${result.rayon / 1000} km` : `${result.rayon} m`} depuis {new Date().getFullYear() - 5}.
              </Text>
              {stat.nombre < 8 && (
                <Text style={{ color: colors.heroMuted, fontSize: 15 }}>Peu de ventes comparables : estimation fragile.</Text>
              )}
            </Card>
          ) : (
            <Note>Aucune vente de {type === 'appartement' ? "d'appartement" : type} avec un prix fiable dans un rayon de 1,5 km.</Note>
          )}
          {stat && <Evolution stat={stat} label={type === 'maison' ? 'maisons' : type === 'appartement' ? 'appartements' : 'terrains'} />}
          <Source>
            Estimation statistique à partir des ventes DVF (DGFiP). Elle ne tient compte ni de l’état, ni de l’étage, ni des
            prestations du bien, et ne remplace pas l’avis d’un notaire ou d’un agent immobilier.
          </Source>
        </>
      )}
    </ScrollView>
  );
}

function roundPrice(v: number) {
  return v >= 100000 ? Math.round(v / 5000) * 5000 : Math.round(v / 1000) * 1000;
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  input: {
    height: 48,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: 8,
    paddingHorizontal: 12,
    fontSize: 15,
    color: colors.text,
    backgroundColor: colors.surface,
  },
  suggestion: { paddingVertical: 8, gap: 2, borderTopWidth: 1, borderTopColor: colors.border },
  segment: { flexDirection: 'row', backgroundColor: colors.surfaceAlt, borderRadius: 8, padding: 4, gap: 4 },
  segBtn: { flex: 1, height: 44, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: colors.surface },
  segText: { fontSize: 14, fontWeight: '600', color: colors.textMuted },
});

