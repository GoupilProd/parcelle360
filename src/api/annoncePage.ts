import { lireAnnonce, type Annonce } from './annonce';
import type { LngLat } from '../geo/geometry';

export const SCRIPT_LECTURE = `
(function () {
  try {
    var body = (document.body && document.body.innerText) || '';
    window.ReactNativeWebView.postMessage(JSON.stringify({
      title: document.title,
      text: body.slice(0, 15000)
    }));
  } catch (e) {
    window.ReactNativeWebView.postMessage(JSON.stringify({ error: String(e) }));
  }
})(); true;`;

export type PageLue = { title?: string; text?: string; error?: string };
export type AnnonceLue = Annonce & { centre: LngLat | null; source: 'texte'; texte: string };

export function interpreterPage(p: PageLue): AnnonceLue {
  const texte = [p.title ?? '', p.text ?? ''].join('\n').slice(0, 15000);
  const a = lireAnnonce(texte);
  const adresseAttribuee = /^(?:adresse du bien|adresse du logement|adresse de la maison|adresse du terrain)\s*:/im.test(texte);
  return { ...a, adresse: adresseAttribuee ? a.adresse : null, centre: null, source: 'texte', texte };
}
