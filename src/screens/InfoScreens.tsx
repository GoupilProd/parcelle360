import { useBottomScroll } from '../components/BottomScroll';
import { useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../components/Texte';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Constants from 'expo-constants';
import { type Palette } from '../theme';
import { useTheme, useThemedStyles } from '../ThemeProvider';
import { Card, Note, Row, useUI } from '../components/ui';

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

type MoreProps = { alertesNouvelles: number; onAlertes: () => void; onAssistant: () => void };

export function MoreScreen({ alertesNouvelles, onAlertes, onAssistant }: MoreProps) {
  const bottomScroll = useBottomScroll();
  const { colors } = useTheme();
  const st = useThemedStyles(makeStyles);
  const ui = useUI();
  const insets = useSafeAreaInsets();
  const [sourcesOpen,setSourcesOpen] = useState(false);
  return (
    <ScrollView {...bottomScroll} style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ padding: 16, paddingTop: insets.top + 16, gap: 12 }}>
      <Text style={ui.h1}>Votre espace</Text>
      <Text style={ui.sub}>Outils, alertes et préférences</Text>
      <Pressable style={st.item} onPress={onAlertes} accessibilityRole="button">
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={st.t}>Mes alertes</Text>
          <Text style={st.d}>Consulter les nouvelles ventes d’un secteur</Text>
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
        <Text style={ui.h2}>Confidentialité</Text>
        <Text style={ui.sub}>
          Pas de compte, pas de publicité. Vos favoris restent sur votre téléphone. Votre position n’est utilisée que lorsque vous
          touchez « Me localiser ». Aucun nom de propriétaire n’est affiché.
        </Text>
      </Card>
      <Text style={{ textAlign: 'center', color: colors.textMuted, fontSize: 12 }}>parcelle360 · version {Constants.expoConfig?.version ?? '1.0.0'}</Text>
    </ScrollView>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    paddingVertical: 14,
    paddingHorizontal: 16,
    minHeight: 60,
  },
  t: { fontSize: 16, fontWeight: '700', color: colors.text },
  d: { fontSize: 13, color: colors.textMuted },
  badge: { minWidth: 26, height: 26, borderRadius: 8, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 7 },
  badgeText: { color: colors.onPrimary, fontWeight: '800', fontSize: 13 },
});
