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
