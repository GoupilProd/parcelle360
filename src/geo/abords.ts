import type { Reference } from './scenePhoto';

const groupes = {
  bord:['haie','cloture','portail','muret','autre'],
  sol:['gravier','allee','trottoir','fosse','autre'],
  voie:['virage','carrefour','ligne','autre'],
  veget:['bois','pelouse','autre'],
} as const;

export const noms = {
  bord_haie:'haie', bord_cloture:'clôture', bord_portail:'portail', bord_muret:'mur en pierre',
  sol_gravier:'chemin en gravier', sol_allee:'allée', sol_trottoir:'trottoir', sol_fosse:'fossé',
  voie_virage:'virage', voie_carrefour:'carrefour', voie_ligne:'voie rectiligne',
  veget_bois:'végétation arborée', veget_pelouse:'pelouse',
};
export type IndiceAbords=keyof typeof noms;
const etiquettes=new Map<string,IndiceAbords>([
  ['hedge','bord_haie'],['fence','bord_cloture'],['gate','bord_portail'],['driveway','sol_allee'],
  ['sidewalk','sol_trottoir'],['lawn','veget_pelouse'],['tree','veget_bois'],
]);

export function lireAbords(scores:Record<string,number>):IndiceAbords[] {
  const retenus:IndiceAbords[]=[];
  if (!Number.isFinite(scores.interieur) || scores.interieur>=.275) return [];
  for (const [famille,cles] of Object.entries(groupes)) {
    const liste=cles.map(cle=>({cle: famille+'_'+cle, valeur:scores[famille+'_'+cle]}));
    if (liste.some(x=>!Number.isFinite(x.valeur) || Math.abs(x.valeur)>1)) continue;
    const [a,b]=liste.sort((x,y)=>y.valeur-x.valeur);
    if (!Object.hasOwn(noms,a.cle)) continue;
    const [minimum,marge]=famille==='bord'?[.265,.012]:famille==='veget'?[.266,.020]:
      famille==='voie' || a.cle==='sol_fosse'?[.280,.020]:[.270,.015];
    if (a.valeur>=minimum && a.valeur-b.valeur>=marge && a.valeur>scores.interieur+.005)
      retenus.push(a.cle as IndiceAbords);
  }
  return retenus;
}

export function relever(p:Reference) {
  // Haies et allées sont souvent confondues avec de l’herbe ou un sol dégagé.
  const facade=(p.facade?.reperes.filter(r=>r.rang!=='porte').length??0)>=2;
  const result=new Set<IndiceAbords>(p.abords?.filter(k=>k!=='bord_haie' && k!=='sol_allee' &&
    !(facade && k==='bord_cloture')));
  for (const label of p.labels) {
    const tag=etiquettes.get(label.trim().toLowerCase());
    if (tag) result.add(tag);
  }
  return result;
}

// Une seule occurrence par indice. Une détection manquante ne produit jamais un écart.
export function comparerAbords(photo:Reference,rue?:Reference,autres:Reference[]=[]):string[] {
  const a=relever(photo), b=rue?relever(rue):new Set<IndiceAbords>();
  const lignes:string[]=[];
  const autresIndices=new Set(autres.flatMap(v=>[...relever(v)]));
  const ajouter=(nom:string,liste:IndiceAbords[])=>{
    if (liste.length) lignes.push(nom+' · '+liste.map(k=>noms[k]).join(', '));
  };
  ajouter('Sur les deux vues',[...a].filter(k=>b.has(k)));
  ajouter('Annonce et autre vue de rue',[...a].filter(k=>!b.has(k) && autresIndices.has(k)));
  ajouter('Annonce',[...a].filter(k=>!b.has(k) && !autresIndices.has(k)));
  ajouter('Vue de rue',[...b].filter(k=>!a.has(k)));
  return lignes;
}
