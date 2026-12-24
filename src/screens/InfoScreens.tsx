import { useBottomScroll } from '../components/BottomScroll';
import { useState } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import { Text } from '../components/Texte';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Constants from 'expo-constants';
import { useTheme } from '../ThemeProvider';
import { Card, Lien, Note, Row, useUI } from '../components/ui';

import { RegleUsage } from '../components/Annonce';
import { AppearanceControl } from '../components/AppearanceControl';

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
  ['Autres vues de rue', 'Mapillary', 'https://www.mapillary.com/'],
  ['Autres vues de rue', 'KartaView', 'https://kartaview.org/'],
];

type MoreProps = { alertesNouvelles: number; onAlertes: () => void; onEstimation: () => void; onPresentation: () => void; onAssistant: () => void };

export function MoreScreen({ alertesNouvelles, onAlertes, onEstimation, onPresentation, onAssistant }: MoreProps) {
  const bottomScroll = useBottomScroll();
  const { colors } = useTheme();
  const ui = useUI();
  const insets = useSafeAreaInsets();
  const [sourcesOpen,setSourcesOpen] = useState(false);
  return (
    <ScrollView {...bottomScroll} style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ padding: 16, paddingTop: insets.top + 16, gap: 14, paddingBottom: 40 }}>
      <Text style={ui.h1}>Plus</Text>
      <Text style={ui.sub}>Outils, alertes et préférences</Text>
      <Card style={{ gap: 0, paddingVertical: 2 }}>
        <Lien premier titre="Mes alertes" detail={alertesNouvelles > 0 ? `${alertesNouvelles} nouvelle${alertesNouvelles > 1 ? 's' : ''} vente${alertesNouvelles > 1 ? 's' : ''} à voir` : 'Suivre les ventes d’un secteur'} onPress={onAlertes} />
        <Lien titre="Estimation" detail="Le prix d’un bien, d’après les ventes autour" onPress={onEstimation} />
        <Lien titre="Assistant foncier" detail="Poser une question sur la parcelle choisie" onPress={onAssistant} />
        <Lien titre="Revoir la présentation" detail="La petite enquête du premier lancement" onPress={onPresentation} />
      </Card>
      <AppearanceControl />
      <Card style={{ gap: 0, paddingVertical: 4 }}>
        <Pressable accessibilityRole="button" accessibilityState={{expanded:sourcesOpen}} onPress={()=>setSourcesOpen(v=>!v)}
          style={{minHeight:50,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:12}}>
          <Text style={ui.h2}>Sources publiques</Text><Text style={{color:colors.primary,fontSize:22}}>{sourcesOpen?'−':'+'}</Text>
        </Pressable>
        {sourcesOpen && SOURCES.map(([k, v, url]) => (
          <View key={k+url}>
            <Row k={k} v={<Text style={{ color: colors.primary, fontWeight: '600', textAlign: 'right', flexShrink: 1 }} onPress={() => Linking.openURL(url)}>{v}</Text>} />
          </View>
        ))}
      </Card>
      <Note>
        Données publiques et photographies selon les licences des fournisseurs. Les informations affichées sont indicatives et ne remplacent pas les documents
        officiels (certificat d’urbanisme, état des risques, acte notarié).
      </Note>
      <Card style={{ gap: 6 }}>
        <Text style={ui.h2}>Recherche par annonce</Text>
        <RegleUsage />
      </Card>
      <Card style={{ gap: 6 }}>
        <Text style={ui.h2}>Confidentialité</Text>
        <Text style={ui.sub}>
          Pas de compte, pas de publicité. Vos favoris restent sur votre téléphone. Votre position n’est utilisée que lorsque vous
          touchez « Me localiser ». Aucun nom de propriétaire n’est affiché.
        </Text>
      </Card>
      <Text style={{ textAlign: 'center', color: colors.textMuted, fontSize: 15 }}>Le Pisteur, l’enquête terrain. Version {Constants.expoConfig?.version ?? '1.0.0'}</Text>
    </ScrollView>
  );
}
