import { createInterface } from 'node:readline';
import { indiceScene } from '../../src/geo/scenePhoto.ts';

const stats = { images:0, abstentions:0, suggestions:{}, attendus:{} };
const famille = k=>k==='abri'?'garage':k;
for await (const line of createInterface({input:process.stdin})) {
  const {groupe,scores} = JSON.parse(line);
  if (!Object.hasOwn(scores,groupe)) throw Error('Catégorie inconnue');
  const attendu = famille(groupe);
  const obtenu = famille(indiceScene(scores));
  stats.images++;
  stats.attendus[attendu] ??= {total:0, trouves:0};
  stats.attendus[attendu].total++;
  if (obtenu===attendu) stats.attendus[attendu].trouves++;
  if (!obtenu) stats.abstentions++;
  else stats.suggestions[obtenu] = (stats.suggestions[obtenu]??0)+1;
}
if (!stats.images) throw Error('Aucun exemple');
console.log(JSON.stringify(stats));
