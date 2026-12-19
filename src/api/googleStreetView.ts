// Seule la configuration non sensible est lue. La clé Maps Embed, restreinte
// au domaine hôte et à l'API Embed, est configurée sur le serveur, pas dans l'APK.
import { getJson } from './http';
import { SERVER_URL } from './ventes';
import { googlePreviewUrl, type StreetPreviewProvider } from '../geo/streetView';
import type { LngLat } from '../geo/geometry';

let configuration: { until: number; promise: Promise<boolean> } | null = null;
export function googlePreviewEnabled(): Promise<boolean> {
  if (configuration && configuration.until > Date.now()) return configuration.promise;
  const promise = getJson<{ enabled?: unknown }>(SERVER_URL + '/v1/street-view/config', 2500)
    .then(data => data.enabled === true)
    .catch(() => false);
  configuration = { until: Date.now() + 60_000, promise };
  return promise;
}

export function panoramaUrl(point: LngLat): string | null {
  return googlePreviewUrl(SERVER_URL, point);
}

export async function preferredPreviewProvider(): Promise<StreetPreviewProvider> {
  return (await googlePreviewEnabled()) ? 'google' : 'panoramax';
}
