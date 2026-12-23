import { useBottomScroll } from '../components/BottomScroll';
// Comparateur de parcelles : jusqu'à 3 terrains côte à côte, avec la meilleure valeur de chaque ligne en vert.
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../components/Texte';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { parcelLabel, type Parcel } from '../api/cadastre';
import { formatEuros } from '../api/ventes';
import { useParcelData, type ParcelData } from '../state/useParcelData';
import { useComparateur, MAX_COMPARAISON } from '../state/comparateur';
import { useFavorites } from '../state/favorites';
import { potentielDe } from '../geo/analyse';
import { formatM2 } from '../geo/geometry';
import { type Palette } from '../theme';
import { useTheme, useThemedStyles } from '../ThemeProvider';
import { Button, Note, Source, useUI } from '../components/ui';
import { ParcelShape } from '../components/ParcelShape';
import { IconBack, IconClose } from '../components/icons';

type Props = { onBack: () => void; onOpen: (p: Parcel) => void };

/** Charge les données d'une parcelle et les remonte au comparateur. */
function Loader({ parcel, onData }: { parcel: Parcel; onData: (idu: string, d: ParcelData | null) => void }) {
  const data = useParcelData(parcel);
  useEffect(() => onData(parcel.idu, data), [data, onData, parcel.idu]);
  return null;
}

type Cell = { text: string; score?: number };
type Ligne = { label: string; best?: 'max' | 'min'; cell: (p: Parcel, d: ParcelData | null) => Cell };

const pending: Cell = { text: '…' };

const LIGNES: Ligne[] = [
  { label: 'Terrain', best: 'max', cell: (p, d) => { const t = p.contenance ?? d?.computedAreaM2 ?? 0; return t > 0 ? { text: formatM2(t), score: t } : { text: 'Non renseignée' }; } },
  {
    label: 'Surface bâtie',
    cell: (p, d) => {
      const pot = potentielDe(p, d);
      return pot ? { text: `${formatM2(pot.batiM2)} · ${Math.round(pot.batiPct * 100)} %` } : pending;
    },
  },
  { label: 'Surface libre', best: 'max', cell: (p, d) => { const pot = potentielDe(p, d); return pot ? { text: formatM2(pot.libreM2), score: pot.libreM2 } : pending; } },
  {
    label: 'Emprise simulée',
    best: 'max',
    cell: (p, d) => {
      const pot = potentielDe(p, d);
      return pot ? pot.empriseRestanteM2 == null ? { text: 'Non déterminée' } : { text: `≈ ${formatM2(pot.empriseRestanteM2)}`, score: pot.empriseRestanteM2 } : pending;
    },
  },
  {
    label: 'Zone du PLU',
    cell: (_, d) => {
      if (!d || d.zoning.status === 'loading') return pending;
      if (d.zoning.status === 'error') return { text: '—' };
      const z = d.zoning.data;
      return { text: z.status === 'zone' ? `${z.libelle ?? '?'}${z.type ? ` (${z.type})` : ''}` : z.status === 'rnu' ? 'RNU' : '—' };
    },
  },
  {
    label: 'Risques notables',
    best: 'min',
    cell: (_, d) => {
      if (!d || d.risks.status === 'loading') return pending;
      if (d.risks.status === 'error') return { text: '—' };
      const n = d.risks.data.items.filter((i) => i.tone === 'high' || i.tone === 'mid');
      return { text: n.length ? n.map((i) => i.name.replace('Retrait-gonflement des argiles', 'Argiles')).join(', ') : 'Aucun dans la réponse', score: n.length };
    },
  },
  {
    label: 'DPE proche (non confirmé)',
    cell: (_, d) => {
      if (!d || d.dpe.status === 'loading') return pending;
      return d.dpe.status === 'ok' && d.dpe.data[0] ? { text: `Classe ${d.dpe.data[0].energy}` } : { text: '—' };
    },
  },
  {
    label: 'Prix maisons (secteur)',
    cell: (_, d) => {
      if (!d || d.ventes.status === 'loading') return pending;
      const s = d.ventes.status === 'ok' ? d.ventes.data.stats.maison : undefined;
      return s ? { text: `${s.medianeM2.toLocaleString('fr-FR')} €/m²` } : { text: '—' };
    },
  },
  {
    label: 'Prix terrains (secteur)',
    cell: (_, d) => {
      if (!d || d.ventes.status === 'loading') return pending;
      const s = d.ventes.status === 'ok' ? d.ventes.data.stats.terrain : undefined;
      return s ? { text: `${s.medianeM2.toLocaleString('fr-FR')} €/m²` } : { text: '—' };
    },
  },
  {
    label: 'Vente récente recensée',
    cell: (p, d) => {
      if (!d || d.ventes.status === 'loading') return pending;
      const v = d.ventes.status === 'ok' ? d.ventes.data.ventes.filter((x) => x.parcelles.includes(p.idu)).sort((a, b) => b.date.localeCompare(a.date))[0] : undefined;
      return v ? { text: `${formatEuros(v.valeur)} (${v.date.slice(0, 4)})` } : { text: 'Aucune dans la liste chargée' };
    },
  },
  {
    label: 'Permis à proximité',
    cell: (_, d) => {
      if (!d || d.permis.status === 'loading') return pending;
      return d.permis.status === 'ok' ? { text: String(d.permis.data.length) } : { text: '—' };
    },
  },
];

export function ComparateurScreen({ onBack, onOpen }: Props) {
  const bottomScroll = useBottomScroll();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const ui = useUI();
  const insets = useSafeAreaInsets();
  const { items, remove, toggle, has, clear } = useComparateur();
  const { favorites } = useFavorites();
  const [datas, setDatas] = useState<Record<string, ParcelData | null>>({});
  const onData = useCallback((idu: string, d: ParcelData | null) => setDatas((m) => ({ ...m, [idu]: d })), []);
  const candidats = favorites.filter((f) => !has(f.parcel.idu));

  return (
    <ScrollView {...bottomScroll} style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ padding: 16, paddingTop: insets.top + 8, gap: 14, paddingBottom: 40 }}>
      {items.map((i) => (
        <Loader key={i.parcel.idu} parcel={i.parcel} onData={onData} />
      ))}
      <Pressable onPress={onBack} style={styles.back} accessibilityLabel="Retour">
        <IconBack />
        <Text style={{ fontSize: 15, fontWeight: '600', color: colors.primary }}>Favoris</Text>
      </Pressable>
      <Text style={ui.h1}>Comparateur</Text>
      <Text style={ui.sub}>Jusqu’à {MAX_COMPARAISON} parcelles côte à côte. En vert, la meilleure valeur de chaque ligne.</Text>

      {items.length === 0 ? (
        <Note>Ajoutez des parcelles depuis leur fiche (« Ajouter au comparateur ») ou depuis vos favoris ci-dessous.</Note>
      ) : (
        <View style={styles.table}>
          <View style={styles.row}>
            <View style={styles.labelCol} />
            {items.map((i) => (
              <View key={i.parcel.idu} style={styles.col}>
                <Pressable onPress={() => onOpen(i.parcel)} style={{ alignItems: 'center', gap: 4 }} accessibilityLabel={`Ouvrir ${i.title}`}>
                  <ParcelShape parcel={i.parcel.geometry} width={52} height={52} padding={6} />
                  <Text style={styles.head} numberOfLines={2}>
                    {i.title}
                  </Text>
                  <Text style={styles.headSub} numberOfLines={1}>
                    {parcelLabel(i.parcel)} · {i.parcel.communeName}
                  </Text>
                </Pressable>
                <Pressable onPress={() => remove(i.parcel.idu)} hitSlop={8} accessibilityLabel="Retirer du comparateur" style={styles.remove}>
                  <IconClose />
                </Pressable>
              </View>
            ))}
          </View>
          {LIGNES.map((l) => {
            const cells = items.map((i) => l.cell(i.parcel, datas[i.parcel.idu] ?? null));
            const scores = cells.map((c) => c.score).filter((v): v is number => v !== undefined);
            const target = l.best && items.length > 1 && scores.length === items.length ? (l.best === 'max' ? Math.max(...scores) : Math.min(...scores)) : null;
            const unique = target !== null && scores.filter((v) => v === target).length < scores.length;
            return (
              <View key={l.label} style={[styles.row, styles.line]}>
                <Text style={[styles.labelCol, styles.label]}>{l.label}</Text>
                {cells.map((c, k) => (
                  <View key={k} style={[styles.col, unique && c.score === target && styles.best]}>
                    <Text style={[styles.value, unique && c.score === target && { color: colors.greenDark }]}>{c.text}</Text>
                  </View>
                ))}
              </View>
            );
          })}
        </View>
      )}

      {items.length < MAX_COMPARAISON && candidats.length > 0 && (
        <View style={{ gap: 8 }}>
          <Text style={ui.h2}>Ajouter depuis mes favoris</Text>
          {candidats.map((f) => (
            <Pressable key={f.parcel.idu} style={styles.fav} onPress={() => toggle(f.parcel, f.title)}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 15, fontWeight: '600', color: colors.text }} numberOfLines={1}>{f.title}</Text>
                <Text style={{ fontSize: 15, color: colors.textMuted }}>{f.parcel.communeName} · {parcelLabel(f.parcel)}</Text>
              </View>
              <Text style={{ color: colors.primary, fontWeight: '700' }}>Ajouter</Text>
            </Pressable>
          ))}
        </View>
      )}
      {items.length > 0 && <Button variant="secondary" title="Vider le comparateur" onPress={clear} />}
      <Source>
        Mêmes sources et mêmes hypothèses que la fiche : potentiel estimé selon le type de zone, ventes DVF à moins de 500 m, DPE à
        l’adresse la plus proche.
      </Source>
    </ScrollView>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  back: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 44 },
  table: { backgroundColor: colors.surface, borderRadius: 8, borderWidth: 1, borderColor: colors.border, paddingVertical: 8 },
  row: { flexDirection: 'row', alignItems: 'stretch', paddingHorizontal: 8 },
  line: { borderTopWidth: 1, borderTopColor: colors.border },
  labelCol: { width: 92, paddingVertical: 10, paddingRight: 6 },
  label: { fontSize: 15, color: colors.textMuted },
  col: { flex: 1, minWidth: 0, paddingVertical: 10, paddingHorizontal: 4, borderRadius: 8 },
  best: { backgroundColor: colors.greenSoft },
  value: { fontSize: 15, fontWeight: '600', color: colors.text },
  head: { fontSize: 15, fontWeight: '700', color: colors.text, textAlign: 'center' },
  headSub: { fontSize: 13, color: colors.textMuted, textAlign: 'center' },
  remove: { position: 'absolute', top: 2, right: 0, width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  fav: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: 12 },
});

