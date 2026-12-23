import { createContext, useContext, useEffect, useMemo } from 'react';

type Pile = { gestes: { faire: () => void }[] };
const Retour = createContext<Pile | null>(null);
export const RetourProvider = Retour.Provider;
export const usePileRetour = (): Pile => useMemo(() => ({ gestes: [] }), []);

/** Exécute le dernier retour déclaré par un écran visible. Faux si aucun écran ne le prend en charge. */
export function retourEcran(pile: Pile) {
  const geste = pile.gestes[pile.gestes.length - 1];
  geste?.faire();
  return !!geste;
}

// La recherche reste en mémoire quand on change d'onglet : seul l'écran visible doit répondre
// au bouton retour d'Android. App interroge cette pile avant ses propres règles.
export function useRetour(actif: boolean, faire: () => void) {
  const pile = useContext(Retour);
  useEffect(() => {
    if (!actif || !pile) return;
    const geste = { faire };
    pile.gestes.push(geste);
    return () => { pile.gestes = pile.gestes.filter((g) => g !== geste); };
  }, [actif, pile, faire]);
}
