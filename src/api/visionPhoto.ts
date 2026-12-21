import { requireOptionalNativeModule } from 'expo';
import { indiceScene, type Reference } from '../geo/scenePhoto';
import { proposerFacade } from '../geo/facade';
import { lireDetails, scoresPrincipaux } from '../geo/signature';
import { analyserToit } from '../geo/toiture';
import { lireAbords } from '../geo/abords';

export const vision = requireOptionalNativeModule<{
  photo(): Promise<Reference | null>;
  modelePresent?(): Promise<boolean>;
  installerModele?(): Promise<boolean>;
  retirerModele?(): Promise<boolean>;
  indicesVisuels?(jpeg:string): Promise<Record<string,number>>;
  vueRue(url:string): Promise<Reference>;
}>('LectureDpe');

export async function enrichir(photo:Reference):Promise<Reference> {
  if (!vision?.indicesVisuels || !photo.jpeg || photo.indice!==undefined) return photo;
  const scores=await vision.indicesVisuels(photo.jpeg);
  const principaux=scoresPrincipaux(scores);
  const indice=indiceScene(principaux), toiture=analyserToit(principaux);
  const details=lireDetails(scores,indice,!!(toiture.materiau||toiture.silhouette));
  return {...photo,indice,toiture,details,abords:lireAbords(scores)};
}

export async function decrireRue(url:string,modele:boolean,actif:()=>boolean):Promise<Reference> {
  if (!vision?.vueRue) throw new Error('Analyse indisponible');
  const scene=await vision.vueRue(url);
  const facade=proposerFacade(scene.ouvertures);
  const detail=modele && actif()?await enrichir(scene).catch(()=>scene):scene;
  return {jpeg:'',labels:detail.labels,facade,abords:detail.abords,details:detail.details,
    toiture:detail.toiture,indice:detail.indice};
}
