import type { Annonce } from './annonceIndices.ts';
import type { Critere, EtatCritere } from './concordance.ts';

export function repartition(criteres: Critere[]) {
  const n = (e: EtatCritere) => criteres.filter((k) => k.etat === e).length;
  return { ok: n('proche'), differents: n('a_verifier'), inconnus: n('inconnu') };
}

export function resumeCriteres(criteres: Critere[]) {
  const { ok, differents, inconnus } = repartition(criteres);
  if (!ok && !differents) return 'Données insuffisantes';
  const dire = (n: number, mot: string) => (n ? `${n} ${mot}${n > 1 ? 's' : ''}` : null);
  return [dire(ok, 'compatible'), dire(differents, 'différent'), dire(inconnus, 'inconnu')].filter(Boolean).join(', ');
}

type Mesures = {
  terrain: number; bati: number | null; criteres: Critere[];
  logement: { habitable: number | null; dpe: string | null; ges: string | null; kwh: number | null; co2: number | null; dateDpe: string | null } | null;
};
export type Ligne = { nom: string; annonce: string | null; valeur: string | null; etat: EtatCritere };

const nombre = (v: number | null | undefined, unite = '') =>
  v == null || !Number.isFinite(v) ? null : v.toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + unite;
const date = (v: string | null | undefined) => v?.slice(0, 10).split('-').reverse().join('/') || null;

/** Tableau annonce / parcelle. L'état vient des critères calculés, jamais d'une nouvelle comparaison. */
export function lignesComparaison(a: Annonce, c: Mesures): Ligne[] {
  const l = c.logement;
  const lignes: [string, string, string | null, string | null][] = [
    ['Terrain', 'Surface du terrain', nombre(a.terrain, ' m²'), nombre(c.terrain, ' m²')],
    ['Habitable', 'Surface habitable', nombre(a.habitable, ' m²'), nombre(l?.habitable, ' m²')],
    ['Lettre énergie', 'Classe énergie', a.dpe ?? null, l?.dpe ?? null],
    ['Énergie', 'Énergie primaire', nombre(a.kwh), nombre(l?.kwh)],
    ['Lettre climat', 'Classe climat', a.ges ?? null, l?.ges ?? null],
    ['Émissions', 'Émissions', nombre(a.co2), nombre(l?.co2)],
    ['Date du DPE', 'Date du DPE', date(a.dateDpe), date(l?.dateDpe)],
  ];
  return lignes
    .filter(([, , annonce, valeur]) => annonce !== null || valeur !== null)
    .map(([nom, critere, annonce, valeur]) => ({
      nom, annonce, valeur, etat: c.criteres.find((k) => k.nom === critere)?.etat ?? 'inconnu',
    }));
}

/** Phrase de départage : décrit les écarts constatés, sans affirmer que la piste est la bonne. */
export function departage(a: { rang: number; score: number; criteres: Critere[] }, b: { rang: number; score: number; criteres: Critere[] }) {
  if (a.score === b.score) return { titre: 'Rien ne les départage.', detail: 'Ces deux pistes ont le même score. Comparez les photos.' };
  const [mieux, autre] = a.score > b.score ? [a, b] : [b, a];
  const ecarts = autre.criteres
    .filter((k) => k.etat === 'a_verifier' && mieux.criteres.some((m) => m.nom === k.nom && m.etat === 'proche'))
    .map((k) => k.nom.toLowerCase());
  return {
    titre: `La piste ${mieux.rang} colle mieux à l’annonce.`,
    detail: ecarts.length ? `La piste ${autre.rang} s’écarte sur : ${ecarts.join(', ')}.` : 'L’écart est faible. Comparez aussi les photos.',
  };
}
