// Permis de construire et déclarations préalables créant des logements (base Sitadel, SDES),
// via l'API DiDo du service statistique du ministère de la Transition écologique.
// Doc : https://data.statistiques.developpement-durable.gouv.fr/dido/api/v1/apidoc.html
// Les demandes des particuliers ne portent pas de nom : seuls les noms des sociétés sont publiés.
import { getJson, qs } from './http';

const LOGEMENTS = 'https://data.statistiques.developpement-durable.gouv.fr/dido/api/v1/datafiles/8b35affb-55fc-4c1f-915b-7750f974446a/rows';

const COLUMNS = [
  'NUM_DAU',
  'TYPE_DAU',
  'ETAT_DAU',
  'DATE_REELLE_AUTORISATION',
  'ADR_NUM_TER',
  'ADR_LIBVOIE_TER',
  'SEC_CADASTRE1',
  'NUM_CADASTRE1',
  'NB_LGT_TOT_CREES',
  'NB_LGT_IND_CREES',
  'NB_LGT_COL_CREES',
  'SURF_HAB_CREEE',
  'I_EXTENSION',
  'DENOM_DEM',
];

export type Permis = {
  id: string;
  type: 'PC' | 'DP' | string;
  etat: string;
  date: string; // AAAA-MM-JJ
  adresse: string;
  parcelle: string; // section + numéro
  surSameParcel: boolean;
  logements: number;
  individuels: number;
  collectifs: number;
  surface: number | null;
  extension: boolean;
  societe: string | null;
};

const ETATS: Record<number, string> = {
  2: 'Autorisé',
  4: 'Annulé',
  5: 'Travaux commencés',
  6: 'Travaux terminés',
};

type Row = Record<string, any>;

async function rows(filters: Record<string, string>): Promise<Row[]> {
  const data = await getJson<{ data: Row[] }>(
    `${LOGEMENTS}?${qs({ page: 1, pageSize: 50, orderBy: '-DATE_REELLE_AUTORISATION', columns: COLUMNS.join(','), ...filters })}`,
    20000,
  );
  return data.data ?? [];
}

const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();

const cleanSection = (s: unknown) => String(s ?? '').replace(/^0+(?=[A-Z])/i, '').toUpperCase();

/**
 * Permis récents autour d'une parcelle : même section cadastrale, et même rue que l'adresse la plus proche.
 * `rue` est le libellé de la voie (ex. « Rue des Tilleuls »), sans numéro.
 */
export async function permisAutour(codeInsee: string, section: string, numero: string, rue: string | null): Promise<Permis[]> {
  const sec = section.toUpperCase();
  const queries: Promise<Row[]>[] = [rows({ COMM: `eq:${codeInsee}`, SEC_CADASTRE1: `eq:${sec}` })];
  // Les sections d'une lettre sont parfois écrites avec un zéro devant (« 0G »)
  if (sec.length === 1) queries.push(rows({ COMM: `eq:${codeInsee}`, SEC_CADASTRE1: `eq:0${sec}` }));
  if (rue) queries.push(rows({ COMM: `eq:${codeInsee}`, ADR_LIBVOIE_TER: `eq:${norm(rue)}` }));
  const results = await Promise.allSettled(queries);
  if (results.every((r) => r.status === 'rejected')) throw new Error('Sitadel injoignable');

  const seen = new Set<string>();
  const out: Permis[] = [];
  const num = String(Number(numero));
  for (const r of results) {
    if (r.status !== 'fulfilled') continue;
    for (const p of r.value) {
      const id = String(p.NUM_DAU ?? '');
      if (!id || seen.has(id)) continue;
      seen.add(id);
      const psec = cleanSection(p.SEC_CADASTRE1);
      const pnum = p.NUM_CADASTRE1 != null ? String(Number(p.NUM_CADASTRE1)) : '';
      const voie = [p.ADR_NUM_TER, p.ADR_LIBVOIE_TER].filter(Boolean).join(' ');
      out.push({
        id,
        type: String(p.TYPE_DAU ?? ''),
        etat: ETATS[Number(p.ETAT_DAU)] ?? 'Enregistré',
        date: String(p.DATE_REELLE_AUTORISATION ?? ''),
        adresse: voie ? capitalizeWords(voie) : '',
        parcelle: psec ? `${psec} ${pnum}` : '',
        surSameParcel: psec === sec && pnum === num,
        logements: Number(p.NB_LGT_TOT_CREES) || 0,
        individuels: Number(p.NB_LGT_IND_CREES) || 0,
        collectifs: Number(p.NB_LGT_COL_CREES) || 0,
        surface: typeof p.SURF_HAB_CREEE === 'number' && p.SURF_HAB_CREEE > 0 ? Math.round(p.SURF_HAB_CREEE) : null,
        extension: p.I_EXTENSION === true,
        societe: typeof p.DENOM_DEM === 'string' && p.DENOM_DEM.trim() ? capitalizeWords(p.DENOM_DEM) : null,
      });
    }
  }
  out.sort((a, b) => (a.surSameParcel === b.surSameParcel ? b.date.localeCompare(a.date) : a.surSameParcel ? -1 : 1));
  return out.slice(0, 20);
}

function capitalizeWords(s: string): string {
  return s
    .toLowerCase()
    .replace(/(^|[\s'-])(\p{L})/gu, (_, sep: string, c: string) => sep + c.toUpperCase())
    .replace(/\b(De|Du|Des|La|Le|Les|Et|Sur|En|Aux?)\b/g, (w) => w.toLowerCase());
}

export function permisTitre(p: Permis): string {
  const nature = p.type === 'DP' ? 'Déclaration préalable' : 'Permis de construire';
  const lgt =
    p.logements > 1
      ? `${p.logements} logements${p.collectifs ? ' collectifs' : ''}`
      : p.logements === 1
        ? p.extension
          ? 'extension, 1 logement'
          : p.individuels
            ? '1 maison'
            : '1 logement'
        : '';
  return lgt ? `${nature} · ${lgt}` : nature;
}

/** « 12 bis Rue des Tilleuls » → « Rue des Tilleuls » */
export function rueDe(label: string | null | undefined): string | null {
  if (!label) return null;
  const r = label.replace(/^\s*\d+\s*(bis|ter|quater|[a-z])?\b[\s,]*/i, '').trim();
  return r.length >= 4 ? r : null;
}
