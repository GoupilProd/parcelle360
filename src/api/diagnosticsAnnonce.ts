import { getJson, qs } from './http';
import { diagnosticUnique, lireDiagnostic, type Diagnostic } from '../geo/diagnosticAnnonce';
import { bbox } from '../geo/geometry';
import { pointInGeometry } from './calques';
import type { Parcel } from './cadastre';

const champs = ['numero_dpe','numero_voie_ban','code_insee_ban','_geopoint','type_batiment',
  'surface_habitable_logement','conso_5_usages_par_m2_ep','emission_ges_5_usages_par_m2',
  'date_etablissement_dpe','etiquette_dpe','etiquette_ges'];

// Lecture bornée, sans transmettre la description ni les critères.
export async function diagnosticsAnnonce(code: string) {
  const size=2000;
  const endpoint='https://data.ademe.fr/data-fair/api/v1/datasets/dpe03existant/lines';
  let url=endpoint+'?'+qs({
    code_insee_ban_eq:code,type_batiment_eq:'maison',select:champs.join(','),
    sort:'-date_etablissement_dpe',size,
  });
  const unique=new Map<string,Diagnostic>();
  let lus=0, partiel=true;
  const pages=new Set<string>();
  for(let i=0;i<5 && !pages.has(url);i++){
    pages.add(url);
    try {
      const data=await getJson<{results:Record<string,unknown>[];total?:number;next?:string}>(url,12000);
      if(!Array.isArray(data.results)) throw new Error('Données ADEME illisibles');
      lus+=data.results.length;
      for(const row of data.results){
        const d=lireDiagnostic(row,code);
        if(d) unique.set(d.id,d);
      }
      if(!data.next){
        partiel=data.total==null ? data.results.length>=size : lus<data.total;
        break;
      }
      if(!data.results.length || !data.next.startsWith(endpoint+'?')) break;
      url=data.next;
    } catch(e) { if(!i) throw e; break; }
  }
  return {liste:[...unique.values()],partiel};
}

export function associer(liste: Diagnostic[], parcelles: Parcel[], date?: string | null) {
  const groups = new Map<string, Diagnostic[]>();
  // Index spatial par cellules. Le contour réel reste la vérification finale.
  const index=new Map<string,Parcel[]>(), larges:Parcel[]=[];
  const cell=(x:number)=>Math.floor(x*500);
  for(const p of parcelles){
    const [w,s,e,n]=bbox(p.geometry).map(cell);
    if((e-w+1)*(n-s+1)>100){larges.push(p);continue;}
    for(let x=w;x<=e;x++) for(let y=s;y<=n;y++){
      const key=x+','+y;
      const bucket=index.get(key)??[];
      bucket.push(p);
      index.set(key,bucket);
    }
  }
  for (const d of liste) {
    const bucket=index.get(d.point.map(cell).join(','))??[];
    const matches = bucket.concat(larges).filter(p => pointInGeometry(d.point, p.geometry));
    if (matches.length !== 1) continue;
    const id = matches[0].idu;
    const rows = groups.get(id) ?? [];
    rows.push(d);
    groups.set(id, rows);
  }
  return new Map([...groups].map(([id,rows]) => [id, diagnosticUnique(rows, date)] as const));
}
