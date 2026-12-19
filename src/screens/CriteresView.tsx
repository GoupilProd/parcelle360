import { useBottomScroll } from '../components/BottomScroll';
// Recherche de ventes par caractéristiques (type, surface, pièces, prix), autour d'une commune ou d'une adresse.
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { searchPlaces, type Place } from '../api/geocode';
import { rechercherVentes, resumeCriteres, type Criteres, type Lieu, type TypeRecherche } from '../api/criteres';
import { formatEuros, TYPE_LABEL, type Vente } from '../api/ventes';
import { useAlertes } from '../state/alertes';
import { type Palette } from '../theme';
import { useTheme, useThemedStyles } from '../ThemeProvider';
import { Button, Card, ErrorText, Eyebrow, Loading, Note, Source, useUI } from '../components/ui';

type Props = { onShowOnMap: (p: Place) => void };

const RAYONS = [500, 1000, 1500];

export function CriteresView({ onShowOnMap }: Props) {
  const bottomScroll = useBottomScroll();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const ui = useUI();
  const { creer } = useAlertes();
  const [lieu, setLieu] = useState<Lieu | null>(null);
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<Place[]>([]);
  const [rayon, setRayon] = useState(1000);
  const [type, setType] = useState<TypeRecherche>('maison');
  const [annees, setAnnees] = useState<3 | 5>(5);
  const [f, setF] = useState({ smin: '', smax: '', tmin: '', pmin: '', prix: '' });
  const [result, setResult] = useState<{ ventes: Vente[]; criteres: Criteres; lieu: Lieu; rayon: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [alerteCreee, setAlerteCreee] = useState(false);
  const [n, setN] = useState(20);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 3) {
      setSuggestions([]);
      return;
    }
    const t = setTimeout(() => searchPlaces(q, 5).then(setSuggestions).catch(() => setSuggestions([])), 350);
    return () => clearTimeout(t);
  }, [query]);

  const num = (v: string) => {
    const x = Number(v.replace(/\s/g, '').replace(',', '.'));
    return Number.isFinite(x) && x > 0 ? x : undefined;
  };

  const criteres: Criteres = {
    type,
    surfaceMin: num(f.smin),
    surfaceMax: num(f.smax),
    terrainMin: type === 'terrain' ? undefined : num(f.tmin),
    piecesMin: type === 'terrain' ? undefined : num(f.pmin),
    prixMax: num(f.prix),
    annees,
  };

  const lancer = async () => {
    if (!lieu) return;
    setBusy(true);
    setResult(null);
    setError(null);
    setAlerteCreee(false);
    setN(20);
    try {
      const ventes = await rechercherVentes(lieu, rayon, criteres);
      setResult({ ventes, criteres, lieu, rayon });
    } catch (e) {
      setError(e instanceof Error && !/HTTP|Réseau|Délai/.test(e.message) ? e.message : 'Les ventes ne sont pas disponibles pour le moment. Réessayez plus tard.');
    } finally {
      setBusy(false);
    }
  };

  const field = (key: keyof typeof f, label: string, placeholder = '—') => (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        value={f[key]}
        onChangeText={(v) => setF((o) => ({ ...o, [key]: v }))}
        keyboardType="numeric"
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        accessibilityLabel={label}
      />
    </View>
  );

  return (
    <ScrollView {...bottomScroll} contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      <Text style={ui.sub}>Retrouvez les ventes réelles (DVF) qui correspondent à vos critères, autour d’une commune ou d’une adresse.</Text>
      <Card style={{ gap: 12 }}>
        <Eyebrow>OÙ</Eyebrow>
        {lieu ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={{ flex: 1, fontSize: 15, fontWeight: '600', color: colors.text }}>{lieu.label}</Text>
            <Pressable onPress={() => { setLieu(null); setResult(null); }} hitSlop={10}>
              <Text style={{ color: colors.primary, fontWeight: '700' }}>Changer</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Commune ou adresse"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
              accessibilityLabel="Commune ou adresse"
            />
            {suggestions.map((s) => (
              <Pressable
                key={s.id}
                style={styles.suggestion}
                onPress={() => {
                  setLieu({ label: s.label, center: s.center });
                  setQuery('');
                  setSuggestions([]);
                }}
              >
                <Text style={{ fontSize: 15, color: colors.text }}>{s.label}</Text>
                <Text style={{ fontSize: 12, color: colors.textMuted }}>{s.detail}</Text>
              </Pressable>
            ))}
          </>
        )}
        <Segment
          options={RAYONS.map((r) => [String(r), r >= 1000 ? `${r / 1000} km`.replace('.', ',') : `${r} m`])}
          value={String(rayon)}
          onChange={(v) => setRayon(Number(v))}
        />
      </Card>

      <Card style={{ gap: 12 }}>
        <Eyebrow>QUOI</Eyebrow>
        <Segment
          options={[['maison', 'Maison'], ['appartement', 'Appartement'], ['terrain', 'Terrain']]}
          value={type}
          onChange={(v) => setType(v as TypeRecherche)}
        />
        <View style={styles.grid}>
          {field('smin', type === 'terrain' ? 'Terrain min. (m²)' : 'Surface min. (m²)')}
          {field('smax', type === 'terrain' ? 'Terrain max. (m²)' : 'Surface max. (m²)')}
        </View>
        {type !== 'terrain' && (
          <View style={styles.grid}>
            {field('tmin', 'Terrain min. (m²)')}
            {field('pmin', 'Pièces min.')}
          </View>
        )}
        <View style={styles.grid}>
          {field('prix', 'Prix maximum (€)')}
          <View style={styles.field}>
            <Text style={styles.label}>Période</Text>
            <Segment options={[['3', '3 ans'], ['5', '5 ans']]} value={String(annees)} onChange={(v) => setAnnees(Number(v) as 3 | 5)} />
          </View>
        </View>
        <Button title="Rechercher les ventes" onPress={lancer} disabled={!lieu || busy} />
      </Card>

      {!lieu && <Note>Choisissez d’abord une commune ou une adresse : la recherche se fait dans un rayon de 1,5 km au plus.</Note>}
      {busy && <Loading label="Recherche des ventes…" />}
      {error && <ErrorText>{error}</ErrorText>}

      {result && !busy && (
        <>
          <Text style={ui.h2}>
            {result.ventes.length} vente{result.ventes.length > 1 ? 's' : ''} correspondante{result.ventes.length > 1 ? 's' : ''}
          </Text>
          <Text style={{ fontSize: 13, color: colors.textMuted }}>{resumeCriteres(result.criteres)}</Text>
          {alerteCreee ? (
            <Note>Alerte enregistrée. Retrouvez-la dans Plus → Mes alertes.</Note>
          ) : (
            <Button
              variant="secondary"
              title="Créer une alerte avec ces critères"
              onPress={() => {
                creer(result.lieu, result.rayon, result.criteres, result.ventes);
                setAlerteCreee(true);
              }}
            />
          )}
          {result.ventes.slice(0, n).map((v) => (
            <Pressable
              key={v.id}
              style={styles.vente}
              disabled={v.lon == null}
              onPress={() =>
                v.lon != null &&
                v.lat != null &&
                onShowOnMap({ id: v.id, label: v.adresse, detail: v.commune, kind: 'address', center: [v.lon, v.lat] })
              }
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontSize: 15, fontWeight: '600', color: colors.text }}>{descVente(v)}</Text>
                <Text style={{ fontSize: 13, color: colors.textMuted }} numberOfLines={1}>
                  {v.adresse || v.commune}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 2 }}>
                <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>{formatEuros(v.valeur)}</Text>
                <Text style={{ fontSize: 13, color: colors.textMuted }}>{formatMois(v.date)}</Text>
              </View>
            </Pressable>
          ))}
          {result.ventes.length > n && <Button variant="secondary" title="Voir plus" onPress={() => setN((x) => x + 20)} />}
          <Source>
            Ventes enregistrées (DVF, DGFiP), pas les annonces en cours. Touchez une vente pour la voir sur la carte.
          </Source>
        </>
      )}
    </ScrollView>
  );
}

export function descVente(v: Vente): string {
  const bits = [TYPE_LABEL[v.type]];
  if (v.surface) bits.push(`${Math.round(v.surface)} m²`);
  if (v.pieces) bits.push(`${v.pieces} p.`);
  if (v.terrain && v.type !== 'appartement') bits.push(`terrain ${Math.round(v.terrain).toLocaleString('fr-FR')} m²`);
  return bits.join(' · ');
}

export function formatMois(iso: string): string {
  const [y, m] = iso.split('-');
  const mois = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  return m ? `${mois[Number(m) - 1] ?? ''} ${y}` : y;
}

export function Segment({ options, value, onChange }: { options: [string, string][]; value: string; onChange: (v: string) => void }) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.segment}>
      {options.map(([v, label]) => (
        <Pressable key={v} onPress={() => onChange(v)} style={[styles.segBtn, value === v && styles.segOn]} accessibilityState={{ selected: value === v }}>
          <Text style={[styles.segText, value === v && { color: colors.primary }]}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  input: {
    height: 48,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: 12,
    paddingHorizontal: 12,
    fontSize: 16,
    color: colors.text,
    backgroundColor: colors.surface,
  },
  suggestion: { paddingVertical: 8, gap: 2, borderTopWidth: 1, borderTopColor: colors.border },
  grid: { flexDirection: 'row', gap: 10 },
  field: { flex: 1, gap: 6, minWidth: 0 },
  label: { fontSize: 13, fontWeight: '600', color: colors.text },
  segment: { flexDirection: 'row', backgroundColor: colors.surfaceAlt, borderRadius: 12, padding: 4, gap: 4 },
  segBtn: { flex: 1, height: 40, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: colors.surface },
  segText: { fontSize: 14, fontWeight: '600', color: colors.textMuted },
  vente: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 12,
  },
});

