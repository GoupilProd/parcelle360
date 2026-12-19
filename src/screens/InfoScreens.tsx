import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Constants from 'expo-constants';
import { colors } from '../theme';
import { Card, Note, Row, s as ui } from '../components/ui';

const SOURCES: [string, string, string][] = [
  ['Plan cadastral', 'DGFiP / Etalab, via API Carto IGN', 'https://apicarto.ign.fr/api/doc/cadastre'],
  ['Fonds de carte et photos aériennes', 'IGN Géoplateforme', 'https://geoservices.ign.fr'],
  ['Bâtiments (emprise, hauteur)', 'BD TOPO, IGN', 'https://geoservices.ign.fr/bdtopo'],
  ['Adresses', 'Base adresse nationale, via la Géoplateforme', 'https://adresse.data.gouv.fr'],
  ['Zonage PLU', "Géoportail de l'urbanisme", 'https://www.geoportail-urbanisme.gouv.fr'],
  ['Risques', 'Géorisques', 'https://www.georisques.gouv.fr'],
  ['Diagnostics énergétiques', 'ADEME', 'https://data.ademe.fr/datasets/dpe03existant'],
  ['Ventes immobilières', 'DVF, DGFiP', 'https://app.dvf.etalab.gouv.fr'],
  ['Permis de construire', 'Sitadel, SDES', 'https://www.statistiques.developpement-durable.gouv.fr/donnees-des-permis-de-construire-et-autres-autorisations-durbanisme'],
  ['Zones inondables', 'Géorisques', 'https://www.georisques.gouv.fr'],
  ['Photos de rue', 'Panoramax (IGN, OpenStreetMap France)', 'https://panoramax.fr'],
];

type MoreProps = { alertesNouvelles: number; onAlertes: () => void; onAssistant: () => void };

export function MoreScreen({ alertesNouvelles, onAlertes, onAssistant }: MoreProps) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ padding: 16, paddingTop: insets.top + 16, gap: 12 }}>
      <Text style={ui.h1}>Plus</Text>
      <Pressable style={st.item} onPress={onAlertes} accessibilityRole="button">
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={st.t}>Mes alertes</Text>
          <Text style={st.d}>Être prévenu des nouvelles ventes dans un secteur</Text>
        </View>
        {alertesNouvelles > 0 && (
          <View style={st.badge}>
            <Text style={st.badgeText}>{alertesNouvelles}</Text>
          </View>
        )}
      </Pressable>
      <Pressable style={st.item} onPress={onAssistant} accessibilityRole="button">
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={st.t}>Assistant foncier</Text>
          <Text style={st.d}>Analyser la parcelle sélectionnée, relever les points de vigilance</Text>
        </View>
      </Pressable>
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
        <Text style={ui.sub}>Vos idées sont les bienvenues.</Text>
      </Card>
      <Text style={{ textAlign: 'center', color: colors.textMuted, fontSize: 12 }}>parcelle360 · version {Constants.expoConfig?.version ?? '1.0.0'}</Text>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E6ECEA',
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 16,
    minHeight: 60,
  },
  t: { fontSize: 16, fontWeight: '700', color: colors.text },
  d: { fontSize: 13, color: colors.textMuted },
  badge: { minWidth: 26, height: 26, borderRadius: 13, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 7 },
  badgeText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
});
