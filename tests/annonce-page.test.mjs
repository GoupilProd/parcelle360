import test from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { parseHTML } from 'linkedom';
import { fabriquerScriptLecture } from '../src/geo/annoncePageScript.ts';
import { lireAnnonce, isolerTexteAnnonce, nettoyerTexte, TITRE_RECOMMANDATION } from '../src/geo/annonceIndices.ts';

function lireHTML(html) {
  const { document } = parseHTML('<html><body>' + html + '</body></html>');
  let data;
  const window = { location: { href: 'https://www.leboncoin.fr/ad/ventes_immobilieres/123' },
    ReactNativeWebView: { postMessage: value => { data = JSON.parse(value); } } };
  runInNewContext(fabriquerScriptLecture(TITRE_RECOMMANDATION.source, 'fixture-123'), { document, window, URL });
  assert.equal(data.requestId, 'fixture-123');
  assert.equal(data.pageUrl, window.location.href);
  return data;
}
const fiche = '<h1>Maison 5 pièces 120,5 m²</h1><p>Le Rheu (35650)</p><p>249 000 €</p><p>Surface du terrain : <strong>486 m²</strong></p><p>DPE : C</p>';
const suggestion = '<p>Maison 7 pièces 182 m²</p><p>Terrain : 1 800 m²</p><p>Rennes (35000)</p><p>598 000 €</p><p>DPE : E</p>';
const checkFiche = data => {
  assert.equal(data.scope, 'main');
  assert.equal(data.suggestionsIgnorees, true);
  assert.doesNotMatch(data.text, /182|1 800|Rennes|598 000/);
  const a = lireAnnonce(data.title + '\n' + data.text);
  assert.deepEqual(a.surfacesTerrain, [486]);
  assert.deepEqual(a.surfacesHabitables, [120.5]);
  assert.equal(a.ville, 'Le Rheu');
  assert.equal(a.prix, 249000);
  assert.equal(a.pieces, 5);
  assert.equal(a.dpe, 'C');
};

test('page longue : section annonces similaires exclue avec toutes ses données', () => {
  checkFiche(lireHTML('<main>' + fiche + '<section><h2>Autres annonces susceptibles de vous intéresser</h2>' + suggestion + '</section></main>'));
});
test('recommandations détectées sans titre grâce aux liens de fiches différentes', () => {
  checkFiche(lireHTML('<main>' + fiche + '<div class="property-card">' + suggestion + '<a href="/ad/ventes_immobilieres/456">Voir</a></div></main>'));
});
test('section identifiée par les attributs du DOM sans titre', () => {
  checkFiche(lireHTML('<main>' + fiche + '<div data-testid="recommended-listings">' + suggestion + '</div></main>'));
});
test('texte publicitaire avant le titre et éléments masqués non lus', () => {
  const data = lireHTML('<main><div>' + suggestion + '</div>' + fiche + '<div hidden>' + suggestion + '</div><nav>' + suggestion + '</nav><footer>' + suggestion + '</footer></main>');
  assert.doesNotMatch(data.text, /182|1 800|Rennes|598 000/);
  assert.deepEqual(lireAnnonce(data.title + '\n' + data.text).surfacesHabitables, [120.5]);
});
test('seconde fiche reconnue même sans lien ni titre de recommandations', () => {
  checkFiche(lireHTML('<main>' + fiche + '<h3>Maison 182 m²</h3>' + suggestion + '</main>'));
});
test('plusieurs titres principaux : aucune extraction automatique', () => {
  assert.ok(lireHTML('<main>' + fiche + '<h1>Maison 182 m²</h1>' + suggestion + '</main>').error);
});
test('pas de conteneur fiable : titre seulement, jamais le corps de page', () => {
  const data = lireHTML('<div>' + fiche + suggestion + '</div>');
  assert.equal(data.scope, 'title');
  assert.equal(data.partial, true);
  assert.equal(data.text, '');
});
test('bien principal dans article, recommandations hors article ignorées', () => {
  const data = lireHTML('<main><article>' + fiche + '</article><section>' + suggestion + '</section></main>');
  assert.doesNotMatch(data.text, /182|Rennes/);
  assert.equal(lireAnnonce(data.title + '\n' + data.text).terrain, 486);
});
test('texte collé et texte IA coupés aux titres de recommandations', () => {
  for (const titre of ['Annonces similaires', 'Vous pourriez aussi aimer', 'Biens recommandés', 'Des annonces qui pourraient vous intéresser', 'Annonces à découvrir', 'Ces annonces peuvent vous intéresser']) {
    const s = 'Maison 120 m²\nTerrain 486 m²\nLe Rheu 35650\n' + titre + '\nMaison 182 m²\nTerrain 1800 m²\nRennes 35000';
    assert.equal(isolerTexteAnnonce(s).suggestionsIgnorees, true, titre);
    assert.deepEqual(lireAnnonce(s).surfacesHabitables, [120]);
    assert.deepEqual(lireAnnonce(s).surfacesTerrain, [486]);
    assert.doesNotMatch(nettoyerTexte(s), /182|Rennes/);
  }
});
test('description ordinaire conservée et surfaces réellement incohérentes non choisies', () => {
  const s = 'Maison 120 m²\nÀ proximité des écoles et commerces\nTerrain 486 m²\nSurface habitable : 130 m²';
  assert.equal(isolerTexteAnnonce(s).suggestionsIgnorees, false);
  assert.equal(lireAnnonce(s).terrain, 486);
  assert.equal(lireAnnonce(s).habitable, null);
  assert.deepEqual(lireAnnonce(s).surfacesHabitables.slice().sort((a,b) => a-b), [120,130]);
});

test('DPE et climat graphiques, échelles et suggestion exclue', () => {
  const page = lireHTML('<main><h1>Maison 110 m²</h1><p>Classe énergie</p><p>A B C D E F G</p><img alt="DPE : D"><svg aria-label="GES B"></svg><p>219,1 kWh/m²/an</p><p>8 kg CO₂/m²/an</p><section class="similar"><img alt="DPE : F"></section></main>');
  const a = lireAnnonce(page.text);
  assert.deepEqual([a.dpe,a.ges,a.kwh,a.co2], ['D','B',219.1,8]);
});

test('valeur sélectionnée dans un graphique accessible', () => {
  const page = lireHTML('<main><h1>Maison 110 m²</h1><div role="radiogroup" aria-label="Classe énergie"><button>A</button><button aria-checked="true">B</button><button>C</button></div></main>');
  assert.equal(lireAnnonce(page.text).dpe,'B');
});

test('JSON-LD : seule la fiche courante complète le descriptif', () => {
  const page = (url, surface) => ({'@type':'RealEstateListing',url,mainEntity:{
    address:{postalCode:'35650',addressLocality:'Le Rheu'},
    additionalProperty:[{name:'Surface habitable',value:surface,unitCode:'MTK'},{name:'DPE',value:'D'}]}});
  const data = lireHTML('<script type="application/ld+json">'+JSON.stringify({'@graph':[page('/ad/ventes_immobilieres/123',80),page('/ad/ventes_immobilieres/888',240)]})+'</script><main><h1>Maison à vendre</h1><p>Terrain 430 m²</p></main>');
  const a = lireAnnonce(data.text);
  assert.deepEqual([a.habitable,a.terrain,a.dpe,a.ville],[80,430,'D','Le Rheu']);
  assert.doesNotMatch(data.text,/240/);
});
