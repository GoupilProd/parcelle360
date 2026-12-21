import {readFileSync} from 'node:fs';
import {proposerFacade} from '../../src/geo/facade.ts';
import {comparerAbords,lireAbords} from '../../src/geo/abords.ts';

const lot=readFileSync(new URL('abords.jsonl',import.meta.url),'utf8').trim().split('\n').map(s=>JSON.parse(s));
const rows=readFileSync(0,'utf8').trim().split('\n').map(s=>JSON.parse(s));
if (rows.length!==lot.length) throw Error('Une ligne de scores attendue par image, dans l’ordre du manifeste.');
for (const parite of [0,1]) {
  const result={lot:parite?'contrôle':'réglage',photos:0,avecIndice:0,corrects:0,supplementaires:0,manques:0};
  for (const {i,tags} of lot) {
    if (i%2!==parite) continue;
    const choix=lireAbords(rows[i].scores);
    result.photos++;
    if (choix.length) result.avecIndice++;
    result.corrects+=choix.filter(k=>tags.includes(k)).length;
    result.supplementaires+=choix.filter(k=>!tags.includes(k)).length;
    result.manques+=tags.filter(k=>!choix.includes(k)).length;
    if (choix.length) {
      const facade=proposerFacade(rows[i].boxes);
      console.log(i,choix,tags,comparerAbords({labels:[],facade,abords:choix}));
    }
  }
  console.log(result);
}
