import type { Question } from './analyse';

/** Routage local : ne répond pas à une question sans rapport avec ses données. */
export function questionAssociee(texte: string): Question | null {
  const t = texte.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (/\b(dpe|energie|energetique|passoire|isolation|chauffage)\b/.test(t)) return 'dpe';
  if (/\b(prix|vente|ventes|estimation|valeur|cout|coute|combien|budget)\b/.test(t)) return 'prix';
  if (/\b(construire|construction|constructible|extension|agrandir|division|diviser|plu|urbanisme|permis)\b/.test(t)) return 'construire';
  if (/\b(risque|risques|vigilance|inondation|argile|servitude|servitudes|acheter|achat)\b/.test(t)) return 'vigilance';
  if (/\b(resume|resumer|surface|superficie|parcelle|terrain|batiment|batiments|informations)\b/.test(t)) return 'resume';
  return null;
}
