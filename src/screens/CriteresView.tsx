import { capitalizeWords } from '../components/Ventes';
import { useBottomScroll } from '../components/BottomScroll';
// Recherche de ventes par caractéristiques (type, surface, pièces, prix), autour d'une commune ou d'une adresse.
import { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text, TextInput, type ChampTexte } from '../components/Texte';
import type { Place } from '../api/geocode';
import { useSuggestions } from '../state/useSuggestions';
import { rechercherVentes, resumeCriteres, type Criteres, type Lieu, type TypeRecherche } from '../api/criteres';
import { formatEuros, TYPE_LABEL, type Vente } from '../api/ventes';
import { useAlertes } from '../state/alertes';
import { type Palette } from '../theme';
import { useTheme, useThemedStyles } from '../ThemeProvider';
import { Button, Card, ErrorText, Loading, Note, Source, useUI, Segment } from '../components/ui';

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
  const suggestions = useSuggestions(query);
  const [rayon, setRayon] = useState(1000);
  const [type, setType] = useState<TypeRecherche>('maison');
  const [annees, setAnnees] = useState<3 | 5>(5);
  const [f, setF] = useState({ smin: '', smax: '', tmin: '', pmin: '', prix: '' });
  const [result, setResult] = useState<{ ventes: Vente[]; criteres: Criteres; lieu: Lieu; rayon: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [alerteCreee, setAlerteCreee] = useState(false);
  const [n, setN] = useState(20);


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

  const defile = useRef<ComponentRef<typeof ScrollView>>(null);
  const champLieu = useRef<ChampTexte>(null);
  const yResultats = useRef(0);
  const [lieuManque, setLieuManque] = useState(false);
  const { ref: attacher } = bottomScroll;
  const refDefile = useCallback((vue: ComponentRef<typeof ScrollView> | null) => { defile.current = vue; attacher(vue); }, [attacher]);
  // Les résultats arrivent sous un long formulaire : on y descend.
  useEffect(() => {
    if (!result) return;
    const t = setTimeout(() => defile.current?.scrollTo({ y: Math.max(0, yResultats.current - 12), animated: true }), 80);
    return () => clearTimeout(t);
  }, [result]);

  const lancer = async () => {
    if (!lieu) {
      setLieuManque(true);
      defile.current?.scrollTo({ y: 0, animated: true });
      champLieu.current?.focus();
      return;
    }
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
    <ScrollView {...bottomScroll} ref={refDefile} contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      <Text style={ui.sub}>Retrouvez les ventes réelles (DVF) qui correspondent à vos critères, autour d’une commune ou d’une adresse.</Text>
      <Card style={{ gap: 12 }}>
        <Text style={ui.h2}>Où</Text>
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
              ref={champLieu}
              value={query}
              onChangeText={setQuery}
              placeholder="Commune ou adresse"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, lieuManque && { borderColor: colors.danger, borderWidth: 3 }]}
              accessibilityLabel="Commune ou adresse"
            />
            {lieuManque && <ErrorText>Indiquez une commune ou une adresse, puis choisissez-la dans la liste.</ErrorText>}
            {suggestions.map((s) => (
              <Pressable
                key={s.id}
                style={styles.suggestion}
                onPress={() => {
                  setLieu({ label: s.label, center: s.center });
                  setQuery('');
                  setLieuManque(false);

                }}
              >
                <Text style={{ fontSize: 15, color: colors.text }}>{s.label}</Text>
                <Text style={{ fontSize: 15, color: colors.textMuted }}>{s.detail}</Text>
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
        <Text style={ui.h2}>Quoi</Text>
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
        <Button title="Rechercher les ventes" onPress={lancer} disabled={busy} />
      </Card>

      {busy && <Loading label="Recherche des ventes…" />}
      {error && <ErrorText>{error}</ErrorText>}

      <View onLayout={(e) => { yResultats.current = e.nativeEvent.layout.y; }} />
      {result && !busy && (
        <>
          <Text style={ui.h2}>
            {result.ventes.length} vente{result.ventes.length > 1 ? 's' : ''} correspondante{result.ventes.length > 1 ? 's' : ''}
          </Text>
          <Text style={{ fontSize: 15, color: colors.textMuted }}>{resumeCriteres(result.criteres)}</Text>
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
                <Text style={{ fontSize: 15, color: colors.textMuted }} numberOfLines={1}>
                  {capitalizeWords(v.adresse) || v.commune}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 2 }}>
                <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>{formatEuros(v.valeur)}</Text>
                <Text style={{ fontSize: 15, color: colors.textMuted }}>{formatMois(v.date)}</Text>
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
  const surfaceTerrain = v.terrain ? `${Math.round(v.terrain).toLocaleString('fr-FR')}\u00a0m²` : null;
  if (v.type === 'terrain') return surfaceTerrain ? `Terrain de ${surfaceTerrain}` : 'Terrain';
  const bits = [TYPE_LABEL[v.type]];
  if (v.surface) bits.push(`${Math.round(v.surface)}\u00a0m²`);
  if (v.pieces) bits.push(`${v.pieces}\u00a0pièce${v.pieces > 1 ? 's' : ''}`);
  if (surfaceTerrain && v.type !== 'appartement') bits.push(`terrain ${surfaceTerrain}`);
  return bits.join(', ');
}

export function formatMois(iso: string): string {
  const [y, m] = iso.split('-');
  const mois = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  return m ? `${mois[Number(m) - 1] ?? ''} ${y}` : y;
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  input: {
    height: 48,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    borderRadius: 8,
    paddingHorizontal: 12,
    fontSize: 16,
    color: colors.text,
    backgroundColor: colors.surface,
  },
  suggestion: { paddingVertical: 8, gap: 2, borderTopWidth: 1, borderTopColor: colors.border },
  grid: { flexDirection: 'row', gap: 10 },
  field: { flex: 1, gap: 6, minWidth: 0 },
  label: { fontSize: 15, fontWeight: '600', color: colors.text },
  vente: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    padding: 12,
  },
});

