import { useBottomScroll } from '../components/BottomScroll';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from '../components/Texte';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { intersect } from '@turf/intersect';
import { feature, featureCollection } from '@turf/helpers';
import { parcelLabel, type Parcel } from '../api/cadastre';
import type { Building } from '../api/batiments';
import { divideParcel, formatM, formatM2, geometryAreaM2, pointOnSurface } from '../geo/geometry';
import { type Palette, chiffres } from '../theme';
import { useTheme, useThemedStyles } from '../ThemeProvider';
import { Card, EnTete, Segment, Source, useUI } from '../components/ui';
import { ParcelShape } from '../components/ParcelShape';

const lotColors = (colors: Palette) => [
  { fill: colors.surface, stroke: colors.primary, text: colors.text },
  { fill: colors.greenSoft, stroke: colors.primary, text: colors.text },
  { fill: colors.blueSoft, stroke: colors.primary, text: colors.text },
  { fill: colors.warnSoft, stroke: colors.primary, text: colors.text },
];
const LETTERS = ['A', 'B', 'C', 'D'];
const MIN_LOT_M2 = 150;

type Props = { parcel: Parcel; buildings: Building[]; ces: number | null; onBack: () => void };

export function DivisionScreen({ parcel, buildings, ces, onBack }: Props) {
  const bottomScroll = useBottomScroll();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const ui = useUI();
  const LOT_COLORS = lotColors(colors);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [count, setCount] = useState(2);
  const [angle, setAngle] = useState(0);
  const [shareA, setShareA] = useState(0.5);

  const shares = useMemo(() => count === 2 ? [shareA, 1 - shareA] : Array(count).fill(1 / count), [count, shareA]);
  const division = useMemo(() => divideParcel(parcel.geometry, angle, shares), [parcel.geometry, angle, shares]);
  const official = parcel.contenance ?? geometryAreaM2(parcel.geometry);
  const computed = geometryAreaM2(parcel.geometry);
  // On ramène les surfaces des lots à la surface cadastrale officielle.
  const k = computed > 0 ? official / computed : 1;

  const lots = useMemo(() => {
    if (!division) return [];
    return division.lots.map((lot) => {
      const lotPoly: GeoJSON.Polygon = { type: 'Polygon', coordinates: [lot.ring] };
      let built = 0;
      const touched: string[] = [];
      for (const b of buildings) {
        try {
          const inter = intersect(featureCollection([feature(lotPoly), feature(b.geometry)]));
          if (inter) {
            const a = geometryAreaM2(inter.geometry);
            if (a >= 2) {
              built += a;
              touched.push(b.id);
            }
          }
        } catch {
          // géométrie dégénérée : on ignore
        }
      }
      return { ...lot, geometry: lotPoly, area: lot.areaM2 * k, built, touched };
    });
  }, [division, buildings, k]);

  const crossed = buildings.filter((b) => lots.filter((l) => l.touched.includes(b.id)).length > 1);
  const smallLots = lots.filter((l) => l.area < MIN_LOT_M2);
  const svgW = Math.min(width - 52, 520);

  const checks: { ok: boolean | null; t: string; d: string }[] = [
    {
      ok: crossed.length === 0,
      t: crossed.length === 0 ? 'Aucun bâtiment coupé' : `La limite traverse ${crossed.length} bâtiment${crossed.length > 1 ? 's' : ''}`,
      d: crossed.length === 0 ? 'Les constructions existantes restent entières.' : 'Tournez ou déplacez la limite.',
    },
    {
      ok: smallLots.length === 0,
      t: smallLots.length === 0 ? `Lots d'au moins ${MIN_LOT_M2} m²` : `${smallLots.length} lot(s) de moins de ${MIN_LOT_M2} m²`,
      d: 'Seuil indicatif pour accueillir une maison et son jardin.',
    },
    {
      ok: null,
      t: 'Accès à la voie publique',
      d: 'Chaque lot doit avoir un accès (direct ou par servitude) : à vérifier sur place.',
    },
    {
      ok: null,
      t: 'Règles du PLU',
      d: 'Reculs, hauteurs et emprise de chaque lot sont fixés par le règlement de la zone.',
    },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top }}>
      <EnTete titre="Diviser le terrain" sous={`Parcelle ${parcelLabel(parcel)}, simulation`} retour="Retour à la fiche" onBack={onBack} />
      <ScrollView {...bottomScroll} contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }}>
        <Card style={{ padding: 10, alignItems: 'center' }}>
          <ParcelShape
            parcel={parcel.geometry}
            width={svgW}
            height={svgW * 0.78}
            shapes={[
              ...lots.map((l, i) => ({ geometry: l.geometry, fill: LOT_COLORS[i].fill, stroke: LOT_COLORS[i].stroke, strokeWidth: 2 })),
              ...buildings.map((b) => ({ geometry: b.geometry, fill: colors.built, opacity: 0.85 })),
            ]}
            lines={division?.cuts ?? []}
            labels={lots
              .map((l, i) => {
                const at = pointOnSurface(l.geometry);
                return at ? { at, text: LETTERS[i], color: LOT_COLORS[i].text, bold: true } : null;
              })
              .filter((x): x is NonNullable<typeof x> => !!x)}
          />
          <View style={styles.ctrlRow}>
            <Text style={styles.ctrlLabel}>Nombre de lots</Text>
            <View style={{ width: 168 }}><Segment options={[['2', '2'], ['3', '3'], ['4', '4']]} value={String(count)} onChange={(v) => setCount(Number(v))} /></View>
          </View>
          <Stepper
            label="Orientation de la limite"
            value={`${((angle % 180) + 180) % 180}°`}
            onMinus={() => setAngle((a) => a - 15)}
            onPlus={() => setAngle((a) => a + 15)}
          />
          {count === 2 && (
            <Stepper
              label="Taille du lot A"
              value={`${Math.round(shareA * 100)} %`}
              onMinus={() => setShareA((v) => Math.max(0.1, Math.round((v - 0.05) * 100) / 100))}
              onPlus={() => setShareA((v) => Math.min(0.9, Math.round((v + 0.05) * 100) / 100))}
            />
          )}
        </Card>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {lots.map((l, i) => {
            const free = l.built < 2;
            return (
              <Card
                key={i}
                style={{ flexBasis: '47%', flexGrow: 1, gap: 4, padding: 14, borderWidth: 2, borderColor: colors.borderStrong, backgroundColor: free ? colors.buildable : colors.surface }}
              >
                <Text style={{ fontSize: 16, fontWeight: '700', color: free ? colors.onBuildable : colors.text }}>
                  Lot {LETTERS[i]}, {free ? 'sans bâtiment' : 'déjà bâti'}
                </Text>
                <Text style={{ fontFamily: chiffres, fontSize: 38, lineHeight: 43, fontWeight: '800', color: free ? colors.onBuildable : colors.text }}>{formatM2(l.area)}</Text>
                <Text style={{ fontSize: 15, lineHeight: 20, color: free ? colors.onBuildable : colors.textSoft }}>
                  {free ? ces == null ? "Emprise non déterminée" : `Emprise simulée ≈ ${formatM2(l.area * ces)}` : `Bâti ${formatM2(l.built)}`}
                </Text>
              </Card>
            );
          })}
        </View>

        <Card style={{ gap: 0, paddingVertical: 4 }}>
          <Text style={[ui.h2, { paddingTop: 12, paddingBottom: 6 }]}>Vérifications</Text>
          {checks.map((c) => (
            <View key={c.t} style={styles.check}>
              <View
                style={[
                  styles.badge,
                  { backgroundColor: c.ok === null ? colors.warnSoft : c.ok ? colors.greenSoft : colors.dangerSoft },
                ]}
              >
                <Text style={{ fontWeight: '800', color: c.ok === null ? colors.warn : c.ok ? colors.greenDark : colors.danger }}>
                  {c.ok === null ? '!' : c.ok ? '✓' : '✕'}
                </Text>
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontSize: 17, fontWeight: '700', color: colors.text }}>{c.t}</Text>
                <Text style={{ fontSize: 15, color: colors.textMuted }}>{c.d}</Text>
              </View>
            </View>
          ))}
        </Card>
        {division && division.cutLengthM > 0 ? (
          <Text style={{ fontSize: 15, color: colors.textSoft }}>Longueur de nouvelle limite à créer : {formatM(division.cutLengthM)}</Text>
        ) : null}
        <Source>
          Simulation indicative. Une division réelle passe par un géomètre-expert et une déclaration préalable ou un permis
          d’aménager en mairie.
        </Source>
      </ScrollView>
    </View>
  );
}

function Stepper({ label, value, onMinus, onPlus }: { label: string; value: string; onMinus: () => void; onPlus: () => void }) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.ctrlRow}>
      <Text style={styles.ctrlLabel}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Pressable style={styles.stepBtn} onPress={onMinus} accessibilityLabel={`${label} : moins`}>
          <Text style={styles.stepText}>−</Text>
        </Pressable>
        <Text style={{ width: 56, textAlign: 'center', fontSize: 17, fontWeight: '700', color: colors.text }}>{value}</Text>
        <Pressable style={styles.stepBtn} onPress={onPlus} accessibilityLabel={`${label} : plus`}>
          <Text style={styles.stepText}>+</Text>
        </Pressable>
      </View>
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  ctrlRow: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4, paddingTop: 10, gap: 8 },
  ctrlLabel: { fontSize: 16, fontWeight: '600', color: colors.text, flex: 1 },
  stepBtn: {
    width: 44,
    height: 44,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  stepText: { fontSize: 20, fontWeight: '700', color: colors.primary },
  check: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', paddingVertical: 11, borderTopWidth: 1, borderTopColor: colors.border },
  badge: { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
});

