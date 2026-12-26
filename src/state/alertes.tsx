// Alertes : recherches de ventes enregistrées sur le téléphone. À chaque ouverture de l'appli,
// elles sont relancées et les ventes jamais vues sont signalées comme nouvelles.
// Les ventes DVF sont publiées deux fois par an (avril et octobre environ).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { rechercherVentes, type Criteres, type Lieu } from '../api/criteres';
import type { Vente } from '../api/ventes';

const KEY = 'parcelle360:alertes:v1';
const SEMAINE = 7 * 86400_000;

export type Alerte = {
  id: string;
  lieu: Lieu;
  rayon: number;
  criteres: Criteres;
  actif: boolean;
  vues: string[]; // identifiants des ventes déjà vues
  nouvelles: string[]; // ventes apparues depuis la dernière consultation
  derniereVerif: string | null;
  creeLe: string;
  /** Ventes repérées par un identifiant stable (fichiers officiels). Absent sur les anciennes alertes. */
  stable?: boolean;
};

type Ctx = {
  alertes: Alerte[];
  nouvellesTotal: number;
  verification: boolean;
  creer: (lieu: Lieu, rayon: number, criteres: Criteres, ventesActuelles: Vente[]) => void;
  supprimer: (id: string) => void;
  basculer: (id: string) => void;
  marquerVues: (id: string) => void;
  verifier: (force?: boolean) => Promise<void>;
};

const AlertesContext = createContext<Ctx | null>(null);

export function AlertesProvider({ children }: { children: ReactNode }) {
  const [alertes, setAlertes] = useState<Alerte[]>([]);
  const [verification, setVerification] = useState(false);
  const ref = useRef<Alerte[]>([]);

  const persist = (list: Alerte[]) => {
    ref.current = list;
    setAlertes(list);
    AsyncStorage.setItem(KEY, JSON.stringify(list)).catch(() => {});
  };

  const verifier = useCallback(async (force = false) => {
    // Publication deux fois par an : une vérification par semaine suffit, et ménage le forfait.
    const list = ref.current.filter((a) => a.actif && (force || !a.stable || !a.derniereVerif || Date.now() - Date.parse(a.derniereVerif) > SEMAINE));
    if (!list.length) return;
    setVerification(true);
    try {
      const updates = await Promise.all(
        list.map(async (a) => {
          try {
            const ventes = await rechercherVentes(a.lieu, a.rayon, a.criteres);
            // Ancienne alerte : on repart de la liste actuelle, sinon tout paraîtrait nouveau.
            if (!a.stable) return { ...a, stable: true, vues: ventes.map((v) => v.id), nouvelles: [], derniereVerif: new Date().toISOString() };
            const vues = new Set(a.vues);
            const nouvelles = new Set(a.nouvelles);
            for (const v of ventes) if (!vues.has(v.id)) nouvelles.add(v.id);
            return { ...a, nouvelles: [...nouvelles], derniereVerif: new Date().toISOString() };
          } catch {
            return a;
          }
        }),
      );
      const byId = new Map(updates.map((a) => [a.id, a]));
      persist(ref.current.map((a) => byId.get(a.id) ?? a));
    } finally {
      setVerification(false);
    }
  }, []);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (raw) {
          ref.current = JSON.parse(raw);
          setAlertes(ref.current);
        }
        return verifier();
      })
      .catch(() => {});
  }, [verifier]);

  const creer = useCallback((lieu: Lieu, rayon: number, criteres: Criteres, ventesActuelles: Vente[]) => {
    const now = new Date().toISOString();
    persist([
      {
        id: `${Date.now()}`,
        lieu,
        rayon,
        criteres,
        actif: true,
        vues: ventesActuelles.map((v) => v.id),
        nouvelles: [],
        derniereVerif: now,
        creeLe: now,
        stable: true,
      },
      ...ref.current,
    ]);
  }, []);

  const supprimer = useCallback((id: string) => persist(ref.current.filter((a) => a.id !== id)), []);
  const basculer = useCallback((id: string) => persist(ref.current.map((a) => (a.id === id ? { ...a, actif: !a.actif } : a))), []);
  const marquerVues = useCallback(
    (id: string) =>
      persist(ref.current.map((a) => (a.id === id ? { ...a, vues: [...new Set([...a.vues, ...a.nouvelles])], nouvelles: [] } : a))),
    [],
  );

  const nouvellesTotal = alertes.reduce((n, a) => n + (a.actif ? a.nouvelles.length : 0), 0);
  const value = useMemo(
    () => ({ alertes, nouvellesTotal, verification, creer, supprimer, basculer, marquerVues, verifier }),
    [alertes, nouvellesTotal, verification, creer, supprimer, basculer, marquerVues, verifier],
  );
  return <AlertesContext.Provider value={value}>{children}</AlertesContext.Provider>;
}

export function useAlertes(): Ctx {
  const ctx = useContext(AlertesContext);
  if (!ctx) throw new Error('AlertesProvider manquant');
  return ctx;
}
