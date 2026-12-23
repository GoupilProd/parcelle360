// Comparaison manuelle pour une adresse explicitement publiée et vérifiée.
// Aucune collecte des photos de l'annonce, ni géolocalisation à partir d'une photo.
import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { Text } from './Texte';
import type { LngLat } from '../geo/geometry';
import { type Palette } from '../theme';
import { useThemedStyles } from '../ThemeProvider';
import { Button, Card, Note, useUI } from './ui';
import { PhotoRue } from './PhotoRue';

type Avis = 'coherent' | 'different' | 'non-evalue';
const AVIS = [
  ['coherent', 'Semble cohérent'],
  ['different', 'Différent'],
  ['non-evalue', 'Difficile à juger'],
] as const;

export function VerificationVisuelle({ point, annonceDisponible, onOuvrirAnnonce }: {
  point: LngLat;
  annonceDisponible: boolean;
  onOuvrirAnnonce: () => void;
}) {
  const styles = useThemedStyles(makeStyles);
  const ui = useUI();
  const [ouvert, setOuvert] = useState(false);
  const [avis, setAvis] = useState<Avis | null>(null);
  const [historiqueErreur, setHistoriqueErreur] = useState(false);
  const ouvrirHistorique = async () => {
    setHistoriqueErreur(false);
    try { await Linking.openURL('https://remonterletemps.ign.fr/'); }
    catch { setHistoriqueErreur(true); }
  };

  return (
    <View style={{gap: 8}}>
      <Button title={ouvert ? 'Masquer la vérification visuelle' : 'Comparer les vues du bien'} variant="secondary" onPress={() => setOuvert(o => !o)} />
      {ouvert && (
        <Card style={{gap: 12}}>
          <Text style={ui.h2}>Vérification visuelle</Text>
          <Text style={ui.sub}>Consultez les photos de l’annonce et celles des environs de l’adresse publiée. Les vues peuvent être anciennes, masquées ou prises depuis un autre angle.</Text>
          {annonceDisponible ? <Button title="Ouvrir les photos de l’annonce" variant="secondary" onPress={onOuvrirAnnonce} /> :
            <Text style={styles.small}>Gardez les photos de votre annonce à portée de main.</Text>}
          <PhotoRue point={point} adressePubliee />
          <Button title="Photos aériennes historiques – IGN ↗" variant="secondary" onPress={ouvrirHistorique} />
          <Text style={styles.small}>Sur Remonter le temps, recherchez l’adresse publiée pour comparer les époques.</Text>
          {historiqueErreur && <Note>Le site de l’IGN ne s’est pas ouvert. Réessayez.</Note>}
          <Text style={styles.question}>Que constatez-vous sur les photos ?</Text>
          {AVIS.map(([v, libelle]) => (
            <Button key={v} title={libelle} variant={avis === v ? 'primary' : 'secondary'} onPress={() => setAvis(v)} />
          ))}
          {avis && <Note>{avis === 'coherent' ? 'Ressemblance observée par vous : demandez confirmation à l’annonceur.' :
            avis === 'different' ? 'Une divergence peut venir de travaux, d’une vue ancienne ou d’un autre bâtiment.' :
            'Aucune conclusion visuelle : une vue absente ou peu lisible ne contredit pas l’annonce.'}</Note>}
          <Text style={styles.small}>Votre observation reste dans cet écran et ne modifie pas les résultats cadastraux. Aucune photo de l’annonce n’est envoyée à une IA.</Text>
        </Card>
      )}
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  question: {fontSize: 15, fontWeight: '700', color: colors.text},
  small: {fontSize: 15, lineHeight: 21, color: colors.textMuted},
});
