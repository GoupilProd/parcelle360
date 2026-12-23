export type Arret = 'bas' | 'milieu' | 'haut';
/** Part de la hauteur disponible occupée par le panneau à chaque arrêt. */
export const ARRETS: Record<Arret, number> = { bas: 0.3, milieu: 0.6, haut: 1 };

/** Arrêt où se pose le panneau quand on le lâche. Vitesse en px/ms, positive vers le haut. */
export function arretVoisin(part: number, vitesse = 0): Arret {
  const ordre: Arret[] = ['bas', 'milieu', 'haut'];
  if (vitesse > 0.4) return ordre.find((a) => ARRETS[a] > part + 0.02) ?? 'haut';
  if (vitesse < -0.4) return [...ordre].reverse().find((a) => ARRETS[a] < part - 0.02) ?? 'bas';
  return ordre.reduce((m, a) => (Math.abs(ARRETS[a] - part) < Math.abs(ARRETS[m] - part) ? a : m));
}
