import { ScrollSlot, useBottomScroll, type useScrollSlot } from '../components/BottomScroll';
import { useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../components/Texte';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { searchPlaces, type Place } from '../api/geocode';
import { parseParcelQuery, parcelLabel, searchParcel, type Parcel } from '../api/cadastre';
import { type Palette } from '../theme';
import { useTheme, useThemedStyles } from '../ThemeProvider';
import { ErrorText, Loading, Note, Segment, useUI } from '../components/ui';
import { IconBack, IconSearch } from '../components/icons';
import { CriteresView } from './CriteresView';
import { AnnonceView } from './AnnonceView';

type Props = {
  onPickPlace: (p: Place) => void;
  onPickParcel: (p: Parcel) => void;
  onClose?: () => void;
  actif: boolean;
  mode: Mode;
  onMode: (m: Mode) => void;
  annonceScroll: ReturnType<typeof useScrollSlot>;
  numeroPartage: number;
  sharedUrl?: string | null;
  onSharedHandled?: () => void;
};

export type Mode = 'lieu' | 'ventes' | 'annonce';

export function SearchScreen({ onPickPlace, onPickParcel, onClose, actif, mode, onMode, annonceScroll, numeroPartage, sharedUrl, onSharedHandled }: Props) {
  // L'annonce prend tout l'écran dès qu'une étape est ouverte : elle porte son propre retour.
  const [pleinEcran, setPleinEcran] = useState(false);
  const [annonceVue, setAnnonceVue] = useState(false);
  if (mode === 'annonce' && !annonceVue) setAnnonceVue(true);
  const bottomScroll = useBottomScroll();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const ui = useUI();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const [results, setResults] = useState<Place[]>([]);
  const [parcel, setParcel] = useState<Parcel | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);

  useEffect(() => {
    const q = text.trim();
    const id = seq.current;
    let active = true;
    if (q.length < 3) return;
    const t = setTimeout(async () => {
      setBusy(true);
      try {
        const [places, p] = await Promise.all([
          searchPlaces(q).catch(() => [] as Place[]),
          parseParcelQuery(q) ? searchParcel(q).catch(() => null) : Promise.resolve(null),
        ]);
        if (!active || id !== seq.current) return;
        setResults(places);
        setParcel(p);
        if (!places.length && !p) setError('Aucun résultat. Essayez une adresse complète ou « Commune Section Numéro ».');
      } finally {
        if (active && id === seq.current) setBusy(false);
      }
    }, 350);
    return () => { active = false; clearTimeout(t); };
  }, [text]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top + 10 }}>
      {!(mode === 'annonce' && pleinEcran) && <View style={{ paddingHorizontal: 16, gap: 10 }}>
        <View style={{flexDirection:'row',alignItems:'center',gap:14}}>
          {onClose && <Pressable onPress={onClose} accessibilityRole="button" style={{width:48,height:48,borderRadius:8,borderWidth:2,borderColor:colors.borderStrong,alignItems:'center',justifyContent:'center'}} accessibilityLabel="Retour à la carte"><IconBack/></Pressable>}
          <Text accessibilityRole="header" style={[ui.h1,{flex:1,fontSize:25}]}>Rechercher</Text>
        </View>
        <Segment
          options={[['lieu', 'Adresse'], ['ventes', 'Ventes'], ['annonce', 'Annonce']]}
          value={mode}
          onChange={(v) => onMode(v as Mode)}
        />
        {mode === 'lieu' && actif && (
        <View style={styles.inputWrap}>
          <IconSearch />
          <TextInput
            autoFocus
            value={text}
            onChangeText={value => {
              if (value === text) return;
              seq.current++;
              setText(value);
              setError(null);
              setResults([]);
              setParcel(null);
              setBusy(false);
            }}
            placeholder="Adresse, commune ou parcelle"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            returnKeyType="search"
            autoCorrect={false}
            accessibilityLabel="Rechercher une adresse ou une parcelle"
          />
        </View>
        )}
      </View>}
      {annonceVue && <View style={mode === 'annonce' ? { flex: 1 } : { display: 'none' }}>
        <ScrollSlot.Provider value={annonceScroll}>
          <AnnonceView key={numeroPartage} actif={actif && mode === 'annonce'} onPleinEcran={setPleinEcran} onPickPlace={onPickPlace} onPickParcel={onPickParcel} sharedUrl={sharedUrl} onSharedHandled={onSharedHandled} />
        </ScrollSlot.Provider>
      </View>}
      {mode === 'annonce' || !actif ? null : mode === 'ventes' ? (
        <CriteresView onShowOnMap={onPickPlace} />
      ) : (
      <FlatList {...bottomScroll}
        data={results}
        keyExtractor={(p) => p.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, gap: 8 }}
        ListHeaderComponent={
          <View style={{ gap: 8 }}>
            {busy && <Loading label="Recherche…" />}
            {error && <ErrorText>{error}</ErrorText>}
            {parcel && (
              <Pressable style={[styles.item, { borderColor: colors.primary }]} onPress={() => onPickParcel(parcel)}>
                <Text style={styles.itemTitle}>Parcelle {parcelLabel(parcel)}</Text>
                <Text style={styles.itemSub}>Cadastre · {parcel.communeName}</Text>
              </Pressable>
            )}
          </View>
        }
        renderItem={({ item }) => (
          <Pressable style={styles.item} onPress={() => onPickPlace(item)}>
            <Text style={styles.itemTitle}>{item.label}</Text>
            <Text style={styles.itemSub}>{item.detail}</Text>
          </Pressable>
        )}
        ListFooterComponent={
          text.trim().length < 3 ? (
            <Note style={{ marginTop: 8 }}>
              Exemples : « 12 rue de la Paix Paris », « Rennes », ou une référence cadastrale comme « Rennes AB 123 » ou « 35238
              AB 123 ».
            </Note>
          ) : undefined
        }
      />
      )}
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surface,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    paddingHorizontal: 12,
    height: 52,
  },
  input: { flex: 1, fontSize: 16, color: colors.text },
  item: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: 2,
  },
  itemTitle: { fontSize: 15, fontWeight: '600', color: colors.text },
  itemSub: { fontSize: 15, color: colors.textMuted },
});
