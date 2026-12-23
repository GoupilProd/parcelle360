// Panneau posé sur le bas d'un plan : on le tire ou on le touche pour l'agrandir ou le baisser.
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { arretVoisin, ARRETS, type Arret } from '../geo/panneau';
import { useTheme } from '../ThemeProvider';
import { Text } from './Texte';

type Props = { hauteur: number; arret: Arret; onArret: (a: Arret) => void; titre: string; children: ReactNode };

export function PanneauTirable({ hauteur, arret, onArret, titre, children }: Props) {
  const { colors: c } = useTheme();
  const cible = Math.round(hauteur * ARRETS[arret]);
  const [taille] = useState(() => new Animated.Value(cible));
  const courant = useRef(cible);
  const depart = useRef(cible);

  useEffect(() => {
    const id = taille.addListener(({ value }) => { courant.current = value; });
    return () => taille.removeListener(id);
  }, [taille]);
  useEffect(() => {
    const a = Animated.timing(taille, { toValue: cible, duration: 200, useNativeDriver: false });
    a.start();
    return () => a.stop();
  }, [taille, cible]);

  const gestes = useMemo(() => {
    const lacher = (vitesse: number) => {
      const suivant = arretVoisin(courant.current / hauteur, vitesse);
      if (suivant === arret) Animated.timing(taille, { toValue: cible, duration: 160, useNativeDriver: false }).start();
      else onArret(suivant);
    };
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 6 && Math.abs(g.dy) > Math.abs(g.dx),
      onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dy) > 6 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderGrant: () => { taille.stopAnimation(); depart.current = courant.current; },
      onPanResponderMove: (_, g) => taille.setValue(Math.max(hauteur * ARRETS.bas, Math.min(hauteur, depart.current - g.dy))),
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: (_, g) => lacher(-g.vy),
      onPanResponderTerminate: () => lacher(0),
    });
  }, [arret, cible, hauteur, onArret, taille]);

  const agrandir = arret !== 'haut';
  return (
    <Animated.View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: taille, backgroundColor: c.surface, borderTopWidth: 2, borderTopColor: c.borderStrong, overflow: 'hidden' }}>
      <View {...gestes.panHandlers}>
        <Pressable onPress={() => onArret(arret === 'haut' ? 'milieu' : arret === 'milieu' ? 'haut' : 'milieu')}
          accessibilityRole="button" accessibilityLabel={titre + (agrandir ? '. Agrandir la liste' : '. Revoir la carte')} accessibilityState={{ expanded: !agrandir }}
          style={{ minHeight: 56, paddingTop: 8, paddingBottom: 6, paddingHorizontal: 16 }}>
          <View style={{ alignSelf: 'center', width: 46, height: 5, borderRadius: 3, backgroundColor: c.switchOff }} />
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Text style={{ flex: 1, fontSize: 17, fontWeight: '700', color: c.text }} numberOfLines={1}>{titre}</Text>
            <Text style={{ fontSize: 16, fontWeight: '600', color: c.text }}>{agrandir ? 'Agrandir' : 'Voir la carte'}</Text>
            <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={c.text} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" accessible={false}>
              <Path d={agrandir ? 'M5 15l7-7 7 7' : 'M5 9l7 7 7-7'} />
            </Svg>
          </View>
        </Pressable>
      </View>
      <View style={{ flex: 1, minHeight: 0 }}>{children}</View>
    </Animated.View>
  );
}
