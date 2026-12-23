// Mise en avant de la recherche par annonce, en bas de la carte tant qu'aucun terrain n'est choisi.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Dimensions, Pressable, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '../ThemeProvider';
import { IconAnnonce } from './icons';
import { Text } from './Texte';

const KEY = 'parcelle360:panneau-annonce:v1';
// Sur un écran très bas (téléphone couché), il s'ouvre réduit pour laisser voir la carte.
// Au-delà, la fonction est connue : le panneau s'ouvre réduit.
const USAGES_AVANT_REDUCTION = 3;

/** Panneau ouvert ou réduit. `null` : le choix enregistré n'est pas encore lu. */
export function usePanneauAnnonce() {
  const [ouvert, setOuvert] = useState<boolean | null>(null);
  const [usages, setUsages] = useState(0);
  useEffect(() => {
    let actif = true;
    AsyncStorage.getItem(KEY)
      .then((v) => Number(v) || 0, () => 0)
      .then((n) => { if (actif) { setUsages(n); setOuvert(n < USAGES_AVANT_REDUCTION && Dimensions.get('window').height >= 600); } });
    return () => { actif = false; };
  }, []);
  const retenir = (n: number) => {
    setUsages(n);
    AsyncStorage.setItem(KEY, String(n)).catch(() => {});
  };
  return {
    ouvert,
    basculer: () => { retenir(ouvert ? USAGES_AVANT_REDUCTION : 0); setOuvert(!ouvert); },
    /** Libère la carte pendant qu'on l'explore, sans changer le choix enregistré. */
    effacer: () => setOuvert((o) => (o ? false : o)),
    utiliser: () => retenir(usages + 1),
  };
}

type Props = {
  ouvert: boolean;
  enCours: boolean;
  onBasculer: () => void;
  onAnnonce: () => void;
  onExemple: () => void;
  onLayout: (e: LayoutChangeEvent) => void;
};

export function PanneauAnnonce({ ouvert, enCours, onBasculer, onAnnonce, onExemple, onLayout }: Props) {
  const { colors: c } = useTheme();
  const fond = { position: 'absolute' as const, left: 0, right: 0, bottom: 0, backgroundColor: c.hero };
  const action = enCours ? 'Reprendre ma recherche' : 'Coller une annonce';
  if (!ouvert) return (
    <View onLayout={onLayout} style={[fond, { flexDirection: 'row', alignItems: 'center', paddingLeft: 18, paddingRight: 8, paddingTop: 8, paddingBottom: 22 }]}>
      <Pressable onPress={onAnnonce} accessibilityRole="button" style={({ pressed }) => ({ flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, opacity: pressed ? 0.7 : 1 })}>
        <IconAnnonce size={28} contour={c.onHero} />
        <Text style={{ flex: 1, fontSize: 18, lineHeight: 22, fontWeight: '700', color: c.onHero }}>{enCours ? 'Reprendre ma recherche d’annonce' : 'Chercher le terrain d’une annonce'}</Text>
      </Pressable>
      <Pressable onPress={onBasculer} accessibilityRole="button" accessibilityLabel="Agrandir le panneau" accessibilityState={{ expanded: false }} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke={c.onHero} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round"><Path d="M5 15l7-7 7 7" /></Svg>
      </Pressable>
    </View>
  );
  const bouton = { minHeight: 54, paddingVertical: 8, borderRadius: 8, borderWidth: 2, borderColor: c.onHero, alignItems: 'center' as const, justifyContent: 'center' as const };
  return (
    <View onLayout={onLayout} style={[fond, { paddingHorizontal: 18, paddingTop: 16, paddingBottom: 22, gap: 14 }]}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1, gap: 8 }}>
          <Text accessibilityRole="header" style={{ fontSize: 27, lineHeight: 30, fontWeight: '700', color: c.onHero }}>Une annonce vous plaît ? Cherchez son terrain</Text>
          <Text style={{ fontSize: 17, lineHeight: 23, color: c.onHero }}>Collez le lien ou le texte. L’appli montre les terrains qui correspondent.</Text>
        </View>
        <Svg width={100} height={111} viewBox="0 0 112 124" accessible={false}>
          <Path d="M2 40L50 28L72 112L22 122zM56 26L98 16L110 100L78 110z" fill="none" stroke={c.heroMuted} strokeOpacity={0.6} strokeWidth={1.5} strokeLinejoin="round" />
          <Path d="M26 34L72 23L92 105L46 116z" fill={c.hero} stroke={c.onHero} strokeWidth={3} strokeDasharray="8 6" strokeLinejoin="round" />
          <Path d="M59 76c0 0-26-25-26-45 0-15.5 10.5-26 26-26s26 10.500 26 26c0 20-26 45-26 45z" fill={c.pin} stroke={c.onHero} strokeWidth={3} />
          <Path d="M50 27a9.500 9.500 0 1 1 13.500 8.500c-3 1.500-4.500 3-4.500 6.500M59 50v.5" fill="none" stroke={c.onPin} strokeWidth={4.500} strokeLinecap="round" />
        </Svg>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <Pressable onPress={onAnnonce} accessibilityRole="button" style={({ pressed }) => [bouton, { flexGrow: 1, paddingHorizontal: 14, backgroundColor: c.onHero, opacity: pressed ? 0.8 : 1 }]}>
          <Text style={{ fontSize: 18, fontWeight: '700', color: c.hero }}>{action}</Text>
        </Pressable>
        <Pressable onPress={onExemple} accessibilityRole="button" style={({ pressed }) => [bouton, { flexGrow: 1, paddingHorizontal: 12, opacity: pressed ? 0.7 : 1 }]}>
          <Text style={{ fontSize: 17, fontWeight: '700', color: c.onHero }}>Voir un exemple</Text>
        </Pressable>
      </View>
      <Pressable onPress={onBasculer} accessibilityRole="button" accessibilityLabel="Réduire le panneau" accessibilityState={{ expanded: true }} style={{ alignSelf: 'center', minHeight: 44, paddingHorizontal: 16, justifyContent: 'center', marginVertical: -8 }}>
        <Text style={{ fontSize: 16, fontWeight: '600', color: c.onHero, textDecorationLine: 'underline' }}>Réduire</Text>
      </Pressable>
    </View>
  );
}
