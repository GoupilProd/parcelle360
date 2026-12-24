import { lireAnnonce, isolerTexteAnnonce, TITRE_RECOMMANDATION, type Annonce } from '../geo/annonceIndices';
import { fabriquerScriptLecture } from '../geo/annoncePageScript';
import { suggererHabitable } from '../geo/indicesSurface';
import type { LngLat } from '../geo/geometry';

export function scriptLecture(requestId: string): string {
  return fabriquerScriptLecture(TITRE_RECOMMANDATION.source, requestId);
}

export type PageLue = {
  title?: string;
  text?: string;
  error?: string;
  requestId?: string;
  pageUrl?: string;
  scope?: 'main' | 'title';
  partial?: boolean;
  replie?: boolean;
  suggestionsIgnorees?: boolean;
};
export type AnnonceLue = Annonce & {
  centre: LngLat | null;
  source: 'page';
  pageUrl: string;
  partial: boolean;
  replie: boolean;
  suggestionsIgnorees: boolean;
};

export function interpreterPage(p: PageLue): AnnonceLue {
  if (p.scope !== 'main' && p.scope !== 'title') throw new Error('Lecture non ciblée refusée');
  if (typeof p.title !== 'string' || !p.title.trim() || typeof p.text !== 'string' || p.title.length > 350 || p.text.length > 6000) {
    throw new Error('Lecture invalide');
  }
  // Même si un titre annexe échappe à la structure DOM, couper au niveau texte.
  const isolation = isolerTexteAnnonce([p.title,p.scope === 'main' ? p.text : ''].join('\n'));
  // Le titre et les fragments servent à ce seul calcul. Ni texte ni adresse ne sont renvoyés à l'écran, gardés ou envoyés.
  const a = lireAnnonce(isolation.texte);
  const possible = suggererHabitable(isolerTexteAnnonce(p.title).texte, a)?.valeur ?? null;
  return { ...a, adresse: null, habitablePossible: possible === a.terrain ? null : possible, centre: null, source: 'page',
    pageUrl: typeof p.pageUrl === 'string' ? p.pageUrl : '',
    partial: p.partial === true || p.scope === 'title',
    replie: p.replie === true,
    suggestionsIgnorees: p.suggestionsIgnorees === true || isolation.suggestionsIgnorees };
}
