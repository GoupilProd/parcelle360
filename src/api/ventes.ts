// Ventes immobilières (DVF, DGFiP) : fichiers officiels par commune publiés sur data.gouv.fr,
// lus directement par le téléphone. Aucun serveur intermédiaire.
import { ApiError, getJson, getTexte } from './http';
import type { LngLat } from '../geo/geometry';
import { communesDesSections, derniereDate, horsDvf, lignesAutour, regrouper, statistiques, type Stats, type TypeBien, type Vente } from '../geo/dvf';

export type { StatType, TypeBien, Vente } from '../geo/dvf';

// Encore utilisé pour savoir si la vue de rue Google est activée.
export const SERVER_URL = 'https://parcelle360-api.digidix44600.workers.dev';
const FICHIERS = 'https://files.data.gouv.fr/geo-dvf/latest/csv';

export type VentesResult = {
  rayon: number;
  nombre: number;
  stats: Stats;
  ventes: Vente[];
  /** Date de la dernière vente présente dans les fichiers les plus récents. */
  jusquau: string | null;
  /** Première année lue. Dans une très grande ville, les plus anciennes ne sont chargées qu'à la demande. */
  depuis: number;
  anneesNonLues: number;
  /** complete=false : au moins un fichier n'a pas pu être lu, ou une commune n'est pas couverte. */
  couverture: { complete: boolean; communesHorsDvf: string[] };
};

// Fichiers gardés en mémoire le temps de la session : changer de rayon ou de parcelle ne retélécharge rien.
const memoire = new Map<string, Promise<string | null>>();
const MAX_FICHIERS = 14;
const LEGER = 0.8e6, LOURD = 3e6; // octets

type Cache = { lire(nom: string): Promise<{ texte: string; recent: boolean } | null>; ecrire(nom: string, texte: string): Promise<void> };
let cache: Cache | null = null;
export function brancherCache(c: Cache) { cache = c; }

async function telecharger(url: string, nom: string): Promise<string> {
  const garde = await cache?.lire(nom).catch(() => null);
  if (garde?.recent) return garde.texte;
  try {
    const texte = await getTexte(url, 60000);
    if (texte.startsWith('id_mutation')) cache?.ecrire(nom, texte).catch(() => {});
    return texte;
  } catch (e) {
    // Hors connexion, un ancien fichier vaut mieux que rien : sa date reste affichée.
    if (garde && !(e instanceof ApiError && e.status === 404)) return garde.texte;
    throw e;
  }
}

/** null : aucun fichier publié pour cette commune cette année-là (404), différent d'une panne. */
function fichier(insee: string, annee: number): Promise<string | null> {
  const dep = insee.startsWith('97') ? insee.slice(0, 3) : insee.slice(0, 2);
  const url = `${FICHIERS}/${annee}/communes/${dep}/${insee}.csv`;
  const connu = memoire.get(url);
  if (connu) { memoire.delete(url); memoire.set(url, connu); return connu; }
  const p = telecharger(url, `${annee}-${insee}.csv`).catch((e) => {
    if (e instanceof ApiError && e.status === 404) return null;
    memoire.delete(url);
    throw e;
  });
  memoire.set(url, p);
  while (memoire.size > MAX_FICHIERS) memoire.delete(memoire.keys().next().value!);
  return p;
}

async function communesAutour([lon, lat]: LngLat, rayon: number): Promise<string[]> {
  const cercle = Array.from({ length: 17 }, (_, i) => {
    const a = (i % 16) * (Math.PI / 8);
    return [lon + (rayon * Math.cos(a)) / (111320 * Math.cos((lat * Math.PI) / 180)), lat + (rayon * Math.sin(a)) / 110540];
  });
  const geom = JSON.stringify({ type: 'Polygon', coordinates: [cercle] });
  const data = await getJson<{ features?: { properties?: Record<string, unknown> }[] }>(
    `https://apicarto.ign.fr/api/cadastre/division?geom=${encodeURIComponent(geom)}`, 20000);
  const communes = communesDesSections(data.features ?? []);
  if (!communes.length) throw new ApiError('Commune non déterminée');
  return communes;
}

export async function ventesAutour(point: LngLat, rayon = 500, depuis?: number, toutesAnnees = false): Promise<VentesResult> {
  const fin = new Date().getFullYear(), debut = depuis ?? fin - 5;
  const r = Math.min(1500, Math.max(50, rayon));
  const communes = await communesAutour(point, r);
  const couvertes = communes.filter((c) => !horsDvf(c));
  if (!couvertes.length) throw new ApiError('Ventes non publiées en Alsace-Moselle et à Mayotte');
  const annees = Array.from({ length: fin - debut + 1 }, (_, i) => fin - i); // la plus récente d'abord
  const textes: string[] = [];
  let pannes = 0, octets = 0, n = 0;
  const charger = async (liste: number[]) => {
    for (const l of await Promise.allSettled(liste.flatMap((a) => couvertes.map((c) => fichier(c, a))))) {
      if (l.status === 'rejected') pannes++;
      else if (l.value != null) { textes.push(l.value); octets += l.value.length; }
    }
    n += liste.length;
  };
  await charger(annees.slice(0, 2));
  // Petites communes : tout d'un coup. Grandes villes : année par année, et on s'arrête si c'est lourd.
  if (toutesAnnees || octets < LEGER) await charger(annees.slice(n));
  else while (n < annees.length && octets < LOURD) await charger([annees[n]]);
  // Aucun fichier lisible : indisponible, et surtout pas « zéro vente ».
  if (!textes.length) throw new ApiError('Fichiers des ventes indisponibles pour ce secteur');
  const lignes = [];
  for (const t of textes) {
    lignes.push(...lignesAutour(t, point, r));
    await new Promise((ok) => setTimeout(ok, 0)); // laisse l'écran répondre entre deux fichiers
  }
  const ventes = regrouper(lignes, point);
  return {
    rayon: r, nombre: ventes.length, stats: statistiques(ventes), ventes, jusquau: derniereDate(textes.slice(0, couvertes.length)),
    depuis: annees[n - 1], anneesNonLues: annees.length - n,
    couverture: { complete: pannes === 0 && couvertes.length === communes.length, communesHorsDvf: communes.filter(horsDvf) },
  };
}

export const TYPE_LABEL: Record<TypeBien, string> = {
  maison: 'Maison',
  appartement: 'Appartement',
  terrain: 'Terrain',
  local: 'Local commercial',
  autre: 'Autre',
};

export function formatEuros(v: number | null | undefined): string {
  if (v == null) return '—';
  if (v >= 1_000_000) return `${(v / 1_000_000).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} M€`;
  return `${Math.round(v).toLocaleString('fr-FR')} €`;
}
