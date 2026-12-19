import test from 'node:test';
import assert from 'node:assert/strict';
import { lireAnnonce, adresseComplete, memeAdresse, nettoyerTexte } from '../src/geo/annonceIndices.ts';
import { questionAssociee } from '../src/geo/questionAssistant.ts';
import { analyserAnnonce, extraitsValides } from '../server/src/assistant.js';

test('indices explicites séparés du garage, jardin et terrasse', () => {
  const a = lireAnnonce('Maison 5 pièces 120 m² · Le Rheu 35650\nGarage 25 m². Terrain de 486 m². DPE : C. 250 000 €');
  assert.equal(a.habitable, 120);
  assert.equal(a.terrain, 486);
  assert.equal(a.codePostal, '35650');
  assert.equal(a.ville, 'Le Rheu');
  assert.equal(a.pieces, 5);
  assert.equal(a.prix, 250000);
  assert.equal(a.dpe, 'C');
  assert.equal(a.adresse, null);
  const b = lireAnnonce('Maison rénovée. Garage 20 m², jardin 50 m², terrasse 10 m².');
  assert.equal(b.terrain, null);
  assert.equal(b.habitable, null);
});

test('adresse attribuée au bien et vérification stricte', () => {
  assert.equal(lireAnnonce('Adresse de l’agence : 3 rue de la Gare 35000 Rennes').adresse, null);
  assert.equal(lireAnnonce('Adresse du bien : 12 rue des Lilas 35000 Rennes').adresse, '12 rue des Lilas 35000 Rennes');
  assert.equal(adresseComplete('12 rue des Lilas, 35000 Rennes'), true);
  assert.equal(adresseComplete('rue des Lilas 35000 Rennes'), false);
  assert.equal(memeAdresse('12 rue des Lilas, 35000 Rennes','12 Rue des Lilas 35000 Rennes'), true);
  assert.equal(memeAdresse('12 rue des Lilas 35000 Rennes','13 rue des Lilas 35000 Rennes'), false);
});

test('commune ultramarine, prix ou référence ne sont pas un code postal', () => {
  assert.equal(lireAnnonce('Appartement\nSaint-Denis 97400').codePostal, '97400');
  assert.equal(lireAnnonce('Maison\nPrix 35000 €\nRéférence 35000').codePostal, null);
});

test('questions libres locales et réponse inconnue', () => {
  assert.equal(questionAssociee('Puis-je agrandir cette maison ?'), 'construire');
  assert.equal(questionAssociee('Est-ce une passoire énergétique ?'), 'dpe');
  assert.equal(questionAssociee('Quel est le prix ?'), 'prix');
  assert.equal(questionAssociee('Comment faire un gâteau ?'), null);
});

test('IA : seuls les passages présents sont acceptés, pas de coordonnées de contact', () => {
  const texte = 'Maison de 80 m²\nTerrain 400 m²\nContact agence';
  assert.deepEqual(extraitsValides(texte, {extraits: ['Terrain 400 m²','Terrain 500 m²','Contact agence','Terrain 400 m²']}), ['Terrain 400 m²']);
  assert.ok(!nettoyerTexte('test@example.com 06 12 34 56 78 https://example.com').includes('example.com'));
});

test('service désactivé par défaut et refuse les entrées incorrectes', async () => {
  const req = new Request('https://test/v1/assistant/annonce', {method:'POST', headers:{'Content-Type':'application/json','CF-Connecting-IP':'test'},body:JSON.stringify({texte:'Maison de 80 m²'})});
  assert.equal((await analyserAnnonce(req, {})).status,503);
  const env = {
    AI_ENABLED:'true', AI_RATE_LIMITER:{limit:async()=>({success:true})},
    AI_GLOBAL_LIMITER:{limit:async()=>({success:true})},
    AI:{run:async()=>({response:JSON.stringify({extraits:['Maison de 80 m²','invention']})})},
  };
  const out = await analyserAnnonce(req,env);
  assert.equal(out.status,200);
  assert.deepEqual(await out.json(),{extraits:['Maison de 80 m²']});
  const denied = new Request('https://test/v1/assistant/annonce', {method:'POST',headers:{'Content-Type':'application/json','CF-Connecting-IP':'test'},body:JSON.stringify({texte:'Maison de 80 m²'})});
  assert.equal((await analyserAnnonce(denied,{...env,AI_RATE_LIMITER:{limit:async()=>({success:false})}})).status,429);
});
