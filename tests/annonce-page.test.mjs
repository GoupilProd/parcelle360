import test from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { parseHTML } from 'linkedom';
import { suggererHabitable } from '../src/geo/indicesSurface.ts';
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

// La personne ouvre elle-même les rubriques : la lecture ne touche à rien.
function relever(html, href='https://www.leboncoin.fr/ad/ventes_immobilieres/123') {
  const {document}=parseHTML('<html><body><main>'+html+'</main></body></html>');
  const clicks=[], messages=[];
  for (const el of document.querySelectorAll('button,summary,a,[role="button"]')) el.addEventListener('click',()=>clicks.push(el.id));
  const avant=document.body.innerHTML;
  const window={location:{href},ReactNativeWebView:{postMessage:v=>messages.push(v)}};
  runInNewContext(fabriquerScriptLecture(TITRE_RECOMMANDATION.source,'essai'),{document,window,URL});
  assert.equal(messages.length,1);
  assert.equal(document.body.innerHTML,avant);
  return {clicks,brut:messages[0],page:JSON.parse(messages[0])};
}
const lu=page=>lireAnnonce([page.title,page.text].join('\n'));

test('Rubriques repliées : signalées, jamais ouvertes',()=>{
  const {clicks,page}=relever('<h1>Maison 110 m²</h1><p>Terrain 705 m²</p><section><h2>Description</h2><button id="a">Voir plus</button></section><button id="b">Voir les 9 critères supplémentaires</button>');
  assert.deepEqual(clicks,[]);
  assert.equal(page.replie,true);
  assert.equal(page.partial,false);
  assert.equal(lu(page).terrain,705);
});
test('Rubrique ouverte par la personne, contact ou galerie : rien à signaler',()=>{
  const {clicks,page}=relever('<h1>Maison 110 m²</h1><button>Contacter</button><section><h2>Photos</h2><button>Voir plus</button></section><button aria-expanded="true">Voir les 6 critères supplémentaires</button><dl><dt>Surface totale du terrain</dt><dd>724 m²</dd><dt>Nombre de pièces</dt><dd>5</dd></dl>');
  assert.deepEqual(clicks,[]);
  assert.equal(page.replie,false);
  assert.deepEqual([lu(page).terrain,lu(page).pieces],[724,5]);
});
test('Le descriptif, le vendeur et ses coordonnées ne sortent pas de la page',()=>{
  const {brut,page}=relever('<h1>Maison familiale 5 pièces 120 m²</h1><p>Le Rheu (35650)</p><p>249 000 €</p>'+
    '<p>Vendue par Camille Exemple</p><p>Tél. 06 12 34 56 78 ou camille@exemple.fr</p><p>Adresse du bien : 12 rue des Tilleuls 35650 Le Rheu</p>'+
    '<section><h2>Description</h2><p>Coup de cœur assuré pour cette charmante demeure rénovée avec goût par ses propriétaires, au calme absolu, à deux pas de la boulangerie. Le salon traversant de 38 m² ouvre sur une cuisine de 14 m² baignée de lumière. Dehors, un jardin arboré vous attend sur une parcelle de 612 m² entièrement close. Diagnostic : DPE C, GES B. Une visite s’impose pour apprécier le charme de cette maison pleine de souvenirs heureux.</p></section>');
  assert.doesNotMatch(brut,/Camille|06 12|exemple\.fr|Tilleuls|boulangerie|Coup de cœur|souvenirs|charme|38 m²|14 m²/);
  const a=lu(page);
  assert.deepEqual([a.type,a.terrain,a.habitable,a.pieces,a.prix,a.ville,a.dpe,a.ges],['maison',612,null,5,249000,'Le Rheu','C','B']);
  // La surface du titre est proposée, jamais affirmée.
  assert.equal(suggererHabitable(page.title,a)?.valeur,120);
  assert.ok(page.text.length<160,page.text);
});
test('Le tri donne les mêmes chiffres que la lecture complète',()=>{
  const phrases=['Maison de 1 250 m² au sol','Belle villa de 142,5 m² habitables sur un terrain clos et arboré de 1 250 m² proche de toutes les commodités du bourg et de ses écoles','Terrain : 486 m²','Surface du terrain (m²) : 1 034','Surface habitable','98 m²','Surface habitable (loi Boutin - hors autres surfaces) : 87,4 m²','Garage','Séjour de 32 m²','Classe énergie','D','A B C D E F G','GES : B','DPE / GES : E / F','Consommation : 219,1 kWh/m²/an','Consommation comprise entre 200 et 260 kWh/m²/an selon les usages déclarés par les occupants précédents','8 kg CO₂/m²/an','DPE réalisé le 02/10/2025','Date du DPE : 11/05/2023','Nombre de pièces','5','Maison 5 pièces','312 000 €','Prix : 1 250 000 € honoraires inclus à la charge de l’acquéreur, soit 4 % du prix de vente net vendeur','Rennes 35000','35650 Le Rheu','Localisation : Guémené-Penfao (44290)','Référence 35412','Parcelle cadastrée section AB numéro 104 pour une contenance de 4 ares 82 centiares','Emprise au sol de la maison : 74 m²','Terrain','Au calme, sans vis-à-vis','Voir le détail','Appartement T3 de 64 m²','Maison à rénover sur parcelle de 512 m² environ, idéale pour une famille qui cherche le calme de la campagne à quinze minutes de Rennes','Superficie totale du terrain : 2 310 m²','Une grande pièce de vie de 45 m² donnant sur une terrasse exposée plein sud, trois chambres, un bureau, une salle de bains et un garage de 20 m²','Taxe foncière : 980 €'];
  const titres=['Maison 5 pièces 120 m²','Maison à vendre','Terrain 700 m²','Propriété de caractère','Villa récente'];
  let graine=7; const alea=n=>(graine=(graine*48271)%2147483647)%n;
  for(let i=0;i<1500;i++){
    const lignes=Array.from({length:3+alea(9)},()=>phrases[alea(phrases.length)]), titre=titres[alea(titres.length)];
    const {page}=relever('<h1>'+titre+'</h1>'+lignes.map(l=>'<p>'+l+'</p>').join(''));
    const complet=lireAnnonce([titre,...lignes].join('\n'));
    assert.deepEqual({...lu(page),adresse:null},{...complet,adresse:null},[titre,...lignes].join('\n')+'\n=====\n'+page.title+'\n'+page.text);
  }
});
test('Une page très longue ne laisse sortir qu’un volume limité',()=>{
  const {page}=relever('<h1>Maison 110 m²</h1>'+Array.from({length:180},(_,i)=>'<p>Terrain possible numéro '+i+' de '+(400+i)+' m²</p>').join(''));
  assert.ok(page.text.length<=5000);
  assert.equal(page.partial,true);
});
