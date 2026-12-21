const pistes = {
  piscine: 'Piscine possible',
  garage: 'Garage ou abri de voiture possible',
  abri: 'Garage ou abri de voiture possible',
  annexe: 'Petit bâtiment ou abri de jardin possible',
  maison: 'Façade de maison possible',
  panneaux: 'Panneaux solaires possibles',
  balcon: 'Balcon possible',
};
const classes = [...Object.keys(pistes), 'eau', 'jardin', 'interieur', 'autre'];
export type IndiceScene = keyof typeof pistes;
export type TypeAbri = 'garage' | 'ouvert' | 'incertain';

// Similarités cosinus sur ce jeu de descriptions uniquement, sans interprétation probabiliste.
export function indiceScene(scores: Record<string,number>): IndiceScene | null {
  if (Object.keys(scores).some(k=>!classes.includes(k) && !k.startsWith('pan_') && !k.startsWith('toit_')) ||
      classes.some(k=>!Number.isFinite(scores[k]) || Math.abs(scores[k]) > 1)) return null;
  const [a,b] = [...classes].sort((x,y)=>scores[y]-scores[x]);
  if (scores[a] < .28 || scores[a]-scores[b] < .015 || !(a in pistes)) return null;
  return a as IndiceScene;
}

export type Empreinte = {
  surface: number;
  residentiel: boolean;
  boite: [number,number,number,number];
};

// Un seul bâtiment résidentiel de référence. Deux rectangles disjoints suffisent
// à établir un écart, l'inverse ne prouve rien. On ne déduit jamais l'usage.
export function autreEmprise(items: Empreinte[]): number | null {
  const maisons = items.filter(i=>i.residentiel && i.surface >= 15);
  if (maisons.length !== 1) return null;
  const [w,s,e,n] = maisons[0].boite;
  let max = 0;
  for (const item of items) {
    if (item.residentiel || !Number.isFinite(item.surface) || item.surface < 6 ||
        item.surface >= maisons[0].surface) continue;
    const [a,b,c,d] = item.boite;
    if (![a,b,c,d,w,s,e,n].every(Number.isFinite) || a>=c || b>=d || w>=e || s>=n) continue;
    const dx = Math.max(a-e,w-c,0)*111000*Math.cos((n+s)*Math.PI/360);
    const dy = Math.max(b-n,s-d,0)*111000;
    if (Math.max(dx,dy) >= 1) max = Math.max(max,item.surface);
  }
  return max || null;
}

export function lireScene(indice: IndiceScene | null, secondaire: number | null, choix?: TypeAbri) {
  if (!indice) return 'Aucun indice assez net. Essayez une photo où le bâtiment ou le bassin est centré.';
  const abri = indice === 'garage' || indice === 'abri';
  if (abri && choix === 'incertain') return 'Indice écarté pour cette photo.';
  const titre = abri && choix ? (choix === 'garage' ? 'Garage fermé indiqué par vous' :
    'Abri ouvert indiqué par vous') : pistes[indice];
  if (abri || indice === 'annexe') {
    return titre + '. ' + (secondaire && secondaire > 0
      ? 'Sur cette parcelle, l’IGN montre une autre emprise séparée d’environ ' +
        Math.round(secondaire) + ' m². Son usage reste à vérifier.'
      : 'Les données du bâti ne permettent pas de confirmer une annexe séparée.');
  }
  return titre + (indice === 'piscine' || indice === 'panneaux'
    ? '. Vérifiez la vue aérienne et la date de prise de vue.'
    : '. Comparez les ouvertures et la façade sur la vue de rue.');
}

// Mémoire de la recherche en cours uniquement. Limiter les JPEG conservés sur mobile.
export type Reference = {abords?:import('./abords').IndiceAbords[]; details?:import('./signature').Details; ouvertures?:import('./facade').Ouverture[]|null; jpeg:string; labels:string[]; indice?:IndiceScene|null; choix?:TypeAbri;
  toiture?:import('./toiture').Toiture; confirme?:boolean; facade?:import('./facade').Facade};
export type Album = {photos:Reference[]; position:number};
export const maximumPhotos = 5;

export function choisirPhoto(album:Album, photo:Reference): Album {
  const index = album.photos.findIndex(x=>x.jpeg===photo.jpeg);
  if (index >= 0) return {...album,position:index};
  if (album.photos.length >= maximumPhotos) return album;
  return {photos:[...album.photos,photo],position:album.photos.length};
}

export function retirerPhoto(album:Album): Album {
  const photos = album.photos.filter((_,i)=>i!==album.position);
  return {photos,position:Math.max(0,Math.min(album.position,photos.length-1))};
}
