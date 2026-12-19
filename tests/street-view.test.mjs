import test from 'node:test';
import assert from 'node:assert/strict';
import { choisirPhotoRue, googleStreetViewUrl, panoramaxViewerUrl, streetBounds, positionValide } from '../src/geo/streetView.ts';

test('Maps URLs: ordre latitude/longitude, panorama et aucune clé ou orientation', () => {
  const url = new URL(googleStreetViewUrl([-1.67,48.11]));
  assert.equal(url.hostname,'www.google.com');
  assert.equal(url.searchParams.get('api'),'1');
  assert.equal(url.searchParams.get('map_action'),'pano');
  assert.equal(url.searchParams.get('viewpoint'),'48.110000,-1.670000');
  assert.equal(url.searchParams.has('key'),false);
  assert.equal(url.searchParams.has('heading'),false);
  assert.equal(googleStreetViewUrl([NaN,48]),null);
  assert.equal(googleStreetViewUrl([0,91]),null);
});

test('URL actuelle de la visionneuse Panoramax, identification encodée', () => {
  const u=new URL(panoramaxViewerUrl('id&autre=1'));
  assert.equal(u.searchParams.get('pic'),'id&autre=1');
  assert.equal(u.searchParams.get('focus'),'pic');
  assert.equal(u.searchParams.has('autre'),false);
});

test('bbox locale correcte en France métropolitaine et ultramarine', () => {
  for (const point of [[-1.67,48.11],[55.45,-20.88]]) {
    assert.equal(positionValide(point),true);
    const [w,s,e,n]=streetBounds(point).split(',').map(Number);
    assert.ok(w<point[0]&&e>point[0]&&s<point[1]&&n>point[1]);
  }
});

const feature=(id, coordinates, href='https://images.example.org/thumb.jpg')=>({
  id, geometry:{type:'Point',coordinates},assets:{thumb:{href}},
  properties:{datetime:'2025-06-02T10:00:00Z', license:'CC-BY-SA-4.0'},
  providers:[{name:'Contributeur',roles:['producer']}]
});
test('photo proche seulement, métadonnées et distance réelles : aucun ciblage de façade', () => {
  const p=[-1.67,48.11];
  const photo=choisirPhotoRue([
    feature('trop-loin',[-1.67,48.12]),
    feature('invalide',[-1.67,48.11],'javascript:alert(1)'),
    feature('proche',[-1.67,48.1103]),
    feature('plus-proche',[-1.67,48.1101]),
  ],p);
  assert.equal(photo?.id,'plus-proche');
  assert.equal(photo?.date,'2025-06-02');
  assert.equal(photo?.auteur,'Contributeur');
  assert.equal(photo?.licence,'CC-BY-SA-4.0');
  assert.equal(photo?.distance,11);
});

test('aucune couverture ou données invalides: résultat vide sans photo inventée', () => {
  assert.equal(choisirPhotoRue([],[-1.67,48.11]),null);
  assert.equal(choisirPhotoRue([null,{},feature('loin',[-1.67,48.15])],[-1.67,48.11]),null);
  assert.equal(choisirPhotoRue(null,[-1.67,48.11]),null);
});
