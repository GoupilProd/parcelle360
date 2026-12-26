import { useBottomScroll } from '../components/BottomScroll';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text } from '../components/Texte';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { parcelLabel, type Parcel } from '../api/cadastre';
import { ZONE_TYPE_LABEL } from '../api/urbanisme';
import { DPE_COLORS } from '../api/dpe';
import type { ParcelData } from '../state/useParcelData';
import { useRetour } from '../state/retour';
import { useFavorites } from '../state/favorites';
import { computePotentiel, defaultCes } from '../geo/potentiel';
import { formatM2 } from '../geo/geometry';
import { type Palette, chiffres } from '../theme';
import { useTheme, useThemedStyles } from '../ThemeProvider';
import { Button, Card, EnTete, ErrorText, Eyebrow, Lien, Loading, Note, Pill, Row, Source, useUI } from '../components/ui';
import { ventesAutour, type VentesResult } from '../api/ventes';
import { IconHeart } from '../components/icons';
import { Evolution, ListeVentes, PrixSecteur } from '../components/Ventes';
import { permisTitre } from '../api/permis';
import { BoutonRapport } from '../components/BoutonRapport';
import { useComparateur } from '../state/comparateur';
import { ReliefTab } from './ReliefTab';
import { PlanCote } from '../components/PlanCote';
import { BarreTerrain } from '../components/BarreTerrain';
import { ProjectTab } from './ProjectTab';

type Tab = 'potentiel' | 'projet' | 'relief' | 'infos' | 'urba' | 'risques' | 'energie' | 'ventes';
const TABS: { id: Tab; label: string }[] = [
  { id: 'potentiel', label: 'En bref' },
  { id: 'projet', label: 'Mon projet' },
  { id: 'relief', label: 'Relief' },
  { id: 'infos', label: 'Cadastre' },
  { id: 'urba', label: 'Urbanisme' },
  { id: 'risques', label: 'Risques' },
  { id: 'energie', label: 'Énergie' },
  { id: 'ventes', label: 'Ventes' },
];

type Props = {
  parcel: Parcel;
  data: ParcelData | null;
  onBack: () => void;
  onDivision: (ces: number | null) => void;
  onMeasure: () => void;
  onAssistant: () => void;
  onEstimation: () => void;
  onComparer: () => void;
};

export function FicheScreen({ parcel, data, onBack, onDivision, onMeasure, onAssistant, onEstimation, onComparer }: Props) {
  const bottomScroll = useBottomScroll();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const ui = useUI();
  const {width} = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<Tab>('potentiel');
  const contentScroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const register = bottomScroll.ref;
  const attach = useCallback((node: ComponentRef<typeof ScrollView> | null) => {
    contentScroll.current = node;
    register(node);
  }, [register]);
  const barre = useRef<ComponentRef<typeof ScrollView>>(null);
  const places = useRef<Partial<Record<Tab, number>>>({});
  // L'onglet ouvert depuis « En bref » doit rester visible dans la barre.
  useEffect(() => {
    contentScroll.current?.scrollTo({ y: 0, animated: false });
    barre.current?.scrollTo({ x: Math.max(0, (places.current[tab] ?? 0) - 90), animated: true });
  }, [tab]);
  const enBref = useCallback(() => setTab('potentiel'), []);
  useRetour(tab !== 'potentiel', enBref);
  const [reliefVisitedFor, setReliefVisitedFor] = useState<string | null>(null);
  const [projectVisitedFor, setProjectVisitedFor] = useState<string | null>(null);
  const openTab = (next: Tab) => {
    if (next === 'relief') setReliefVisitedFor(parcel.idu);
    if (next === 'projet') setProjectVisitedFor(parcel.idu);
    setTab(next);
  };
  const { isFavorite, toggle } = useFavorites();
  const comp = useComparateur();
  const zoning = data?.zoning.status === 'ok' ? data.zoning.data : null;
  const [ces, setCes] = useState<number | null>(null);

  const cesValue = ces ?? defaultCes(zoning);

  const address = data?.address.status === 'ok' ? data.address.data : null;
  const terrain = parcel.contenance ?? data?.computedAreaM2 ?? 0;
  const builtM2 = data?.buildings.status === 'ok' ? data.buildings.data.reduce((a, b) => a + b.areaInParcelM2, 0) : null;

  const large = width >= 1000 ? Math.max(440, Math.min(640, width * 0.43)) : width;
  const batiments = data?.buildings.status === 'ok' ? data.buildings.data : [];
  const nom = `Parcelle ${parcelLabel(parcel)}`;
  return (
    <View style={{ flex: 1, backgroundColor: colors.surface, paddingTop: insets.top }}>
      <EnTete titre={address?.label ?? nom} sous={address ? `${nom}, ${parcel.communeName}` : parcel.communeName} retour={tab === 'potentiel' ? 'Retour à la carte' : 'Retour à la fiche en bref'} onBack={tab === 'potentiel' ? onBack : enBref}
        droite={<Pressable onPress={() => toggle(parcel, address?.label ?? nom, parcel.communeName)} style={styles.hBtn} accessibilityRole="button"
          accessibilityLabel={isFavorite(parcel.idu) ? 'Retirer des favoris' : 'Ajouter aux favoris'}>
          <IconHeart size={26} filled={isFavorite(parcel.idu)} />
        </Pressable>} />
      <View style={styles.tabsWrap}>
        <ScrollView ref={barre} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 8 }}>
          {TABS.map((t) => (
            <Pressable
              key={t.id}
              onPress={() => openTab(t.id)}
              onLayout={(e) => { places.current[t.id] = e.nativeEvent.layout.x; }}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === t.id }}
              style={[styles.tab, tab === t.id && styles.tabOn]}
            >
              <Text style={[styles.tabText, tab === t.id && { color: colors.text, fontWeight: '700' }]}>{t.label}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
      <ScrollView {...bottomScroll} ref={attach} keyboardShouldPersistTaps="handled" style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ padding: tab === 'potentiel' ? 0 : 16, gap: 14, paddingBottom: Math.max(40, insets.bottom + 16) }}>
        {tab === 'potentiel' && (
          <View>
            <PlanCote key={parcel.idu} parcel={parcel} buildings={batiments} width={large} height={Math.round(Math.min(330, large * 0.8))} />
            <PotentielTab key={'potentiel-' + parcel.idu} data={data} terrain={terrain} builtM2={builtM2} ces={cesValue} setCes={setCes} />
            <View style={styles.bloc}>
              <Text style={ui.h2}>À savoir sur ce terrain</Text>
              <OverviewItems data={data} openTab={openTab} />
            </View>
            <View style={[styles.bloc, styles.separe]}>
              <Text style={ui.h2}>Aller plus loin</Text>
              <View>
                <Lien premier titre="Étudier mon projet" detail="Acheter, construire, agrandir, louer" onPress={() => openTab('projet')} />
                <Lien titre="Estimer le prix" detail="D’après les ventes réelles autour" onPress={onEstimation} />
                <Lien titre="Diviser le terrain" detail="Dessiner des lots et vérifier leur taille" onPress={() => onDivision(cesValue)} />
                <Lien titre="Mesurer sur la carte" onPress={onMeasure} />
                <Lien titre="Poser une question" detail="L’assistant répond avec les données publiques" onPress={onAssistant} />
                <Lien titre={comp.has(parcel.idu) ? 'Retirer du comparateur' : 'Ajouter au comparateur'} onPress={() => comp.toggle(parcel, address?.label ?? nom)} />
                {comp.items.length > 0 && <Lien titre="Ouvrir le comparateur" valeur={`${comp.items.length} parcelle${comp.items.length > 1 ? 's' : ''}`} onPress={onComparer} />}
              </View>
              {data && <BoutonRapport parcel={parcel} data={data} ces={cesValue} />}
              <Source>
                Plan : cadastre et bâtiments IGN. Les longueurs sont mesurées sur le plan, ce n’est pas un bornage. La simulation ne remplace ni le règlement de la zone, ni un certificat d’urbanisme délivré par la mairie.
              </Source>
            </View>
          </View>
        )}
        {(tab === 'projet' || projectVisitedFor === parcel.idu) && (
          <View style={tab === 'projet' ? { gap: 14 } : { display: 'none' }}>
            <ProjectTab key={parcel.idu} parcel={parcel} data={data} onOpen={openTab} onDivision={() => onDivision(cesValue)} />
          </View>
        )}
        {(tab === 'relief' || reliefVisitedFor === parcel.idu) && (
          <View style={tab === 'relief' ? { gap: 14 } : { display: 'none' }}>
            <ReliefTab key={parcel.idu} parcel={parcel} />
          </View>
        )}
        {tab === 'infos' && <InfosTab parcel={parcel} data={data} terrain={terrain} />}
        {tab === 'urba' && <UrbaTab data={data} />}
        {tab === 'risques' && <RisquesTab data={data} />}
        {tab === 'energie' && <EnergieTab data={data} />}
        {tab === 'ventes' && <VentesTab data={data} idu={parcel.idu} />}
      </ScrollView>
    </View>
  );
}

function OverviewItems({data,openTab}:{data:ParcelData|null;openTab:(tab:Tab)=>void}) {
  const z = data?.zoning;
  const d = data?.dpe;
  const r = data?.risks;
  const v = data?.ventes;
  const wait = (status?:string) => status === 'error' ? 'Donnée indisponible' : 'Chargement…';
  const n = r?.status === 'ok' ? r.data.items.filter(i=>i.tone==='mid'||i.tone==='high').length : null;
  const rows:{tab:Tab;name:string;value:string}[]=[
    {tab:'urba',name:'Zone d’urbanisme',value:z?.status==='ok'?(z.data.status==='zone'?z.data.libelle??'Zone publiée':z.data.status==='rnu'?'Pas de PLU':'À vérifier'):wait(z?.status)},
    {tab:'risques',name:'Risques',value:n!==null?(n?n+' point'+(n>1?'s':'')+' de vigilance':'Voir le rapport'):wait(r?.status)},
    {tab:'energie',name:'Diagnostic énergie',value:d?.status==='ok'?(d.data.length?d.data.length+' à proximité':'Aucun trouvé'):wait(d?.status)},
    {tab:'ventes',name:'Ventes autour',value:v?.status==='ok'?(v.data.couverture?.complete===false?'Données partielles':v.data.nombre.toLocaleString('fr-FR')+' vente'+(v.data.nombre>1?'s':'')):wait(v?.status)},
    {tab:'relief',name:'Relief et dimensions',value:'Voir la pente'},
  ];
  return <View>{rows.map((row,i)=><Lien key={row.tab} premier={!i} titre={row.name} valeur={row.value} onPress={()=>openTab(row.tab)}/>)}</View>;
}

function PotentielTab({ data, terrain, builtM2, ces, setCes }: {
  data: ParcelData | null; terrain: number; builtM2: number | null; ces: number | null; setCes: (v: number) => void;
}) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const ui = useUI();
  const zoning = data?.zoning.status === 'ok' ? data.zoning.data : null;
  const [showSimulation, setShowSimulation] = useState(false);
  if (!data || builtM2 === null || data.zoning.status === 'loading') return <View style={[styles.bloc, styles.separe]}>
    {data?.buildings.status === 'error' ? <ErrorText>Impossible de charger les bâtiments ({data.buildings.message}). La place restante ne peut pas être calculée.</ErrorText> : <Loading label="Analyse du terrain…" />}
  </View>;
  if (!(terrain > 0)) return <View style={[styles.bloc, styles.separe]}><Note>La surface du terrain n’est pas renseignée : la place restante ne peut pas être calculée.</Note></View>;
  const p = computePotentiel(terrain, builtM2, ces, zoning);
  // Le jaune signifie « à bâtir » : il n'apparaît que s'il reste vraiment quelque chose à bâtir dans l'hypothèse.
  const reste = p.empriseRestanteM2 != null && p.empriseRestanteM2 >= 1;
  const fond = reste ? colors.buildable : colors.surfaceAlt;
  const encre = reste ? colors.onBuildable : colors.text;
  const taux = p.ces == null ? null : Math.round(p.ces * 100);
  const maxH = data.buildings.status === 'ok' ? data.buildings.data.reduce((m, b) => Math.max(m, b.heightM ?? 0), 0) : 0;
  const nb = data.buildings.status === 'ok' ? data.buildings.data.length : 0;
  const bouton = { ...styles.cesBtn, borderColor: encre };
  return (
    <>
      <View style={[styles.potentiel, { backgroundColor: fond }]}>
        <Text style={{ fontSize: 17, lineHeight: 22, fontWeight: '700', color: encre }}>{taux == null ? 'Place restante pour bâtir' : 'Encore possible au sol, en simulation'}</Text>
        <Text style={{ fontFamily: chiffres, fontWeight: '800', color: encre, fontSize: p.empriseRestanteM2 == null ? 46 : 92, lineHeight: p.empriseRestanteM2 == null ? 54 : 96 }} numberOfLines={1} adjustsFontSizeToFit>
          {p.empriseRestanteM2 == null ? 'Non déterminée' : (reste ? '≈ ' : '') + formatM2(p.empriseRestanteM2)}
        </Text>
        <Text style={{ fontSize: 17, lineHeight: 24, color: encre }}>
          {taux == null ? p.explication : `Si ${taux} % du terrain peut être bâti, soit ${formatM2(p.empriseMaxM2)}. ${p.batiM2 >= 1 ? `Il y a déjà ${formatM2(p.batiM2)} de bâtiments.` : 'Aucun bâtiment n’est recensé.'} Ce taux est une hypothèse, pas une règle du PLU.`}
        </Text>
        {showSimulation || ces == null ? (ces == null ? (
          <Button title="Essayer avec 40 %" variant="secondary" onPress={() => setCes(0.4)} />
        ) : <View style={styles.cesRow}>
          <Text style={{ color: encre, fontSize: 16, lineHeight: 21, fontWeight: '600', flex: 1 }}>Part du terrain qui peut être bâtie</Text>
          <Pressable style={bouton} onPress={() => setCes(Math.max(0, Math.round((ces - 0.05) * 100) / 100))} accessibilityRole="button" accessibilityLabel="Diminuer la part bâtie">
            <Text style={{ color: encre, fontSize: 24, lineHeight: 28, fontWeight: '700' }}>−</Text>
          </Pressable>
          <Text style={{ color: encre, fontSize: 20, fontWeight: '700', width: 58, textAlign: 'center' }} accessibilityLiveRegion="polite">{taux} %</Text>
          <Pressable style={bouton} onPress={() => setCes(Math.min(1, Math.round((ces + 0.05) * 100) / 100))} accessibilityRole="button" accessibilityLabel="Augmenter la part bâtie">
            <Text style={{ color: encre, fontSize: 24, lineHeight: 28, fontWeight: '700' }}>+</Text>
          </Pressable>
        </View>) : <Pressable style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }} accessibilityRole="button" onPress={() => setShowSimulation(true)}>
          <Text style={{ color: encre, fontSize: 17, fontWeight: '700', textDecorationLine: 'underline' }}>Changer le taux</Text>
        </Pressable>}
      </View>
      <View style={[styles.bloc, { borderBottomWidth: 1, borderBottomColor: colors.border }]}>
        <Text style={ui.h2}>Le terrain : {formatM2(terrain)}</Text>
        <BarreTerrain terrain={terrain} bati={p.batiM2} restante={reste ? p.empriseRestanteM2 : null} />
        {nb > 0 && <Text style={ui.sub}>{nb} bâtiment{nb > 1 ? 's' : ''} recensé{nb > 1 ? 's' : ''}{maxH > 0 ? `, jusqu’à ${maxH.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} m de haut` : ''}.</Text>}
      </View>
    </>
  );
}

function InfosTab({ parcel, data, terrain }: { parcel: Parcel; data: ParcelData | null; terrain: number }) {
  return (
    <>
      <Card style={{ gap: 0, paddingVertical: 4 }}>
        <Row premier k="Commune" v={`${parcel.communeName} (${parcel.codeInsee})`} />
        <Row k="Section" v={parcel.section} />
        <Row k="Numéro" v={parcel.numero} />
        <Row k="Identifiant" v={parcel.idu} />
        <Row k="Surface cadastrale" v={parcel.contenance ? formatM2(parcel.contenance) : 'Non renseignée'} />
        {data ? <Row k="Surface mesurée sur plan" v={formatM2(data.computedAreaM2)} /> : null}
        {data?.address.status === 'ok' && data.address.data ? <Row k="Adresse la plus proche" v={data.address.data.label} /> : null}
      </Card>
      <Note>
        Le nom du propriétaire n’est pas affiché : ce n’est pas une donnée publique pour les particuliers. Le cadastre n’est pas
        une preuve de propriété.
      </Note>
      <Button
        variant="secondary"
        title="Voir sur cadastre.gouv.fr"
        onPress={() => Linking.openURL('https://www.cadastre.gouv.fr/scpc/rechercherPlan.do')}
      />
      <Source>Source : plan cadastral informatisé (DGFiP, Etalab) via API Carto IGN. Surface de {formatM2(terrain)}.</Source>
    </>
  );
}

function UrbaTab({ data }: { data: ParcelData | null }) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  if (!data || data.zoning.status === 'loading') return <Loading />;
  if (data.zoning.status === 'error') return <ErrorText>Le Géoportail de l’urbanisme ne répond pas. Réessayez plus tard.</ErrorText>;
  const z = data.zoning.data;
  return (
    <>
      <View style={styles.zoneBox}>
        <Text style={{ fontSize: 16, fontWeight: '600', color: colors.text }}>Zone d’urbanisme</Text>
        {z.status === 'zone' ? (
          <>
            <Text style={{ fontFamily: chiffres, fontSize: 60, lineHeight: 64, fontWeight: '800', color: colors.text }}>{z.libelle}</Text>
            {z.type ? <Text style={{ fontSize: 19, lineHeight: 24, fontWeight: '700', color: colors.text }}>{ZONE_TYPE_LABEL[z.type]}</Text> : null}
            {z.libelleLong ? <Text style={{ fontSize: 15, color: colors.textSoft }}>{z.libelleLong}</Text> : null}
            {z.dateApprobation ? <Text style={{ fontSize: 15, color: colors.textSoft }}>Approuvé le {formatDate(z.dateApprobation)}</Text> : null}
          </>
        ) : z.status === 'rnu' ? (
          <Text style={{ fontSize: 16, fontWeight: '700' }}>Commune au règlement national d’urbanisme (pas de PLU)</Text>
        ) : (
          <Text style={{ fontSize: 16, fontWeight: '700' }}>Aucune zone publiée sur le Géoportail de l’urbanisme</Text>
        )}
      </View>
      {z.multi || (z.coverage != null && z.coverage < 0.98) ? <Note>La parcelle relève de plusieurs zones ou le zonage est incomplet. Vérifiez le plan et les règlements.</Note> : null}
      {z.reglementUrl ? <Button variant="secondary" title="Télécharger le règlement" onPress={() => Linking.openURL(z.reglementUrl!)} /> : null}
      <Button variant="secondary" title="Ouvrir le Géoportail de l'urbanisme" onPress={() => Linking.openURL(z.gpuUrl)} />
      <PermisListe data={data} />
      <Source>Sources : Géoportail de l’urbanisme (GPU) via API Carto IGN ; permis : base Sitadel (SDES).</Source>
    </>
  );
}

function PermisListe({ data }: { data: ParcelData }) {
  const { colors } = useTheme();
  const ui = useUI();
  const st = data.permis;
  return (
    <View style={{ gap: 10 }}>
      <Text style={[ui.h2, { marginTop: 4 }]}>Permis à proximité</Text>
      {st.status === 'loading' && <Loading label="Recherche des permis…" />}
      {st.status === 'error' && <ErrorText>La base des permis (Sitadel) ne répond pas. Réessayez plus tard.</ErrorText>}
      {st.status === 'ok' && st.data.length === 0 && (
        <Note>Aucun permis créant des logements depuis 2013 dans cette section cadastrale ni dans cette rue.</Note>
      )}
      {st.status === 'ok' &&
        st.data.map((p) => (
          <Card key={p.id} style={[{ gap: 4 }, p.surSameParcel && { borderColor: colors.primary, borderWidth: 2 }]}>
            {p.surSameParcel && <Eyebrow>Sur cette parcelle</Eyebrow>}
            <Text style={{ fontSize: 15, fontWeight: '600', color: colors.text }}>{permisTitre(p)}</Text>
            <Text style={{ fontSize: 15, color: colors.textMuted }}>
              {[p.adresse, p.parcelle && `parcelle ${p.parcelle}`].filter(Boolean).join(' · ')}
            </Text>
            <Text style={{ fontSize: 15, color: colors.textSoft }}>
              {p.etat}
              {p.date ? ` · autorisé le ${formatDate(p.date)}` : ''}
              {p.surface ? ` · ${p.surface.toLocaleString('fr-FR')} m² habitables créés` : ''}
              {p.societe ? ` · ${p.societe}` : ''}
            </Text>
          </Card>
        ))}
      {st.status === 'ok' && st.data.length > 0 && (
        <Text style={{ fontSize: 15, color: colors.textMuted }}>
          Permis et déclarations créant au moins un logement, dans la même section cadastrale ou la même rue. Les projets sans
          logement (garage, piscine, local d’activité) n’y figurent pas.
        </Text>
      )}
    </View>
  );
}

function RisquesTab({ data }: { data: ParcelData | null }) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const ui = useUI();
  if (!data || data.risks.status === 'loading') return <Loading />;
  if (data.risks.status === 'error') return <ErrorText>Géorisques ne répond pas. Réessayez plus tard.</ErrorText>;
  const r = data.risks.data;
  const toneStyle = {
    ok: [colors.greenSoft, colors.greenDark],
    mid: [colors.warnSoft, colors.warn],
    high: [colors.dangerSoft, colors.danger],
    info: [colors.surfaceAlt, colors.text],
  } as const;
  return (
    <>
      {r.items.map((it) => (
        <View key={it.name} style={styles.riskRow}>
          <Text style={{ fontSize: 15, fontWeight: '600', color: colors.text, flex: 1 }}>{it.name}</Text>
          <Pill label={it.level} bg={toneStyle[it.tone][0]} fg={toneStyle[it.tone][1]} />
        </View>
      ))}
      {r.items.length === 0 && <Note>Aucun risque retourné par cette consultation. Vérifiez le rapport officiel : cela ne garantit pas l’absence de risques.</Note>}
      {r.absent.length > 0 && (
        <Card style={{ gap: 6 }}>
          <Text style={ui.h2}>Non recensés ici</Text>
          <Text style={{ fontSize: 15, lineHeight: 21, color: colors.textSoft }}>{r.absent.join(' · ')}</Text>
        </Card>
      )}
      <Button variant="secondary" title="Rapport complet Géorisques" onPress={() => Linking.openURL(r.reportUrl)} />
      <Source>Source : Géorisques (ministère de la Transition écologique). Information indicative, ne remplace pas l’état des risques officiel.</Source>
    </>
  );
}

function EnergieTab({ data }: { data: ParcelData | null }) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const ui = useUI();
  if (!data || data.dpe.status === 'loading') return <Loading />;
  if (data.dpe.status === 'error') return <ErrorText>La base DPE de l’ADEME ne répond pas. Réessayez plus tard.</ErrorText>;
  const list = data.dpe.data;
  if (!list.length) {
    return (
      <>
        <Note>Aucun DPE récent trouvé à proximité. Cela ne signifie pas que le bien ne possède pas de DPE.</Note>
        <Source>Source : ADEME, base DPE logements existants.</Source>
      </>
    );
  }
  return (
    <>
      <Text style={ui.h2}>
        {list.length} DPE à proximité de l’adresse
      </Text>
      <Note>Ces diagnostics sont proches de l’adresse mais ne sont pas forcément ceux du bien. Vérifiez l’adresse, la surface et le diagnostic officiel.</Note>
      {list.map((d) => (
        <Card key={d.id} style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={[styles.dpeBadge, { backgroundColor: DPE_COLORS[d.energy] ?? '#999' }]}>
              <Text style={[styles.dpeLetter,{color:['A','F','G'].includes(d.energy)?'#FFFFFF':'#10251C'}]}>{d.energy}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 15, fontWeight: '600', color: colors.text }} numberOfLines={1}>
                {d.type ? capitalize(d.type) : 'Logement'}
                {d.surface ? ` · ${Math.round(d.surface)} m²` : ''}
              </Text>
              <Text style={{ fontSize: 15, color: colors.textMuted }} numberOfLines={1}>
                {d.address}
              </Text>
            </View>
          </View>
          <Text style={{ fontSize: 15, color: colors.textSoft }}>
            Établi le {formatDate(d.date)}
            {d.kwh !== null ? ` · ${d.kwh} kWh/m²/an` : ''}
            {d.co2 !== null ? ` · ${d.co2} kg CO₂/m²/an` : ''}
            {d.year ? ` · construit en ${d.year}` : ''}
          </Text>
        </Card>
      ))}
      <Source>Source : ADEME, base DPE logements existants (depuis juillet 2021).</Source>
    </>
  );
}

function VentesTab({ data, idu }: { data: ParcelData | null; idu: string }) {
  const ui = useUI();
  const [complet, setComplet] = useState<{ base: VentesResult; r: VentesResult } | null>(null);
  const [charge, setCharge] = useState<'non' | 'oui' | 'echec'>('non');
  if (!data || data.ventes.status === 'loading') return <Loading label="Recherche des ventes…" />;
  if (data.ventes.status === 'error') return <ErrorText>Les ventes ne sont pas disponibles pour le moment. Réessayez plus tard.</ErrorText>;
  const base = data.ventes.data;
  const r = complet?.base === base ? complet.r : base;
  const toutCharger = () => {
    setCharge('oui');
    ventesAutour(data.center, base.rayon, undefined, true).then((x) => { setComplet({ base, r: x }); setCharge('non'); }, () => setCharge('echec'));
  };
  const ici = r.ventes.filter((v) => v.parcelles.includes(idu));
  const main = r.stats.maison ? 'maison' : r.stats.appartement ? 'appartement' : null;
  return (
    <>
      <Text style={ui.h2}>
        Prix médian à moins de {r.rayon} m, depuis {r.depuis}
      </Text>
      {r.couverture?.complete === false && <Note>Données de ventes partielles : une partie du secteur n’a pas pu être consultée. Les prix sont à interpréter avec prudence.</Note>}
      {r.anneesNonLues > 0 && <>
        <Note>Grande ville : seules les ventes depuis {r.depuis} sont chargées, pour ménager votre forfait.</Note>
        <Button variant="secondary" title={charge === 'oui' ? 'Chargement…' : 'Charger les années précédentes'} disabled={charge === 'oui'} onPress={toutCharger} />
        <Text style={ui.sub}>{charge === 'echec' ? 'Le chargement a échoué. Réessayez.' : 'Jusqu’à 30 Mo dans les plus grandes villes. De préférence en Wi-Fi.'}</Text>
      </>}
      <PrixSecteur result={r} />
      {ici.length > 0 ? <Note>{ici.length > 1 ? `${ici.length} ventes recensées` : 'Une vente recensée'} pour cette parcelle. Elle apparaît en premier dans la liste.</Note> : <Note>Aucune vente de cette parcelle dans la liste chargée. Son historique peut être incomplet.</Note>}
      {main && <Evolution stat={r.stats[main]!} label={main === 'maison' ? 'maisons' : 'appartements'} />}
      <Text style={ui.h2}>{r.nombre.toLocaleString('fr-FR')} ventes recensées</Text>
      <ListeVentes ventes={[...ici, ...r.ventes.filter((v) => !v.parcelles.includes(idu))]} highlight={idu} />
      <Source>Source : Demandes de valeurs foncières (DGFiP), mise à jour semestrielle.{r.jusquau ? ` Dernière vente publiée dans ce secteur : ${formatDate(r.jusquau)}.` : ''} Hors Alsace-Moselle et Mayotte.</Source>
    </>
  );
}

function formatDate(iso: string): string {
  const m = iso.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  const d = new Date(iso);
  return isNaN(d.getTime()) ? iso : d.toLocaleDateString('fr-FR');
}

function capitalize(v: string) {
  return v.charAt(0).toUpperCase() + v.slice(1);
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  hBtn: { width: 44, height: 48, alignItems: 'center', justifyContent: 'center' },
  bloc: { padding: 18, gap: 14 },
  separe: { borderTopWidth: 2, borderTopColor: colors.borderStrong },
  potentiel: { padding: 18, gap: 8, borderTopWidth: 2, borderBottomWidth: 2, borderColor: colors.borderStrong },
  tabsWrap: { borderBottomWidth: 1, borderBottomColor: colors.border },
  tab: { paddingHorizontal: 12, height: 50, justifyContent: 'center', borderBottomWidth: 4, borderBottomColor: 'transparent' },
  tabOn: { borderBottomColor: colors.primary },
  tabText: { fontSize: 17, fontWeight: '600', color: colors.textMuted },
  cesRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 4 },
  cesBtn: { width: 48, height: 48, borderRadius: 8, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  zoneBox: { borderRadius: 8, backgroundColor: colors.accentSoft, padding: 14, gap: 4 },
  riskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.surface,
  },
  dpeBadge: { width: 40, height: 40, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  dpeLetter: { color: '#10251C', fontSize: 20, fontWeight: '800' },
});
