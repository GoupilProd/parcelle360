import { useBottomScroll } from '../components/BottomScroll';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text } from '../components/Texte';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { parcelLabel, type Parcel } from '../api/cadastre';
import { ZONE_TYPE_LABEL } from '../api/urbanisme';
import { DPE_COLORS } from '../api/dpe';
import type { ParcelData } from '../state/useParcelData';
import { useFavorites } from '../state/favorites';
import { computePotentiel, defaultCes } from '../geo/potentiel';
import { formatM2 } from '../geo/geometry';
import { type Palette, chiffres } from '../theme';
import { useTheme, useThemedStyles } from '../ThemeProvider';
import { Button, Card, ErrorText, Eyebrow, Kpi, Loading, Note, Pill, Row, Source, useUI } from '../components/ui';
import { IconBack, IconRuler, IconSplit, IconHeart } from '../components/icons';
import { Evolution, ListeVentes, PrixSecteur } from '../components/Ventes';
import { permisTitre } from '../api/permis';
import { BoutonRapport } from '../components/BoutonRapport';
import { useComparateur } from '../state/comparateur';
import { ReliefTab } from './ReliefTab';
import { ParcelShape } from '../components/ParcelShape';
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
  onComparer: () => void;
};

export function FicheScreen({ parcel, data, onBack, onDivision, onMeasure, onAssistant, onComparer }: Props) {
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
  useEffect(() => { contentScroll.current?.scrollTo({ y: 0, animated: false }); }, [tab]);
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
  const title = address ? `${address.label}${address.city ? `, ${address.city}` : ''}` : `${parcel.communeName}`;
  const terrain = parcel.contenance ?? data?.computedAreaM2 ?? 0;
  const builtM2 = data?.buildings.status === 'ok' ? data.buildings.data.reduce((a, b) => a + b.areaInParcelM2, 0) : null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface, paddingTop: insets.top }}>
      <View style={styles.header}>
        <Pressable onPress={onBack} style={styles.hBtn} accessibilityLabel="Retour à la carte">
          <IconBack />
        </Pressable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.title} numberOfLines={1}>Parcelle {parcelLabel(parcel)}</Text>
          <Text style={ui.sub} numberOfLines={1}>{title}</Text>
        </View>
        <Pressable
          onPress={() => toggle(parcel, address?.label ?? `Parcelle ${parcelLabel(parcel)}`, parcel.communeName)}
          style={styles.hBtn}
          accessibilityLabel={isFavorite(parcel.idu) ? 'Retirer des favoris' : 'Ajouter aux favoris'}
        >
          <IconHeart size={24} filled={isFavorite(parcel.idu)} />
        </Pressable>
      </View>
      <View style={styles.summary}>
        <View style={{ flex: 1 }}>
          <Text style={styles.summaryLabel}>Surface du terrain</Text>
          <Text style={styles.summaryValue}>{terrain > 0 ? formatM2(terrain) : 'Non renseignée'}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.summaryLabel}>Urbanisme</Text>
          <Text style={styles.summaryZone} numberOfLines={2}>{data?.zoning.status === 'loading' ? 'Recherche…' : zoning?.status === 'zone' ? zoning.libelle || 'Zone publiée' : zoning?.status === 'rnu' ? 'Sans PLU' : 'À vérifier'}</Text>
        </View>
      </View>
      <View style={styles.tabsWrap}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 10 }}>
          {TABS.map((t) => (
            <Pressable
              key={t.id}
              onPress={() => openTab(t.id)}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === t.id }}
              style={[styles.tab, tab === t.id && styles.tabOn]}
            >
              <Text style={[styles.tabText, tab === t.id && { color: colors.primary }]}>{t.label}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
      <ScrollView {...bottomScroll} ref={attach} keyboardShouldPersistTaps="handled" style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: Math.max(40, insets.bottom + 16) }}>
        {tab === 'potentiel' && (
          <>
            <Card style={{alignItems:'center',padding:10,gap:5}}>
              <ParcelShape parcel={parcel.geometry} width={Math.max(120, Math.min(380, (width >= 1000 ? Math.max(440, Math.min(640,width*.43)) : width) - 58))} height={138} padding={12}
                shapes={data?.buildings.status === 'ok' ? data.buildings.data.map(b=>({geometry:b.geometry,fill:colors.built,opacity:.8})) : []} />
              <Text style={ui.sub}>Contour cadastral · IGN</Text>
            </Card>
            <Text style={ui.h2}>Informations essentielles</Text>
            <OverviewItems data={data} openTab={openTab}/>
            <Button title="Étudier mon projet" onPress={() => openTab('projet')} />
          </>
        )}
        {tab === 'potentiel' && <Button title="Voir le relief et les dimensions" variant="secondary" onPress={() => openTab('relief')} />}
        {tab === 'potentiel' && (
          <PotentielTab
            key={parcel.idu}
            data={data}
            terrain={terrain}
            builtM2={builtM2}
            ces={cesValue}
            setCes={setCes}
            onDivision={() => onDivision(cesValue)}
            onMeasure={onMeasure}
          />
        )}
        {tab === 'potentiel' && data && (
          <View style={{ gap: 10 }}>
            <Button title="Demander à l'assistant foncier" variant="secondary" onPress={onAssistant} />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button
                variant="secondary"
                style={{ flex: 1 }}
                title={comp.has(parcel.idu) ? 'Retirer du comparateur' : 'Ajouter au comparateur'}
                onPress={() => comp.toggle(parcel, address?.label ?? `Parcelle ${parcelLabel(parcel)}`)}
              />
              {comp.items.length > 0 && (
                <Button variant="secondary" style={{ width: 110 }} title={`Comparer (${comp.items.length})`} onPress={onComparer} />
              )}
            </View>
            <BoutonRapport parcel={parcel} data={data} ces={cesValue} />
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
  const {colors}=useTheme();
  const ui=useUI();
  const z = data?.zoning;
  const d = data?.dpe;
  const r = data?.risks;
  const v = data?.ventes;
  const wait = (status?:string) => status === 'error' ? 'Donnée indisponible' : 'Chargement…';
  const n = r?.status === 'ok' ? r.data.items.filter(i=>i.tone==='mid'||i.tone==='high').length : null;
  const rows:{tab:Tab;name:string;detail:string;value:string}[]=[
    {tab:'urba',name:'Urbanisme',detail:'Consulter les règles et le zonage',value:z?.status==='ok'?(z.data.status==='zone'?z.data.libelle??'Zone publiée':z.data.status==='rnu'?'Sans PLU':'À vérifier'):wait(z?.status)},
    {tab:'energie',name:'Énergie',detail:'Diagnostics recensés à proximité',value:d?.status==='ok'?(d.data.length?'DPE proche à confirmer':'Aucun DPE chargé'):wait(d?.status)},
    {tab:'risques',name:'Risques',detail:'Consulter les informations Géorisques',value:n!==null?(n? n+' point(s) de vigilance':'Voir le rapport') :wait(r?.status)},
    {tab:'ventes',name:'Ventes',detail:'Historique et prix du secteur',value:v?.status==='ok'?(v.data.couverture?.complete===false?'Données partielles':v.data.nombre+' vente(s) recensée(s)'):wait(v?.status)},
  ];
  return <Card style={{gap:0,paddingVertical:0}}>
    {rows.map((row,i)=><Pressable key={row.tab} accessibilityRole="button" onPress={()=>openTab(row.tab)}
      style={{minHeight:68,paddingVertical:11,borderTopWidth:i?1:0,borderTopColor:colors.border,flexDirection:'row',alignItems:'center',gap:12}}>
      <View style={{flex:1,gap:3}}>
        <Text style={ui.h2}>{row.name}</Text>
        <Text style={ui.sub}>{row.detail}</Text>
        <Text style={{color:colors.primary,fontSize:15,fontWeight:'700'}}>{row.value}</Text>
      </View>
      <Text style={{color:colors.primary,fontSize:24,fontWeight:'600'}}>›</Text>
    </Pressable>)}
  </Card>;
}

function PotentielTab({
  data,
  terrain,
  builtM2,
  ces,
  setCes,
  onDivision,
  onMeasure,
}: {
  data: ParcelData | null;
  terrain: number;
  builtM2: number | null;
  ces: number | null;
  setCes: (v: number) => void;
  onDivision: () => void;
  onMeasure: () => void;
}) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const ui = useUI();
  const zoning = data?.zoning.status === 'ok' ? data.zoning.data : null;
  const [showSimulation, setShowSimulation] = useState(false);
  if (!data || builtM2 === null) {
    if (data?.buildings.status === 'error') return <ErrorText>Impossible de charger les bâtiments ({data.buildings.message}).</ErrorText>;
    return <Loading label="Analyse du terrain…" />;
  }
  const p = computePotentiel(terrain, builtM2, ces, zoning);
  const levelColors: Record<string, [string, string]> = {
    Élevé: [colors.accent, colors.primary],
    Moyen: [colors.warnSoft, colors.warn],
    Faible: [colors.dangerSoft, colors.danger],
    Nul: [colors.surfaceAlt, colors.text],
    Indéterminé: [colors.surfaceAlt, colors.text],
  };
  const [bg, fg] = levelColors[p.level];
  const builtPct = Math.round(p.batiPct * 100);
  const buildings = data.buildings.status === 'ok' ? data.buildings.data : [];
  const maxH = buildings.reduce((m, b) => Math.max(m, b.heightM ?? 0), 0);

  return (
    <>
      <Card>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={ui.h2}>Occupation du terrain</Text>
          <Text style={{ color: colors.textMuted, fontSize: 15 }}>{formatM2(terrain)}</Text>
        </View>
        <View style={styles.bar}>
          <View style={{ flex: Math.max(p.batiPct, 0.001), backgroundColor: colors.built }} />
          <View style={{ flex: Math.max(1 - p.batiPct, 0.001), backgroundColor: colors.green }} />
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Kpi label="Surface bâtie" value={`${formatM2(p.batiM2)} · ${builtPct} %`} tone="built" />
          <Kpi label="Surface libre" value={`${formatM2(p.libreM2)} · ${100 - builtPct} %`} tone="green" />
        </View>
        {buildings.length > 0 && (
          <Text style={{ color: colors.textMuted, fontSize: 15 }}>
            {buildings.length} bâtiment{buildings.length > 1 ? 's' : ''}
            {maxH > 0 ? ` · hauteur max ${maxH.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} m` : ''}
          </Text>
        )}
      </Card>

      <Card style={{ backgroundColor: colors.buildable, borderWidth: 0 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Eyebrow color={colors.onBuildable}>Simulation</Eyebrow>
          <Pill label={p.empriseRestanteM2 == null ? 'À vérifier' : 'Indicative'} bg={bg} fg={fg} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
          <Text style={{ color: colors.onBuildable, fontFamily: chiffres, fontSize: 60, lineHeight: 64, fontWeight: '800' }}>{p.empriseRestanteM2 == null ? 'Non déterminée' : '≈ ' + formatM2(p.empriseRestanteM2)}</Text>
          {p.empriseRestanteM2 != null && <Text style={{ color: colors.onBuildable, fontSize: 14 }}>de surface au sol supplémentaire</Text>}
        </View>
        <Text style={{ color: colors.onBuildable, fontSize: 15, lineHeight: 21 }}>{p.explication}</Text>
        <Pressable style={styles.simToggle} accessibilityRole="button" accessibilityState={{ expanded: showSimulation }} onPress={() => setShowSimulation(v => !v)}>
          <Text style={{ color: colors.onBuildable, fontSize: 14, fontWeight: '700' }}>{showSimulation ? 'Masquer les réglages −' : 'Modifier mon hypothèse +'}</Text>
        </Pressable>
        {showSimulation && (ces == null ? (
          <Button title="Essayer avec 40 %" variant="secondary" onPress={() => setCes(0.4)} />
        ) : <View style={styles.cesRow}>
          <Text style={{ color: colors.onBuildable, fontSize: 15, flex: 1 }}>Part du terrain occupable par des bâtiments</Text>
          <Pressable style={styles.cesBtn} onPress={() => setCes(Math.max(0, Math.round((ces - 0.05) * 100) / 100))} accessibilityLabel="Diminuer l'emprise">
            <Text style={styles.cesBtnText}>−</Text>
          </Pressable>
          <Text style={{ color: colors.onBuildable, fontSize: 16, fontWeight: '700', width: 52, textAlign: 'center' }}>{Math.round(ces * 100)} %</Text>
          <Pressable style={styles.cesBtn} onPress={() => setCes(Math.min(1, Math.round((ces + 0.05) * 100) / 100))} accessibilityLabel="Augmenter l'emprise">
            <Text style={styles.cesBtnText}>+</Text>
          </Pressable>
        </View>)}
      </Card>

      <Card style={{ gap: 0, paddingVertical: 4 }}>
        <Text style={[ui.h2, { paddingTop: 12, paddingBottom: 6 }]}>Zonage</Text>
        {data.zoning.status === 'loading' && <Loading />}
        {data.zoning.status === 'error' && <ErrorText>Zonage indisponible pour le moment.</ErrorText>}
        {zoning && (
          <>
            <Row
              k="Zone"
              v={
                zoning.status === 'zone'
                  ? `${zoning.libelle ?? '?'}${zoning.type ? ` · ${ZONE_TYPE_LABEL[zoning.type]}` : ''}`
                  : zoning.status === 'rnu'
                    ? 'RNU (pas de PLU)'
                    : 'Non trouvée'
              }
            />
            {zoning.libelleLong ? <Row k="Description" v={zoning.libelleLong} /> : null}
            <Row k="Emprise retenue" v={ces == null ? 'Non déterminée' : `${Math.round(ces * 100)} % (hypothèse)`} />
          </>
        )}
      </Card>

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button title="Diviser" icon={<IconSplit />} style={{ flex: 1 }} onPress={onDivision} />
        <Button title="Mesurer" variant="secondary" icon={<IconRuler size={18} />} style={{ flex: 1 }} onPress={onMeasure} />
      </View>
      <Source>
        Estimation indicative calculée à partir du cadastre, de la BD TOPO (IGN) et du PLU. Le taux d’emprise réel figure dans
        le règlement de la zone : elle ne remplace ni ce règlement, ni un certificat d’urbanisme délivré par la mairie.
      </Source>
    </>
  );
}

function InfosTab({ parcel, data, terrain }: { parcel: Parcel; data: ParcelData | null; terrain: number }) {
  return (
    <>
      <Card style={{ gap: 0, paddingVertical: 4 }}>
        <Row k="Commune" v={`${parcel.communeName} (${parcel.codeInsee})`} />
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
        <Text style={{ fontSize: 15, fontWeight: '700', color: colors.primary }}>ZONE DU DOCUMENT D’URBANISME</Text>
        {z.status === 'zone' ? (
          <>
            <Text style={{ fontSize: 18, fontWeight: '700', color: colors.text }}>
              {z.libelle}
              {z.type ? ` : ${ZONE_TYPE_LABEL[z.type].toLowerCase()}` : ''}
            </Text>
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
  if (!data || data.ventes.status === 'loading') return <Loading label="Recherche des ventes…" />;
  if (data.ventes.status === 'error') return <ErrorText>Les ventes ne sont pas disponibles pour le moment. Réessayez plus tard.</ErrorText>;
  const r = data.ventes.data;
  const ici = r.ventes.filter((v) => v.parcelles.includes(idu));
  const main = r.stats.maison ? 'maison' : r.stats.appartement ? 'appartement' : null;
  return (
    <>
      <Text style={ui.h2}>
        Prix médian à moins de {r.rayon} m, depuis {new Date().getFullYear() - 5}
      </Text>
      {r.couverture?.complete === false && <Note>Données de ventes partielles : certains secteurs n’ont pas pu être consultés. Les prix sont à interpréter avec prudence.</Note>}
      <PrixSecteur result={r} />
      {ici.length > 0 ? <Note>{ici.length} vente(s) recensée(s) pour cette parcelle dans la liste chargée.</Note> : <Note>Aucune vente de cette parcelle dans la liste chargée. Son historique peut être incomplet.</Note>}
      {main && <Evolution stat={r.stats[main]!} label={main === 'maison' ? 'maisons' : 'appartements'} />}
      <Text style={ui.h2}>{r.ventes.length.toLocaleString('fr-FR')} ventes affichées sur {r.nombre.toLocaleString('fr-FR')} recensées</Text>
      <ListeVentes ventes={[...ici, ...r.ventes.filter((v) => !v.parcelles.includes(idu))]} highlight={idu} />
      <Source>Source : Demandes de valeurs foncières (DGFiP), mise à jour semestrielle. Ventes des 5 dernières années, hors Alsace-Moselle et Mayotte.</Source>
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
  header: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingTop: 10, paddingBottom: 6 },
  hBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 24, fontWeight: '800', color: colors.text },
  summary: { marginHorizontal: 16, marginTop: 8, marginBottom: 8, padding: 14, flexDirection: 'row', gap: 16, backgroundColor: colors.accentSoft, borderRadius: 8 },
  summaryLabel: { fontSize: 15, color: colors.textMuted, marginBottom: 4 },
  summaryValue: { fontSize: 22, fontWeight: '800', color: colors.primary },
  summaryZone: { fontSize: 17, fontWeight: '700', color: colors.primary },
  simToggle: { minHeight: 44, justifyContent: 'center', borderTopWidth: 1, borderTopColor: 'rgba(20,31,76,0.35)' },
  tabsWrap: { borderBottomWidth: 1, borderBottomColor: colors.border },
  tab: { paddingHorizontal: 14, height: 46, justifyContent: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' },
  tabOn: { borderBottomColor: colors.primary },
  tabText: { fontSize: 14, fontWeight: '600', color: colors.textMuted },
  bar: { flexDirection: 'row', height: 14, borderRadius: 7, overflow: 'hidden' },
  cesRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 4 },
  cesBtn: { width: 44, height: 44, borderRadius: 8, borderWidth: 2, borderColor: colors.onBuildable, alignItems: 'center', justifyContent: 'center' },
  cesBtnText: { color: colors.onBuildable, fontSize: 20, fontWeight: '700' },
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
