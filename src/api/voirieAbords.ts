import {getJson,qs} from './http';
import {pageComplete} from '../geo/concordance';
import {lireVoirie} from '../geo/voirie';
import type {LngLat} from '../geo/geometry';

// Chargement indépendant des photos et du bâti, uniquement à la demande de comparaison.
export async function voirieProche(cible:LngLat,signal:AbortSignal) {
  const [x,y]=cible,dx=40/(111320*Math.cos(y*Math.PI/180)),dy=40/110540;
  const data=await getJson<{features:Parameters<typeof lireVoirie>[1];numberMatched?:number|string;totalFeatures?:number|string}>(
    'https://data.geopf.fr/wfs/ows?'+qs({
      SERVICE:'WFS',VERSION:'2.0.0',REQUEST:'GetFeature',TYPENAMES:'BDTOPO_V3:troncon_de_route',
      OUTPUTFORMAT:'application/json',SRSNAME:'CRS:84',BBOX:[x-dx,y-dy,x+dx,y+dy,'CRS:84'].join(','),COUNT:200,
      PROPERTYNAME:'geometrie,cleabs,nature,fictif,position_par_rapport_au_sol,etat_de_l_objet,nombre_de_voies,largeur_de_chaussee',
    }),10000,signal);
  if (!Array.isArray(data.features)||!pageComplete(data.numberMatched??data.totalFeatures,data.features.length,200))
    throw new Error('Voirie incomplète');
  return lireVoirie(cible,data.features);
}
