// Assistant foncier : relit les données publiques d'une parcelle et en tire des phrases simples.
// Rien n'est inventé : chaque phrase s'appuie sur une donnée chargée, sinon on le dit.
import { parcelLabel, type Parcel } from '../api/cadastre';
import { ZONE_TYPE_LABEL } from '../api/urbanisme';
import { formatEuros, type Vente } from '../api/ventes';
import type { ParcelData } from '../state/useParcelData';
import { computePotentiel, defaultCes, type Potentiel } from './potentiel';
import { formatM2 } from './geometry';

export type Question = 'resume' | 'vigilance' | 'prix' | 'construire' | 'dpe';

export const QUESTIONS: { id: Question; label: string }[] = [
  { id: 'resume', label: 'Résumer la parcelle' },
  { id: 'vigilance', label: "Points de vigilance avant d'acheter" },
  { id: 'construire', label: 'Que peut-on construire ici ?' },
  { id: 'prix', label: 'Comprendre les prix du secteur' },
  { id: 'dpe', label: 'Interpréter les DPE des logements' },
];

export type Reponse = { lignes: string[]; alertes: string[]; sources: string[] };

const m2 = (v: number) => formatM2(v);

export function potentielDe(parcel: Parcel, data: ParcelData | null, ces?: number): Potentiel | null {
  if (!data || data.buildings.status !== 'ok') return null;
  const zoning = data.zoning.status === 'ok' ? data.zoning.data : null;
  const terrain = parcel.contenance ?? data.computedAreaM2;
  const bati = data.buildings.data.reduce((s, b) => s + b.areaInParcelM2, 0);
  return computePotentiel(terrain, bati, ces ?? defaultCes(zoning), zoning);
}

function zoneTexte(data: ParcelData): string | null {
  if (data.zoning.status !== 'ok') return null;
  const z = data.zoning.data;
  if (z.status === 'zone') return `zone ${z.libelle ?? '?'}${z.type ? ` (${ZONE_TYPE_LABEL[z.type].toLowerCase()})` : ''}`;
  if (z.status === 'rnu') return 'commune sans PLU, au règlement national d\'urbanisme';
  return null;
}

export function repondre(q: Question, parcel: Parcel, data: ParcelData | null): Reponse {
  if (!data) return { lignes: ['Les données de la parcelle sont en cours de chargement.'], alertes: [], sources: [] };
  switch (q) {
    case 'resume':
      return resume(parcel, data);
    case 'vigilance':
      return vigilance(parcel, data);
    case 'construire':
      return construire(parcel, data);
    case 'prix':
      return prix(data);
    case 'dpe':
      return dpe(data);
  }
}

function resume(parcel: Parcel, data: ParcelData): Reponse {
  const l: string[] = [];
  const terrain = parcel.contenance ?? data.computedAreaM2;
  const adr = data.address.status === 'ok' && data.address.data ? data.address.data.label : null;
  l.push(
    `La parcelle ${parcelLabel(parcel)} à ${parcel.communeName}${adr ? ` (adresse la plus proche : ${adr})` : ''} fait ${m2(terrain)}${
      parcel.contenance ? '' : ' (surface mesurée sur le plan)'
    }.`,
  );
  if (data.buildings.status === 'ok') {
    const b = data.buildings.data;
    const bati = b.reduce((s, x) => s + x.areaInParcelM2, 0);
    if (!b.length) l.push("Aucun bâtiment n'y est recensé : c'est un terrain nu d'après la BD TOPO.");
    else {
      const maxH = b.reduce((m, x) => Math.max(m, x.heightM ?? 0), 0);
      l.push(
        `${b.length} bâtiment${b.length > 1 ? 's' : ''} pour ${m2(bati)} au sol (${Math.round((bati / terrain) * 100)} % du terrain)${
          maxH ? `, jusqu'à ${Math.round(maxH)} m de haut` : ''
        }.`,
      );
    }
  }
  const z = zoneTexte(data);
  if (z) l.push(`Urbanisme : ${z}.`);
  if (data.risks.status === 'ok') {
    const notables = data.risks.data.items.filter((i) => i.tone === 'high' || i.tone === 'mid');
    l.push(
      notables.length
        ? `Risques à noter : ${notables.map((i) => `${i.name.toLowerCase()} (${i.level.toLowerCase()})`).join(', ')}.`
        : 'Aucun risque moyen ou important recensé à l\'adresse.',
    );
  }
  if (data.ventes.status === 'ok') {
    const last = derniereVenteParcelle(parcel, data.ventes.data.ventes);
    if (last) l.push(`Dernière vente de cette parcelle : ${formatEuros(last.valeur)} en ${last.date.slice(0, 4)}.`);
  }
  if (data.dpe.status === 'ok' && data.dpe.data[0]) {
    l.push(`DPE le plus récent à l'adresse : classe ${data.dpe.data[0].energy}.`);
  }
  return { lignes: l, alertes: [], sources: ['Cadastre', 'BD TOPO', 'GPU', 'Géorisques', 'DVF', 'ADEME'] };
}

function vigilance(parcel: Parcel, data: ParcelData): Reponse {
  const a: string[] = [];
  const l: string[] = [];
  if (data.zoning.status === 'ok') {
    const z = data.zoning.data;
    if (z.type === 'A' || z.type === 'N')
      a.push(`Zone ${z.type === 'A' ? 'agricole' : 'naturelle'} : construire du neuf y est en principe très limité. Ne comptez pas sur un terrain à bâtir.`);
    if (z.type === 'AU') a.push("Zone à urbaniser : la constructibilité peut dépendre d'un projet d'ensemble ou d'équipements à venir.");
    if (z.status === 'inconnu') a.push("Aucun zonage publié sur le Géoportail de l'urbanisme : demandez le document en mairie.");
  } else l.push("Le zonage n'a pas pu être chargé.");
  if (data.risks.status === 'ok') {
    for (const r of data.risks.data.items) {
      if (r.tone === 'high') a.push(`${r.name} : niveau important. Lisez l'état des risques et regardez les éventuels sinistres passés.`);
      else if (r.tone === 'mid') {
        if (/argile/i.test(r.name)) a.push('Sol argileux (retrait-gonflement moyen) : une étude de sol est obligatoire pour vendre un terrain à bâtir et utile avant des travaux.');
        else a.push(`${r.name} : niveau moyen à l'adresse.`);
      }
      if (/inond/i.test(r.name) && r.tone !== 'info') a.push("Zone inondable : vérifiez le plan de prévention (PPRI) et l'assurance.");
    }
  } else l.push('Les risques n\'ont pas pu être chargés.');
  if (data.dpe.status === 'ok') {
    const bad = data.dpe.data.filter((d) => d.energy === 'F' || d.energy === 'G');
    if (bad.length)
      a.push(
        `DPE classé ${bad.map((d) => d.energy).join(', ')} à l'adresse : logement « passoire », la location est ou sera interdite (G depuis 2025, F en 2028) sans travaux.`,
      );
  }
  if (data.permis.status === 'ok') {
    const ici = data.permis.data.filter((p) => p.surSameParcel);
    if (ici.length) l.push(`${ici.length} autorisation${ici.length > 1 ? 's' : ''} d'urbanisme déjà accordée${ici.length > 1 ? 's' : ''} sur cette parcelle : demandez les plans et la conformité des travaux.`);
    const gros = data.permis.data.filter((p) => !p.surSameParcel && p.logements >= 10);
    if (gros.length) l.push(`Projet${gros.length > 1 ? 's' : ''} de ${gros.map((p) => p.logements).join(', ')} logements autorisé${gros.length > 1 ? 's' : ''} dans le secteur : le voisinage peut changer.`);
  }
  if (data.buildings.status === 'ok' && parcel.contenance) {
    const diff = Math.abs(data.computedAreaM2 - parcel.contenance) / parcel.contenance;
    if (diff > 0.1) l.push(`La surface cadastrale (${m2(parcel.contenance)}) et celle mesurée sur le plan (${m2(data.computedAreaM2)}) diffèrent de plus de 10 % : seul un géomètre fait foi.`);
  }
  if (!a.length) l.unshift('Rien d\'alarmant dans les données publiques chargées.');
  l.push('À demander au vendeur ou au notaire : titre de propriété, servitudes, diagnostics, certificat d\'urbanisme.');
  return { lignes: l, alertes: a, sources: ['GPU', 'Géorisques', 'ADEME', 'Sitadel', 'Cadastre'] };
}

function construire(parcel: Parcel, data: ParcelData): Reponse {
  const p = potentielDe(parcel, data);
  if (!p) return { lignes: ['Les bâtiments de la parcelle ne sont pas encore chargés.'], alertes: [], sources: [] };
  const l: string[] = [p.explication];
  if (p.level === 'Nul') l.push("D'après cette hypothèse, il ne reste pas de surface au sol significative à construire.");
  else
    l.push(
      `Il resterait environ ${m2(p.empriseRestanteM2)} d'emprise au sol constructible (potentiel ${p.level.toLowerCase()}), sur ${m2(p.libreM2)} encore libres.`,
    );
  if (p.empriseRestanteM2 >= 80 && p.terrainM2 >= 500)
    l.push('Le terrain semble assez grand pour étudier une division : essayez le simulateur « Diviser » de la fiche.');
  l.push(
    'Le vrai taux d\'emprise, les hauteurs, les reculs et le stationnement sont dans le règlement de la zone : seul un certificat d\'urbanisme opérationnel engage la mairie.',
  );
  return { lignes: l, alertes: [], sources: ['Cadastre', 'BD TOPO', 'GPU'] };
}

function prix(data: ParcelData): Reponse {
  if (data.ventes.status !== 'ok') return { lignes: ['Les ventes du secteur ne sont pas encore chargées.'], alertes: [], sources: [] };
  const r = data.ventes.data;
  const l: string[] = [`${r.nombre} ventes enregistrées à moins de ${r.rayon} m depuis 5 ans.`];
  for (const t of ['maison', 'appartement', 'terrain'] as const) {
    const s = r.stats[t];
    if (!s) continue;
    const years = Object.entries(s.parAnnee).filter(([, v]) => v.nombre >= 3).sort(([a], [b]) => a.localeCompare(b));
    let tendance = '';
    if (years.length >= 2) {
      const first = years[0][1].medianeM2;
      const last = years[years.length - 1][1].medianeM2;
      const pct = Math.round(((last - first) / first) * 100);
      tendance = ` Entre ${years[0][0]} et ${years[years.length - 1][0]}, la médiane a ${pct >= 0 ? 'augmenté' : 'baissé'} de ${Math.abs(pct)} %.`;
    }
    const nom = t === 'maison' ? 'maisons' : t === 'appartement' ? 'appartements' : 'terrains';
    l.push(
      `${nom[0].toUpperCase()}${nom.slice(1)} : ${s.medianeM2.toLocaleString('fr-FR')} €/m² en médiane (${s.nombre} ventes), la moitié entre ${s.bas.toLocaleString('fr-FR')} et ${s.haut.toLocaleString('fr-FR')} €/m².${tendance}`,
    );
  }
  l.push("Ce sont des prix de vente réels, enregistrés par les notaires. L'état du bien, l'étage ou les travaux expliquent souvent les écarts.");
  return { lignes: l, alertes: [], sources: ['DVF (DGFiP)'] };
}

function dpe(data: ParcelData): Reponse {
  if (data.dpe.status !== 'ok') return { lignes: ['Les DPE ne sont pas encore chargés.'], alertes: [], sources: [] };
  const list = data.dpe.data;
  if (!list.length) return { lignes: ["Aucun DPE établi depuis juillet 2021 n'est enregistré à cette adresse."], alertes: [], sources: ['ADEME'] };
  const l: string[] = [`${list.length} DPE trouvé${list.length > 1 ? 's' : ''} à l'adresse ou juste à côté.`];
  const a: string[] = [];
  const d = list[0];
  l.push(
    `Le plus récent : classe ${d.energy} (énergie) et ${d.ges} (climat)${d.kwh != null ? `, ${d.kwh} kWh/m²/an` : ''}${d.year ? `, logement construit en ${d.year}` : ''}.`,
  );
  const classes = list.map((x) => x.energy);
  if (classes.some((c) => c === 'G')) a.push('Classe G : location interdite depuis 2025 pour les nouveaux baux, sauf travaux.');
  if (classes.some((c) => c === 'F')) a.push('Classe F : location interdite à partir de 2028, sauf travaux.');
  if (classes.some((c) => c === 'E')) l.push('Classe E : location interdite à partir de 2034, sauf travaux.');
  if (classes.every((c) => 'ABCD'.includes(c))) l.push('Classes A à D : pas de restriction de location prévue.');
  l.push('Un DPE concerne un logement précis : dans un immeuble, chaque appartement a le sien.');
  return { lignes: l, alertes: a, sources: ['ADEME'] };
}

function derniereVenteParcelle(parcel: Parcel, ventes: Vente[]): Vente | null {
  const mine = ventes.filter((v) => v.parcelles.includes(parcel.idu)).sort((a, b) => b.date.localeCompare(a.date));
  return mine[0] ?? null;
}
