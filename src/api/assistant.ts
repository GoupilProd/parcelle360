const AI_SERVER_URL = 'https://parcelle360-ia-beta.digidix44600.workers.dev';
import { nettoyerTexte } from '../geo/annonceIndices';
import { searchPlaces, type Place } from './geocode';
import { adresseComplete, memeAdresse } from '../geo/annonceIndices';

/** Seul le texte choisi par l'utilisateur est envoyé, jamais la page ou ses images. */
export class AssistantError extends Error {
  constructor(public status: number) { super('IA indisponible'); }
}

export async function extraitsIA(source: string, code = ''): Promise<string[]> {
  const clean = nettoyerTexte(source);
  // Respecter la limite en octets, même avec des caractères accentués.
  let texte = '', octets = 0;
  for (const c of clean) {
    const n = c.codePointAt(0) ?? 0;
    octets += n < 128 ? 1 : n < 2048 ? 2 : n < 65536 ? 3 : 4;
    if (octets > 6000) break;
    texte += c;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const r = await fetch(`${AI_SERVER_URL}/v1/assistant/annonce`, {
      method: 'POST', headers: {'Content-Type': 'application/json', ...(code ? {Authorization: 'Bearer '+code} : {})},
      body: JSON.stringify({texte}), signal: controller.signal,
    });
    if (!r.ok) throw new AssistantError(r.status);
    const data = await r.json();
    if (!Array.isArray(data.extraits)) return [];
    return data.extraits.filter((e: unknown): e is string =>
      typeof e === 'string' && e.length >= 5 && e.length <= 160 && texte.includes(e)).slice(0, 12);
  } finally {
    clearTimeout(timer);
  }
}

/** Pas d'adresse déduite d'un rapprochement : seule l'adresse complète confirmée est vérifiée. */
export async function verifierAdressePubliee(adresse: string): Promise<Place | null> {
  if (!adresseComplete(adresse)) return null;
  const results = await searchPlaces(adresse, 6);
  const exact = results.filter(p => p.kind === 'address' && memeAdresse(adresse, p.label));
  return exact.length === 1 ? exact[0] : null;
}
