// Exemple dessiné de la recherche par annonce. Tout y est inventé : aucune donnée réelle, aucun appel réseau.
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBottomScroll } from '../components/BottomScroll';
import { ParcelShape, echelleParcelle } from '../components/ParcelShape';
import { Text } from '../components/Texte';
import { Button, EnTete, Note, Row, useUI } from '../components/ui';
import { chiffres } from '../theme';
import { useTheme } from '../ThemeProvider';

type Point = [number, number];
const M = 1 / 111320;
const contour = (points: Point[]): GeoJSON.Geometry => ({ type: 'Polygon', coordinates: [[...points, points[0]].map(([x, y]) => [x * M, y * M])] });
const rectangle = (x: number, y: number, l: number, h: number): Point[] => [[x, y], [x + l, y], [x + l, y + h], [x, y + h]];

const TERRAINS = [
  { nom: 'Terrain A', surface: 480, forme: contour(rectangle(0, 0, 16, 30)), maison: contour(rectangle(1, 17, 11, 9)), avis: 'Même surface que l’annonce, et la maison a une taille compatible. C’est la piste la plus solide.' },
  { nom: 'Terrain B', surface: 492, forme: contour([[0, 0], [21.8, 0], [21.8, 15], [11, 15], [11, 30], [0, 30]]), maison: contour(rectangle(1, 4, 10, 9)), avis: '12 m² de plus. La maison peut convenir.' },
  { nom: 'Terrain C', surface: 465, forme: contour(rectangle(0, 0, 15.5, 30)), maison: contour(rectangle(2, 20, 6, 7)), avis: '15 m² de moins, et la maison est trop petite. Sans doute pas celui-ci.' },
];
const COTE = 104;
const ECHELLE = Math.min(...TERRAINS.map((t) => echelleParcelle(t.forme, COTE, COTE, 5)));

export function ExempleAnnonce({ onBack, onColler }: { onBack: () => void; onColler: () => void }) {
  const bottomScroll = useBottomScroll();
  const { colors: c } = useTheme();
  const ui = useUI();
  const insets = useSafeAreaInsets();
  const fort = { fontWeight: '700' as const, color: c.text, textDecorationLine: 'underline' as const };
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      <EnTete titre="Un exemple" sous="Annonce et terrains inventés" retour="Retour à la recherche par annonce" onBack={onBack} />
      <ScrollView {...bottomScroll} contentContainerStyle={{ padding: 16, gap: 26, paddingBottom: 44 }}>
        <View style={{ gap: 10 }}>
          <Text accessibilityRole="header" style={ui.h2}>1. Vous collez l’annonce</Text>
          <View style={{ borderWidth: 2, borderColor: c.borderStrong, borderRadius: 8, padding: 14 }}>
            <Text style={{ fontSize: 17, lineHeight: 25, color: c.textSoft }}>
              « <Text style={fort}>Maison 5 pièces de 95 m²</Text> au calme, à <Text style={fort}>Bourg-Exemple</Text>. Séjour lumineux, garage, jardin. <Text style={fort}>Terrain de 480 m²</Text>. »
            </Text>
          </View>
        </View>
        <View style={{ gap: 6 }}>
          <Text accessibilityRole="header" style={ui.h2}>2. L’appli retient les indices</Text>
          <View>
            <Row premier k="Commune" v="Bourg-Exemple" />
            <Row k="Terrain" v="480 m²" />
            <Row k="Surface habitable" v="95 m²" />
          </View>
          <Text style={ui.sub}>Vous pouvez corriger ou compléter avant de lancer la recherche.</Text>
        </View>
        <View style={{ gap: 6 }}>
          <Text accessibilityRole="header" style={ui.h2}>3. Elle montre les terrains proches</Text>
          {TERRAINS.map((t, i) => (
            <View key={t.nom} style={[{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 }, i === 0
              ? { borderWidth: 4, borderColor: c.borderStrong, borderRadius: 8, paddingHorizontal: 10 }
              : { borderBottomWidth: 1, borderBottomColor: c.border, paddingHorizontal: 14 }]}>
              <ParcelShape parcel={t.forme} shapes={[{ geometry: t.maison, fill: c.built, stroke: c.builtLine }]} width={COTE} height={COTE} padding={5} echelle={ECHELLE} background="transparent" />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontFamily: chiffres, fontWeight: '800', fontSize: i === 0 ? 42 : 32, lineHeight: i === 0 ? 46 : 36, color: c.text }}>{t.surface} m²</Text>
                <Text style={{ fontSize: 17, fontWeight: '700', color: c.text }}>{t.nom}</Text>
                <Text style={ui.sub}>{t.avis}</Text>
              </View>
            </View>
          ))}
        </View>
        <Note>Ce sont des pistes, pas une adresse certaine. Comparez avec les photos de l’annonce et la vue du ciel avant de conclure.</Note>
        <Button title="Coller mon annonce" onPress={onColler} />
      </ScrollView>
    </View>
  );
}
