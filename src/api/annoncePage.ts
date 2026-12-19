// Lecture de la page d'annonce que la personne a ouverte dans l'appli (fenêtre de navigation intégrée).
// Un petit script lit la page affichée (titre, description, données structurées) et renvoie le tout à l'appli.
// Rien n'est téléchargé en arrière-plan : seule la page consultée est lue, au moment où on touche le bouton.
import { lireAnnonce, type Annonce, type TypeAnnonce } from './annonce';
import type { LngLat } from '../geo/geometry';

/** Script injecté dans la page : renvoie titre, méta, JSON-LD, données Next.js et texte visible. */
export const SCRIPT_LECTURE = `(function () {
  try {
    var meta = function (n) {
      var el = document.querySelector('meta[property="' + n + '"], meta[name="' + n + '"]');
      return el ? el.getAttribute('content') : null;
    };
    var ld = [];
    document.querySelectorAll('script[type="application/ld+json"]').forEach(function (s) { ld.push(s.textContent || ''); });
    var next = document.getElementById('__NEXT_DATA__');
    var body = (document.body && document.body.innerText) || '';
    window.ReactNativeWebView.postMessage(JSON.stringify({
      url: location.href,
      title: document.title,
      ogTitle: meta('og:title'),
      ogDescription: meta('og:description') || meta('description'),
      ld: ld.slice(0, 5),
      next: next ? (next.textContent || '').slice(0, 1500000) : null,
      text: body.slice(0, 30000)
    }));
  } catch (e) {
    window.ReactNativeWebView.postMessage(JSON.stringify({ error: String(e) }));
  }
})(); true;`;

export type PageLue = {
  url?: string;
  title?: string;
  ogTitle?: string | null;
  ogDescription?: string | null;
  ld?: string[];
  next?: string | null;
  text?: string;
  error?: string;
};

export type AnnonceLue = Annonce & { centre: LngLat | null; source: 'données' | 'texte' };

const nb = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v.replace(/[^\d.,]/g, '').replace(',', '.')) : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** Cherche dans un objet JSON le premier sous-objet qui ressemble à une annonce (attributs + localisation). */
function trouverAnnonce(o: any, depth = 0): any {
  if (!o || typeof o !== 'object' || depth > 8) return null;
  if (Array.isArray(o.attributes) && o.location && typeof o.location === 'object') return o;
  for (const k of Object.keys(o)) {
    const r = trouverAnnonce(o[k], depth + 1);
    if (r) return r;
  }
  return null;
}

function depuisDonnees(next: string): AnnonceLue | null {
  let json: any;
  try {
    json = JSON.parse(next);
  } catch {
    return null;
  }
  const ad = trouverAnnonce(json);
  if (!ad) return null;
  const attr = (key: string) => (ad.attributes as any[]).find((a) => a?.key === key);
  const typeCode = String(attr('real_estate_type')?.value ?? '');
  const typeLabel = String(attr('real_estate_type')?.value_label ?? '').toLowerCase();
  const type: TypeAnnonce | null =
    typeCode === '1' || typeLabel.includes('maison')
      ? 'maison'
      : typeCode === '2' || typeLabel.includes('appartement')
        ? 'appartement'
        : typeCode === '3' || typeLabel.includes('terrain')
          ? 'terrain'
          : null;
  const loc = ad.location ?? {};
  const lat = typeof loc.lat === 'number' ? loc.lat : null;
  const lng = typeof loc.lng === 'number' ? loc.lng : typeof loc.lon === 'number' ? loc.lon : null;
  const prix = Array.isArray(ad.price) ? nb(ad.price[0]) : nb(ad.price);
  return {
    type,
    terrain: nb(attr('land_plot_surface')?.value) && Math.round(nb(attr('land_plot_surface')?.value)!),
    habitable: nb(attr('square')?.value) && Math.round(nb(attr('square')?.value)!),
    pieces: nb(attr('rooms')?.value),
    prix,
    codePostal: loc.zipcode ? String(loc.zipcode) : null,
    ville: loc.city ? String(loc.city) : loc.city_label ? String(loc.city_label).replace(/\s*\d{5}.*$/, '') : null,
    centre: lat != null && lng != null ? [lng, lat] : null,
    source: 'données',
  };
}

/** Transforme ce que le script a lu en informations d'annonce. */
export function interpreterPage(p: PageLue): AnnonceLue {
  if (p.next) {
    const a = depuisDonnees(p.next);
    if (a && (a.terrain || a.habitable || a.ville)) {
      // Compléter avec le texte si une valeur manque
      if (!a.terrain || !a.type) {
        const t = lireAnnonce([p.ogTitle ?? p.title ?? '', p.ogDescription ?? '', p.text ?? ''].join('\n'));
        return { ...a, type: a.type ?? t.type, terrain: a.terrain ?? t.terrain };
      }
      return a;
    }
  }
  // Sinon : données structurées schema.org, puis texte de la page
  let centre: LngLat | null = null;
  for (const raw of p.ld ?? []) {
    try {
      const j = JSON.parse(raw);
      const geo = (Array.isArray(j) ? j : [j]).map((x: any) => x?.geo ?? x?.address?.geo ?? x?.object?.geo).find(Boolean);
      if (geo && nb(geo.latitude) && nb(geo.longitude)) centre = [Number(geo.longitude), Number(geo.latitude)];
    } catch {
      // JSON-LD illisible
    }
  }
  const texte = [p.ogTitle ?? p.title ?? '', p.ogDescription ?? '', p.text ?? ''].join('\n');
  return { ...lireAnnonce(texte), centre, source: 'texte' };
}
