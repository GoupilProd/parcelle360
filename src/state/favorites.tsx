// Favoris enregistrés sur le téléphone, sans compte.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Parcel } from '../api/cadastre';

const KEY = 'parcelle360:favoris:v1';

export type Favorite = {
  parcel: Parcel;
  title: string; // adresse ou référence
  note?: string;
  savedAt: string;
};

type Ctx = {
  favorites: Favorite[];
  isFavorite: (idu: string) => boolean;
  toggle: (parcel: Parcel, title: string, note?: string) => void;
};

const FavoritesContext = createContext<Ctx | null>(null);

export function FavoritesProvider({ children }: { children: ReactNode }) {
  const [favorites, setFavorites] = useState<Favorite[]>([]);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => raw && setFavorites(JSON.parse(raw)))
      .catch(() => {});
  }, []);

  const persist = (list: Favorite[]) => {
    setFavorites(list);
    AsyncStorage.setItem(KEY, JSON.stringify(list)).catch(() => {});
  };

  const isFavorite = useCallback((idu: string) => favorites.some((f) => f.parcel.idu === idu), [favorites]);

  const toggle = useCallback(
    (parcel: Parcel, title: string, note?: string) => {
      if (favorites.some((f) => f.parcel.idu === parcel.idu)) {
        persist(favorites.filter((f) => f.parcel.idu !== parcel.idu));
      } else {
        persist([{ parcel, title, note, savedAt: new Date().toISOString() }, ...favorites]);
      }
    },
    [favorites],
  );

  const value = useMemo(() => ({ favorites, isFavorite, toggle }), [favorites, isFavorite, toggle]);
  return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>;
}

export function useFavorites(): Ctx {
  const ctx = useContext(FavoritesContext);
  if (!ctx) throw new Error('FavoritesProvider manquant');
  return ctx;
}
