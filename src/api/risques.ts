// Risques naturels et technologiques à l'adresse, via l'API Géorisques (v1),
// service « résultats du rapport de risques » (le même que le rapport du site).
// Doc : https://www.georisques.gouv.fr/doc-api
import { getJson, qs } from './http';
import type { LngLat } from '../geo/geometry';

const BASE = 'https://georisques.gouv.fr/api/v1';

export type RiskItem = { name: string; level: string; tone: 'ok' | 'mid' | 'high' | 'info'; kind: 'naturel' | 'techno' };

export type RiskReport = {
  items: RiskItem[]; // risques présents à l'adresse ou sur la commune
  absent: string[]; // risques recherchés mais non recensés
  reportUrl: string;
};

type Entry = {
  present: boolean;
  libelle: string;
  libelleStatutAdresse: string | null;
  libelleStatutCommune: string | null;
};

type Report = {
  url?: string;
  risquesNaturels?: Record<string, Entry>;
  risquesTechnologiques?: Record<string, Entry>;
};

/** Traduit les statuts Géorisques (« Risque Existant - faible », « Risque non Concerne »…) en libellé court. */
function describe(e: Entry): { level: string; tone: RiskItem['tone'] } {
  const raw = (e.libelleStatutAdresse ?? e.libelleStatutCommune ?? '').toLowerCase();
  const onlyCommune = !e.libelleStatutAdresse || /non connu|non concern/.test(e.libelleStatutAdresse.toLowerCase());
  if (/important|fort|élev|eleve/.test(raw)) return { level: 'Important', tone: 'high' };
  if (/moyen|modér|moder/.test(raw)) return { level: 'Moyen', tone: 'mid' };
  if (/faible/.test(raw)) return { level: onlyCommune ? 'Commune · faible' : 'Faible', tone: 'ok' };
  if (/non concern/.test(raw)) return { level: 'Sur la commune', tone: 'info' };
  if (/non connu/.test(raw)) return { level: 'Sur la commune', tone: 'info' };
  if (/concern|existant/.test(raw)) return { level: onlyCommune ? 'Sur la commune' : 'À l\'adresse', tone: onlyCommune ? 'info' : 'mid' };
  return { level: 'Recensé', tone: 'info' };
}

export async function risksAt(point: LngLat): Promise<RiskReport> {
  const latlon = `${point[0]},${point[1]}`;
  const r = await getJson<Report>(`${BASE}/resultats_rapport_risque?${qs({ latlon })}`, 20000);
  const items: RiskItem[] = [];
  const absent: string[] = [];
  const add = (group: Record<string, Entry> | undefined, kind: RiskItem['kind']) => {
    for (const e of Object.values(group ?? {})) {
      if (!e?.libelle) continue;
      if (!e.present) {
        absent.push(e.libelle);
        continue;
      }
      items.push({ name: e.libelle, kind, ...describe(e) });
    }
  };
  add(r.risquesNaturels, 'naturel');
  add(r.risquesTechnologiques, 'techno');
  const order = { high: 0, mid: 1, ok: 2, info: 3 } as const;
  items.sort((a, b) => order[a.tone] - order[b.tone]);
  return {
    items,
    absent,
    reportUrl:
      r.url ?? `https://www.georisques.gouv.fr/mes-risques/connaitre-les-risques-pres-de-chez-moi/rapport2?lon=${point[0]}&lat=${point[1]}`,
  };
}
