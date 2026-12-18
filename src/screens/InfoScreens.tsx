import { Linking, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Constants from 'expo-constants';
import { colors } from '../theme';
import { Button, Card, Note, Row, s as ui } from '../components/ui';

export function EstimationScreen() {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ padding: 16, paddingTop: insets.top + 16, gap: 12 }}>
      <Text style={ui.h1}>Estimation</Text>
      <Text style={ui.sub}>Prix au m² et ventes récentes autour d'un bien, à partir des ventes réelles (DVF).</Text>
      <Note>
        Bientôt disponible. Les ventes DVF sont publiées par l'État sous forme de gros fichiers : nous préparons un petit serveur
        pour les interroger rapidement depuis l'appli.
      </Note>
      <Button variant="secondary" title="Voir les ventes sur explore.data.gouv.fr" onPress={() => Linking.openURL('https://explore.data.gouv.fr/fr/immobilier')} />
    </ScrollView>
  );
}

const SOURCES: [string, string, string][] = [
  ['Plan cadastral', 'DGFiP / Etalab, via API Carto IGN', 'https://apicarto.ign.fr/api/doc/cadastre'],
  ['Fonds de carte et photos aériennes', 'IGN Géoplateforme', 'https://geoservices.ign.fr'],
  ['Bâtiments (emprise, hauteur)', 'BD TOPO, IGN', 'https://geoservices.ign.fr/bdtopo'],
  ['Adresses', 'Base adresse nationale, via la Géoplateforme', 'https://adresse.data.gouv.fr'],
  ['Zonage PLU', "Géoportail de l'urbanisme", 'https://www.geoportail-urbanisme.gouv.fr'],
  ['Risques', 'Géorisques', 'https://www.georisques.gouv.fr'],
  ['Diagnostics énergétiques', 'ADEME', 'https://data.ademe.fr/datasets/dpe03existant'],
];

export function MoreScreen() {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ padding: 16, paddingTop: insets.top + 16, gap: 12 }}>
      <Text style={ui.h1}>Plus</Text>
      <Card style={{ gap: 0, paddingVertical: 4 }}>
        <Text style={[ui.h2, { paddingTop: 12, paddingBottom: 6 }]}>Sources publiques</Text>
        {SOURCES.map(([k, v, url]) => (
          <View key={k}>
            <Row k={k} v={<Text style={{ color: colors.primary, fontWeight: '600', textAlign: 'right', flexShrink: 1 }} onPress={() => Linking.openURL(url)}>{v}</Text>} />
          </View>
        ))}
      </Card>
      <Note>
        Données sous Licence Ouverte 2.0 (Etalab). Les informations affichées sont indicatives et ne remplacent pas les documents
        officiels (certificat d'urbanisme, état des risques, acte notarié).
      </Note>
      <Card style={{ gap: 6 }}>
        <Text style={ui.h2}>Confidentialité</Text>
        <Text style={ui.sub}>
          Pas de compte, pas de publicité. Vos favoris restent sur votre téléphone. Votre position n'est utilisée que lorsque vous
          touchez « Me localiser ». Aucun nom de propriétaire n'est affiché.
        </Text>
      </Card>
      <Card style={{ gap: 6 }}>
        <Text style={ui.h2}>Bientôt</Text>
        <Text style={ui.sub}>Ventes DVF et estimation, permis de construire à proximité, alertes, bâtiments en 3D, comparateur, assistant IA.</Text>
      </Card>
      <Text style={{ textAlign: 'center', color: colors.textMuted, fontSize: 12 }}>parcelle360 · version {Constants.expoConfig?.version ?? '1.0.0'}</Text>
    </ScrollView>
  );
}
