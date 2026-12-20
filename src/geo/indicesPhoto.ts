// Ne retenir que les éléments de décor et de bâti, jamais les personnes,
// véhicules ou textes. Les étiquettes génériques ne mesurent pas une identité.
const indices: Record<string,string> = {
  house:'maison', home:'maison', building:'bâtiment', architecture:'architecture',
  roof:'toiture', window:'fenêtre', door:'porte', brick:'brique', wall:'mur',
  siding:'bardage', fence:'clôture', gate:'portail', garden:'jardin', yard:'jardin',
  lawn:'pelouse', grass:'herbe', tree:'arbre', plant:'végétation', road:'route',
  street:'rue', sidewalk:'trottoir', driveway:'allée', balcony:'balcon',
  garage:'garage', cottage:'maison', porch:'porche', facade:'façade', stairs:'escalier',
};
export function communs(a: string[], b: string[]) {
  const tags = (labels:string[]) => new Set(labels.map(x=>indices[x.toLowerCase().trim()]).filter(x=>typeof x==='string'));
  const right=tags(b);
  return [...tags(a)].filter(x=>right.has(x));
}
