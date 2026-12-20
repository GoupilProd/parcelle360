// Exécution locale, GeoJSON de bâtiments BD TOPO en CRS:84. Pas de sortie individuelle.
import { readFileSync } from 'node:fs';
import { geometryAreaM2 } from '../../src/geo/geometry.ts';
import { planBati } from '../../src/geo/planBati.ts';

for (const path of process.argv.slice(2)) {
  const {features} = JSON.parse(readFileSync(path,'utf8'));
  const r={lus:features.length,residentiels:0,nonTraites:0,rectangle:0,L:0,U:0,nonClasse:0,avecMateriauPrecis:0};
  for (const {geometry,properties:p} of features) {
    if (p.usage_1!=='Résidentiel') continue;
    r.residentiels++;
    const plan=geometry && planBati([{geometry,usage:p.usage_1,surface:geometryAreaM2(geometry),toit:p.materiaux_de_la_toiture}]);
    if (!plan) { r.nonTraites++; continue; }
    r[plan.forme??'nonClasse']++;
    if (plan.couverture.some(k=>k!=='autre matériau')) r.avecMateriauPrecis++;
  }
  console.log(JSON.stringify(r));
}
