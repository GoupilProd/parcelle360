import { useEffect, useState, type ReactNode } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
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
import { IconEuro, IconMap, IconMore, IconSearch, IconStar } from './components/icons';
import { colors } from './theme';

type Tab = 'carte' | 'recherche' | 'estimation' | 'favoris' | 'plus';
type Overlay = null | 'fiche' | 'division' | 'assistant';

export default function App() {
  return (
    <SafeAreaProvider>
      <FavoritesProvider>
        <AlertesProvider>
          <ComparateurProvider>
            <StatusBar style="dark" />
            <Root />
          </ComparateurProvider>
        </AlertesProvider>
      </FavoritesProvider>
    </SafeAreaProvider>
  );
}

function Root() {
  const [tab, setTab] = useState<Tab>('carte');
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [parcel, setParcel] = useState<Parcel | null>(null);
  const [focus, setFocus] = useState<MapFocus | null>(null);
  const [measureRequest, setMeasureRequest] = useState(0);
  const [ces, setCes] = useState<number | null>(null);
  const [searchMode, setSearchMode] = useState<'lieu' | 'ventes' | 'annonce'>('lieu');
  const [sharedUrl, setSharedUrl] = useState<string | null>(null);
  const incoming = useIncomingShare();

  // Une annonce partagée depuis une autre appli (Leboncoin → Partager → Parcelle360)
  useEffect(() => {
    const p = incoming.sharedPayloads.find((x) => x.shareType === 'url' || x.shareType === 'text');
    if (!p?.value) return;
    setOverlay(null);
    setSearchMode('annonce');
    setSharedUrl(p.value);
    setTab('recherche');
  }, [incoming.sharedPayloads]);
  const [favPage, setFavPage] = useState<'liste' | 'comparer'>('liste');
  const [plusPage, setPlusPage] = useState<'menu' | 'alertes' | 'assistant'>('menu');
  const { nouvellesTotal } = useAlertes();
  const data = useParcelData(parcel);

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
      if (overlay === 'fiche') return setOverlay(null), true;
      if (tab !== 'carte') return setTab('carte'), true;
      if (parcel) return setParcel(null), true;
      return false;
    });
    return () => sub.remove();
  }, [overlay, tab, parcel, plusPage, favPage]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ flex: 1 }}>
        {/* La carte reste montée pour garder sa position entre les onglets */}
        <MapScreen
          parcel={parcel}
          data={data}
          focus={focus}
          measureRequest={measureRequest}
          onSelectParcel={setParcel}
          onOpenFiche={() => setOverlay('fiche')}
          onOpenSearch={() => {
            setSearchMode('lieu');
            setTab('recherche');
          }}
        />
        {tab !== 'carte' && (
          <View style={StyleSheet.absoluteFill}>
            {tab === 'recherche' && (
              <SearchScreen
                key={searchMode}
                initialMode={searchMode}
                sharedUrl={sharedUrl}
                onSharedHandled={() => {
                  setSharedUrl(null);
                  incoming.clearSharedPayloads();
                }}
                onClose={() => setTab('carte')}
                onPickParcel={showParcel}
                onPickPlace={(pl) => {
                  setTab('carte');
                  setParcel(null);
                  setFocus({ key: Date.now(), center: pl.center, zoom: pl.kind === 'municipality' ? 14 : 18 });
                }}
              />
            )}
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
              <AssistantScreen onAnnonce={() => { setOverlay(null); setSearchMode('annonce'); setTab('recherche'); }} parcel={parcel} data={data} backLabel="Plus" onBack={() => setPlusPage('menu')} />
            )}
          </View>
        )}
        {overlay && parcel && (
          <View style={StyleSheet.absoluteFill}>
            {overlay === 'fiche' && (
              <FicheScreen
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
              <AssistantScreen onAnnonce={() => { setOverlay(null); setSearchMode('annonce'); setTab('recherche'); }} parcel={parcel} data={data} backLabel="Fiche" onBack={() => setOverlay('fiche')} />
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
        )}
      </View>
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
  );
}

const TABS: { id: Tab; label: string; icon: (c: string) => ReactNode }[] = [
  { id: 'carte', label: 'Carte', icon: (c) => <IconMap color={c} /> },
  { id: 'recherche', label: 'Recherche', icon: (c) => <IconSearch size={24} color={c} /> },
  { id: 'estimation', label: 'Estimation', icon: (c) => <IconEuro color={c} /> },
  { id: 'favoris', label: 'Favoris', icon: (c) => <IconStar size={24} color={c} /> },
  { id: 'plus', label: 'Plus', icon: (c) => <IconMore color={c} /> },
];

function TabBar({ tab, onChange, badge }: { tab: Tab; onChange: (t: Tab) => void; badge: number }) {
  const insets = useSafeAreaInsets();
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
            <View style={[styles.pill, on && { backgroundColor: colors.accentSoft }]}>
              {t.icon(c)}
              {t.id === 'plus' && badge > 0 && <View style={styles.dot} />}
            </View>
            <Text style={[styles.label, { color: c }, on && { fontWeight: '700' }]}>{t.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 6,
  },
  item: { flex: 1, alignItems: 'center', gap: 2, minHeight: 52 },
  pill: { width: 56, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 11, fontWeight: '600' },
  dot: { position: 'absolute', top: 2, right: 12, width: 10, height: 10, borderRadius: 5, backgroundColor: colors.green, borderWidth: 2, borderColor: '#FFFFFF' },
});
