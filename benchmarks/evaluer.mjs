// Exécuter avec Node 22.15+ et un fichier JSONL local. Pas de transmission réseau.
// Une ligne par annonce : {group,h,g,title,desc,all}. h et g sont les surfaces de
// référence de la fiche. all contient le résumé et la description sans le tableau.
import fs from 'node:fs';
import { lireAnnonce,isolerTexteAnnonce } from '../src/geo/annonceIndices.ts';
import { suggererHabitable } from '../src/geo/indicesSurface.ts';
const rows=fs.readFileSync(process.argv[2],'utf8').trim().split('\n').map(line=>JSON.parse(line));
for (const mode of ['description','resume']) {
  const count={n:0,correct:0,incorrect:0,missing:0,extraCorrect:0,extraWrong:0,both:0,bothSuggested:0,terrainCorrect:0};
  for (const {group,h,g,title,desc,all} of rows) {
    if (group!=='test') continue;
    const texte=isolerTexteAnnonce(mode==='description'?title+'\n'+desc:all).texte;
    const a=lireAnnonce(texte);
    const proposed=suggererHabitable(texte,a)?.valeur ?? null;
    count.n++;
    if (a.habitable===h) count.correct++;
    else if (a.habitable==null) count.missing++;
    else count.incorrect++;
    if (proposed!=null) {
      if (proposed===h) count.extraCorrect++;
      else count.extraWrong++;
    }
    if (a.terrain===g) {
      count.terrainCorrect++;
      if (a.habitable===h) count.both++;
      if ((a.habitable??proposed)===h) count.bothSuggested++;
    }
  }
  console.log(mode,JSON.stringify(count));
}
