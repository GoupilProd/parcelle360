// Même entrée privée qu'evaluer.mjs. On ne compte ici que les suggestions,
// sans transformer les noms des dossiers en vérité terrain.
import { createInterface } from 'node:readline';
import { analyserToit } from '../../src/geo/toiture.ts';
const stats={images:0,sansIndice:0,materiaux:{},silhouettes:{}};
for await (const line of createInterface({input:process.stdin})) {
  const {scores}=JSON.parse(line);
  const {materiau,silhouette}=analyserToit(scores);
  stats.images++;
  if (!materiau && !silhouette) stats.sansIndice++;
  if (materiau) stats.materiaux[materiau]=(stats.materiaux[materiau]??0)+1;
  if (silhouette) stats.silhouettes[silhouette]=(stats.silhouettes[silhouette]??0)+1;
}
if (!stats.images) throw Error('Aucun exemple');
console.log(JSON.stringify(stats));
