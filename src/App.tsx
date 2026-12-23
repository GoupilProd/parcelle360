import { ScrollSlot, useScrollSlot, useBarGestures } from './components/BottomScroll';
import { useEffect, useState, type ReactNode } from 'react';
import { BackHandler, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text } from './components/Texte';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { FavoritesProvider } from './state/favorites';
import { AlertesProvider, useAlertes } from './state/alertes';
import { ComparateurProvider } from './state/comparateur';
import { useIncomingShare } from 'expo-sharing';
import { ComparateurScreen } from './screens/ComparateurScreen';
import { AlertesScreen } from './screens/AlertesScreen';
import { AssistantScreen } from './screens/AssistantScreen';
import { useParcelData } from './state/useParcelData';
import type { Parcel } from './api/cadastre';
import { MapScreen, type MapFocus } from './screens/MapScreen';
import { FicheScreen } from './screens/FicheScreen';
import { DivisionScreen } from './screens/DivisionScreen';
import { SearchScreen } from './screens/SearchScreen';
import { FavoritesScreen } from './screens/FavoritesScreen';
import { MoreScreen } from './screens/InfoScreens';
import { EstimationScreen } from './screens/EstimationScreen';
import { IconEuro, IconMap, IconMore, IconSearch, IconHeart } from './components/icons';
import { RetourProvider, retourEcran, usePileRetour } from './state/retour';
import { type Palette } from './theme';
import { ThemeProvider, useTheme, useThemedStyles } from './ThemeProvider';

type Tab = 'carte' | 'recherche' | 'estimation' | 'favoris' | 'plus';
type Overlay = null | 'fiche' | 'division' | 'assistant';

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
  const [searchMode, setSearchMode] = useState<'lieu' | 'ventes' | 'annonce'>('lieu');
  const annonceScroll = useScrollSlot();
  const barGestures = useBarGestures(overlay ? overlayScroll : tab === 'recherche' && searchMode === 'annonce' ? annonceScroll : panelScroll);
  const pileRetour = usePileRetour();
  // Parcelle ouverte depuis une recherche par annonce : la carte propose d'y revenir.
  const [pisteOuverte, setPisteOuverte] = useState<string | null>(null);
  const [rechercheVue, setRechercheVue] = useState(false);
  if (tab === 'recherche' && !rechercheVue) setRechercheVue(true);
  const [sharedUrl, setSharedUrl] = useState<string | null>(null);
  const incoming = useIncomingShare();

  // Une annonce partagée depuis une autre appli (Leboncoin → Partager → Parcelle360)
  const incomingValue = incoming.sharedPayloads.find(x => x.shareType === 'url' || x.shareType === 'text')?.value || null;
  const [previousShare, setPreviousShare] = useState<string | null>(null);
  const [shareNumber, setShareNumber] = useState(0);
  if (incomingValue !== previousShare) {
    setPreviousShare(incomingValue);
    if (incomingValue) {
      setOverlay(null);
      setSearchMode('annonce');
      setSharedUrl(incomingValue);
      setShareNumber(shareNumber + 1);
      setTab('recherche');
    }
  }
  const [favPage, setFavPage] = useState<'liste' | 'comparer'>('liste');
  const [plusPage, setPlusPage] = useState<'menu' | 'alertes' | 'assistant'>('menu');
  const { nouvellesTotal } = useAlertes();
  const data = useParcelData(parcel);
  const depuisPistes = !!parcel && parcel.idu === pisteOuverte;
  const revenirPistes = () => { setOverlay(null); setSearchMode('annonce'); setTab('recherche'); };

  const showParcel = (p: Parcel) => {
    setParcel(p);
    setOverlay(null);
    setTab('carte');
    setFocus({ key: Date.now(), parcel: p });
  };

  // Bouton retour Android : ferme d'abord les écrans ouverts par-dessus la carte.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (overlay === 'division' || overlay === 'assistant') return setOverlay('fiche'), true;
      if (tab === 'plus' && plusPage !== 'menu') return setPlusPage('menu'), true;
      if (tab === 'favoris' && favPage !== 'liste') return setFavPage('liste'), true;
      if (overlay === 'fiche') return retourEcran(pileRetour) || setOverlay(null), true;
      if (tab === 'recherche' && retourEcran(pileRetour)) return true;
      if (tab !== 'carte') return setTab('carte'), true;
      if (parcel && parcel.idu === pisteOuverte) return setSearchMode('annonce'), setTab('recherche'), true;
      if (parcel) return setParcel(null), true;
      return false;
    });
    return () => sub.remove();
  }, [overlay, tab, parcel, plusPage, favPage, pileRetour, pisteOuverte]);

  const split = width >= 1000 && (tab !== 'carte' || overlay !== null);
  const panelWidth = split ? Math.max(440, Math.min(640, width * .43)) : width;
  const panelStyle = split ? {position: 'absolute' as const, top: 0, bottom: 0, right: 0, width: panelWidth, borderLeftWidth: 1, borderLeftColor: colors.border, backgroundColor: colors.bg} : StyleSheet.absoluteFill;
  return (
    <RetourProvider value={pileRetour}>
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <View style={{ flex: 1 }}>
        {/* La carte reste montée pour garder sa position entre les onglets */}
        <View pointerEvents={split || (tab === 'carte' && !overlay) ? 'auto' : 'none'} style={{ flex: 1, marginRight: split ? panelWidth : 0 }}>
        <MapScreen
          parcel={parcel}
          data={data}
          focus={focus}
          measureRequest={measureRequest}
          onSelectParcel={(p) => { setParcel(p); if (overlay) setOverlay(null); }}
          onRetourPistes={depuisPistes ? revenirPistes : undefined}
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
          {/* Reste monté : une recherche par annonce n'est pas perdue en changeant d'onglet */}
          <View style={[panelStyle, tab !== 'recherche' && { display: 'none' }]}>
              <SearchScreen
                actif={tab === 'recherche'}
                mode={searchMode}
                onMode={setSearchMode}
                annonceScroll={annonceScroll}
                numeroPartage={shareNumber}
                sharedUrl={sharedUrl}
                onSharedHandled={() => {
                  setSharedUrl(null);
                  incoming.clearSharedPayloads();
                }}
                onClose={() => setTab('carte')}
                onPickParcel={(p) => { setPisteOuverte(searchMode === 'annonce' ? p.idu : null); showParcel(p); }}
                onPickPlace={(pl) => {
                  setTab('carte');
                  setParcel(null);
                  setFocus({ key: Date.now(), center: pl.center, zoom: pl.kind === 'municipality' ? 14 : 18 });
                }}
              />
          </View>
          </ScrollSlot.Provider>
        )}
        {tab !== 'carte' && tab !== 'recherche' && (
          <ScrollSlot.Provider value={panelScroll}>
          <View style={panelStyle}>
            {tab === 'estimation' && <EstimationScreen parcel={parcel} data={data} />}
            {tab === 'favoris' && favPage === 'liste' && <FavoritesScreen onOpen={showParcel} onComparer={() => setFavPage('comparer')} />}
            {tab === 'favoris' && favPage === 'comparer' && (
              <ComparateurScreen onBack={() => setFavPage('liste')} onOpen={showParcel} />
            )}
            {tab === 'plus' && plusPage === 'menu' && (
              <MoreScreen alertesNouvelles={nouvellesTotal} onAlertes={() => setPlusPage('alertes')} onAssistant={() => setPlusPage('assistant')} />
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
            {tab === 'plus' && plusPage === 'assistant' && (
              <AssistantScreen key={parcel?.idu} onAnnonce={() => { setOverlay(null); setSearchMode('annonce'); setTab('recherche'); }} parcel={parcel} data={data} backLabel="Plus" onBack={() => setPlusPage('menu')} />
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
            {overlay === 'assistant' && (
              <AssistantScreen key={parcel?.idu} onAnnonce={() => { setOverlay(null); setSearchMode('annonce'); setTab('recherche'); }} parcel={parcel} data={data} backLabel="Fiche" onBack={() => setOverlay('fiche')} />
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
      <View {...barGestures} collapsable={false}>
      <TabBar
        tab={tab}
        badge={nouvellesTotal}
        onChange={(t) => {
          setOverlay(null);
          if (t === 'plus' && tab === 'plus') setPlusPage('menu');
          if (t === 'favoris' && tab === 'favoris') setFavPage('liste');
          setTab(t);
        }}
      />
      </View>
    </View>
    </RetourProvider>
  );
}

const TABS: { id: Tab; label: string; icon: (c: string) => ReactNode }[] = [
  { id: 'carte', label: 'Carte', icon: (c) => <IconMap color={c} /> },
  { id: 'recherche', label: 'Recherche', icon: (c) => <IconSearch size={24} color={c} /> },
  { id: 'estimation', label: 'Estimation', icon: (c) => <IconEuro color={c} /> },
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
  pill: { width: 56, height: 34, borderRadius: 2, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 14, fontWeight: '600' },
  dot: { position: 'absolute', top: 2, right: 12, width: 10, height: 10, borderRadius: 5, backgroundColor: colors.pin, borderWidth: 2, borderColor: colors.surface },
});
