// Affichage des ventes DVF : prix au m² du secteur, évolution, liste des ventes.
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from './Texte';
import { TYPE_LABEL, formatEuros, type StatType, type Vente, type VentesResult } from '../api/ventes';
import { type Palette } from '../theme';
import { useTheme, useThemedStyles } from '../ThemeProvider';
import { Card, Note, useUI } from './ui';

type Filtre = 'tous' | 'maison' | 'appartement' | 'terrain';
const FILTRES: { id: Filtre; label: string }[] = [
  { id: 'tous', label: 'Tous' },
  { id: 'maison', label: 'Maisons' },
  { id: 'appartement', label: 'Apparts' },
  { id: 'terrain', label: 'Terrains' },
];

export function PrixSecteur({ result }: { result: VentesResult }) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const items = (['maison', 'appartement', 'terrain'] as const).filter((t) => result.stats[t]);
  if (!items.length) return <Note>Pas assez de ventes avec un prix au m² fiable dans ce rayon.</Note>;
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {items.map((t) => {
        const st = result.stats[t]!;
        return (
          <View key={t} style={[styles.statBox, t === 'terrain' ? { backgroundColor: colors.greenSoft } : t === 'maison' ? { backgroundColor: colors.warnSoft } : null]}>
            <Text style={styles.statLabel}>{TYPE_LABEL[t]}s</Text>
            <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
              {st.medianeM2.toLocaleString('fr-FR')} €/m²
            </Text>
            <Text style={styles.statSub}>{st.nombre} ventes</Text>
          </View>
        );
      })}
    </View>
  );
}

/** Petit graphique en barres du prix médian au m² par année. */
export function Evolution({ stat, label }: { stat: StatType; label: string }) {
  const { colors } = useTheme();
  const ui = useUI();
  const years = Object.entries(stat.parAnnee).filter(([, v]) => v.nombre >= 3);
  if (years.length < 2) return null;
  const max = Math.max(...years.map(([, v]) => v.medianeM2));
  return (
    <Card style={{ gap: 10 }}>
      <Text style={ui.h2}>Évolution du prix au m² ({label})</Text>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, height: 130 }}>
        {years.map(([an, v]) => (
          <View key={an} style={{ flex: 1, alignItems: 'center', gap: 4, justifyContent: 'flex-end', height: '100%' }}>
            <Text style={{ fontSize: 10, color: colors.textSoft, fontVariant: ['tabular-nums'] }}>
              {Math.round(v.medianeM2 / 100) / 10}k
            </Text>
            <View style={{ width: '70%', height: `${Math.max(6, (v.medianeM2 / max) * 80)}%`, backgroundColor: colors.primary, borderRadius: 4 }} />
            <Text style={{ fontSize: 11, color: colors.textMuted }}>{an}</Text>
          </View>
        ))}
      </View>
      <Text style={{ fontSize: 12, color: colors.textMuted }}>Médiane annuelle, années avec au moins 3 ventes.</Text>
    </Card>
  );
}

export function ListeVentes({ ventes, highlight }: { ventes: Vente[]; highlight?: string }) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const [filtre, setFiltre] = useState<Filtre>('tous');
  const [n, setN] = useState(15);
  const list = ventes.filter((v) => (filtre === 'tous' ? v.type !== 'autre' : v.type === filtre)).sort((a,b) => {
    const group = highlight ? Number(b.parcelles.includes(highlight)) - Number(a.parcelles.includes(highlight)) : 0;
    return group || b.date.localeCompare(a.date);
  });
  return (
    <View style={{ gap: 10 }}>
      <View style={styles.segment}>
        {FILTRES.map((f) => (
          <Pressable
            key={f.id}
            onPress={() => setFiltre(f.id)}
            style={[styles.segBtn, filtre === f.id && styles.segOn]}
            accessibilityState={{ selected: filtre === f.id }}
          >
            <Text style={[styles.segText, filtre === f.id && { color: colors.primary }]}>{f.label}</Text>
          </Pressable>
        ))}
      </View>
      {list.length === 0 && <Note>Aucune vente de ce type dans le rayon.</Note>}
      {list.slice(0, n).map((v) => (
        <VenteCard key={v.id} v={v} mine={!!highlight && v.parcelles.includes(highlight)} />
      ))}
      {list.length > n && (
        <Pressable onPress={() => setN((x) => x + 20)} style={styles.more}>
          <Text style={{ color: colors.primary, fontWeight: '700' }}>Voir plus de ventes ({list.length - n})</Text>
        </Pressable>
      )}
    </View>
  );
}

function VenteCard({ v, mine }: { v: Vente; mine: boolean }) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const details = [
    v.surface ? `${Math.round(v.surface)} m²` : null,
    v.pieces ? `${v.pieces} p.` : null,
    v.terrain && v.type !== 'appartement' ? `terrain ${Math.round(v.terrain).toLocaleString('fr-FR')} m²` : null,
    v.lots > 1 ? `${v.lots} lots` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <View style={[styles.vente, mine && { borderColor: colors.primary, borderWidth: 2 }]}>
      <View style={{width:7,alignItems:'center',paddingTop:4}}>
        <View style={{width:7,height:7,borderRadius:4,backgroundColor:colors.primary}}/>
        <View style={{width:1,flex:1,backgroundColor:colors.border}}/>
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={{color:colors.textMuted,fontSize:12,fontWeight:'600'}}>{new Date(v.date).toLocaleDateString('fr-FR',{month:'long',year:'numeric'})}</Text>
        <Text style={styles.venteTitle}>
          {TYPE_LABEL[v.type]}
          {v.terrainABatir ? ' à bâtir' : ''}
          {mine ? ' · cette parcelle' : ''}
        </Text>
        {details ? <Text style={styles.venteMeta}>{details}</Text> : null}
        <Text style={styles.venteMeta} numberOfLines={1}>
          {capitalizeWords(v.adresse) || v.commune} · {v.distance} m
        </Text>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 3 }}>
        <Text style={styles.ventePrice}>{formatEuros(v.valeur)}</Text>
        {v.prixM2 ? <Text style={styles.venteMeta}>{v.prixM2.toLocaleString('fr-FR')} €/m²</Text> : null}
      </View>
    </View>
  );
}

function capitalizeWords(s: string) {
  return s.toLowerCase().replace(/(^|\s|-)(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  statBox: { flex: 1, backgroundColor: colors.accentSoft, borderRadius: 8, padding: 12, gap: 2, minWidth: 0 },
  statLabel: { fontSize: 12, color: colors.textSoft },
  statValue: { fontSize: 17, fontWeight: '800', color: colors.text },
  statSub: { fontSize: 12, color: colors.textMuted },
  segment: { flexDirection: 'row', backgroundColor: colors.surfaceAlt, borderRadius: 8, padding: 4, gap: 4 },
  segBtn: { flex: 1, height: 44, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: colors.surface },
  segText: { fontSize: 13, fontWeight: '600', color: colors.textMuted },
  vente: {
    flexDirection: 'row',
    gap: 12,
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  venteTitle: { fontSize: 15, fontWeight: '600', color: colors.text },
  venteMeta: { fontSize: 13, color: colors.textMuted },
  ventePrice: { fontSize: 15, fontWeight: '700', color: colors.text },
  more: { alignItems: 'center', paddingVertical: 12 },
});

