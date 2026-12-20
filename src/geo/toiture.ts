const mat = {
  toit_tuile:'tuiles', toit_ardoise:'ardoises', toit_metal:'métal', toit_chaume:'chaume',
};
const pans = {
  pan_deux:'deux pans', pan_quatre:'quatre pans', pan_plan:'toit plat', pan_mansarde:'toit mansardé',
};
export type Toiture = { materiau:string|null; silhouette:string|null };
export const groupesToit = [...Object.keys(mat),'toit_autre',...Object.keys(pans),'pan_autre'];

export function analyserToit(s:Record<string,number>):Toiture {
  const vide={materiau:null,silhouette:null};
  const cles=Object.keys(s);
  if (!groupesToit.every(k=>k in s) || cles.some(k=>!Number.isFinite(s[k]) || Math.abs(s[k])>1)) return vide;
  const scene=cles.filter(k=>!groupesToit.includes(k));
  if (scene.length!==11) return vide;
  const concurrent=Math.max(...scene.map(k=>s[k]));
  function choix(labels:Record<string,string>,rejet:string,min:number,marge:number) {
    const [a,b]=[...Object.keys(labels),rejet].sort((x,y)=>s[y]-s[x]);
    if (a===rejet || s[a]<min || s[a]-s[b]<marge || s[a]<concurrent+.008) return null;
    return labels[a];
  }
  return {
    materiau:choix(mat,'toit_autre',.275,.012),
    silhouette:choix(pans,'pan_autre',.26,.014),
  };
}

export function comparerToit(matiere:string,ign:string[]) {
  if (matiere==='chaume' || !ign.length || ign.every(m=>m==='autre matériau'))
    return 'Le renseignement IGN ne permet pas de vérifier ce matériau.';
  if (ign.includes(matiere) || (matiere==='métal' && ign.includes('zinc ou aluminium')))
    return 'Matériau compatible avec la fiche IGN. Cela ne suffit pas à reconnaître la maison.';
  return 'Matériau à vérifier. Une réfection, une couverture mixte ou un autre bâtiment peuvent expliquer un écart.';
}
