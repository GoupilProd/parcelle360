// Une observation par nombre suivi d’une unité de surface. Aucun mot libre,
// identifiant, adresse ou prix n’entre dans les paramètres du modèle.
const habitation = /\b(?:maison|villa|pavillon|longere|habitation|demeure|propriete|logement|appartement|plain pied|fermette|bourgeoise|t[1-9]|f[1-9])\b/;
const sol = /\b(?:terrain|parcelle|foncier|jardin)\b/;
const piece = /\b(?:salon|sejour|cuisine|piece de vie|chambre|suite|entree|bureau|salle|veranda|combles|mezzanine|cellier|etage|grenier|dependance|garage|annexe|atelier|terrasse|balcon|abri|piscine|sous sol|cave|hangar|extension|studio|local|grange|carport)\b/;
const norm = (v:string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
export function observations(texte:string) {
  const t=texte.replace(/[\u00a0\u202f]/g,' ');
  const matches=[...t.matchAll(/(?<![\d.,])(\d{1,5}(?:[ .]\d{3})?(?:[,.]\d{1,2})?)\s*m[²2](?![a-z0-9])/gi)];
  return matches.slice(0,60).map((m,i)=>{
    const value=Number(m[1].replace(/[ ]|\.(?=\d{3})/g,'').replace(',','.'));
    const pos=m.index!, end=pos+m[0].length;
    const before=norm(t.slice(Math.max(0,pos-65,i?matches[i-1].index!+matches[i-1][0].length:0),pos));
    const after=norm(t.slice(end,Math.min(end+45,matches[i+1]?.index??t.length)));
    const near=before.split(' ').slice(-4).join(' ');
    const right=after.split(' ').slice(0,3).join(' ');
    const annexe=piece.test(near)||/^(?:de |d )?(?:garage|terrasse|dependance|atelier|cave|salon|sejour|chambre|jardin|piscine|veranda)\b/.test(right);
    const interdit=annexe || /^(?:au sol|utiles?|de plancher|carrez|constructibles?|a amenager)\b/.test(after)
      || /\b(?:emprise|carrez|plancher|potentiel|extension|amenageable|a construire|au sol)\b/.test(before)
      || /(?:\d\s*(?:-|à|et)\s*)$/i.test(t.slice(Math.max(0,pos-14),pos));
    const features=[
      i===0, i===1, matches.length===1, pos<50, pos<150,
      value<30,value<50,value<80,value>=100,value>=150,value>=200,value>=300,value>=500,value>=1000,
      !Number.isInteger(value),habitation.test(before),habitation.test(near),
      /\bpieces?\b/.test(before),/\bsuperficie|\bsurface\b/.test(before),
      /\bhabitables?\b/.test(near),/^habitables?\b/.test(after),/^(?:de )?(?:surface|superficie) habitable/.test(after),
      sol.test(before),sol.test(near),/^(?:de |d un )?(?:terrain|parcelle)\b/.test(after),
      /^sur\b/.test(after),/\b(?:sur|edifiee|implantee)\b/.test(before),
      piece.test(before),annexe,interdit,/\b(?:de|environ|offrant|pour)\b/.test(near),
      /\b(?:renover|travaux|acces)\b/.test(before),/\b(?:jardin|clos|arbore)\b/.test(right),
      /\b(?:surface|superficie)\b/.test(near),/\b(?:total|totale)\b/.test(before),
      /^avec\b/.test(after),/\b(?:environ|pres de)\b/.test(before),
      /\b(?:parcelle|terrain)\b/.test(near),/\b(?:sur un|sur une)\b/.test(near)
    ].map(Number);
    const extrait=t.slice(Math.max(0,pos-60),end+40).replace(/\s+/g,' ').trim();
    return {value, features, interdit, extrait};
  });
}

// Coefficients issus de benchmarks/fit.py, constante puis 39 indicateurs.
const poids = [[-0.619713, 0.634493, 0.144131, -0.256813, 0.860592, 0.305253, -1.629616, -1.215781, -0.273678, 0.15354, -0.105744, -0.503351, -1.571054, -1.77889, -0.872271, -4.022744, 1.657209, 0.76278, 1.0793, 1.324374, 0.174666, 1.137223, 0.473009, -0.378314, -2.136083, -1.152087, 0.669776, 0.094928, -0.768428, -0.405399, -0.41941, -0.422721, 0.43387, 0.50626, 0.650306, -1.054013, -0.494403, -0.486337, -1.446472, -0.622754], [-3.870431, 0.015701, 0.120471, 0.379745, -0.19098, 0.236489, -1.23321, -0.014963, 0.03058, 0.768299, 0.700954, 1.023024, 0.307368, -0.009233, 0.304935, -1.021092, -0.377099, -1.893922, -0.646054, 0.224762, -1.346521, -1.171314, -0.226304, 2.488102, 0.536606, 2.154919, -0.57332, 0.396433, -0.299903, 0.631215, -0.16437, -0.742232, -0.502567, 0.608911, -0.285297, 0.515151, 0.623894, -1.150178, 0.348876, -0.041628]];
function score(features:number[], weights:number[]) {
  if (features.length + 1 !== weights.length) return 0;
  const z = features.reduce((sum,x,i)=>sum+x*weights[i+1],weights[0]);
  return 1/(1+Math.exp(-z));
}

// Texte de la seule annonce, après exclusion des recommandations.
// Le score terrain sert uniquement de veto. Aucune saisie automatique.
export function suggererHabitable(texte:string, a:{
  type:string|null; habitable:number|null; terrain:number|null; surfacesHabitables?:number[];
}) {
  if (a.type !== 'maison' || a.habitable != null || a.surfacesHabitables?.length) return null;
  return choisirSurface(observations(texte).filter(m =>
    !m.interdit && m.value !== a.terrain && m.value >= 15 && m.value <= 1000
  ));
}

export function choisirSurface(candidats: {value:number; features:number[]; extrait:string}[]) {
  const parValeur = new Map<number,{score:number;extrait:string}>();
  for (const {value,features,extrait} of candidats) {
    const h = score(features,poids[0]);
    if (h <= score(features,poids[1])+.35) continue;
    if (h > (parValeur.get(value)?.score ?? 0)) parValeur.set(value,{score:h,extrait});
  }
  const [best,other] = [...parValeur].sort((a,b)=>b[1].score-a[1].score);
  if (!best || best[1].score<.90 || (other && best[1].score-other[1].score<=.25)) return null;
  return {valeur:best[0], extrait:best[1].extrait};
}
