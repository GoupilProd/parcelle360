import { lireAnnonce, isolerTexteAnnonce, TITRE_RECOMMANDATION, type Annonce } from '../geo/annonceIndices';
import { fabriquerScriptLecture } from '../geo/annoncePageScript';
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
  suggestionsIgnorees?: boolean;
};
export type AnnonceLue = Annonce & {
  centre: LngLat | null;
  source: 'texte';
  texte: string;
  pageUrl: string;
  partial: boolean;
  suggestionsIgnorees: boolean;
};

export function interpreterPage(p: PageLue): AnnonceLue {
  if (p.scope !== 'main' && p.scope !== 'title') throw new Error('Lecture non ciblée refusée');
  if (typeof p.title !== 'string' || !p.title.trim() || typeof p.text !== 'string' || p.title.length > 350 || p.text.length > 10000) {
    throw new Error('Lecture invalide');
  }
  // Même si un titre annexe échappe à la structure DOM, couper au niveau texte.
  const isolation = isolerTexteAnnonce([p.title,p.scope === 'main' ? p.text : ''].join('\n'));
  const texte = isolation.texte;
  const a = lireAnnonce(texte);
  const adresseAttribuee = /^(?:adresse du bien|adresse du logement|adresse de la maison|adresse du terrain)\s*:/im.test(texte);
  return { ...a, adresse: adresseAttribuee ? a.adresse : null, centre: null, source: 'texte', texte,
    pageUrl: typeof p.pageUrl === 'string' ? p.pageUrl : '',
    partial: p.partial === true || p.scope === 'title',
    suggestionsIgnorees: p.suggestionsIgnorees === true || isolation.suggestionsIgnorees };
}
