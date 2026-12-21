import {createInterface} from 'node:readline';
import {proposerFacade} from '../../src/geo/facade.ts';
import {indiceScene} from '../../src/geo/scenePhoto.ts';
import {analyserToit} from '../../src/geo/toiture.ts';
import {lireDetails,scoresPrincipaux,signature} from '../../src/geo/signature.ts';

for await (const line of createInterface({input:process.stdin})) {
  const {scores,boxes}=JSON.parse(line);
  const centre=scoresPrincipaux(scores);
  const indice=indiceScene(centre), toiture=analyserToit(centre);
  const details=lireDetails(scores,indice,!!(toiture.materiau||toiture.silhouette));
  const facade=proposerFacade(boxes);
  console.log(JSON.stringify(signature([{indice,toiture,details,facade}],0)));
}
