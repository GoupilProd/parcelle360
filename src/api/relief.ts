// Calcul altimétrique de la Géoplateforme IGN (RGE ALTI).
// https://cartes.gouv.fr/aide/fr/guides-utilisateur/utiliser-les-services-de-la-geoplateforme/calcul-altimetrique/
import type { LngLat } from '../geo/geometry';
import { analyseRelief, parseElevations, type Relief, type ReliefPlan } from '../geo/relief';

const URL = 'https://data.geopf.fr/altimetrie/1.0/calcul/alti/rest/elevation.json';

export async function fetchAltitudes(points: LngLat[], signal?: AbortSignal): Promise<(number | null)[]> {
  const ctrl = new AbortController();
  const abort = () => ctrl.abort();
  if (signal?.aborted) abort();
  signal?.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(abort, 18000);
  try {
    const response = await fetch(URL, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        lon: points.map(p => p[0].toFixed(8)).join('|'),
        lat: points.map(p => p[1].toFixed(8)).join('|'),
        resource: 'ign_rge_alti_wld', delimiter: '|', indent: 'false', measures: 'false', zonly: 'true',
      }),
      signal: ctrl.signal,
    });
    if (!response.ok) throw new Error('Le service altimétrique IGN n’est pas disponible.');
    return parseElevations(await response.json(), points.length);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

export async function fetchRelief(plan: ReliefPlan, signal?: AbortSignal): Promise<Relief> {
  return analyseRelief(plan, await fetchAltitudes(plan.points, signal));
}
