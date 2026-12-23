import { useBottomScroll } from '../components/BottomScroll';
// Mes alertes : recherches enregistrées, nouvelles ventes depuis la dernière consultation.
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../components/Texte';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { rechercherVentes, resumeCriteres } from '../api/criteres';
import { formatEuros, type Vente } from '../api/ventes';
import type { Place } from '../api/geocode';
import { useAlertes, type Alerte } from '../state/alertes';
import { type Palette } from '../theme';
import { useTheme, useThemedStyles } from '../ThemeProvider';
import { Button, Card, ErrorText, Eyebrow, Loading, Note, useUI } from '../components/ui';
import { IconBack } from '../components/icons';
import { descVente, formatMois } from './CriteresView';

type Props = { onBack: () => void; onCreate: () => void; onShowOnMap: (p: Place) => void };

export function AlertesScreen({ onBack, onCreate, onShowOnMap }: Props) {
  const bottomScroll = useBottomScroll();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const ui = useUI();
  const insets = useSafeAreaInsets();
  const { alertes, verification, verifier } = useAlertes();
  return (
    <ScrollView {...bottomScroll} style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ padding: 16, paddingTop: insets.top + 8, gap: 14, paddingBottom: 40 }}>
      <Pressable onPress={onBack} style={styles.back} accessibilityLabel="Retour">
        <IconBack />
        <Text style={{ fontSize: 15, fontWeight: '600', color: colors.primary }}>Plus</Text>
      </Pressable>
      <Eyebrow>Veille immobilière</Eyebrow>
      <Text style={ui.h1}>Mes alertes</Text>
      <Text style={ui.sub}>
        Vos recherches de ventes enregistrées. Elles sont relancées à chaque ouverture de l’appli, et les ventes jamais vues
        apparaissent ici comme nouvelles.
      </Text>
      {alertes.length === 0 ? (
        <>
          <Note>Aucune alerte pour l’instant. Lancez une recherche dans Recherche → Ventes par critères, puis touchez « Créer une alerte ».</Note>
          <Button title="Faire une recherche" onPress={onCreate} />
        </>
      ) : (
        <>
          {alertes.map((a) => (
            <AlerteCard key={a.id} a={a} onShowOnMap={onShowOnMap} />
          ))}
          <Button variant="secondary" title={verification ? 'Vérification…' : 'Vérifier maintenant'} disabled={verification} onPress={verifier} />
          <Button variant="secondary" title="Nouvelle alerte" onPress={onCreate} />
        </>
      )}
      <Note>
        Les ventes (DVF) sont publiées par l’État deux fois par an, avec quelques mois de décalage : une alerte se réveille surtout
        à ces dates-là. L’appli ne vous envoie pas de notification : ouvrez-la pour voir les nouveautés.
      </Note>
    </ScrollView>
  );
}

function AlerteCard({ a, onShowOnMap }: { a: Alerte; onShowOnMap: (p: Place) => void }) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const { supprimer, basculer, marquerVues } = useAlertes();
  const [open, setOpen] = useState(false);
  const [ventes, setVentes] = useState<Vente[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const nb = a.nouvelles.length;

  const voir = async () => {
    setOpen(true);
    setBusy(true);
    setError(false);
    try {
      const all = await rechercherVentes(a.lieu, a.rayon, a.criteres);
      const ids = new Set(a.nouvelles);
      setVentes(all.filter((v) => ids.has(v.id)));
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text }}>{a.lieu.label}</Text>
          <Text style={{ fontSize: 13, color: colors.textMuted }}>
            {resumeCriteres(a.criteres)} · {a.rayon >= 1000 ? `${String(a.rayon / 1000).replace('.', ',')} km` : `${a.rayon} m`}
          </Text>
        </View>
        <Pressable
          onPress={() => basculer(a.id)}
          accessibilityRole="switch"
          accessibilityState={{ checked: a.actif }}
          accessibilityLabel="Alerte active"
          style={[styles.switch, { backgroundColor: a.actif ? colors.primary : colors.switchOff, justifyContent: a.actif ? 'flex-end' : 'flex-start' }]}
        >
          <View style={styles.knob} />
        </Pressable>
      </View>
      {a.actif ? (
        <Text style={{ fontSize: 14, fontWeight: '700', color: nb ? colors.greenDark : colors.textMuted }}>
          {nb ? `${nb} nouvelle${nb > 1 ? 's' : ''} vente${nb > 1 ? 's' : ''}` : 'Pas de nouvelle vente'}
          {a.derniereVerif ? <Text style={{ fontWeight: '400', color: colors.textMuted }}> · vérifié le {new Date(a.derniereVerif).toLocaleDateString('fr-FR')}</Text> : null}
        </Text>
      ) : (
        <Text style={{ fontSize: 13, color: colors.textMuted }}>En pause</Text>
      )}
      {nb > 0 && !open && <Button title="Voir les nouvelles ventes" onPress={voir} />}
      {open && busy && <Loading label="Chargement…" />}
      {open && error && <ErrorText>Les ventes ne sont pas disponibles pour le moment.</ErrorText>}
      {open &&
        ventes?.map((v) => (
          <Pressable
            key={v.id}
            style={styles.vente}
            onPress={() => v.lon != null && v.lat != null && onShowOnMap({ id: v.id, label: v.adresse, detail: v.commune, kind: 'address', center: [v.lon, v.lat] })}
          >
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, fontWeight: '600', color: colors.text }}>{descVente(v)}</Text>
              <Text style={{ fontSize: 12, color: colors.textMuted }} numberOfLines={1}>{v.adresse || v.commune}</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={{ fontSize: 14, fontWeight: '700', color: colors.text }}>{formatEuros(v.valeur)}</Text>
              <Text style={{ fontSize: 12, color: colors.textMuted }}>{formatMois(v.date)}</Text>
            </View>
          </Pressable>
        ))}
      {open && ventes && (
        <Button
          variant="secondary"
          title="Marquer comme vues"
          onPress={() => {
            marquerVues(a.id);
            setOpen(false);
          }}
        />
      )}
      {confirm ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button variant="secondary" title="Annuler" style={{ flex: 1, height: 44 }} onPress={() => setConfirm(false)} />
          <Button title="Supprimer" style={{ flex: 1, height: 44, backgroundColor: colors.danger }} onPress={() => supprimer(a.id)} />
        </View>
      ) : (
        <Pressable onPress={() => setConfirm(true)} hitSlop={8}>
          <Text style={{ color: colors.danger, fontWeight: '600', fontSize: 14 }}>Supprimer l’alerte</Text>
        </Pressable>
      )}
    </Card>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  back: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 44 },
  switch: { width: 52, height: 32, borderRadius: 8, padding: 3, flexDirection: 'row' },
  knob: { width: 26, height: 26, borderRadius: 8, backgroundColor: colors.onPhoto },
  vente: { flexDirection: 'row', gap: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.border },
});

