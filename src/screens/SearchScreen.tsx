import { useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { searchPlaces, type Place } from '../api/geocode';
import { parseParcelQuery, parcelLabel, searchParcel, type Parcel } from '../api/cadastre';
import { colors } from '../theme';
import { ErrorText, Loading, Note, s as ui } from '../components/ui';
import { IconBack, IconSearch } from '../components/icons';
import { CriteresView, Segment } from './CriteresView';
import { AnnonceView } from './AnnonceView';

type Props = {
  onPickPlace: (p: Place) => void;
  onPickParcel: (p: Parcel) => void;
  onClose?: () => void;
  initialMode?: 'lieu' | 'ventes' | 'annonce';
  sharedUrl?: string | null;
  onSharedHandled?: () => void;
};

export function SearchScreen({ onPickPlace, onPickParcel, onClose, initialMode = 'lieu', sharedUrl, onSharedHandled }: Props) {
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<'lieu' | 'ventes' | 'annonce'>(initialMode);
  const [text, setText] = useState('');
  const [results, setResults] = useState<Place[]>([]);
  const [parcel, setParcel] = useState<Parcel | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);

  useEffect(() => {
    const q = text.trim();
    setError(null);
    if (q.length < 3) {
      setResults([]);
      setParcel(null);
      return;
    }
    const id = ++seq.current;
    const t = setTimeout(async () => {
      setBusy(true);
      try {
        const [places, p] = await Promise.all([
          searchPlaces(q).catch(() => [] as Place[]),
          parseParcelQuery(q) ? searchParcel(q).catch(() => null) : Promise.resolve(null),
        ]);
        if (id !== seq.current) return;
        setResults(places);
        setParcel(p);
        if (!places.length && !p) setError('Aucun résultat. Essayez une adresse complète ou « Commune Section Numéro ».');
      } finally {
        if (id === seq.current) setBusy(false);
      }
    }, 350);
    return () => clearTimeout(t);
  }, [text]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top + 10 }}>
      <View style={{ paddingHorizontal: 16, gap: 12 }}>
        <Text style={ui.h1}>Recherche</Text>
        <Segment
          options={[['lieu', 'Adresse'], ['ventes', 'Ventes'], ['annonce', 'Annonce']]}
          value={mode}
          onChange={(v) => setMode(v as 'lieu' | 'ventes' | 'annonce')}
        />
        {mode === 'lieu' && (
        <View style={styles.inputWrap}>
          {onClose ? (
            <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Retour">
              <IconBack />
            </Pressable>
          ) : (
            <IconSearch />
          )}
          <TextInput
            autoFocus
            value={text}
            onChangeText={setText}
            placeholder="Adresse, commune ou parcelle"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            returnKeyType="search"
            autoCorrect={false}
            accessibilityLabel="Rechercher une adresse ou une parcelle"
          />
        </View>
        )}
      </View>
      {mode === 'ventes' ? (
        <CriteresView onShowOnMap={onPickPlace} />
      ) : mode === 'annonce' ? (
        <AnnonceView onPickPlace={onPickPlace} onPickParcel={onPickParcel} sharedUrl={sharedUrl} onSharedHandled={onSharedHandled} />
      ) : (
      <FlatList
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

const styles = StyleSheet.create({
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    paddingHorizontal: 12,
    height: 52,
  },
  input: { flex: 1, fontSize: 16, color: colors.text },
  item: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: 2,
  },
  itemTitle: { fontSize: 15, fontWeight: '600', color: colors.text },
  itemSub: { fontSize: 13, color: colors.textMuted },
});
