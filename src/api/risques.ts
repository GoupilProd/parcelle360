// Risques naturels et technologiques via l'API Géorisques (v1).
// Doc : https://www.georisques.gouv.fr/doc-api
import { getJson, qs } from './http';
import type { LngLat } from '../geo/geometry';

const BASE = 'https://georisques.gouv.fr/api/v1';

export type RiskItem = { name: string; level: string; tone: 'ok' | 'mid' | 'high' | 'info' };

export type RiskReport = {
  items: RiskItem[];
  communeRisks: string[]; // risques recensés sur la commune (GASPAR)
  reportUrl: string;
};

function rgaTone(code: string | number | undefined): RiskItem['tone'] {
  const c = Number(code);
  if (c >= 3) return 'high';
  if (c === 2) return 'mid';
  if (c === 1) return 'ok';
  return 'info';
}

export async function risksAt(point: LngLat, codeInsee: string): Promise<RiskReport> {
  const latlon = `${point[0]},${point[1]}`;
  const reportUrl = `https://www.georisques.gouv.fr/mes-risques/connaitre-les-risques-pres-de-chez-moi/rapport2?form-commune=true&codeInsee=${codeInsee}&lon=${point[0]}&lat=${point[1]}`;

  const [gaspar, rga, radon, seisme] = await Promise.allSettled([
    getJson<{ data?: { risques_detail?: { libelle_risque_long?: string }[] }[] }>(`${BASE}/gaspar/risques?${qs({ latlon })}`),
    getJson<Record<string, any>>(`${BASE}/rga?${qs({ latlon })}`),
    getJson<{ data?: { classe_potentiel?: string | number }[] }>(`${BASE}/radon?${qs({ code_insee: codeInsee })}`),
    getJson<{ data?: { zone_sismicite?: string; code_zone?: string | number }[] }>(`${BASE}/zonage_sismique?${qs({ code_insee: codeInsee })}`),
  ]);

  const items: RiskItem[] = [];

  if (rga.status === 'fulfilled' && rga.value) {
    const v = rga.value;
    const expo: string | undefined = v.exposition ?? v.data?.[0]?.exposition;
    const code = v.codeExposition ?? v.code_exposition ?? v.data?.[0]?.codeExposition;
    if (expo) items.push({ name: 'Retrait-gonflement des argiles', level: expo, tone: rgaTone(code) });
  }
  if (seisme.status === 'fulfilled') {
    const z = seisme.value.data?.[0];
    if (z) {
      const code = Number(z.code_zone ?? String(z.zone_sismicite ?? '').charAt(0));
      items.push({
        name: 'Sismicité',
        level: z.zone_sismicite ?? `Zone ${code}`,
        tone: code >= 4 ? 'high' : code === 3 ? 'mid' : 'ok',
      });
    }
  }
  if (radon.status === 'fulfilled') {
    const c = radon.value.data?.[0]?.classe_potentiel;
    if (c !== undefined) {
      const n = Number(c);
      items.push({ name: 'Radon', level: `Potentiel ${n === 3 ? 'significatif' : n === 2 ? 'faible (facteurs aggravants)' : 'faible'}`, tone: n === 3 ? 'high' : n === 2 ? 'mid' : 'ok' });
    }
  }

  const communeRisks =
    gaspar.status === 'fulfilled'
      ? Array.from(
          new Set(
            (gaspar.value.data ?? [])
              .flatMap((d) => d.risques_detail ?? [])
              .map((r) => r.libelle_risque_long)
              .filter((s): s is string => !!s),
          ),
        )
      : [];

  if (!items.length && !communeRisks.length && [gaspar, rga, radon, seisme].every((r) => r.status === 'rejected')) {
    throw new Error('Géorisques indisponible');
  }
  return { items, communeRisks, reportUrl };
}
