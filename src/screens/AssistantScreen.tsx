import { useBottomScroll } from '../components/BottomScroll';
// Assistant foncier : questions guidées sur la parcelle sélectionnée, réponses tirées des données publiques.
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../components/Texte';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { parcelLabel, type Parcel } from '../api/cadastre';
import type { ParcelData } from '../state/useParcelData';
import { QUESTIONS, repondre, type Question } from '../geo/analyse';
import { type Palette } from '../theme';
import { useTheme, useThemedStyles } from '../ThemeProvider';
import { Button, Card, Lien, Note, Source, useUI, EnTete } from '../components/ui';
import { BoutonRapport } from '../components/BoutonRapport';
import { questionAssociee } from '../geo/questionAssistant';

type Props = { parcel: Parcel | null; data: ParcelData | null; onBack: () => void; backLabel: string; onAnnonce: () => void };

export function AssistantScreen({ parcel, data, onBack, backLabel, onAnnonce }: Props) {
  const bottomScroll = useBottomScroll();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const ui = useUI();
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState<Question | null>(null);
  const [texte, setTexte] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [asked, setAsked] = useState('');
  const [source, setSource] = useState<'texte' | 'liste'>('texte');

  const demander = () => {
    const identifiee = questionAssociee(texte);
    if (!texte.trim()) return;
    setSource('texte');
    setAsked(texte.trim());
    setQ(identifiee);
    setMessage(identifiee ? null : "Je ne sais pas encore répondre à cette question. Essayez l’un des sujets ci-dessous.");
  };
  const rep = parcel && q ? repondre(q, parcel, data) : null;
  const reponse = rep && <>
    {rep.alertes.map((a) => <View key={a} style={styles.alert}><Text style={{ fontSize: 16, lineHeight: 22, color: colors.warn, fontWeight: '600' }}>{a}</Text></View>)}
    {rep.lignes.map((l) => <Text key={l} style={{ fontSize: 16, lineHeight: 23, color: colors.text }}>{l}</Text>)}
    {rep.sources.length > 0 && <Source>Sources : {rep.sources.join(', ')}</Source>}
  </>;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top }}>
    <EnTete titre="Assistant foncier" sous={parcel ? `Parcelle ${parcelLabel(parcel)}, ${parcel.communeName}` : undefined} retour={`Retour : ${backLabel}`} onBack={onBack} />
    <ScrollView {...bottomScroll} style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 40 }}>
      <Text style={ui.sub}>Posez une question sur les données publiques disponibles pour votre parcelle.</Text>
      {!parcel ? (
        <Note>Touchez d’abord un terrain sur la carte : l’assistant analyse la parcelle sélectionnée.</Note>
      ) : (
        <>
          <Card style={{ gap: 8 }}>
            <Text style={ui.h2}>Posez votre question</Text>
            <TextInput value={texte} onChangeText={(t) => { setTexte(t); setMessage(null); }} placeholder="Ex. Puis-je agrandir cette maison ?"
              placeholderTextColor={colors.textMuted} style={styles.input} accessibilityLabel="Votre question sur la parcelle"
              returnKeyType="search" onSubmitEditing={demander} />
            <Button title="Chercher une réponse" disabled={!texte.trim()} onPress={demander} />
            <Text style={ui.sub}>Réponses guidées à partir des données locales, pas une expertise juridique ou immobilière.</Text>
          </Card>
          {source === 'texte' && !!asked && <Card style={{ gap: 10 }}>
            <Text style={{ fontSize: 17, lineHeight: 22, fontWeight: '700', color: colors.text }}>{asked}</Text>
            {message && <Text style={ui.sub}>{message}</Text>}
            {reponse}
          </Card>}
          <Text style={ui.h2}>Questions suggérées</Text>
          <Card style={{ gap: 0, paddingVertical: 2 }}>{QUESTIONS.map((x, i) => {
            const ouvert = source === 'liste' && q === x.id;
            return <View key={x.id}>
              <Lien premier={!i} ouvert={ouvert} titre={x.label} onPress={() => { setSource('liste'); setQ(ouvert ? null : x.id); setMessage(null); }} />
              {ouvert && <View style={{ gap: 10, paddingBottom: 16 }}>{reponse}</View>}
            </View>;
          })}</Card>
          {data && <BoutonRapport parcel={parcel} data={data} />}
          <Source>
            Les réponses sont calculées sur l’appareil à partir des données chargées. Elles ne remplacent pas l’avis d’un notaire, d’un
            géomètre ou de la mairie.
          </Source>
        </>
      )}
      <Card style={{ gap: 8 }}>
        <Text style={ui.h2}>Vous avez une annonce ?</Text>
        <Text style={ui.sub}>Extrayez ses indices et vérifiez l’adresse publiée avec les données publiques.</Text>
        <Button title="Analyser une annonce" onPress={onAnnonce} />
      </Card>
    </ScrollView>
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  input: { minHeight: 48, borderWidth: 2, borderColor: colors.borderStrong, paddingHorizontal: 12, borderRadius: 8, fontSize: 16, color: colors.text },
  alert: { backgroundColor: colors.warnSoft, borderRadius: 8, padding: 10 },
});

