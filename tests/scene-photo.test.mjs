import { Buffer } from 'node:buffer';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { indiceScene, autreEmprise, lireScene } from '../src/geo/scenePhoto.ts';

const cues = JSON.parse(readFileSync(new URL('../modules/lecture/android/src/main/assets/indices-clip.json', import.meta.url),'utf8'));
const base = Object.fromEntries(Object.keys(cues).map(k=>[k,.18]));

test('Les repères Android et les catégories locales concordent',()=>{
  assert.equal(Object.keys(cues).length,21);
  for (const [k,v] of Object.entries(cues)) {
    assert.equal(Buffer.from(v,'base64').length,512);
    assert.equal(indiceScene({...base,[k]:.31}),['eau','jardin','interieur','autre'].includes(k) || /^(toit|pan)_/.test(k)?null:k);
  }
});

test('Ne pas confondre bassin, jardin et piscine, ni forcer un choix faible',()=>{
  assert.equal(indiceScene({...base,piscine:.281,eau:.28}),null);
  assert.equal(indiceScene({...base,piscine:.279}),null);
  assert.equal(indiceScene({...base,garage:.33,abri:.329}),null);
  assert.equal(indiceScene({...base,garage:NaN}),null);
  assert.equal(indiceScene({...base,garage:1.2}),null);
  assert.equal(indiceScene({piscine:.42}),null);
  assert.equal(indiceScene({...base,piscine:.36,personne:.17}),null);
  assert.equal(indiceScene({...base,piscine:.36,eau:.26}),'piscine');
});

const maison = {residentiel:true,surface:96,boite:[-1,48,-.9999,48.0001]};
const annexe = {residentiel:false,surface:21.4,boite:[-.9998,48,-.9997,48.0001]};
test('Une seule maison et un volume distinct sont nécessaires',()=>{
  assert.equal(autreEmprise([maison,annexe]),21.4);
  assert.equal(autreEmprise([maison,maison,annexe]),null);
  assert.equal(autreEmprise([annexe]),null);
  assert.equal(autreEmprise([maison,{...annexe,surface:5}]),null);
  assert.equal(autreEmprise([maison,{...annexe,surface:100}]),null);
  assert.equal(autreEmprise([maison,{...annexe,boite:maison.boite}]),null);
  assert.equal(autreEmprise([maison,{...annexe,boite:[-.999899,48,-.9997,48.0001]}]),null);
  assert.equal(autreEmprise([maison,{...annexe,boite:[NaN,48,-.9,48.01]}]),null);
});

test('Une annexe ne prouve pas l’usage, les observations restent explicites',()=>{
  assert.match(lireScene('garage',21.4),/21 m².*usage reste à vérifier/);
  assert.match(lireScene('abri',null),/ne permettent pas/);
  assert.match(lireScene('garage',null,'ouvert'),/ouvert indiqué par vous/);
  assert.match(lireScene('abri',21.4,'incertain'),/écarté/);
  assert.doesNotMatch(lireScene('piscine',21.4),/21 m²/);
  assert.match(lireScene(null,null),/Aucun indice/);
});

test('Photos locales distinctes, navigation et retrait sans mélange des observations',async()=>{
  const {choisirPhoto,retirerPhoto,maximumPhotos} = await import('../src/geo/scenePhoto.ts');
  let album = {photos:[],position:0};
  for(let n=0;n<maximumPhotos+1;n++) album=choisirPhoto(album,{jpeg:String(n),labels:[],indice:n?'garage':'piscine'});
  assert.equal(album.photos.length,maximumPhotos);
  assert.equal(album.position,maximumPhotos-1);
  album=choisirPhoto(album,{jpeg:'0',labels:[]});
  assert.equal(album.position,0);
  assert.equal(album.photos[0].indice,'piscine');
  album=retirerPhoto(album);
  assert.equal(album.photos[0].indice,'garage');
  while(album.photos.length) album=retirerPhoto(album);
  assert.deepEqual(album,{photos:[],position:0});
});
