import { useBottomScroll } from '../components/BottomScroll';
// Assistant foncier : questions guidées sur la parcelle sélectionnée, réponses tirées des données publiques.
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { parcelLabel, type Parcel } from '../api/cadastre';
import type { ParcelData } from '../state/useParcelData';
import { QUESTIONS, repondre, type Question } from '../geo/analyse';
import { type Palette } from '../theme';
import { useTheme, useThemedStyles } from '../ThemeProvider';
import { Button, Card, Note, Source, useUI } from '../components/ui';
import { IconBack } from '../components/icons';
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
  useEffect(() => { setQ(null); setTexte(''); setMessage(null); setAsked(''); }, [parcel?.idu]);
  const demander = () => {
    const identifiee = questionAssociee(texte);
    if (!texte.trim()) return;
    setAsked(texte.trim());
    setQ(identifiee);
    setMessage(identifiee ? null : "Je ne sais pas encore répondre à cette question. Essayez l’un des sujets ci-dessous.");
  };
  const rep = parcel && q ? repondre(q, parcel, data) : null;

  return (
    <ScrollView {...bottomScroll} style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ padding: 16, paddingTop: insets.top + 8, gap: 12, paddingBottom: 40 }}>
      <Pressable onPress={onBack} style={styles.back} accessibilityLabel="Retour">
        <IconBack />
        <Text style={{ fontSize: 15, fontWeight: '600', color: colors.primary }}>{backLabel}</Text>
      </Pressable>
      <Text style={ui.h1}>Assistant foncier</Text>
      <Text style={ui.sub}>Posez une question sur les données publiques disponibles pour votre parcelle.</Text>
      <Card style={{ gap: 8 }}>
        <Text style={ui.h2}>Vous avez une annonce ?</Text>
        <Text style={ui.sub}>Extrayez ses indices et vérifiez l’adresse publiée avec les données publiques.</Text>
        <Button title="Analyser une annonce" onPress={onAnnonce} />
      </Card>
      {!parcel ? (
        <Note>Touchez d’abord un terrain sur la carte : l’assistant analyse la parcelle sélectionnée.</Note>
      ) : (
        <>
          <Text style={{ fontSize: 14, fontWeight: '600', color: colors.textSoft }}>
            Parcelle {parcelLabel(parcel)} · {parcel.communeName}
          </Text>
          <Card style={{ gap: 8 }}>
            <Text style={ui.h2}>Posez votre question</Text>
            <TextInput value={texte} onChangeText={(t) => { setTexte(t); setMessage(null); }} placeholder="Ex. Puis-je agrandir cette maison ?"
              placeholderTextColor={colors.textMuted} style={styles.input} accessibilityLabel="Votre question sur la parcelle"
              returnKeyType="search" onSubmitEditing={demander} />
            <Button title="Chercher une réponse" disabled={!texte.trim()} onPress={demander} />
            <Text style={ui.sub}>Réponses guidées à partir des données locales, pas une expertise juridique ou immobilière.</Text>
          </Card>
          {!!asked && (
            <View style={{gap:10}}>
              <View style={{alignSelf:'flex-end',maxWidth:'90%',backgroundColor:colors.primary,borderRadius:18,borderBottomRightRadius:4,padding:12}}>
                <Text style={{color:colors.onPrimary,fontSize:15,lineHeight:21,fontWeight:'600'}}>{asked}</Text>
              </View>
              <Card style={{borderTopLeftRadius:4}}>
                <Text style={{fontWeight:'700',fontSize:14,color:colors.primary}}>Assistant Parcelle360</Text>
                {message && <Text style={ui.sub}>{message}</Text>}
                {rep && <>
                  {rep.alertes.map((a) => <View key={a} style={styles.alert}><Text style={{fontSize:14,lineHeight:20,color:colors.warn,fontWeight:'600'}}>{a}</Text></View>)}
                  {rep.lignes.map((l) => <Text key={l} style={{fontSize:14,lineHeight:21,color:colors.text}}>{l}</Text>)}
                  {rep.sources.length > 0 && <Source>Sources : {rep.sources.join(', ')}</Source>}
                </>}
              </Card>
            </View>
          )}
          <Text style={ui.h2}>Questions suggérées</Text>
          {QUESTIONS.map(x => (
            <Pressable key={x.id} onPress={()=>{setQ(x.id);setAsked(x.label);setMessage(null);}}
              style={[styles.q, q === x.id && {borderColor:colors.primary,backgroundColor:colors.accentSoft}]}
              accessibilityRole="button" accessibilityState={{selected:q===x.id}}>
              <Text style={{fontSize:15,fontWeight:'600',color:colors.text,flex:1}}>{x.label}</Text>
              <Text style={{color:colors.primary,fontSize:20}}>›</Text>
            </Pressable>
          ))}
          {data && <BoutonRapport parcel={parcel} data={data} />}
          <Source>
            Les réponses sont calculées sur l’appareil à partir des données chargées. Elles ne remplacent pas l’avis d’un notaire, d’un
            géomètre ou de la mairie.
          </Source>
        </>
      )}
    </ScrollView>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  back: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 44 },
  q: { minHeight: 52, flexDirection:'row', alignItems:'center', gap:10, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  input: { minHeight: 48, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 12, borderRadius: 12, fontSize: 16, color: colors.text },
  alert: { backgroundColor: colors.warnSoft, borderRadius: 10, padding: 10 },
});

