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

// Horloge contrôlée pour simuler l’insertion différée du contenu dans la WebView.
function deplier(html, action, href='https://www.leboncoin.fr/ad/ventes_immobilieres/123') {
  const {document}=parseHTML('<html><body><main><h1>Maison à vendre</h1>'+html+'</main></body></html>');
  const queue=[], clicks=[], messages=[];
  let now=0;
  const window={location:{href},setTimeout(fn,delay){queue.push({at:now+delay,fn});},
    ReactNativeWebView:{postMessage:v=>messages.push(JSON.parse(v))}};
  for (const button of document.querySelectorAll('button,summary,[role="button"]')) {
    button.addEventListener('click',()=>{
      clicks.push(button.id);
      action?.(button,document,window);
    });
  }
  runInNewContext(fabriquerScriptLecture(TITRE_RECOMMANDATION.source,'essai'),{document,window,URL,Date:{now:()=>now}});
  while(queue.length) {
    const task=queue.sort((a,b)=>a.at-b.at).shift();
    now=task.at;
    assert.ok(now<8000);
    task.fn();
  }
  assert.equal(messages.length,1);
  return {clicks,page:messages[0]};
}

test('Leboncoin ouvre la description et les critères différés avant une seule lecture',()=>{
  const {clicks,page}=deplier(
    '<section><h2>Description</h2><button id="desc">Voir plus</button></section>'+
    '<section><h2>Les informations clés</h2><button id="more"><span>Voir les 9 critères supplémentaires</span></button></section>'+
    '<h2>Annonces similaires</h2><button id="other">Voir les 5 critères supplémentaires</button>'+suggestion,
    (button,doc,w)=>{
      const parent=button.parentElement;
      button.remove();
      parent.setAttribute('aria-busy','true');
      w.setTimeout(()=>{
        parent.removeAttribute('aria-busy');
        parent.innerHTML+=button.id==='desc'?'<p>DPE : C</p><p>GES : B</p>':
          '<dl><dt>Surface habitable</dt><dd>103 m²</dd><dt>Surface totale du terrain</dt><dd>724 m²</dd><dt>Nombre de pièces</dt><dd>5</dd></dl>';
      },950);
    });
  assert.deepEqual(clicks,['desc','more']);
  const a=lireAnnonce(page.text);
  assert.deepEqual([a.terrain,a.habitable,a.dpe,a.ges,a.pieces],[724,103,'C','B',5]);
  assert.equal(page.suggestionsIgnorees,true);
  assert.equal(page.partial,false);
});
test('Leboncoin ignore contact, liens, galerie, formulaire et menus déjà ouverts',()=>{
  const {clicks}=deplier('<button>Contacter</button><button>Voir tout</button><button>Voir le détail du prix</button>'+
    '<section><h2>Photos</h2><button>Voir plus</button></section>'+
    '<a href="/detail"><button>Voir tous les critères</button></a>'+
    '<form><button>Voir les 8 critères supplémentaires</button></form>'+
    '<button aria-expanded="true">Voir les 6 critères supplémentaires</button>'+
    '<section class="similar"><button>Voir tous les critères</button></section>');
  assert.deepEqual(clicks,[]);
});
test('Un échec de dépliage reste partiel et ne provoque pas de boucle',()=>{
  const {clicks,page}=deplier('<p>Maison 110 m²</p><button id="a">Voir les 6 critères supplémentaires</button>');
  assert.deepEqual(clicks,['a']);
  assert.equal(page.partial,true);
});
test('Une navigation pendant le chargement invalide la lecture',()=>{
  const {clicks,page}=deplier('<button id="a">Voir tous les critères</button>',(_el,_doc,w)=>{w.location.href+='/autre';});
  assert.deepEqual(clicks,['a']);
  assert.ok(page.error);
  assert.equal(page.text,undefined);
});
test('Aucune ouverture automatique sur une autre origine ou une recherche',()=>{
  for(const url of ['https://leboncoin.fr.exemple.fr/ad/ventes_immobilieres/123','https://www.leboncoin.fr/recherche']) {
    assert.deepEqual(deplier('<button>Voir les 7 critères supplémentaires</button>',null,url).clicks,[]);
  }
});
test('Déplier le diagnostic sans refermer les autres rubriques',()=>{
  const {page,clicks}=deplier('<button id="dpe" aria-expanded="false">Diagnostic énergétique</button><div hidden><img alt="Classe énergie f"><p>305 kWh/m²/an</p></div>',
    (button,doc)=>{button.setAttribute('aria-expanded','true');doc.querySelector('div').removeAttribute('hidden');});
  assert.deepEqual(clicks,['dpe']);
  assert.equal(lireAnnonce(page.text).dpe,'F');
  assert.equal(lireAnnonce(page.text).kwh,305);
});
test('Bouton retiré avant l’arrivée du descriptif dans un simple bloc',()=>{
  const {clicks,page}=deplier('<div><h2>Description</h2><div><button id="suite">Voir plus</button></div></div>',
    (button,doc,w)=>{
      button.remove();
      w.setTimeout(()=>{doc.querySelector('div').innerHTML+='<p>Terrain 705 m²</p>';},1400);
    });
  assert.deepEqual(clicks,['suite']);
  assert.equal(lireAnnonce(page.text).terrain,705);
  assert.equal(page.partial,false);
});
