import { ScrollSlot, useScrollSlot, useBarGestures } from './components/BottomScroll';
import { useEffect, useState, type ReactNode } from 'react';
import { BackHandler, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text } from './components/Texte';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { FavoritesProvider } from './state/favorites';
import { AlertesProvider, useAlertes } from './state/alertes';
import { ComparateurProvider } from './state/comparateur';
import './state/cacheVentes';
import { useIncomingShare } from 'expo-sharing';
import { ComparateurScreen } from './screens/ComparateurScreen';
import { AlertesScreen } from './screens/AlertesScreen';
import { AssistantScreen } from './screens/AssistantScreen';
import { useParcelData } from './state/useParcelData';
import type { Parcel } from './api/cadastre';
import type { Place } from './api/geocode';
import { MapScreen, type MapFocus } from './screens/MapScreen';
import { FicheScreen } from './screens/FicheScreen';
import { DivisionScreen } from './screens/DivisionScreen';
import { SearchScreen } from './screens/SearchScreen';
import { AnnonceView } from './screens/AnnonceView';
import { ExempleAnnonce } from './screens/ExempleAnnonce';
import { Accueil, useAccueil } from './screens/Accueil';
import { FavoritesScreen } from './screens/FavoritesScreen';
import { MoreScreen } from './screens/InfoScreens';
import { EstimationScreen } from './screens/EstimationScreen';
import { IconAnnonce, IconMap, IconMore, IconSearch, IconHeart } from './components/icons';
import { RetourProvider, retourEcran, usePileRetour } from './state/retour';
import { type Palette } from './theme';
import { ThemeProvider, useTheme, useThemedStyles } from './ThemeProvider';

type Tab = 'carte' | 'recherche' | 'annonce' | 'favoris' | 'plus';
type Overlay = null | 'fiche' | 'division' | 'assistant' | 'estimation';

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <FavoritesProvider>
          <AlertesProvider>
            <ComparateurProvider>
              <Root />
            </ComparateurProvider>
          </AlertesProvider>
        </FavoritesProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function Root() {
  const insets = useSafeAreaInsets();
  const { colors, mode } = useTheme();
  const { width } = useWindowDimensions();
  const [tab, setTab] = useState<Tab>('carte');
  const [overlay, setOverlay] = useState<Overlay>(null);
  const panelScroll = useScrollSlot();
  const overlayScroll = useScrollSlot();
  const [parcel, setParcel] = useState<Parcel | null>(null);
  const [focus, setFocus] = useState<MapFocus | null>(null);
  const [measureRequest, setMeasureRequest] = useState(0);
  const [ces, setCes] = useState<number | null>(null);
  const [searchMode, setSearchMode] = useState<'lieu' | 'ventes'>('lieu');
  const annonceScroll = useScrollSlot();
  // Recherche par annonce : reste montée, pour ne rien perdre en changeant d'onglet.
  const [annonceVue, setAnnonceVue] = useState(false);
  const [annonceEnCours, setAnnonceEnCours] = useState(false);
  const [exemple, setExemple] = useState(false);
  if (tab === 'annonce' && !annonceVue) setAnnonceVue(true);
  const barGestures = useBarGestures(overlay ? overlayScroll : tab === 'annonce' && !exemple ? annonceScroll : panelScroll);
  const pileRetour = usePileRetour();
  // Parcelle ouverte depuis une recherche par annonce : la carte propose d'y revenir.
  const [pisteOuverte, setPisteOuverte] = useState<string | null>(null);
  const [rechercheVue, setRechercheVue] = useState(false);
  if (tab === 'recherche' && !rechercheVue) setRechercheVue(true);
  const [sharedUrl, setSharedUrl] = useState<string | null>(null);
  const incoming = useIncomingShare();

  // Une annonce partagée depuis une autre appli (Leboncoin → Partager → Le Pisteur)
  const incomingValue = incoming.sharedPayloads.find(x => x.shareType === 'url' || x.shareType === 'text')?.value || null;
  const [previousShare, setPreviousShare] = useState<string | null>(null);
  const [shareNumber, setShareNumber] = useState(0);
  if (incomingValue !== previousShare) {
    setPreviousShare(incomingValue);
    if (incomingValue) {
      setOverlay(null);
      setExemple(false);
      setSharedUrl(incomingValue);
      setShareNumber(shareNumber + 1);
      setTab('annonce');
    }
  }
  const accueil = useAccueil();
  // Une annonce partagée passe avant la présentation, qui attendra le prochain lancement.
  const [presentationReportee, setPresentationReportee] = useState(false);
  if (incomingValue && !presentationReportee) setPresentationReportee(true);
  const presentation = accueil.visible && !presentationReportee;
  const [favPage, setFavPage] = useState<'liste' | 'comparer'>('liste');
  const [plusPage, setPlusPage] = useState<'menu' | 'alertes' | 'assistant' | 'estimation'>('menu');
  const { nouvellesTotal } = useAlertes();
  const data = useParcelData(parcel);
  const depuisPistes = !!parcel && parcel.idu === pisteOuverte;
  const ouvrirAnnonce = () => { setOverlay(null); setExemple(false); setTab('annonce'); };
  const estimer = <EstimationScreen parcel={parcel} data={data} retour={overlay ? 'Retour à la fiche' : 'Retour'} onBack={() => (overlay ? setOverlay('fiche') : setPlusPage('menu'))} />;

  const showParcel = (p: Parcel) => {
    setParcel(p);
    setOverlay(null);
    setTab('carte');
    setFocus({ key: Date.now(), parcel: p });
  };

  const showPlace = (pl: Place) => {
    setTab('carte');
    setParcel(null);
    setFocus({ key: Date.now(), center: pl.center, zoom: pl.kind === 'municipality' ? 14 : 18 });
  };

  // Bouton retour Android : ferme d'abord les écrans ouverts par-dessus la carte.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (presentation) return retourEcran(pileRetour);
      if (overlay && overlay !== 'fiche') return setOverlay('fiche'), true;
      if (tab === 'plus' && plusPage !== 'menu') return setPlusPage('menu'), true;
      if (tab === 'favoris' && favPage !== 'liste') return setFavPage('liste'), true;
      if (overlay === 'fiche') return retourEcran(pileRetour) || setOverlay(null), true;
      if (tab === 'annonce' && exemple) return setExemple(false), true;
      if ((tab === 'recherche' || tab === 'annonce') && retourEcran(pileRetour)) return true;
      if (tab !== 'carte') return setTab('carte'), true;
      if (parcel && parcel.idu === pisteOuverte) return setExemple(false), setTab('annonce'), true;
      if (parcel) return setParcel(null), true;
      return false;
    });
    return () => sub.remove();
  }, [overlay, tab, parcel, plusPage, favPage, pileRetour, pisteOuverte, exemple, presentation]);

  const split = width >= 1000 && (tab !== 'carte' || overlay !== null);
  const panelWidth = split ? Math.max(440, Math.min(640, width * .43)) : width;
  const panelStyle = split ? {position: 'absolute' as const, top: 0, bottom: 0, right: 0, width: panelWidth, borderLeftWidth: 1, borderLeftColor: colors.border, backgroundColor: colors.bg} : StyleSheet.absoluteFill;
  return (
    <RetourProvider value={pileRetour}>
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <View style={{ flex: 1 }} importantForAccessibility={presentation ? 'no-hide-descendants' : 'auto'} accessibilityElementsHidden={!!presentation}>
        {/* La carte reste montée pour garder sa position entre les onglets */}
        <View pointerEvents={split || (tab === 'carte' && !overlay) ? 'auto' : 'none'} style={{ flex: 1, marginRight: split ? panelWidth : 0 }}>
        <MapScreen
          parcel={parcel}
          data={data}
          focus={focus}
          measureRequest={measureRequest}
          onSelectParcel={(p) => { setParcel(p); if (overlay) setOverlay(null); }}
          onRetourPistes={depuisPistes ? ouvrirAnnonce : undefined}
          annonce={tab === 'carte' && !overlay ? { enCours: annonceEnCours, ouvrir: ouvrirAnnonce, exemple: () => { setExemple(true); setTab('annonce'); } } : undefined}
          onOpenFiche={() => setOverlay('fiche')}
          onOpenSearch={() => {
            setOverlay(null);
            setSearchMode('lieu');
            setTab('recherche');
          }}
        />
        </View>
        {(tab === 'recherche' || rechercheVue) && (
          <ScrollSlot.Provider value={panelScroll}>
          <View style={[panelStyle, tab !== 'recherche' && { display: 'none' }]}>
              <SearchScreen
                actif={tab === 'recherche'}
                mode={searchMode}
                onMode={setSearchMode}
                onClose={() => setTab('carte')}
                onPickParcel={(p) => { setPisteOuverte(null); showParcel(p); }}
                onPickPlace={showPlace}
              />
          </View>
          </ScrollSlot.Provider>
        )}
        {annonceVue && (
          <View style={[panelStyle, { backgroundColor: colors.bg }, tab !== 'annonce' && { display: 'none' }]}>
            <ScrollSlot.Provider value={annonceScroll}>
              <View style={[{ flex: 1, paddingTop: insets.top + (annonceEnCours ? 10 : 0) }, exemple && { display: 'none' }]}>
                <AnnonceView
                  key={shareNumber}
                  actif={tab === 'annonce' && !exemple}
                  onPleinEcran={setAnnonceEnCours}
                  onExemple={() => setExemple(true)}
                  onPickPlace={showPlace}
                  onPickParcel={(p) => { setPisteOuverte(p.idu); showParcel(p); }}
                  sharedUrl={sharedUrl}
                  onSharedHandled={() => {
                    setSharedUrl(null);
                    incoming.clearSharedPayloads();
                  }}
                />
              </View>
            </ScrollSlot.Provider>
            {exemple && tab === 'annonce' && (
              <ScrollSlot.Provider value={panelScroll}>
                <ExempleAnnonce onBack={() => setExemple(false)} onColler={() => setExemple(false)} />
              </ScrollSlot.Provider>
            )}
          </View>
        )}
        {(tab === 'favoris' || tab === 'plus') && (
          <ScrollSlot.Provider value={panelScroll}>
          <View style={panelStyle}>
            {tab === 'favoris' && favPage === 'liste' && <FavoritesScreen onOpen={showParcel} onComparer={() => setFavPage('comparer')} />}
            {tab === 'favoris' && favPage === 'comparer' && (
              <ComparateurScreen onBack={() => setFavPage('liste')} onOpen={showParcel} />
            )}
            {tab === 'plus' && plusPage === 'menu' && (
              <MoreScreen alertesNouvelles={nouvellesTotal} onAlertes={() => setPlusPage('alertes')} onEstimation={() => setPlusPage('estimation')} onPresentation={() => { setPresentationReportee(false); accueil.revoir(); }} onAssistant={() => setPlusPage('assistant')} />
            )}
            {tab === 'plus' && plusPage === 'alertes' && (
              <AlertesScreen
                onBack={() => setPlusPage('menu')}
                onCreate={() => {
                  setSearchMode('ventes');
                  setTab('recherche');
                }}
                onShowOnMap={(pl) => {
                  setTab('carte');
                  setParcel(null);
                  setFocus({ key: Date.now(), center: pl.center, zoom: 18 });
                }}
              />
            )}
            {tab === 'plus' && plusPage === 'estimation' && estimer}
            {tab === 'plus' && plusPage === 'assistant' && (
              <AssistantScreen key={parcel?.idu} onAnnonce={ouvrirAnnonce} parcel={parcel} data={data} backLabel="Plus" onBack={() => setPlusPage('menu')} />
            )}
          </View>
          </ScrollSlot.Provider>
        )}
        {overlay && parcel && (
          <ScrollSlot.Provider value={overlayScroll}>
          <View style={panelStyle}>
            {overlay === 'fiche' && (
              <FicheScreen key={parcel.idu}
                parcel={parcel}
                data={data}
                onBack={() => setOverlay(null)}
                onDivision={(c) => {
                  setCes(c);
                  setOverlay('division');
                }}
                onAssistant={() => setOverlay('assistant')}
                onEstimation={() => setOverlay('estimation')}
                onComparer={() => {
                  setOverlay(null);
                  setFavPage('comparer');
                  setTab('favoris');
                }}
                onMeasure={() => {
                  setOverlay(null);
                  setTab('carte');
                  setMeasureRequest((n) => n + 1);
                }}
              />
            )}
            {overlay === 'estimation' && estimer}
            {overlay === 'assistant' && (
              <AssistantScreen key={parcel?.idu} onAnnonce={ouvrirAnnonce} parcel={parcel} data={data} backLabel="Fiche" onBack={() => setOverlay('fiche')} />
            )}
            {overlay === 'division' && (
              <DivisionScreen
                parcel={parcel}
                buildings={data?.buildings.status === 'ok' ? data.buildings.data : []}
                ces={ces}
                onBack={() => setOverlay('fiche')}
              />
            )}
          </View>
          </ScrollSlot.Provider>
        )}
      </View>
      <View {...barGestures} collapsable={false} importantForAccessibility={presentation ? 'no-hide-descendants' : 'auto'} accessibilityElementsHidden={!!presentation}>
      <TabBar
        tab={tab}
        badge={nouvellesTotal}
        onChange={(t) => {
          setOverlay(null);
          if (t === 'plus' && tab === 'plus') setPlusPage('menu');
          if (t === 'favoris' && tab === 'favoris') setFavPage('liste');
          if (t === 'annonce' && tab === 'annonce') setExemple(false);
          setTab(t);
        }}
      />
      </View>
      {accueil.visible === null && !presentationReportee && <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }]} />}
      {presentation && (
        <View style={StyleSheet.absoluteFill}>
          <Accueil onFin={() => { accueil.fermer(); setOverlay(null); setTab('carte'); }} onAnnonce={() => { accueil.fermer(); ouvrirAnnonce(); }} />
        </View>
      )}
    </View>
    </RetourProvider>
  );
}

const TABS: { id: Tab; label: string; icon: (c: string) => ReactNode }[] = [
  { id: 'carte', label: 'Carte', icon: (c) => <IconMap color={c} /> },
  { id: 'recherche', label: 'Recherche', icon: (c) => <IconSearch size={24} color={c} /> },
  { id: 'annonce', label: 'Annonce', icon: (c) => <IconAnnonce contour={c} /> },
  { id: 'favoris', label: 'Favoris', icon: (c) => <IconHeart size={24} color={c} /> },
  { id: 'plus', label: 'Plus', icon: (c) => <IconMore color={c} /> },
];

function TabBar({ tab, onChange, badge }: { tab: Tab; onChange: (t: Tab) => void; badge: number }) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const etroit = useWindowDimensions().width < 380;
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      {TABS.map((t) => {
        const on = t.id === tab;
        const c = on ? colors.primary : colors.textMuted;
        // La fonction phare de l'appli : bouton plein, au centre, qui dépasse de la barre.
        if (t.id === 'annonce') return (
          <Pressable key={t.id} style={styles.item} onPress={() => onChange(t.id)} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel="Annonce : retrouver le terrain d’une annonce">
            <View style={styles.phare}>
              {t.icon(colors.onPrimary)}
              <Text maxFontSizeMultiplier={1.15} style={[styles.label, etroit && { fontSize: 12.5 }, { color: colors.onPrimary, fontWeight: '700' }]}>{t.label}</Text>
              <View style={{ width: 32, height: 3, backgroundColor: on ? colors.onPrimary : 'transparent' }} />
            </View>
          </Pressable>
        );
        return (
          <Pressable
            key={t.id}
            style={styles.item}
            onPress={() => onChange(t.id)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={t.label}
          >
            <View style={styles.pill}>
              {t.icon(c)}
              {t.id === 'plus' && badge > 0 && <View style={styles.dot} />}
            </View>
            <Text maxFontSizeMultiplier={1.15} style={[styles.label, etroit && { fontSize: 12.5 }, { color: c }, on && { fontWeight: '700' }]}>{t.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 6, paddingHorizontal: 4,
  },
  item: { flex: 1, alignItems: 'center', gap: 3, minHeight: 56 },
  phare: { position: 'absolute', top: -20, bottom: 0, left: 0, right: 0, borderRadius: 10, borderWidth: 4, borderColor: colors.surface, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', gap: 1 },
  pill: { width: 56, height: 34, borderRadius: 2, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 14, fontWeight: '600' },
  dot: { position: 'absolute', top: 2, right: 12, width: 10, height: 10, borderRadius: 5, backgroundColor: colors.pin, borderWidth: 2, borderColor: colors.surface },
});
