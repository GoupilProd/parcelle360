// Présentation du premier lancement : une petite enquête à jouer, en trois étapes.
// Plans, surfaces et annonce sont inventés. Aucun appel réseau, aucune autorisation demandée.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { type ComponentRef, type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { Renard } from '../components/Renard';
import { Text } from '../components/Texte';
import { Button } from '../components/ui';
import { useRetour } from '../state/retour';
import { chiffres } from '../theme';
import { useTheme } from '../ThemeProvider';

const KEY = 'parcelle360:accueil:v1';

/** Présentation à montrer ? `null` : pas encore lu. En cas d'échec de lecture, on ouvre l'appli directement. */
export function useAccueil() {
  const [visible, setVisible] = useState<boolean | null>(null);
  useEffect(() => {
    let actif = true;
    AsyncStorage.getItem(KEY).then((v) => v !== 'vu', () => false).then((v) => { if (actif) setVisible(v); });
    return () => { actif = false; };
  }, []);
  const fermer = useCallback(() => { setVisible(false); AsyncStorage.setItem(KEY, 'vu').catch(() => {}); }, []);
  const revoir = useCallback(() => setVisible(true), []);
  return { visible, fermer, revoir };
}

function useMouvementReduit() {
  const [reduit, setReduit] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduit, () => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduit);
    return () => sub.remove();
  }, []);
  return reduit;
}

type Props = { onFin: () => void; onAnnonce: () => void };

export function Accueil({ onFin, onAnnonce }: Props) {
  const { colors: c } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [etape, setEtape] = useState(0);
  const [trouve, setTrouve] = useState(false);
  const reduit = useMouvementReduit();
  const defile = useRef<ComponentRef<typeof ScrollView>>(null);
  const aller = useCallback((n: number) => { setEtape(n); defile.current?.scrollTo({ y: 0, animated: false }); }, []);
  const reculer = useCallback(() => aller(Math.max(0, etape - 1)), [aller, etape]);
  useRetour(etape > 0, reculer);
  const largeur = Math.min(width, 520) - 36;
  const scene = Math.min(largeur, Math.max(210, height * 0.4));

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      <View style={{ minHeight: 60, paddingLeft: 18, paddingRight: 8, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Renard taille={30} contour={c.text} />
        <Text style={{ flex: 1, fontSize: 20, fontWeight: '700', color: c.text }}>Le Pisteur</Text>
        {etape < 2 && <Pressable onPress={onFin} accessibilityRole="button" accessibilityLabel="Passer la présentation" style={{ minHeight: 48, paddingHorizontal: 12, justifyContent: 'center' }}>
          <Text style={{ fontSize: 17, fontWeight: '600', color: c.text, textDecorationLine: 'underline' }}>Passer</Text>
        </Pressable>}
      </View>
      <View accessible accessibilityLabel={`Étape ${etape + 1} sur 3`} style={{ flexDirection: 'row', gap: 6, paddingHorizontal: 18 }}>
        {[0, 1, 2].map((i) => <View key={i} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: i <= etape ? c.primary : c.border }} />)}
      </View>
      <ScrollView ref={defile} style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, alignItems: 'center', padding: 18, paddingBottom: 24 }}>
        <View style={{ width: largeur, gap: 14 }}>
          {etape === 0 && <Enquete largeur={largeur} reduit={reduit} trouve={trouve} onTrouve={() => setTrouve(true)} />}
          {etape === 1 && <Terrain taille={scene} reduit={reduit} />}
          {etape === 2 && <Verifier reduit={reduit} />}
        </View>
      </ScrollView>
      <View style={{ alignSelf: 'center', width: largeur, gap: 10, paddingTop: 10, paddingBottom: Math.max(insets.bottom, 8) + 12 }}>
        {etape === 0 && <Button title={trouve ? 'Continuer' : 'Donner ma langue au chat'} variant={trouve ? 'primary' : 'secondary'} onPress={() => (trouve ? aller(1) : setTrouve(true))} />}
        {etape === 1 && <Button title="Continuer" onPress={() => aller(2)} />}
        {etape === 2 && <>
          <Button title="Coller une annonce" onPress={onAnnonce} />
          <Button title="Explorer la carte" variant="secondary" onPress={onFin} />
        </>}
      </View>
    </View>
  );
}

function Textes({ titre, children }: { titre: string; children: ReactNode }) {
  const { colors: c } = useTheme();
  return <View style={{ gap: 8 }}>
    <Text accessibilityRole="header" style={{ fontSize: 29, lineHeight: 33, fontWeight: '700', color: c.text }}>{titre}</Text>
    <Text style={{ fontSize: 17, lineHeight: 24, color: c.textSoft }}>{children}</Text>
  </View>;
}

// --- 1. L'enquête -----------------------------------------------------------
// Plan de 302 × 230 unités. Les surfaces sont proportionnelles au dessin (22 unités² par m²).
type Lot = { m2: number; x: number; y: number; l: number; h: number; maison: [number, number, number, number] };
const LOTS: Lot[] = [
  { m2: 620, x: 0, y: 0, l: 124, h: 110, maison: [22, 52, 56, 38] },
  { m2: 350, x: 124, y: 0, l: 70, h: 110, maison: [10, 58, 42, 34] },
  { m2: 540, x: 194, y: 0, l: 108, h: 110, maison: [40, 50, 50, 40] },
  { m2: 300, x: 0, y: 140, l: 73, h: 90, maison: [12, 12, 40, 32] },
  { m2: 480, x: 73, y: 140, l: 117, h: 90, maison: [14, 10, 48, 36] },
  { m2: 410, x: 190, y: 140, l: 100, h: 90, maison: [40, 14, 46, 32] },
];
const CIBLE = LOTS.findIndex((l) => l.m2 === 480);
const RENARD = 52;

function Enquete({ largeur, reduit, trouve, onTrouve }: { largeur: number; reduit: boolean; trouve: boolean; onTrouve: () => void }) {
  const { colors: c } = useTheme();
  const { height } = useWindowDimensions();
  // Sur un petit écran, le plan rétrécit pour tenir au-dessus du bouton.
  const k = Math.min((largeur - 26) / 302, Math.max(0.72, (height - 470) / 270));
  const [vus, setVus] = useState<number[]>([]);
  const [dernier, setDernier] = useState<number | null>(null);
  const [place] = useState(() => new Animated.ValueXY(milieu(-1, k)));
  const [saut] = useState(() => new Animated.Value(0));
  const ici = trouve ? CIBLE : dernier;

  useEffect(() => {
    if (ici === null) return;
    const cible = milieu(ici, k);
    if (reduit) { place.setValue(cible); return; }
    saut.setValue(0);
    const a = Animated.parallel([
      Animated.timing(place, { toValue: cible, duration: 380, useNativeDriver: true }),
      Animated.sequence([
        Animated.timing(saut, { toValue: -44, duration: 190, useNativeDriver: true }),
        Animated.spring(saut, { toValue: 0, friction: 4, tension: 90, useNativeDriver: true }),
      ]),
    ]);
    a.start();
    return () => a.stop();
  }, [ici, k, place, reduit, saut]);

  const toucher = (i: number) => {
    if (trouve) return;
    setDernier(i);
    setVus((v) => (v.includes(i) ? v : [...v, i]));
    if (i === CIBLE) onTrouve();
  };
  const lot = dernier === null ? null : LOTS[dernier];
  const reponse = trouve ? '480 m², c’est lui ! Dans l’appli, il restera à vérifier avec les photos.'
    : lot ? `${lot.m2} m², ${lot.m2 > 480 ? 'trop grand' : 'trop petit'}. Essayez-en un autre.`
      : 'Touchez les terrains pour lire leur surface.';

  return <>
    <Textes titre="Trouvez le terrain qui se cache derrière l’annonce">Elle ne donne pas l’adresse, mais elle laisse des indices.</Textes>
    <View style={{ borderWidth: 2, borderColor: c.borderStrong, borderRadius: 8, paddingVertical: 10, paddingHorizontal: 14 }}>
      <Text style={{ fontSize: 17, lineHeight: 24, color: c.textSoft }}>« Maison avec jardin, <Text style={{ fontWeight: '700', color: c.text, textDecorationLine: 'underline' }}>terrain de 480 m²</Text> »</Text>
    </View>
    <Text accessibilityLiveRegion="polite" style={{ minHeight: 48, marginBottom: -14, fontSize: 18, lineHeight: 24, fontWeight: '700', color: c.text }}>{reponse}</Text>
    <View style={{ height: 230 * k + 40, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 14 }}>
      <View style={{ width: 302 * k, height: 230 * k, transform: [{ rotate: '-4deg' }] }}>
        {LOTS.map((l, i) => {
          const bon = trouve && i === CIBLE;
          const ouvert = bon || vus.includes(i);
          return <Pressable key={l.m2} onPress={() => toucher(i)} disabled={trouve} accessibilityRole="button"
            accessibilityLabel={ouvert ? `Terrain ${i + 1}, ${l.m2} m²` : `Terrain ${i + 1}, surface à découvrir`}
            style={({ pressed }) => ({ position: 'absolute', left: l.x * k, top: l.y * k, width: l.l * k + 1.5, height: l.h * k + 1.5, zIndex: bon ? 2 : 0,
              backgroundColor: bon ? c.selectionFill : c.greenSoft, borderWidth: bon ? 5 : 1.5, borderColor: c.borderStrong, opacity: pressed ? 0.7 : ouvert && !bon ? 0.62 : 1 })}>
            <View style={{ position: 'absolute', left: l.maison[0] * k, top: l.maison[1] * k, width: l.maison[2] * k, height: l.maison[3] * k, backgroundColor: c.built, borderWidth: 1.5, borderColor: c.builtLine }} />
            {ouvert && <Text maxFontSizeMultiplier={1.1} style={{ position: 'absolute', left: 5, right: 0, ...(l.y ? { bottom: 3 } : { top: 3 }), fontFamily: chiffres, fontWeight: '800', fontSize: (bon ? 30 : 23) * Math.min(1, k), lineHeight: bon ? 34 : 27, color: c.text }}>{`${l.m2}\u00a0m²`}</Text>}
          </Pressable>;
        })}
        <Animated.View pointerEvents="none" style={{ position: 'absolute', left: -RENARD / 2, top: -RENARD * 1.12, zIndex: 3, transform: [...place.getTranslateTransform(), { translateY: saut }, { rotate: '4deg' }] }}>
          <Renard taille={RENARD} contour={c.text} />
        </Animated.View>
      </View>
    </View>
  </>;
}

/** Point où le renard pose son museau : sur la maison du terrain, ou dans la rue au départ. */
function milieu(i: number, k: number) {
  if (i < 0) return { x: 151 * k, y: 128 * k };
  const l = LOTS[i];
  return { x: (l.x + l.maison[0] + l.maison[2] / 2) * k, y: (l.y + l.maison[1] + l.maison[3] / 2) * k };
}

// --- 2. Le terrain en relief ------------------------------------------------
const iso = (x: number, y: number, z = 0) => `${((x - y) * 0.866 + 50).toFixed(2)} ${((x + y) * 0.5 - z + 34).toFixed(2)}`;
const face = (points: [number, number, number?][]) => `M${points.map((p) => iso(...p)).join('L')}z`;
type Face = { d: string; f: string };
const T = 46, X0 = 6, X1 = 34, Y0 = 5, Y1 = 26, M = 16, F = 27, YM = (Y0 + Y1) / 2, A = 19, B = 34, D = 40, Z = 9;

function Terrain({ taille, reduit }: { taille: number; reduit: boolean }) {
  const { colors: c } = useTheme();
  const [poses] = useState(() => [0, 1, 2, 3].map(() => new Animated.Value(0)));
  useEffect(() => {
    if (reduit) { poses.forEach((p) => p.setValue(1)); return; }
    poses.forEach((p) => p.setValue(0));
    const a = Animated.stagger(330, poses.map((p) => Animated.spring(p, { toValue: 1, friction: 6, tension: 60, useNativeDriver: true })));
    a.start();
    return () => a.stop();
  }, [poses, reduit]);
  const couches: Face[][] = [
    [{ d: face([[0, T], [T, T], [T, T, -7], [0, T, -7]]), f: '#7FA65A' }, { d: face([[T, 0], [T, T], [T, T, -7], [T, 0, -7]]), f: '#5E8240' }, { d: face([[0, 0], [T, 0], [T, T], [0, T]]), f: c.greenSoft }],
    [{ d: face([[X0, Y1], [X1, Y1], [X1, Y1, M], [X0, Y1, M]]), f: '#F4BDB8' }, { d: face([[X1, Y0], [X1, Y1], [X1, Y1, M], [X1, YM, F], [X1, Y0, M]]), f: '#E08F8E' }, { d: face([[X0 - 1.5, Y1 + 2, M - 2], [X1 + 1.5, Y1 + 2, M - 2], [X1 + 1.5, YM, F + 1], [X0 - 1.5, YM, F + 1]]), f: '#A3243F' }],
    [{ d: face([[A, D], [B, D], [B, D, Z], [A, D, Z]]), f: c.buildable }, { d: face([[B, Y1], [B, D], [B, D, Z], [B, Y1, Z]]), f: '#E5B41F' }, { d: face([[A, Y1, Z], [B, Y1, Z], [B, D, Z], [A, D, Z]]), f: '#FFE58A' }],
  ];
  const chute = (p: Animated.Value, haut: number) => ({ opacity: p.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }), transform: [{ translateY: p.interpolate({ inputRange: [0, 1], outputRange: [-haut, 0] }) }] });
  const r = taille * 0.17;
  return <>
    <View accessible accessibilityRole="image" accessibilityLabel="Une maison rose sur son terrain vert, avec en jaune la partie encore possible" style={{ alignSelf: 'center', width: taille, height: taille * 0.95 }}>
      {couches.map((faces, i) => <Animated.View key={i} style={[{ position: 'absolute', left: 0, top: 0 }, chute(poses[i], i ? 70 : 24)]}>
        <Svg width={taille} height={taille * 0.95} viewBox="0 -4 100 95">{faces.map((x) => <Path key={x.d} d={x.d} fill={x.f} stroke={c.text} strokeWidth={1.6} strokeLinejoin="round" />)}</Svg>
      </Animated.View>)}
      <Animated.View style={[{ position: 'absolute', left: taille * 0.545 - r / 2, top: taille * 0.25 - r * 1.12 }, chute(poses[3], 90)]}><Renard taille={r} contour={c.text} /></Animated.View>
    </View>
    <Textes titre="Que pourrait-on y faire ?">Touchez un terrain sur la carte, et sa fiche s’ouvre avec les surfaces, les règles et l’histoire des ventes.</Textes>
    <View style={{ gap: 10 }}>
      <Cle couleur={c.built} trait={c.builtLine} texte="Ce qui est déjà construit" />
      <Cle couleur={c.buildable} trait={c.borderStrong} texte="Ce qui serait encore possible, en simulation" />
      <Cle couleur={c.greenSoft} trait={c.borderStrong} texte="Ce qui resterait libre" />
    </View>
  </>;
}

function Cle({ couleur, trait, texte }: { couleur: string; trait: string; texte: string }) {
  const { colors: c } = useTheme();
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
    <View style={{ width: 24, height: 24, borderWidth: 2, borderColor: trait, backgroundColor: couleur }} />
    <Text style={{ flex: 1, fontSize: 17, lineHeight: 22, fontWeight: '600', color: c.text }}>{texte}</Text>
  </View>;
}

// --- 3. À vérifier ----------------------------------------------------------
const POINTS: [string, string, string][] = [
  ['Les risques recensés', 'Inondation, argile et autres risques publiés', 'M3 9c3-4 6-4 9 0s6 4 9 0M3 16c3-4 6-4 9 0s6 4 9 0'],
  ['Les règles d’urbanisme', 'La zone du terrain et les documents à lire', 'M6 3h9l4 4v14H6zM9 11h7M9 15h7'],
  ['Les ventes autour', 'Les prix payés, pas ceux des annonces', 'M4 20V10l8-6 8 6v10zM10 20v-6h4v6'],
];

function Verifier({ reduit }: { reduit: boolean }) {
  const { colors: c } = useTheme();
  const [entree] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduit) { entree.setValue(1); return; }
    const a = Animated.spring(entree, { toValue: 1, friction: 5, tension: 50, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [entree, reduit]);
  return <>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingTop: 8, paddingBottom: 6 }}>
      <Animated.View style={{ transform: [{ translateY: entree.interpolate({ inputRange: [0, 1], outputRange: [-50, 0] }) }, { rotate: entree.interpolate({ inputRange: [0, 1], outputRange: ['-24deg', '-6deg'] }) }] }}>
        <Renard taille={84} contour={c.text} />
      </Animated.View>
      <View style={{ flex: 1, borderWidth: 2, borderColor: c.borderStrong, borderRadius: 8, padding: 14 }}>
        <Text style={{ fontSize: 19, lineHeight: 25, fontWeight: '700', color: c.text }}>Je flaire les pistes. C’est vous qui menez l’enquête !</Text>
      </View>
    </View>
    <Textes titre="Vérifiez avant d’acheter">Je rassemble ce qui est public :</Textes>
    <View>
      {POINTS.map(([titre, detail, d], i) => <View key={titre} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: c.border }}>
        <Svg width={32} height={32} viewBox="0 0 24 24" fill="none" stroke={i ? c.text : c.blue} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" accessible={false}><Path d={d} /></Svg>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 18, lineHeight: 23, fontWeight: '700', color: c.text }}>{titre}</Text>
          <Text style={{ fontSize: 16, lineHeight: 21, color: c.textMuted }}>{detail}</Text>
        </View>
      </View>)}
    </View>
    <Text style={{ fontSize: 16, lineHeight: 22, color: c.textMuted }}>Certaines données manquent ou datent : confirmez avec la mairie. Sans compte ni publicité.</Text>
  </>;
}
