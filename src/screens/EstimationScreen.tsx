import { useBottomScroll } from '../components/BottomScroll';
// Estimation d'un bien à partir des ventes DVF autour de lui.
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { searchPlaces, type Place } from '../api/geocode';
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
  const [place, setPlace] = useState<{ label: string; center: LngLat } | null>(null);
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<Place[]>([]);
  const [type, setType] = useState<TypeEstim>('maison');
  const [surfaceText, setSurfaceText] = useState('');
  const [result, setResult] = useState<{ r: VentesResult; rayon: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Par défaut : la parcelle sélectionnée sur la carte
  useEffect(() => {
    if (parcel && data && !place) {
      setPlace({ label: parcelAddress ?? `Parcelle ${parcelLabel(parcel)}, ${parcel.communeName}`, center: data.center });
    }
  }, [parcel?.idu, data?.center, parcelAddress]);

  useEffect(() => {
    if (type === 'terrain' && parcel && !surfaceText) setSurfaceText(String(Math.round(parcel.contenance ?? 0) || ''));
  }, [type]);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 3) {
      setSuggestions([]);
      return;
    }
    let alive = true;
    const t = setTimeout(() => searchPlaces(q, 5).then(v => { if (alive) setSuggestions(v); }).catch(() => { if (alive) setSuggestions([]); }), 350);
    return () => { alive = false; clearTimeout(t); };
  }, [query]);

  // Ventes autour du lieu : 500 m, élargi à 1 km puis 1,5 km s'il y a trop peu de ventes du type choisi.
  useEffect(() => {
    if (!place) return;
    let alive = true;
    setBusy(true);
    setResult(null);
    setError(null);
    (async () => {
      try {
        let last: { r: VentesResult; rayon: number } | null = null;
        for (const rayon of [500, 1000, 1500]) {
          if (!alive) return;
          const r = await ventesAutour(place.center, rayon);
          last = { r, rayon };
          if ((r.stats[type]?.nombre ?? 0) >= 8) break;
        }
        if (alive) setResult(last);
      } catch {
        if (alive) setError('Les ventes ne sont pas disponibles pour le moment. Réessayez plus tard.');
      } finally {
        if (alive) setBusy(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [place?.center[0], place?.center[1], type]);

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
        <Eyebrow>LE BIEN</Eyebrow>
        {place ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={{ flex: 1, fontSize: 15, fontWeight: '600', color: colors.text }}>{place.label}</Text>
            <Pressable onPress={() => { setPlace(null); setResult(null); }} hitSlop={10}>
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
                  setSuggestions([]);
                }}
              >
                <Text style={{ fontSize: 15, color: colors.text }}>{s.label}</Text>
                <Text style={{ fontSize: 12, color: colors.textMuted }}>{s.detail}</Text>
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
            onChangeText={setSurfaceText}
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
              <Eyebrow color="#C4DDD5">ESTIMATION INDICATIVE</Eyebrow>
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
              <Text style={{ color: colors.heroMuted, fontSize: 13, lineHeight: 19 }}>
                Prix médian {stat.medianeM2.toLocaleString('fr-FR')} €/m² (de {stat.bas.toLocaleString('fr-FR')} à{' '}
                {stat.haut.toLocaleString('fr-FR')} €/m² pour la moitié des ventes), calculé sur {stat.nombre} ventes à moins de{' '}
                {result.rayon >= 1000 ? `${result.rayon / 1000} km` : `${result.rayon} m`} depuis {new Date().getFullYear() - 5}.
              </Text>
              {stat.nombre < 8 && (
                <Text style={{ color: colors.heroMuted, fontSize: 13 }}>Peu de ventes comparables : estimation fragile.</Text>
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
    borderRadius: 12,
    paddingHorizontal: 12,
    fontSize: 15,
    color: colors.text,
    backgroundColor: colors.surface,
  },
  suggestion: { paddingVertical: 8, gap: 2, borderTopWidth: 1, borderTopColor: colors.border },
  segment: { flexDirection: 'row', backgroundColor: colors.surfaceAlt, borderRadius: 12, padding: 4, gap: 4 },
  segBtn: { flex: 1, height: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: colors.surface },
  segText: { fontSize: 14, fontWeight: '600', color: colors.textMuted },
});

