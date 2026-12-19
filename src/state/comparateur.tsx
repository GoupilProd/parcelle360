// Comparateur : jusqu'à 3 parcelles, gardées sur le téléphone.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Parcel } from '../api/cadastre';

const KEY = 'parcelle360:comparateur:v1';
export const MAX_COMPARAISON = 3;

type Item = { parcel: Parcel; title: string };

type Ctx = {
  items: Item[];
  has: (idu: string) => boolean;
  /** Ajoute la parcelle (la plus ancienne sort si la liste est pleine) ou la retire si elle y est déjà. */
  toggle: (parcel: Parcel, title: string) => void;
  remove: (idu: string) => void;
  clear: () => void;
};

const ComparateurContext = createContext<Ctx | null>(null);

export function ComparateurProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Item[]>([]);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => raw && setItems(JSON.parse(raw)))
      .catch(() => {});
  }, []);

  const persist = (list: Item[]) => {
    setItems(list);
    AsyncStorage.setItem(KEY, JSON.stringify(list)).catch(() => {});
  };

  const has = useCallback((idu: string) => items.some((i) => i.parcel.idu === idu), [items]);
  const remove = useCallback((idu: string) => persist(items.filter((i) => i.parcel.idu !== idu)), [items]);
  const toggle = useCallback(
    (parcel: Parcel, title: string) => {
      if (items.some((i) => i.parcel.idu === parcel.idu)) persist(items.filter((i) => i.parcel.idu !== parcel.idu));
      else persist([...items, { parcel, title }].slice(-MAX_COMPARAISON));
    },
    [items],
  );

  const clear = useCallback(() => persist([]), []);
  const value = useMemo(() => ({ items, has, toggle, remove, clear }), [items, has, toggle, remove, clear]);
  return <ComparateurContext.Provider value={value}>{children}</ComparateurContext.Provider>;
}

export function useComparateur(): Ctx {
  const ctx = useContext(ComparateurContext);
  if (!ctx) throw new Error('ComparateurProvider manquant');
  return ctx;
}
