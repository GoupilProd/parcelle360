import type { Candidate } from '../api/annonce';

export function concordants(c: Pick<Candidate,'criteres'>) {
  const checked = c.criteres.filter(k => k.etat !== 'inconnu');
  const ok = checked.filter(k => k.etat === 'proche').length;
  return { ok, total:checked.length, fraction:checked.length ? ok / checked.length : null };
}

export function autreIndice(length:number, current:number, preferred:number) {
  if(length < 2) return -1;
  return preferred >= 0 && preferred < length && preferred !== current ? preferred : (current+1)%length;
}

export function surface(v:number|null|undefined) {
  return v == null || !Number.isFinite(v) ? '—' : v.toLocaleString('fr-FR',{maximumFractionDigits:1}) + ' m²';
}

// Les égalités portent sur toutes les pistes examinées, y compris au-delà de
// la limite d’affichage. La référence cadastrale ne sert qu’à stabiliser l’ordre.
export function avecEgalites<T extends {score:number}>(liste:T[]) {
  const tailles = new Map<number,number>();
  for (const {score} of liste) tailles.set(score,(tailles.get(score) ?? 0)+1);
  return liste.map(item=>({...item,exAequo:tailles.get(item.score) ?? 1}));
}
