import type { Reference, IndiceScene } from './scenePhoto';
import type { PlanBati } from './planBati';

export type Details = {
  mur?:string;
  relief?:string;
  teinte?:string;
  cote?:'gauche'|'droite'|'centre';
};

const familles = {
  mur:{pierre:'pierre',brique:'brique',enduit:'enduit',bois:'bois',autre:''},
  detail:{cheminee:'cheminée',velux:'fenêtre de toit',lucarne:'lucarne',autre:''},
  teinte:{gris:'gris foncé',rouge:'rouge orangé',clair:'ton clair',autre:''},
};

// Les nouveaux repères ne participent pas aux seuils historiques de scène et de toiture.
export function scoresPrincipaux(scores:Record<string,number>) {
  return Object.fromEntries(Object.entries(scores).filter(([k])=>!/^(mur|detail|teinte|gauche|droite|bassin|bord|sol|voie|veget)_/.test(k)));
}

export function lireDetails(scores:Record<string,number>,indice:IndiceScene|null,toitVisible:boolean):Details {
  const centre=Object.values(scoresPrincipaux(scores));
  if (centre.length!==21 || Object.values(scores).some(v=>!Number.isFinite(v)||Math.abs(v)>1)) return {};
  const max=Math.max(...centre);
  function lire(famille:keyof typeof familles,min:number,marge:number) {
    const liste=Object.entries(familles[famille]).map(([cle,nom])=>({nom,v:scores[famille+'_'+cle]}));
    if (liste.some(x=>!Number.isFinite(x.v))) return;
    const [a,b]=liste.sort((x,y)=>y.v-x.v);
    if (a.nom && a.v>=min && a.v>=max-.01 && a.v-b.v>=marge) return a.nom;
  }
  const d:Details={};
  if (indice==='piscine' && scores.bassin_x>=0) {
    const x=scores.bassin_x;
    if (x<=.32 || x>=.68) {
      if (Math.abs(scores.gauche_piscine-scores.droite_piscine)>=.035 && (scores.gauche_piscine>scores.droite_piscine)===(x<.5)) d.cote=x<.5?'gauche':'droite';
    } else if (x>=.41 && x<=.59) d.cote='centre';
  } else if (indice && ['garage','abri','annexe'].includes(indice)) {
    const g=scores['gauche_'+indice], r=scores['droite_'+indice];
    if (Math.max(g,r)>=.29 && Math.min(g,r)<.26 && Math.abs(g-r)>=.035) d.cote=g>r?'gauche':'droite';
  }
  if (indice==='piscine' || Math.max(scores.interieur,scores.eau,scores.jardin,scores.autre)>=max-.005) return d;
  d.mur=lire('mur',.275,.012);
  d.relief=lire('detail',.28,.015);
  if (toitVisible) d.teinte=lire('teinte',.28,.015);
  return d;
}

const tons=['','clair','gris','sombre','beige','roux'];
export function tonFacade(photo:Reference) {
  const f=photo.facade;
  if (!f || f.apercu) return;
  const points=f.reperes.filter(r=>r.rang!=='porte');
  for (let i=1;i<tons.length;i++) {
    const n=points.filter(p=>p.ton===i).length;
    if (n>=2 && n>=.6*points.length) return tons[i];
  }
}

export function traits(p:Reference) {
  const materiaux=[...new Set((p.labels??[]).map(x=>x.toLowerCase().trim()).filter(x=>x==='brick'||x==='siding'))];
  const visuel=materiaux.length===1 ? (materiaux[0]==='brick'?'brique':'bardage') : undefined;
  const mur=visuel && p.details?.mur && visuel!==p.details.mur ? undefined : p.details?.mur ?? visuel;
  const toit=p.confirme===false?null:p.toiture?.materiau;
  return {
    'Façade':mur,
    'Ton autour des fenêtres':p.indice==='piscine'?undefined:tonFacade(p),
    'Toiture':toit,
    'Forme du toit':p.toiture?.silhouette,
    'Couleur du toit':p.confirme===false && !p.toiture?.silhouette ? undefined : p.details?.teinte,
    'Détail du toit':p.details?.relief,
  };
}

export function equipement(p:Reference) {
  const i=p.indice;
  if (!i || i==='maison' || p.choix==='incertain') return;
  if (i==='abri'||i==='garage') return p.choix==='ouvert'?'abri ouvert':p.choix==='garage'?'garage fermé':'garage ou abri';
  return {annexe:'annexe',piscine:'piscine',panneaux:'panneaux solaires',balcon:'balcon'}[i];
}

export function signature(photos:Reference[],active:number,rue?:Reference,plan?:PlanBati|null) {
  const image=photos[active];
  if (!image) return [];
  const lignes:string[]=[];
  const f=image.facade;
  if (f && (f.complete || f.auto) && (f.complete || image.indice!=='piscine')) {
    const rangs=[0,1,2].map(n=>f.reperes.filter(r=>r.rang===n).length).filter(Boolean);
    if (rangs.length) lignes.push('Fenêtres par rangée visible, de bas en haut · '+rangs.join(' / '));
  }
  const a=traits(image), b=rue && traits(rue);
  for (const nom of Object.keys(a) as (keyof typeof a)[]) {
    const v=a[nom], autre=b?.[nom];
    if (v) lignes.push(nom+' · '+v+(autre?(v===autre?' · indice commun côté rue':' · rue à vérifier ('+autre+')'):''));
  }
  const equipements=new Map<string,string[]>();
  photos.forEach((p,i)=>{
    const e=equipement(p);
    if (!e) return;
    const cote=p.details?.cote;
    const localisation='photo '+(i+1)+(cote==='centre'?' au centre':cote?' à '+cote:'');
    equipements.set(e,[...(equipements.get(e)??[]),localisation]);
  });
  const rueEquipement=rue && equipement(rue);
  for (const [e,vues] of equipements) {
    const partage=e===rueEquipement?' · indice commun côté rue':'';
    lignes.push(e[0].toUpperCase()+e.slice(1)+' · '+vues.join(', ')+partage);
  }
  if (plan && lignes.length) {
    const info:string[]=[];
    if (plan.forme) info.push(plan.forme==='rectangle'?'plan rectangulaire':'plan en '+plan.forme);
    if (plan.couverture.length) info.push(plan.couverture.join(' ou '));
    if (plan.annexes?.length) info.push((plan.annexes.length>1?'annexes ':'annexe ')+plan.annexes.join(', ')+' (usage inconnu)');
    if (info.length) lignes.push('IGN · '+info.join(' · '));
  }
  return lignes;
}
