import { getJson, qs } from './http';
import { lireDiagnostic, type Diagnostic } from '../geo/diagnosticAnnonce';
import { pointInGeometry } from './calques';
import type { Parcel } from './cadastre';

const champs = ['numero_dpe','numero_voie_ban','code_insee_ban','_geopoint','type_batiment',
  'surface_habitable_logement','conso_5_usages_par_m2_ep','emission_ges_5_usages_par_m2',
  'date_etablissement_dpe','etiquette_dpe','etiquette_ges'];

// Une requête par commune, sans transmettre les critères ou le texte de l’annonce.
export async function diagnosticsAnnonce(code: string) {
  const size = 2000;
  const data = await getJson<{results: Record<string,unknown>[]; total?: number; next?: string}>(
    'https://data.ademe.fr/data-fair/api/v1/datasets/dpe03existant/lines?' + qs({
      code_insee_ban_eq: code, type_batiment_eq: 'maison', select: champs.join(','),
      sort: '-date_etablissement_dpe', size,
    }), 12000);
  if (!Array.isArray(data.results)) throw new Error('Données ADEME illisibles');
  const liste = data.results.map(row => lireDiagnostic(row, code)).filter((d): d is Diagnostic => !!d);
  return { liste, partiel: !!data.next || (data.total ?? Infinity) > data.results.length };
}

export function associer(liste: Diagnostic[], parcelles: Parcel[]) {
  const parParcelle = new Map<string, Diagnostic | null>();
  for (const d of liste) {
    const matches = parcelles.filter(p => pointInGeometry(d.point, p.geometry));
    if (matches.length !== 1) continue;
    const id = matches[0].idu;
    // Plusieurs diagnostics distincts : aucun choix opportuniste parmi eux.
    if (!parParcelle.has(id)) parParcelle.set(id,d);
    else if (parParcelle.get(id)?.id !== d.id) parParcelle.set(id,null);
  }
  return parParcelle;
}
